"""Transparent model-size and persistent-memory estimates for MESSINHO profiles.

Estimates are planning aids, not hardware guarantees. Activation memory, framework
overhead, CUDA workspaces, fragmentation, and optional FP32 master weights are
not included in the persistent training-state estimate.
"""
from __future__ import annotations

from dataclasses import asdict
from typing import Any

from messinho_transformer import ModelConfig


PROFILES: dict[str, ModelConfig] = {
    # Existing architecture: technical smoke-test baseline, not a capable assistant.
    "pilot": ModelConfig(
        vocab_size=4096, context_length=256, n_layers=4,
        d_model=128, n_heads=4, d_ff=512, dropout=0.1,
    ),
    # A controlled scale-up candidate; requires a measured hardware trial.
    "pilot_plus": ModelConfig(
        vocab_size=8192, context_length=512, n_layers=6,
        d_model=256, n_heads=8, d_ff=1024, dropout=0.1,
    ),
    # A research baseline only; not recommended until corpus and compute justify it.
    "research_baseline": ModelConfig(
        vocab_size=16000, context_length=1024, n_layers=8,
        d_model=512, n_heads=8, d_ff=2048, dropout=0.1,
    ),
}

_PRECISION_BYTES = {
    # parameter + gradient + two FP32 Adam moments
    "fp32": (4, 4, 8),
    # bf16 parameter + bf16 gradient + two FP32 Adam moments
    "bf16": (2, 2, 8),
}


def exact_parameter_count(config: ModelConfig) -> int:
    """Count parameters for the current tied-embedding, bias-free architecture."""
    config.validate()
    width = config.d_model
    per_block = 4 * width * width + 3 * width * config.d_ff + 2 * width
    # One tied token embedding, each block's two RMSNorm scales, final RMSNorm.
    return config.vocab_size * width + config.n_layers * per_block + width


def estimate_profile(
    name: str,
    *,
    training_tokens: int = 5_000_000,
    precision: str = "fp32",
) -> dict[str, Any]:
    if name not in PROFILES:
        raise ValueError(f"unknown MESSINHO profile: {name}")
    if training_tokens < 0:
        raise ValueError("training_tokens cannot be negative")
    if precision not in _PRECISION_BYTES:
        raise ValueError("precision must be 'fp32' or 'bf16'")

    config = PROFILES[name]
    parameters = exact_parameter_count(config)
    parameter_bytes, gradient_bytes, optimizer_bytes = _PRECISION_BYTES[precision]
    persistent_training_bytes = parameters * (
        parameter_bytes + gradient_bytes + optimizer_bytes
    )
    checkpoint_bytes_fp32 = parameters * 4
    return {
        "profile": name,
        "config": asdict(config),
        "parameters": parameters,
        "training_tokens": training_tokens,
        "training_tokens_per_parameter": (
            round(training_tokens / parameters, 4) if parameters else None
        ),
        "precision_assumption": precision,
        "checkpoint_weights_fp32_bytes": checkpoint_bytes_fp32,
        "persistent_training_state_bytes": persistent_training_bytes,
        "persistent_training_state_mib": round(
            persistent_training_bytes / (1024 ** 2), 2
        ),
        "memory_scope": (
            "Persistent parameter/gradient/Adam-state estimate only. "
            "Excludes activations, attention workspaces, framework/runtime overhead, "
            "allocator fragmentation, data batches and optional FP32 master weights."
        ),
        "training_scope": (
            "A token-to-parameter ratio is descriptive only; it is not a quality "
            "threshold or a guarantee of convergence or language competence."
        ),
    }


def all_profile_estimates(
    *, training_tokens: int = 5_000_000, precision: str = "fp32"
) -> list[dict[str, Any]]:
    return [
        estimate_profile(name, training_tokens=training_tokens, precision=precision)
        for name in PROFILES
    ]


if __name__ == "__main__":
    import json
    print(json.dumps(all_profile_estimates(), ensure_ascii=False, indent=2))
