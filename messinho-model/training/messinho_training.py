"""Reproducible CPU-capable next-token training for the MESSINHO scratch model."""
from __future__ import annotations

from dataclasses import dataclass
import math
import random
from pathlib import Path
from typing import Sequence

import torch
from torch.nn import functional as F

from messinho_transformer import MessinhoTransformer
from messinho_checkpoints import load_checkpoint, save_checkpoint


def _is_finite_number(value: int | float) -> bool:
    try:
        return math.isfinite(value)
    except (OverflowError, TypeError, ValueError):
        return False


@dataclass(frozen=True)
class TrainingConfig:
    seed: int = 17
    batch_size: int = 4
    learning_rate: float = 3e-4
    weight_decay: float = 0.01
    max_steps: int = 100
    validation_interval: int = 10
    checkpoint_interval: int = 50
    gradient_accumulation_steps: int = 1
    gradient_clip_norm: float = 1.0
    warmup_steps: int = 5
    min_learning_rate_ratio: float = 0.1
    patience: int = 5

    def validate(self) -> None:
        integer_fields = {
            "seed": self.seed,
            "batch_size": self.batch_size,
            "max_steps": self.max_steps,
            "validation_interval": self.validation_interval,
            "checkpoint_interval": self.checkpoint_interval,
            "gradient_accumulation_steps": self.gradient_accumulation_steps,
            "warmup_steps": self.warmup_steps,
            "patience": self.patience,
        }
        for name, value in integer_fields.items():
            if type(value) is not int:
                raise ValueError(f"{name} must be an integer")
        if not -(1 << 63) <= self.seed < (1 << 64):
            raise ValueError("seed is outside the supported PyTorch range")
        for name in (
            "batch_size", "max_steps", "validation_interval",
            "checkpoint_interval", "gradient_accumulation_steps", "patience",
        ):
            if integer_fields[name] < 1:
                raise ValueError(f"{name} must be positive")
        if self.warmup_steps < 0:
            raise ValueError("warmup_steps must be non-negative")

        numeric_fields = {
            "learning_rate": self.learning_rate,
            "weight_decay": self.weight_decay,
            "gradient_clip_norm": self.gradient_clip_norm,
            "min_learning_rate_ratio": self.min_learning_rate_ratio,
        }
        for name, value in numeric_fields.items():
            if type(value) not in (int, float) or not _is_finite_number(value):
                raise ValueError(f"{name} must be a finite number")
        if self.learning_rate <= 0 or self.weight_decay < 0:
            raise ValueError("invalid optimizer settings")
        if self.gradient_clip_norm <= 0:
            raise ValueError("gradient_clip_norm must be positive")
        if not 0 < self.min_learning_rate_ratio <= 1:
            raise ValueError("min_learning_rate_ratio must be in (0, 1]")


def split_documents(documents: Sequence[str], validation_fraction: float = 0.1,
                    seed: int = 17) -> tuple[list[str], list[str]]:
    if len(documents) < 2:
        raise ValueError("at least two documents are required for an isolated split")
    if (type(seed) is not int or isinstance(validation_fraction, bool)
            or type(validation_fraction) not in (int, float)
            or not _is_finite_number(validation_fraction)):
        raise ValueError("split seed and validation_fraction must be finite numeric values")
    if not 0 < validation_fraction < 1:
        raise ValueError("validation_fraction must be between zero and one")
    indices = list(range(len(documents)))
    random.Random(seed).shuffle(indices)
    n_val = max(1, min(len(documents) - 1, round(len(documents) * validation_fraction)))
    val_set = set(indices[:n_val])
    return ([doc for i, doc in enumerate(documents) if i not in val_set],
            [doc for i, doc in enumerate(documents) if i in val_set])


def shifted_batch(sequences: Sequence[Sequence[int]], batch_size: int,
                  context_length: int, device: torch.device,
                  generator: torch.Generator) -> tuple[torch.Tensor, torch.Tensor]:
    eligible = [s for s in sequences if len(s) >= 2]
    if not eligible:
        raise ValueError("training requires token sequences of length >= 2")
    chosen = [eligible[int(torch.randint(len(eligible), (1,), generator=generator).item())]
              for _ in range(batch_size)]
    x = torch.zeros((batch_size, context_length), dtype=torch.long)
    y = torch.full((batch_size, context_length), -100, dtype=torch.long)
    for row, seq in enumerate(chosen):
        max_start = max(0, len(seq) - context_length - 1)
        start = int(torch.randint(max_start + 1, (1,), generator=generator).item())
        chunk = list(seq[start:start + context_length + 1])
        inp, target = chunk[:-1], chunk[1:]
        width = min(context_length, len(inp))
        x[row, :width] = torch.tensor(inp[:width], dtype=torch.long)
        y[row, :width] = torch.tensor(target[:width], dtype=torch.long)
    return x.to(device), y.to(device)


def learning_rate_at(step: int, config: TrainingConfig) -> float:
    if config.warmup_steps and step < config.warmup_steps:
        return config.learning_rate * (step + 1) / config.warmup_steps
    decay_steps = max(1, config.max_steps - config.warmup_steps)
    progress = min(1.0, max(0.0, (step - config.warmup_steps) / decay_steps))
    cosine = 0.5 * (1.0 + math.cos(math.pi * progress))
    ratio = config.min_learning_rate_ratio + (1 - config.min_learning_rate_ratio) * cosine
    return config.learning_rate * ratio


