#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="/tmp/messinho-llama-cpp-qwen35"
DEST="$(printenv MESSINHO_QWEN35_RUNTIME_DIR || printf '%s' "$ROOT/.runtime")"
JOBS="$(printenv BUILD_JOBS || printf '2')"
LLAMA_CPP_COMMIT="7fe450e19"

command -v git >/dev/null
command -v cmake >/dev/null
command -v c++ >/dev/null

rm -rf "$WORK"
mkdir -p "$(dirname "$WORK")" "$DEST"
git clone --filter=blob:none https://github.com/ggml-org/llama.cpp.git "$WORK"
git -C "$WORK" checkout "$LLAMA_CPP_COMMIT"

cmake -S "$WORK" -B "$WORK/build" \
  -DCMAKE_BUILD_TYPE=Release \
  -DGGML_CUDA=OFF \
  -DGGML_NATIVE=OFF \
  -DLLAMA_BUILD_SERVER=ON \
  -DLLAMA_BUILD_TESTS=OFF \
  -DLLAMA_BUILD_EXAMPLES=OFF

cmake --build "$WORK/build" --config Release -j "$JOBS" --target llama-server
install -m 0755 "$WORK/build/bin/llama-server" "$DEST/llama-server"
printf 'CPU-only llama-server installed at %s\n' "$DEST/llama-server"
