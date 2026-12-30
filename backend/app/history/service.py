import re
from datetime import UTC, datetime

from sqlmodel import Session, select

from app.ask.search import index_history, remove_history
from app.core.errors import PortalError
from app.core.models import Category, Document, HistoryEntry, Section
from app.results.service import is_trusted

# "No known drug allergies" is not an allergy. "No food allergies. Penicillin" is still shown.
NO_ALLERGY = re.compile(
    r"(?:none|nil|nkd?a|no)(?:\s+(?:none|known|recorded|reported|drug|food|medicines?|medications?|"
    r"allerg(?:y|ies)|or|and|to))*",
    re.I,
)


def list_entries(session: Session) -> list[HistoryEntry]:
    return list(session.exec(select(HistoryEntry).order_by(HistoryEntry.id)))


def save(session: Session, values: dict, entry_id: int | None = None) -> HistoryEntry:
    entry = _get(session, entry_id) if entry_id else HistoryEntry(**values, updated_at=_now())
    entry.sqlmodel_update(values)
    entry.updated_at = _now()
    session.add(entry)
    session.flush()
    index_history(session, entry)
    session.commit()
    session.refresh(entry)
    return entry


def delete(session: Session, entry_id: int) -> None:
    entry = _get(session, entry_id)
    remove_history(session, entry_id)
    session.delete(entry)
    session.commit()


def recorded_allergies(session: Session) -> list[dict]:
    """Allergies in her papers, newest first. "Penicillin" adds nothing to "Penicillin (rash)"."""
    rows = session.exec(
        select(Section, Document)
        .join(Document)
        .where(Section.heading == "Allergies", is_trusted())
        .order_by(Document.date.desc())
    ).all()
    texts = {section.text.strip().rstrip(".").lower() for section, _ in rows}
    found: dict[str, dict] = {}
    for section, paper in rows:
        words = section.text.strip().rstrip(".").lower()
        if NO_ALLERGY.fullmatch(words):
            continue
        if words not in found and not any(words in other for other in texts - {words}):
            found[words] = {
                "document_id": paper.id,
                "title": paper.title,
                "date": paper.date,
                "quote": section.text.strip(),
                "origin": paper.origin,
            }
    return list(found.values())


def differences(session: Session) -> list[dict]:
    """Where the allergy she entered and the allergy in her papers do not match."""
    papers = session.exec(
        select(Section).join(Document).where(Section.heading == "Allergies", is_trusted())
    ).all()
    recorded = " ".join(p.text.lower() for p in papers)
    entered = [e for e in list_entries(session) if e.category is Category.ALLERGY]
    found = [
        {
            "entry_id": e.id,
            "message": f"You told us about an allergy to {e.title}. "
            "I can't find it in your papers, so tell your doctor.",
        }
        for e in entered
        if _allergen(e.title) not in recorded
    ]
    if "penicillin" in recorded and not any("penicillin" in e.title.lower() for e in entered):
        found.append(
            {
                "entry_id": None,
                "message": "Your papers list a penicillin allergy (skin rash). "
                "It is not in your own history yet.",
            }
        )
    return found


def _allergen(title: str) -> str:
    """'Allergic to penicillin' -> 'penicillin'"""
    return " ".join(re.sub(r"\b(?:allerg\w*|to)\b", " ", title.lower()).split())


def _get(session: Session, entry_id: int) -> HistoryEntry:
    entry = session.get(HistoryEntry, entry_id)
    if entry is None:
        raise PortalError("NOT_FOUND", "This entry no longer exists.", 404)
    return entry


def _now() -> datetime:
    return datetime.now(UTC)
