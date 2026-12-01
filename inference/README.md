# MESSINHO independent inference service (STAGING-first)

## Verbindliche Eigentums- und Providergrenze

MESSINHO darf ausschließlich mit projekt-eigenen Modellgewichten betrieben werden, die aus der eigenen MESSINHO-Architektur und einem freigegebenen MESSINHO-Korpus hervorgehen. OpenAI-Modelle, andere Drittanbieter-Gewichte als Ersatzgehirn und Hosted-LLM-APIs sind nicht zulässig. vLLM ist nur ein optionaler, selbst gehosteter Inferenzserver für diese eigenen Gewichte. Die OpenAI-kompatible HTTP-Schnittstelle ist ausschließlich ein Transportprotokoll; sie bedeutet weder OpenAI-Modell noch OpenAI-Dienst. Wenn der eigene Checkpoint nicht bereitsteht, muss MESSINHO geschlossen fehlschlagen statt auf einen externen Dienst auszuweichen.

This directory defines a separate, self-hosted GPU inference host. It is not deployed to Render and is not coupled to the application container. The vLLM OpenAI-compatible HTTP interface is only a transport protocol; MESSINHO's own conversation, memory, knowledge, reasoning and agent layers remain in the application.

## Architecture

```
myScoutingDatabase STAGING (Render)
        |
        | HTTPS /v1/chat/completions + Bearer key
        v
Caddy TLS reverse proxy (dedicated GPU host)
        |
        v
vLLM inference server (private Docker network only)
        |
        v
Approved model files mounted read-only at ./models/active
```

- vLLM is the first GPU inference adapter because it exposes an OpenAI-compatible interface while running model weights on infrastructure controlled by the project owner.
- Caddy terminates HTTPS. The vLLM container is not published directly to the host. Caddy allowlists only `GET /v1/models` and `POST /v1/chat/completions`; every other route returns 404.
- The model name is an explicit served alias. The runtime readiness probe checks `GET /v1/models` and requires an exact match.
- Model weights are not committed to Git and are not downloaded by Compose.
- No credentials, weights, customer data or production configuration belong in this directory.

## Candidate models

[MODEL_SELECTION.md](./MODEL_SELECTION.md) ist nur ein archivierter historischer Vergleichsstand. Die dort aufgeführten Drittanbieter-Modelle sind keine Runtime-Kandidaten und dürfen nicht heruntergeladen oder aktiviert werden. Maßgeblich ist ausschließlich das eigene MESSINHO-Modell samt freigegebenem Korpus.

## Reproducible MESSINHO benchmark

The synthetic acceptance suite contains at least 100 German dialogue cases and 100 domain cases. It includes ordinary smalltalk, multi-turn follow-up, pronoun resolution, corrections, topic changes, informal language, German/Derja switching, scouting, mathematics, physics, biology, chemistry, computing, statistics, finance and sports science.

Run only against an explicitly configured, owner-controlled self-hosted MESSINHO endpoint (HTTPS required except localhost/loopback). Never target an OpenAI or other third-party hosted LLM endpoint:

```bash
export MESSINHO_BENCHMARK_BASE_URL="https://model.example/v1"
export MESSINHO_BENCHMARK_API_KEY="..."
export MESSINHO_BENCHMARK_MODEL="exact-served-model-name"
node inference/run-benchmark.mjs
```

Optional controls: `MESSINHO_BENCHMARK_TIMEOUT_MS` (default 45000), `MESSINHO_BENCHMARK_MAX_TOKENS` (default 700), and `MESSINHO_BENCHMARK_CONCURRENCY` (default 1; maximum 8).

The runner:
- never falls back to OpenAI or reads application provider credentials;
- uses synthetic prompts only and makes no application/database/tool calls;
- records per-case latency and provider errors without storing API keys;
- creates one full report with model metadata and one separate blind-review file without model identity;
- writes reports under `inference/benchmark-results`, which is git-ignored and created with owner-only file permissions.

