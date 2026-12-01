"""Text/tokenizer bridge for the MESSINHO from-scratch inference stack."""
from __future__ import annotations

import torch

from messinho_inference import generate_tokens


def generate_text(model, tokenizer, prompt: str, max_new_tokens: int = 64,
                  temperature: float = 0.0, top_k: int | None = None,
                  seed: int = 17, device: str | torch.device = "cpu") -> str:
    """Encode a prompt, generate with local model weights, and decode output.

    The tokenizer vocabulary must fit inside the model vocabulary. The prompt
    is prefixed with BOS; generated EOS is consumed as a stop marker and
    special tokens are omitted from the returned text.
    """
    if not isinstance(prompt, str) or not prompt:
        raise ValueError("prompt must be a non-empty string")
    if tokenizer.vocab_size > int(model.config.vocab_size):
        raise ValueError("tokenizer vocabulary exceeds model vocabulary")
    prompt_ids = tokenizer.encode(prompt, add_bos=True)
    generated = generate_tokens(
        model, prompt_ids, max_new_tokens=max_new_tokens,
        temperature=temperature, top_k=top_k, eos_token_id=2,
        seed=seed, device=device,
    )
    return tokenizer.decode(generated, skip_special=True)
