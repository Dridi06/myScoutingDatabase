#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MODEL_DIR="$(printenv MESSINHO_QWEN35_MODEL_DIR || printf '%s' "$ROOT/models/qwen3.5-2b")"
MODEL_FILE="Qwen3.5-2B-Q4_K_M.gguf"
MODEL_REVISION="377fa65"
EXPECTED_SHA256="a8b50de00b780c0f3c16f07cb041a1ecd678b6e22fd8cde91e57fe4b5031523b"
MODEL_URL="https://huggingface.co/SoAIHQ/Qwen3.5-2B-GGUF/resolve/$MODEL_REVISION/$MODEL_FILE?download=true"

command -v curl >/dev/null
command -v sha256sum >/dev/null
mkdir -p "$MODEL_DIR"
TARGET="$MODEL_DIR/$MODEL_FILE"

if [[ -f "$TARGET" ]]; then
  printf '%s  %s\n' "$EXPECTED_SHA256" "$TARGET" | sha256sum -c -
  exit 0
fi

TEMP_FILE="$(mktemp "$MODEL_DIR/.qwen35-download.XXXXXX")"
trap 'rm -f "$TEMP_FILE"' EXIT
curl --fail --location --retry 3 --retry-delay 2 "$MODEL_URL" --output "$TEMP_FILE"
printf '%s  %s\n' "$EXPECTED_SHA256" "$TEMP_FILE" | sha256sum -c -
mv "$TEMP_FILE" "$TARGET"
trap - EXIT
printf 'Verified Qwen3.5-2B Q4_K_M model installed at %s\n' "$TARGET"
