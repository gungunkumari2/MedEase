from sqlmodel import Session, select

from app.core.config import today
from app.core.models import Category, Document, HistoryEntry, MedicineEvent
from app.medicines.rules import (
    MedicineState,
    Status,
    Verdict,
    check_strip,
    current_medicines,
)

MESSAGES = {
    Verdict.MATCHES: "This matches your current record.",
    Verdict.DIFFERENT_STRENGTH: (
        "Your records name this medicine, but at a different dose. "
        "Ask your pharmacist or doctor before using this strip."
    ),
    Verdict.STOPPED: "Your records say this medicine was stopped.",
    Verdict.FINISHED: "Your records say this was a short course, and it has ended.",
    Verdict.NEEDS_STRENGTH: "Your records name this medicine. Add the strength (mg) to compare it.",
    Verdict.NO_DOSE: (
        "Your records name this medicine, but give no dose, so I can't compare the strength. "
        "Ask your pharmacist or doctor before using this strip."
    ),
    Verdict.SIMILAR_NAME: "I can't find this exact name. Did you mean {medicine}?",
    Verdict.NOT_FOUND: (
        "I can't find this in your records. It may be a brand name, so look for a "
        "smaller name on the strip. If you are unsure, show it to your pharmacist."
    ),
}

# Read by hand: things given to her that her papers do not name, or that are not a daily medicine.
ALSO_GIVEN = {
    "07_discharge_summary_2026-07-19.pdf": (
        "An antibiotic through a drip, in hospital. The paper does not name it.",
        "She was given an antibiotic through a drip, chosen with her penicillin allergy in mind, "
        "and fluids.",
    ),
    "08_eye_screening_2026-08-02.pdf": (
        "Eye drops for the eye test. The paper does not name them.",
        "Vision test, eye pressure check, and photographs of the back of both eyes after eye "
        "drops.",
    ),
    "09_vaccination_record_2026-09-15.pdf": (
        "A flu vaccine. It was one injection, not a medicine to take each day.",
        "Influenza (seasonal) 2026-09-15 September 2027",
    ),
}


def load_states(session: Session) -> dict[str, MedicineState]:
    return current_medicines(list(session.exec(select(MedicineEvent))), today())


def source(session: Session, fact) -> dict:
    document = session.get(Document, fact.document_id)
    return {
        "document_id": document.id,
        "title": document.title,
        "date": document.date,
        "quote": fact.quote,
        "origin": document.origin,
    }


def describe(session: Session, state: MedicineState) -> dict:
    return {
        "medicine": state.medicine,
        "status": state.status,
        "dose_mg": state.dose_mg,
        "how_often": state.how_often,
        "timing": state.timing,
        "since": state.since,
        "sources": [source(session, e) for e in state.sources],
        "conflicts": [{"dose_mg": e.dose_mg, **source(session, e)} for e in state.conflicts],
    }


def list_medicines(session: Session) -> list[dict]:
    order = [Status.CURRENT, Status.STOPPED, Status.FINISHED]
    states = sorted(load_states(session).values(), key=lambda s: order.index(s.status))
    return [describe(session, s) for s in states]


def list_strips(session: Session) -> list[dict]:
    states = load_states(session)
    strips = session.exec(
        select(HistoryEntry)
        .where(HistoryEntry.category == Category.MEDICINE)
        .order_by(HistoryEntry.id)
    )
    result = []
    for strip in strips:
        verdict, state = check_strip(strip.title, strip.strength_mg, states)
        result.append(
            {
                "id": strip.id,
                "name": strip.title,
                "strength_mg": strip.strength_mg,
                "verdict": verdict,
                "message": MESSAGES[verdict].format(medicine=state.medicine if state else ""),
                "record": describe(session, state) if state else None,
            }
        )
    return result


def by_paper(session: Session) -> list[dict]:
    """Every paper, newest first, with each medicine it lists. A paper with none is shown too."""
    papers = session.exec(select(Document).order_by(Document.date.desc(), Document.id.desc()))
    result = []
    for paper in papers.all():
        events = session.exec(
            select(MedicineEvent)
            .where(MedicineEvent.document_id == paper.id, MedicineEvent.confirmed)
            .order_by(MedicineEvent.id)
        ).all()
        also = None if paper.added_by_maya else ALSO_GIVEN.get(paper.filename)
        result.append(
            {
                "document_id": paper.id,
                "title": paper.title,
                "date": paper.date,
                "origin": paper.origin,
                "medicines": [
                    e.model_dump(include={"medicine", "action", "dose_mg", "how_often", "timing"})
                    for e in events
                ],
                "also": also[0] if also else "",
                "quotes": list(dict.fromkeys([e.quote for e in events] + list(also or ())[1:])),
            }
        )
    return result
