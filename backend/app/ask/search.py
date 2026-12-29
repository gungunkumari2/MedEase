"""Finds the passages most related to a question."""

import re

import numpy as np
from sqlalchemy import text
from sqlalchemy.orm.exc import StaleDataError
from sqlmodel import Session, select

from app.ask import ollama
from app.core.config import EMBED_MODEL
from app.core.errors import PortalError
from app.core.models import Document, HistoryEntry, Section

STOP_WORDS = set(
    "a an and are at be can did do does for from had has have how i in is it me my of "
    "on or should so that the this to was were what when which who why will with you".split()
)


def _embedding_text(session: Session, section: Section) -> str:
    if section.document_id:
        document = session.get(Document, section.document_id)
        where = f"{document.title}, {document.date}"
    else:
        where = "Maya's own notes"
    return f"{where}. {section.heading}: {section.text}"


def embed_missing(session: Session) -> None:
    """Embed new passages, and all of them again if the embedding model has changed."""
    waiting = session.exec(select(Section).where(Section.embedded_by != EMBED_MODEL)).all()
    if not waiting:
        return
    vectors = ollama.embed([_embedding_text(session, s) for s in waiting])
    for section, vector in zip(waiting, vectors, strict=True):
        section.embedding = np.array(vector, dtype=np.float32).tobytes()
        section.embedded_by = EMBED_MODEL
        session.add(section)
    try:
        session.commit()
    except StaleDataError as error:  # a paper was removed meanwhile, so use keywords this time
        raise PortalError("PAPERS_CHANGED", "Your papers just changed. Try again.", 409) from error


def by_meaning(session: Session, question: str) -> list[int]:
    embed_missing(session)
    rows = session.exec(select(Section.id, Section.embedding)).all()
    if not rows:
        return []
    matrix = np.stack([np.frombuffer(e, dtype=np.float32) for _, e in rows])
    query = np.array(ollama.embed([question], is_query=True)[0], dtype=np.float32)
    scores = matrix @ query / (np.linalg.norm(matrix, axis=1) * np.linalg.norm(query))
    return [rows[i][0] for i in np.argsort(-scores)]


def by_words(session: Session, question: str) -> list[int]:
    words = [w for w in re.findall(r"\w+", question.lower()) if w not in STOP_WORDS]
    if not words:
        return []
    match = " OR ".join(f'"{w}"' for w in words)
    query = text("SELECT rowid FROM section_fts WHERE section_fts MATCH :q ORDER BY rank LIMIT 20")
    return [row[0] for row in session.execute(query, {"q": match})]


def search(session: Session, question: str, limit: int = 5) -> list[Section]:
    """Search by meaning. Mixing in keywords scored worse, see docs/AI.md."""
    try:
        ranking = by_meaning(session, question)
    except PortalError:  # AI is off: keyword search still works
        session.rollback()
        ranking = by_words(session, question)
    return [session.get(Section, i) for i in ranking[:limit]]


def index_history(session: Session, entry: HistoryEntry) -> None:
    remove_history(session, entry.id)
    strength = f" {entry.strength_mg:g} mg" if entry.strength_mg else ""
    words = f"{entry.title}{strength}. {entry.details}".strip()
    session.add(Section(history_id=entry.id, heading=entry.category.value, text=words))


def remove_history(session: Session, entry_id: int) -> None:
    for old in session.exec(select(Section).where(Section.history_id == entry_id)):
        session.delete(old)
    session.flush()
