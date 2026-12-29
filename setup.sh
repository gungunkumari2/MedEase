#!/usr/bin/env bash
# One-time setup. Needs the internet; after this the portal works offline.
set -euo pipefail
cd "$(dirname "$0")"

for tool in python3.12 npm ollama; do
  command -v "$tool" >/dev/null || { echo "Please install $tool first (see README)."; exit 1; }
done

python3.12 -m venv backend/.venv
backend/.venv/bin/pip install -q -r backend/requirements.txt
(cd frontend && npm ci && npm run build)

started=""
if ! curl -s -o /dev/null http://127.0.0.1:11434; then
  OLLAMA_HOST=127.0.0.1:11434 ollama serve >/dev/null 2>&1 & started=$!
  trap 'kill $started 2>/dev/null' EXIT
  until curl -s -o /dev/null http://127.0.0.1:11434; do sleep 1; done
fi
ollama pull "${PORTAL_CHAT_MODEL:-qwen3:4b}"
ollama pull "${PORTAL_PICTURE_MODEL:-gemma3:4b}"
ollama pull "${PORTAL_EMBED_MODEL:-all-minilm}"
echo "Ready. Start MedEase with ./run.sh"