@torch.no_grad()
def evaluate(model: MessinhoTransformer, sequences: Sequence[Sequence[int]],
             config: TrainingConfig, device: torch.device) -> float:
    if not sequences:
        raise ValueError("validation sequences cannot be empty")
    was_training = model.training
    model.eval()
    generator = torch.Generator(device="cpu").manual_seed(config.seed + 991)
    losses = []
    for _ in range(max(1, min(8, len(sequences)))):
        x, y = shifted_batch(sequences, config.batch_size,
                             model.config.context_length, device, generator)
        logits = model(x)
        loss = F.cross_entropy(logits.reshape(-1, model.config.vocab_size),
                               y.reshape(-1), ignore_index=-100)
        if torch.isfinite(loss):
            losses.append(float(loss.item()))
    model.train(was_training)
    if not losses:
        raise RuntimeError("validation produced no finite loss")
    return sum(losses) / len(losses)


def save_training_state(path: str | Path, model: MessinhoTransformer,
                        optimizer: torch.optim.Optimizer, step: int,
                        config: TrainingConfig, best_validation_loss: float,
                        tokenizer_sha256: str | None = None,
                        training_status: str = "in_progress") -> dict:
    """Persist a checkpoint with an explicit, fail-closed training lifecycle state."""
    if type(training_status) is not str or training_status not in {"in_progress", "completed"}:
        raise ValueError("training_status must be in_progress or completed")
    if training_status == "completed" and (
        type(best_validation_loss) not in (int, float)
        or not _is_finite_number(best_validation_loss)
        or best_validation_loss < 0
    ):
        raise ValueError("completed training requires a finite non-negative validation loss")
    return save_checkpoint(
        path, model, step, optimizer=optimizer, training_config=config,
        tokenizer_sha256=tokenizer_sha256,
        extra_metadata={
            "best_validation_loss": float(best_validation_loss),
            "training_status": training_status,
        },
        overwrite=True,
    )


def load_training_state(path: str | Path, model: MessinhoTransformer,
                        optimizer: torch.optim.Optimizer,
                        map_location: str | torch.device = "cpu") -> dict:
    """Restore the shared checkpoint format used by the local inference worker."""
    restored = load_checkpoint(path, model, optimizer=optimizer, map_location=map_location)
    metadata = restored.get("extra_metadata") or {}
    return {
        **restored,
        "best_validation_loss": metadata.get("best_validation_loss"),
    }

def train_model(model: MessinhoTransformer, train_sequences: Sequence[Sequence[int]],
                validation_sequences: Sequence[Sequence[int]], config: TrainingConfig,
                checkpoint_path: str | Path | None = None,
                device: str = "cpu",
                tokenizer_sha256: str | None = None) -> dict:
    config.validate()
    if not train_sequences or not validation_sequences:
        raise ValueError("train and validation sequences must both be non-empty")
    device_obj = torch.device(device)
    model.to(device_obj)
    torch.manual_seed(config.seed)
    random.seed(config.seed)
    generator = torch.Generator(device="cpu").manual_seed(config.seed)
    optimizer = torch.optim.AdamW(model.parameters(), lr=config.learning_rate,
                                  weight_decay=config.weight_decay)
    best_val = float("inf")
    best_step = 0
    stale = 0
    history = []
    optimizer.zero_grad(set_to_none=True)

    for step in range(config.max_steps):
        lr = learning_rate_at(step, config)
        for group in optimizer.param_groups:
            group["lr"] = lr
        model.train()
        accumulated_loss = 0.0
        for _ in range(config.gradient_accumulation_steps):
            x, y = shifted_batch(train_sequences, config.batch_size,
                                 model.config.context_length, device_obj, generator)
            logits = model(x)
            loss = F.cross_entropy(logits.reshape(-1, model.config.vocab_size),
                                   y.reshape(-1), ignore_index=-100)
            if not torch.isfinite(loss):
                raise RuntimeError("non-finite training loss")
            (loss / config.gradient_accumulation_steps).backward()
            accumulated_loss += float(loss.detach().item())
        torch.nn.utils.clip_grad_norm_(model.parameters(), config.gradient_clip_norm)
        optimizer.step()
        optimizer.zero_grad(set_to_none=True)
        record = {"step": step + 1, "train_loss": accumulated_loss /
                  config.gradient_accumulation_steps, "learning_rate": lr}

        if (step + 1) % config.validation_interval == 0 or step + 1 == config.max_steps:
            val_loss = evaluate(model, validation_sequences, config, device_obj)
            record["validation_loss"] = val_loss
            if val_loss < best_val:
                best_val, best_step, stale = val_loss, step + 1, 0
            else:
                stale += 1
        history.append(record)

        if checkpoint_path and ((step + 1) % config.checkpoint_interval == 0
                                or step + 1 == config.max_steps):
            save_training_state(
                checkpoint_path, model, optimizer, step + 1, config, best_val,
                tokenizer_sha256=tokenizer_sha256,
                training_status="in_progress",
            )
        if "validation_loss" in record and stale >= config.patience:
            break

    # Publish a final lifecycle marker even when the last regular checkpoint
    # was written at this exact step. A crash or interrupted run therefore
    # leaves only an in_progress checkpoint that the serving worker rejects.
    if checkpoint_path:
        save_training_state(
            checkpoint_path, model, optimizer, len(history), config, best_val,
            tokenizer_sha256=tokenizer_sha256,
            training_status="completed",
        )

    return {"history": history, "best_validation_loss": best_val,
            "best_step": best_step, "steps_completed": len(history)}
