# MESSINHO independent inference service (STAGING-first)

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
- Caddy terminates HTTPS. The vLLM container is not published directly to the host.
- The model name is an explicit served alias. The runtime readiness probe checks `GET /v1/models` and requires an exact match.
- Model weights are not committed to Git and are not downloaded by Compose. This avoids silently activating a model before its license, provenance, memory footprint and benchmark results have been reviewed.
- No credentials, weights, customer data or production configuration belong in this directory.

Official configuration reference: [vLLM `serve` CLI](https://docs.vllm.ai/en/latest/cli/serve/). The selected image tag must be checked against this CLI reference before deployment.

## Host prerequisites

1. A dedicated Linux host with a supported NVIDIA GPU, adequate VRAM for the selected model plus KV cache, current NVIDIA driver, Docker Engine, Docker Compose v2 and NVIDIA Container Toolkit.
2. A DNS name pointing to this host and inbound TCP 80/443 for Caddy certificate issuance and HTTPS. Restrict SSH to trusted administrators.
3. An approved model package in GGUF is not sufficient for vLLM; use a model format supported by the selected, pinned vLLM image (normally Hugging Face Transformers/safetensors). Confirm model architecture support before choosing weights.
4. A separate staging model directory. Never point this service at production weights or production data.

## Provisioning sequence

1. Review candidate model license, commercial-use terms, redistribution/hosting conditions, attribution requirements, training-data statement, safety limitations and model provenance. Record the exact model revision/hash.
2. Benchmark VRAM, context length, concurrency, German conversational quality, latency and tool/JSON adherence on the actual host. Select the model only after those checks.
3. Place the approved model files in `./models/active` on the host. This folder is intentionally absent from Git.
4. Copy `.env.inference.example` to `.env`; choose immutable, tested image tags (not `latest`), set a long random API key, served model alias, context length, tensor-parallel size and DNS name. Keep `.env` owner-readable only.
5. Check the Compose configuration and start only on the dedicated inference host:
   - `docker compose --env-file .env config`
   - `docker compose --env-file .env up -d`
   - `docker compose ps`
6. Verify locally on the host that `/health` responds and `/v1/models` lists the exact served alias. Verify TLS from outside the host. Do not expose port 8000 publicly.
7. Configure only the STAGING Render service with:
   - `MESSINHO_MODEL_BASE_URL=https://<your-model-domain>/v1`
   - `MESSINHO_MODEL_API_KEY=<same random key>`
   - `MESSINHO_MODEL_NAME=<exact served alias>`
   - `MESSINHO_MODEL_CONTEXT_WINDOW=<benchmarked context length>`
   - `MESSINHO_MODEL_MAX_COMPLETION_TOKENS=<benchmarked safe output budget>`
8. Run the authenticated staging readiness probe, ordinary German conversation, follow-up/context test, structured routing test, timeout test, quota/error handling and MyKi proposal-only test. Keep legacy provider available during this comparison window.
9. Only after owner acceptance and documented parity may the temporary OpenAI compatibility path be disabled.

## Security and operations

- Keep vLLM on the internal Docker network; Caddy is the only public service.
- Use TLS, a unique high-entropy API key, host firewalling, SSH hardening, monitoring and rate limits at the edge. Restrict source IPs where stable outbound egress is available; otherwise use a private VPN/tunnel before opening the endpoint to the public internet.
- Rotate keys after suspected exposure. Never log Authorization headers, prompts containing personal data, raw model outputs containing secrets or environment variables.
- Back up model metadata and configuration separately from large weight files. Verify model hashes after transfer.
- Monitor GPU memory, utilization, queue depth, latency, context-window usage, restarts, disk space and inference errors.
- Model output is untrusted input. Existing MESSINHO authorization, RLS, tool allowlists, proposal-only restrictions and confirmation gates must remain in force; model output never grants permissions.
- Keep a rollback path to the temporary provider until staging acceptance is complete.

## Not yet completed

This is deployment infrastructure code and an operational runbook, not proof of a running model. No host has been selected or provisioned, no model weights have been approved or downloaded, no Render variables have been changed, and no deployment has been triggered. The model endpoint is not ready until an actual model is loaded and the runtime readiness probe verifies the exact served alias.
