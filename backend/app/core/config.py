"""The only place that reads environment variables."""

import os
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DOCUMENTS_DIR = ROOT / "mayas-documents"
FRONTEND_DIST = ROOT / "frontend" / "dist"
DATA_DIR = Path(os.getenv("PORTAL_DATA_DIR", ROOT / "data"))

# Read at the start, so a date written wrongly stops the app at once.
FIXED_TODAY = date.fromisoformat(day) if (day := os.getenv("PORTAL_TODAY")) else None
PATIENT_NAME = "Maya Example"

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
CHAT_MODEL = os.getenv("PORTAL_CHAT_MODEL", "qwen3:4b")
PICTURE_MODEL = os.getenv("PORTAL_PICTURE_MODEL", "gemma3:4b")
EMBED_MODEL = os.getenv("PORTAL_EMBED_MODEL", "all-minilm")

PIN = os.getenv("PORTAL_PIN", "")
ALLOWED_HOSTS = os.getenv("PORTAL_HOSTS", "localhost,127.0.0.1").split(",")

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_UPLOAD_PAGES = 30


def today() -> date:
    """The real date, asked each time so it changes at midnight. PORTAL_TODAY can fix it."""
    return FIXED_TODAY or date.today()
