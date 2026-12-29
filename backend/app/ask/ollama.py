"""The local AI. Everything here talks to Ollama on this laptop only."""

import base64
import json

import httpx

from app.core.config import CHAT_MODEL, EMBED_MODEL, OLLAMA_URL, PICTURE_MODEL
from app.core.errors import PortalError

# nomic-embed-text is trained with these prefixes; other models do not use them.
PREFIXES = {"nomic-embed-text": ("search_document: ", "search_query: ")}
CONTEXT, KEEP = 4096, "10m"


def _post(path: str, body: dict) -> dict:
    try:
        response = httpx.post(f"{OLLAMA_URL}{path}", json=body, timeout=180)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise PortalError("AI_UNAVAILABLE", "The AI helper is not running.", 503) from error


def embed(texts: list[str], *, is_query: bool = False) -> list[list[float]]:
    prefix = PREFIXES.get(EMBED_MODEL.split(":")[0], ("", ""))[is_query]
    body = {"model": EMBED_MODEL, "input": [prefix + t for t in texts]}
    return _post("/api/embed", body)["embeddings"]


def warm_up() -> None:
    """Load the chat model before she asks, so her first answer is not the slowest."""
    options = {"num_ctx": CONTEXT}  # a different size would load it a second time
    _post("/api/chat", {"model": CHAT_MODEL, "keep_alive": KEEP, "options": options})


def chat_json(system: str, user: str, schema: dict, max_tokens: int = 500) -> dict:
    body = {
        "model": CHAT_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "format": schema,
        "stream": False,
        "think": False,
        "keep_alive": KEEP,
        "options": {"temperature": 0, "num_ctx": CONTEXT, "num_predict": max_tokens},
    }
    content = _post("/api/chat", body)["message"]["content"]
    try:
        return json.loads(content)
    except ValueError as error:  # cut off at max_tokens
        raise PortalError("AI_BAD_ANSWER", "The helper gave no clear answer.", 502) from error


def read_picture(content: bytes, request: str) -> str:
    picture = base64.b64encode(content).decode()
    body = {
        "model": PICTURE_MODEL,
        "messages": [{"role": "user", "content": request, "images": [picture]}],
        "stream": False,
        "keep_alive": "1m",  # a second model: give the memory back soon
        "options": {"temperature": 0, "num_ctx": CONTEXT, "num_predict": 120},
    }
    return _post("/api/chat", body)["message"]["content"]
