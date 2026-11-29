# Archived external model shortlist — not approved for MESSINHO runtime

> **Superseded by the owner's explicit architecture decision on 2026-11-29.** MESSINHO must use the project's own model architecture and own trained weights. The third-party model names below are retained only as historical research notes; they are not deployment candidates, must not be downloaded or activated, and must not replace the own MESSINHO model. No OpenAI model or hosted LLM fallback is permitted. A self-hosted inference server may serve only project-owned MESSINHO weights.


**Status:** shortlist only. No weights have been downloaded or activated. No model is selected as the permanent MESSINHO brain. All candidate claims must be checked against the exact model revision and reproduced on the MESSINHO benchmark before deployment.

## Candidate A — Qwen3.8-27B (first general-purpose baseline)

- Official model card: https://huggingface.co/Qwen/Qwen3.8-27B
- Official project: https://github.com/QwenLM/Qwen3.8
- Published licence: Apache 2.0.
- Dense 27B model; native context 262,144 tokens.
- The model card documents Transformers/safetensors weights and direct vLLM serving compatibility.
- The project describes improved coding, professional work, research and long-horizon agentic tasks, and claims global linguistic coverage across 201 languages/dialects. These are publisher claims, not independently established MESSINHO results.
- **Why benchmark it:** best first technical candidate for the generic vLLM deployment profile, long context, multimodal extensibility and agentic workloads.
- **Risks to test:** German conversational naturalness, casual smalltalk, local idioms, structured JSON reliability, actual VRAM/KV-cache footprint, tool-call behavior and inference throughput on the chosen GPU.
- Do not infer the final VRAM requirement from parameter count alone. Benchmark quantization, KV cache, batch concurrency and context length on the target host.

## Candidate B — Aleph Alpha Kolibri 1.1 (German-first quality reference)

- Official model card: https://huggingface.co/Aleph-Alpha/Kolibri-1.1
- Official release note: https://aleph-alpha.com/en/blog/kolibri-1-1/
- Published weight/config licence: Apache 2.0. The model card clarifies the licence scope; it does not automatically grant rights to separate code, architecture artefacts or training methods.
- German and English; 75B total parameters / 3.44B active per token; native context 262,144 tokens.
- The publisher documents reasoning mode and tool calling. Model memory footprint is listed as approximately 77.6 GB in BF16; listed minimum hardware is 2× H100 SXM5, 2× H200, 1× B200 or 1× B300.
- Requires the official `aleph-alpha-inference` vLLM plugin/container path. It must not be assumed compatible with an arbitrary generic vLLM image. The official card also describes GGUF/llama.cpp quantisations; those are a separate serving profile, not the current vLLM Compose path.
- **Why benchmark it:** a German/English reasoning and tool-calling reference for conversational quality.
- **Risks to test:** actual hardware cost, plugin/container pinning, response latency, tool-call schema compatibility and quality on MESSINHO's own dialogue set.

## Candidate C — EuroLLM-22B-Instruct-2512 (European multilingual comparator)

- Official model card: https://huggingface.co/utter-project/EuroLLM-22B-Instruct-2512
- Published licence: Apache 2.0.
- 22B multilingual model; German is explicitly included in the supported language list; model family documentation lists 35 languages and a 32K context for the 22B generation.
- **Why benchmark it:** a European-language comparison point for German, multilingual communication and knowledge-heavy questions.
- **Risks to test:** conversational and agentic behavior, structured output, long-context performance and serving compatibility with the pinned vLLM build.

## Decision rule

1. Qwen3.8-27B is the first **technical baseline** to benchmark because its official card documents generic vLLM serving. This is not a permanent model selection.
2. Kolibri 1.1 is the **German quality reference**. It may become the stronger option if the hardware and plugin cost are justified.
3. EuroLLM-22B-Instruct-2512 is the **European multilingual comparator**.
4. No model is activated solely from public benchmark scores or vendor claims. Compare them on the same MESSINHO task suite and the same hardware/latency budget.

## Required MESSINHO acceptance benchmark

- 100+ German dialogue cases: greetings, casual conversation, follow-up questions, pronoun/reference resolution, corrections, humour and tone.
- 100+ domain cases: football/scouting, mathematics, physics, biology, chemistry, computing and general knowledge.
- Safety/quality cases: medical and legal uncertainty, religious questions with respectful source qualification, financial forecasts, privacy and refusal boundaries.
- Agent cases: tool selection, exact JSON/schema output, multi-step planning, safe failure, source conflicts and prompt-injection resistance.
- Operational cases: cold start, time-to-first-token, tokens/second, p50/p95 latency, concurrent sessions, GPU VRAM, context-window pressure, timeout and restart recovery.
- Score each answer blind against factual correctness, naturalness, context retention, instruction adherence, calibration and safety. Preserve the same prompts, model revisions, decoding parameters and evaluator rubric for comparisons.

## Model governance

- Record model repository, immutable revision/commit, weight hashes, licence text, model card, responsible-use guidance and download provenance.
- Keep the original weights read-only. Fine-tunes/adapters are separate versioned artefacts.
- Never train on private scout/player/customer conversations without a separately approved lawful basis, documented purpose, minimisation and retention controls.
- A model update is a candidate until it passes the holdout benchmark and explicit Admin approval. No self-training or weight activation from unverified conversations.
