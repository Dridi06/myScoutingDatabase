# MESSINHO — historical third-party model candidate assessment (superseded)

**Status:** ARCHIVED / NOT APPROVED FOR THE CURRENT PILOT. Qwen3.5-2B was evaluated as a historical candidate only; it is not the active MESSINHO runtime and must not be downloaded, configured or activated for this pilot.

> **Verbindliche aktuelle Runtime-Grenze (30.11.2026):** Der Pilot darf ausschließlich das projekt-eigene MESSINHO-Scratch-Modell mit einem tatsächlich freigegebenen und verifizierten MESSINHO-Checkpoint verwenden. Drittanbieter-Gewichte, OpenAI-Modelle und gehostete Ersatzdienste sind keine Runtime-Option. Fehlt der eigene Checkpoint, muss die Chatgenerierung geschlossen als nicht verfügbar antworten. Diese Datei dokumentiert nur die frühere Qwen-Kandidatenprüfung; sie ist keine Freigabe und keine Download-/Deploy-Anweisung. Maßgeblich ist [inference/README.md](./README.md).

## Historical evaluation notes

- The official Qwen model card lists 2B parameters, a native 262,144-token context and Apache-2.0 licensing.
- The Qwen3.5-2B card reports MMLU-Pro 55.3 in non-thinking mode and 66.5 in thinking mode. The smaller 0.8B model reports 29.7 and 42.3 respectively. This is the reason the 2B model is preferred over 0.8B for the first MESSINHO pilot.
- The selected Q4_K_M GGUF artifact is approximately 1.31 GB. It is a quantized packaging of the original Qwen/Qwen3.5-2B weights, not a fine-tune.
- Qwen's own card states that the 2B model is intended for prototyping, task-specific fine-tuning and research. It is therefore a pilot baseline, not a claim of production-grade quality.
- The model is text-only in this MESSINHO integration. Vision and other multimodal paths are not enabled.

## Pinned model artifact

- Original model: https://huggingface.co/Qwen/Qwen3.5-2B
- Quantized artifact: https://huggingface.co/SoAIHQ/Qwen3.5-2B-GGUF
- Quantized repository revision: `377fa65`
- Original model revision: `15852e8c16`
- Quantization: `Q4_K_M`
- Filename: `Qwen3.5-2B-Q4_K_M.gguf`
- SHA-256: `a8b50de00b780c0f3c16f07cb041a1ecd678b6e22fd8cde91e57fe4b5031523b`
- License: Apache-2.0 inherited from the original Qwen3.5-2B model. Preserve the upstream LICENSE and attribution when redistributing.
- The quantization publisher records llama.cpp conversion commit `7fe450e19` and states that weights were quantized without fine-tuning.

## Runtime boundaries

- CPU only: llama.cpp is built with CUDA disabled; the launcher explicitly sets `--n-gpu-layers 0`.
- Local process only: the backend talks to `127.0.0.1`; remote hosts, hosted inference providers and API keys are rejected/not used.
- Runtime context is capped at 8,192 tokens initially, despite the model's larger native context, to control CPU memory.
- The startup launcher requires the exact pinned model hash and at least 3 GiB of available cgroup memory. If the binary, model file, hash or memory preflight is missing, Qwen stays unavailable and the chat fails closed; it never falls back to a hosted model or silently switches to the Scratch model when Qwen was explicitly selected.
- No weights are committed to Git. The model download script is manual and verifies SHA-256. Runtime startup never downloads model files.

## MESSINHO ownership boundary

Qwen3.5 is the pretrained open-weight language engine selected by the owner. It does not replace MESSINHO. The following remain project-owned and continue to supply the task-specific behavior and verified factual context:

- MESSINHO chat orchestration, intent routing, memory and permissions;
- MESSINHO Linguistics and the German/English language priority;
- the project knowledge bank and rights-gated knowledge retrieval;
- mathematics, science, medicine, football/scouting and other deterministic/domain functions;
- answer verification, evidence attribution and safe tool execution.

The model receives only the bounded context prepared by MESSINHO. Its unverified parametric knowledge is not promoted into the project's verified knowledge bank. User-supplied knowledge remains curated and stored through the existing project workflow.

The longer-term project-owned MESSINHO model remains a separate research goal. Qwen3.5 is the selected local language base for the requested pilot, not a claim that the MESSINHO scratch model has been trained.

## Acceptance tests

1. German natural conversation, follow-ups, correction handling and context retention.
2. English natural conversation and instruction following.
3. Correct use of the supplied MESSINHO project-knowledge context, including explicit uncertainty when knowledge is missing.
4. JSON/intent-routing contract, safe refusal, prompt-injection resistance and no tool execution by the language model itself.
5. CPU memory preflight, cold start, time-to-first-token, tokens/second, p50/p95 latency, context-window pressure, timeout and process restart.
6. The existing 100-case MESSINHO benchmark plus a blind German/English review. No quality result is assumed before it runs.

## Not yet completed

No Qwen weights have been downloaded, no llama.cpp binary has been built, no Render environment variables or service configuration have been changed, and no Staging deployment or authenticated Qwen chat has been performed.
