"""Autoregressive inference for the project-owned MESSINHO Transformer."""
from __future__ import annotations

from typing import Iterable

import torch


@torch.no_grad()
def generate_tokens(model: torch.nn.Module, input_ids: Iterable[int],
                    max_new_tokens: int = 64, temperature: float = 0.0,
                    top_k: int | None = None, eos_token_id: int | None = 2,
                    seed: int = 17, device: str | torch.device = "cpu") -> list[int]:
    """Generate token IDs using only the supplied model weights.

    temperature=0 selects greedy decoding. Positive temperature samples from
    the filtered distribution using a locally seeded generator.
    """
    prompt = list(input_ids)
    if not prompt:
        raise ValueError("input_ids cannot be empty")
    if max_new_tokens < 0:
        raise ValueError("max_new_tokens cannot be negative")
    if temperature < 0:
        raise ValueError("temperature cannot be negative")
    if top_k is not None and top_k < 1:
        raise ValueError("top_k must be positive")
    vocab = int(model.config.vocab_size)
    context = int(model.config.context_length)
    if any(not isinstance(token, int) or token < 0 or token >= vocab
           for token in prompt):
        raise ValueError("input token ID is outside model vocabulary")
    if eos_token_id is not None and not 0 <= eos_token_id < vocab:
        raise ValueError("eos_token_id is outside model vocabulary")
    if max_new_tokens == 0:
        return []

    was_training = model.training
    model.eval()
    generator = torch.Generator(device="cpu").manual_seed(seed)
    generated: list[int] = []
    try:
        for _ in range(max_new_tokens):
            window = (prompt + generated)[-context:]
            x = torch.tensor([window], dtype=torch.long, device=device)
            logits = model(x)[0, -1].float().cpu()
            if temperature == 0:
                next_id = int(torch.argmax(logits).item())
            else:
                logits = logits / temperature
                if top_k is not None and top_k < logits.numel():
                    threshold = torch.topk(logits, top_k).values[-1]
                    logits = logits.masked_fill(logits < threshold, float("-inf"))
                probabilities = torch.softmax(logits, dim=-1)
                if not torch.isfinite(probabilities).all() or probabilities.sum() <= 0:
                    raise RuntimeError("model produced an invalid sampling distribution")
                next_id = int(torch.multinomial(probabilities, 1, generator=generator).item())
            generated.append(next_id)
            if eos_token_id is not None and next_id == eos_token_id:
                break
    finally:
        model.train(was_training)
    return generated
