"""Ties AI wording to words that are really in her papers."""

from app.ask import ollama

VERIFY = """You check a statement against words from a medical paper. Be strict.
supported is true only if the paper clearly says everything in the statement.
supported is false if the statement adds a claim, turns something around, or says "yes" where the
paper says no or does not say. Being allergic to a medicine does not mean it was given.
Different everyday wording with the same meaning is fine."""
VERIFY_SCHEMA = {
    "type": "object",
    "properties": {"supported": {"type": "boolean"}},
    "required": ["supported"],
}


def plain(text: str) -> str:
    return " ".join(text.replace("•", " ").lower().split()).strip(" .\"'“”")


def is_quoted(words: str, text: str) -> bool:
    return len(plain(words)) > 2 and plain(words) in plain(text)


def true_quotes(quotes: list[dict], texts: dict[int, str]) -> dict[int, list[str]]:
    """Keep only quotes that really are in the passage they name."""
    found: dict[int, list[str]] = {}
    for quote in quotes:
        if is_quoted(quote["words"], texts.get(quote["passage"], "")):
            found.setdefault(quote["passage"], []).append(quote["words"].strip())
    return found


def is_supported(paper: str, statement: str) -> bool:
    """A second, separate reading: does the paper really say this?"""
    message = f"Paper:\n{paper}\n\n{statement}"
    return ollama.chat_json(VERIFY, message, VERIFY_SCHEMA, max_tokens=20)["supported"]
