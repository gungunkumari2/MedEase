import re

from sqlmodel import Session, or_, select

from app.core.models import Appointment, Document, MedicineEvent, Section, TestResult
from app.medicines.service import source


def results_over_time(session: Session) -> list[dict]:
    tests: dict[str, dict] = {}
    for r in session.exec(select(TestResult).where(TestResult.confirmed).order_by(TestResult.date)):
        test = tests.setdefault(r.test, {"test": r.test, "unit": r.unit, "readings": []})
        test["readings"].append({"date": r.date, "value": r.value, "source": source(session, r)})
    return list(tests.values())


def is_trusted():
    """An uploaded paper counts only once she has accepted a fact from it."""
    accepted = [
        Document.id.in_(select(fact.document_id).where(fact.confirmed))
        for fact in (MedicineEvent, TestResult, Appointment)
    ]
    return or_(~Document.added_by_maya, *accepted)


def latest_assessment(session: Session, about: re.Pattern | None = None) -> dict | None:
    """What her results mean comes from the doctor's own words, never from the app.

    `about` picks the newest one that mentions a test, so a sugar question gets no other news.
    """
    notes = session.exec(
        select(Section, Document)
        .join(Document)
        .where(Section.heading == "Assessment", is_trusted())
        .order_by(Document.date.desc())
    )
    latest = next((n for n in notes if about is None or about.search(n[0].text)), None)
    if latest is None:
        return None
    section, document = latest
    return {
        "text": section.text,
        "date": document.date,
        "document_id": document.id,
        "title": document.title,
        "origin": "added" if document.added_by_maya else "document",
    }
