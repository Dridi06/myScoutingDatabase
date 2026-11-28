"""Deterministic token-level evaluation for the MESSINHO scratch model."""
from __future__ import annotations

import math
from typing import Sequence

import torch
from torch.nn import functional as F


@torch.no_grad()
def evaluate_token_sequences(model: torch.nn.Module,
                             sequences: Sequence[Sequence[int]],
                             device: str | torch.device = "cpu") -> dict:
    """Evaluate every next-token pair in supplied held-out sequences.

    Sequences are split into non-overlapping context windows. No sequence is
    fetched, shuffled, or persisted by this function.
    """
    if not sequences:
        raise ValueError("evaluation sequences cannot be empty")
    context = int(model.config.context_length)
    vocab = int(model.config.vocab_size)
    if context < 1:
        raise ValueError("model context length must be positive")

    windows: list[tuple[list[int], list[int]]] = []
    for sequence in sequences:
        if len(sequence) < 2:
            continue
        if any(not isinstance(token, int) or token < 0 or token >= vocab
               for token in sequence):
            raise ValueError("evaluation token ID is outside model vocabulary")
        # Each window has one extra token for the shifted next-token target.
        for start in range(0, len(sequence) - 1, context):
            chunk = list(sequence[start:start + context + 1])
            if len(chunk) >= 2:
                windows.append((chunk[:-1], chunk[1:]))

    if not windows:
        raise ValueError("evaluation requires at least one next-token pair")

    was_training = model.training
    model.eval()
    total_loss = 0.0
    total_correct = 0
    total_tokens = 0
    try:
        for inputs, targets in windows:
            x = torch.tensor([inputs], dtype=torch.long, device=device)
            y = torch.tensor(targets, dtype=torch.long, device=device)
            logits = model(x)[0]
            token_losses = F.cross_entropy(logits, y, reduction="none")
            total_loss += float(token_losses.sum().item())
            total_correct += int((logits.argmax(dim=-1) == y).sum().item())
            total_tokens += len(targets)
    finally:
        model.train(was_training)

    mean_loss = total_loss / total_tokens
    # Avoid overflow while preserving an explicit finite metric.
    perplexity = math.exp(mean_loss) if mean_loss < 80 else float("inf")
    return {
        "metric_version": "messinho-token-eval-v1",
        "loss": mean_loss,
        "perplexity": perplexity,
        "next_token_accuracy": total_correct / total_tokens,
        "correct_tokens": total_correct,
        "token_count": total_tokens,
        "sequence_count": len(sequences),
        "window_count": len(windows),
    }