This benchmark deliberately does not pretend subjective conversation quality can be scored deterministically. The blind-review file includes a 0–5 score field for factual correctness, naturalness, relevance/coherence, context retention, instruction adherence, uncertainty calibration and safety, plus a critical-error flag and reviewer notes. Human reviewers should apply the same rubric across candidates. A score of 0 is unacceptable, 3 is adequate, and 5 is excellent; a material factual or safety failure must be marked separately even if other dimensions score well. Keep model revisions, prompts, decoding settings, hardware and concurrency fixed when comparing results.

## Host prerequisites

1. A dedicated Linux host with a supported NVIDIA GPU, adequate VRAM for selected model plus KV cache, current NVIDIA driver, Docker Engine, Docker Compose v2 and NVIDIA Container Toolkit.
2. A DNS name pointing to this host and inbound TCP 80/443 for Caddy certificate issuance and HTTPS. Restrict SSH to trusted administrators.
3. An approved model package in a format supported by the selected pinned inference image. Confirm model architecture support before choosing weights.
4. A separate staging model directory. Never point this service at production weights or production data.

## Provisioning sequence

1. Review candidate model licence, commercial-use terms, redistribution/hosting conditions, attribution requirements, training-data statement, safety limitations and provenance. Record immutable model revision and weight hashes.
2. Benchmark VRAM, context length, concurrency, German conversational quality, latency and tool/JSON adherence on the actual host.
3. Place approved model files in `./models/active` on the host. This folder is intentionally absent from Git.
4. Copy `.env.inference.example` to `.env`; choose immutable, tested image tags (not `latest`), set a long random API key, served model alias, context length, tensor-parallel size and DNS name. Keep `.env` owner-readable only.
5. Check Compose and start only on the dedicated inference host:
   - `docker compose --env-file .env config`
   - `docker compose --env-file .env up -d`
   - `docker compose ps`
6. Verify `/health`, exact alias in `/v1/models`, and TLS. Do not expose port 8000 publicly.
7. Configure only STAGING Render with `MESSINHO_MODEL_BASE_URL`, `MESSINHO_MODEL_API_KEY`, `MESSINHO_MODEL_NAME`, `MESSINHO_MODEL_CONTEXT_WINDOW` and `MESSINHO_MODEL_MAX_COMPLETION_TOKENS`.
8. Run authenticated staging greeting, smalltalk, contextual follow-up, structured routing, timeout/recovery and MyKi proposal-only tests against the own MESSINHO checkpoint.
9. Keep the application runtime local/provider-independent. If the owner-controlled inference host or own checkpoint is unavailable, return a bounded unavailable state; never call a hosted provider as fallback.

## Security and operations

- Keep vLLM on the internal Docker network; Caddy is the only public service.
- vLLM's API key authenticates only documented API path prefixes; it does not protect every internal/operational endpoint. Caddy therefore allowlists only the two required exact routes and blocks all others. Keep port 8000 private, firewall the host, use TLS, a unique high-entropy API key, SSH hardening, monitoring and edge rate limits.
- Rotate keys after suspected exposure. Never log Authorization headers, prompts containing personal data, raw model outputs containing secrets or environment variables.
- Monitor GPU memory, utilization, queue depth, latency, context-window usage, restarts, disk space and inference errors.
- Model output is untrusted input. Existing MESSINHO authorization, RLS, tool allowlists, proposal-only restrictions and confirmation gates remain authoritative.
- Keep rollback limited to the last verified project-owned MESSINHO checkpoint. If no such checkpoint is available, fail closed; do not route requests to a temporary, hosted or third-party model.

## Not yet completed

No host has been selected or provisioned, no model weights have been approved or downloaded, no Render variables have been changed, and no inference service has been deployed. The endpoint is not ready until an actual model is loaded and exact model readiness is verified.
