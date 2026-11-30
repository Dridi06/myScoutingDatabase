"""Minimal role-aware chat formatting and generation for MESSINHO."""
from __future__ import annotations

from collections.abc import Sequence
import torch

from messinho_inference import generate_tokens
from messinho_linguistic_context import format_linguistic_context

ALLOWED_ROLES = {"system", "user", "assistant"}


def format_message(role: str, content: str) -> str:
    if not isinstance(role, str) or role not in ALLOWED_ROLES:
        raise ValueError(f"unsupported chat role: {role}")
    if not isinstance(content, str) or not content.strip():
        raise ValueError("message content must be a non-empty string")
    return f"<|{role}|>\n{content.strip()}\n"


def serialize_chat(messages: Sequence[dict[str, str]],
                   add_assistant_prefix: bool = True) -> str:
    if not messages:
        raise ValueError("at least one chat message is required")
    parts = []
    for message in messages:
        if not isinstance(message, dict) or set(message) != {"role", "content"}:
            raise ValueError("each message must contain exactly role and content")
        parts.append(format_message(message["role"], message["content"]))
    if add_assistant_prefix:
        parts.append("<|assistant|>\n")
    return "".join(parts)


def _fit_context(tokenizer, messages, context_length: int):
    """Fit context while never evicting the newest user message."""
    if context_length < 4:
        raise ValueError("context length is too small for chat formatting")
    last_user_index = max(i for i, message in enumerate(messages)
                          if message["role"] == "user")
    # Older system instructions are optional. The newest user message is the
    # anchor and must survive even when callers provide trailing messages.
    system_context = [message for message in messages[:last_user_index]
                      if message["role"] == "system"]
    # Retain the recent user/assistant dialogue before the newest user turn.
    # This history is expendable only when the context window is exhausted.
    history = [message for message in messages[:last_user_index]
               if message["role"] != "system"]
    required = list(messages[last_user_index:])
    while required:
        selected = system_context + history + required
        ids = tokenizer.encode(serialize_chat(selected), add_bos=True)
        if len(ids) <= context_length:
            return ids
        if system_context:
            system_context.pop(0)
            continue
        if history:
            # Evict the oldest dialogue item while keeping the newest turn.
            history.pop(0)
            continue
        if len(required) > 1:
            # Drop the earliest post-user context, never the user anchor.
            required.pop(1)
            continue
        only = required[0]
        header = tokenizer.encode(f"<|{only['role']}|>\n", add_bos=True)
        suffix = tokenizer.encode("\n<|assistant|>\n")
        content_ids = tokenizer.encode(only["content"].strip())
        budget = context_length - len(header) - len(suffix)
        if budget < 1:
            raise ValueError("context window cannot preserve the newest user message and assistant prefix")
        candidate = content_ids[-budget:]
        # The tokenizer is byte-level: a token slice can begin in the middle
        # of a UTF-8 code point (Arabic, emoji, etc.). Drop only the incomplete
        # leading bytes until the retained suffix is valid UTF-8.
        while candidate:
            try:
                tokenizer.decode(candidate, skip_special=True)
                break
            except UnicodeDecodeError:
                candidate = candidate[1:]
        if not candidate:
            raise ValueError("context window cannot preserve a complete user character")
        return header + candidate + suffix
    raise ValueError("no messages fit model context")


def generate_chat(model, tokenizer, messages: Sequence[dict[str, str]],
                  max_new_tokens: int = 128, temperature: float = 0.0,
                  top_k: int | None = None, seed: int = 17,
                  device: str | torch.device = "cpu",
                  linguistic_context: dict | None = None) -> str:
    """Generate an assistant continuation with optional bounded linguistic metadata.

    Metadata is validated and inserted as a disposable system hint. It never
    replaces the original user message and is discarded before that message
    when the context window is constrained.
    """
    if tokenizer.vocab_size > int(model.config.vocab_size):
        raise ValueError("tokenizer vocabulary exceeds model vocabulary")
    # Validate all messages before truncating any history.
    for message in messages:
        if not isinstance(message, dict) or set(message) != {"role", "content"}:
            raise ValueError("each message must contain exactly role and content")
        format_message(message["role"], message["content"])
    if not any(m["role"] == "user" for m in messages):
        raise ValueError("chat requires at least one user message")
    prepared_messages = list(messages)
    if linguistic_context is not None:
        metadata_message = {
            'role': 'system',
            'content': format_linguistic_context(linguistic_context),
        }
        last_user_index = max(i for i, message in enumerate(prepared_messages)
                              if message['role'] == 'user')
        prepared_messages.insert(last_user_index, metadata_message)
    prompt_ids = _fit_context(tokenizer, prepared_messages, model.config.context_length)
    generated = generate_tokens(
        model, prompt_ids, max_new_tokens=max_new_tokens,
        temperature=temperature, top_k=top_k, eos_token_id=2,
        seed=seed, device=device,
    )
    return tokenizer.decode(generated, skip_special=True).strip()
