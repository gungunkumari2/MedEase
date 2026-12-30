#!/usr/bin/env bash
# Starts MedEase.   ./run.sh          this laptop only
#                      ./run.sh --phone  also phones on the same Wi-Fi, with a PIN
set -euo pipefail
cd "$(dirname "$0")"

[ -x backend/.venv/bin/uvicorn ] || { echo "Run ./setup.sh first."; exit 1; }
[ -f frontend/dist/index.html ] || { echo "Run ./setup.sh first."; exit 1; }

host=127.0.0.1
if [ "${1:-}" = "--phone" ]; then
  address=$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')
  [ -n "$address" ] || { echo "No Wi-Fi address found."; exit 1; }
  read -r -s -p "Choose a PIN of at least 6 digits: " PORTAL_PIN; echo
  [[ "$PORTAL_PIN" =~ ^[0-9]{6,}$ ]] || { echo "The PIN needs at least 6 digits."; exit 1; }
  export PORTAL_PIN PORTAL_HOSTS="localhost,127.0.0.1,$address"
  host=0.0.0.0
  echo "On your phone, open http://$address:8000"
fi

if curl -s -o /dev/null http://127.0.0.1:11434; then
  echo "Using the Ollama that is already running. To keep it from going online, quit it and run this again."
else
  echo "Starting the local AI..."
  # NO_CLOUD: without it, Ollama asks ollama.com for a list of models at every start.
  # The last two settings lower the memory it needs.
  OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=q8_0 \
    ollama serve >/dev/null 2>&1 &
  trap 'kill $! 2>/dev/null' EXIT
fi

echo "On this laptop, open http://localhost:8000"
cd backend
.venv/bin/uvicorn app.main:app --host "$host" --port 8000
