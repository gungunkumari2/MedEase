import re

from app.core.config import DOCUMENTS_DIR
from app.documents.pdf import flat, parse_pdf


def sources(value):
    """Every quoted source anywhere in a reply."""
    if isinstance(value, dict):
        if "quote" in value and "document_id" in value:
            yield value
        for inner in value.values():
            yield from sources(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from sources(inner)


def test_every_sentence_has_words_that_are_really_in_its_paper(client):
    names = {d["id"]: d["filename"] for d in client.get("/api/v1/documents").json()}
    pages = {f: flat(parse_pdf((DOCUMENTS_DIR / f).read_bytes()).text) for f in names.values()}
    letter = client.get("/api/v1/story/letter").json()
    found = [*sources(letter)]
    assert len(found) > 10
    for s in found:
        assert flat(s["quote"]) in pages[names[s["document_id"]]], s["quote"]
    assert all(topic["sources"] for topic in letter)


def test_the_letter_uses_prescribed_doses_and_starts_private_things_unticked(client):
    letter = {t["key"]: t for t in client.get("/api/v1/story/letter").json()}
    assert "metformin (1000 mg, twice daily, with meals)" in letter["medicines"]["text"]
    assert "500 mg" not in letter["medicines"]["text"]
    assert "amlodipine" not in letter["medicines"]["text"]
    assert {k for k, t in letter.items() if t["note"]} == {"medicines", "hospital"}
    sugar = letter["HbA1c"]["text"]
    assert sugar.endswith("was 8.1 % in February 2026. In November 2026 it was 6.8 %.")
    assert "still above target" in letter["doctor"]["text"]  # not only the good news
    # Written in her voice, whoever reads it.
    assert not re.search(r"\byour?\b", " ".join(t["text"] for t in letter.values()), re.I)
