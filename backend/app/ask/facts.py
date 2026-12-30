"""Answers written by code, for questions where a wrong word could do harm.

Small models misread doses and results even when the right numbers are in front of them
(see docs/AI.md), so her current medicines and test results are never put into AI wording.
"""

import re
from datetime import date
from difflib import get_close_matches

from sqlalchemy import func
from sqlmodel import Session, select

from app.core.config import today
from app.core.models import Action, Appointment, Category, Document, MedicineEvent, Section
from app.history.service import list_entries, recorded_allergies
from app.medicines.rules import MedicineState, Status
from app.medicines.service import source
from app.results.service import is_trusted, latest_assessment, results_over_time

ABOUT_DOSE = re.compile(
    r"\b(?:doses?|dosage|how (?:much|many|often)|when (?:do|should|must) i|what time|still|"
    r"supposed|now|current(?:ly)?|right|correct|wrong|\d+ ?mg|am i (?:on|taking))\b",
    re.I,
)
ALL_MEDICINES = re.compile(
    r"\b(?:which|what|list|show|all)\b.*\b(?:medicines?|tablets?|pills?)\b"
    r"(?=.*\b(?:am i|i'm|do i|should i|now|current|my)\b|$)(?!.*\b(?:old|change|stop))",
    re.I,
)
TESTS = {
    "HbA1c": re.compile(r"\b(?:hba1c|a1c|sugar|glucose|diabetes)\b", re.I),
    "LDL cholesterol": re.compile(r"\b(?:cholesterol|ldl)\b", re.I),
    "Blood pressure": re.compile(r"\b(?:pressure|bp)\b", re.I),
}
ABOUT_MY_RESULT = re.compile(
    r"\b(?:better|worse|improv\w*|okay|ok|good|bad|fine|normal|high|low|down|up|chang\w*|go|went|"
    r"going|doing|results?|levels?|numbers?|latest|last|control\w*|what (?:is|was) my)\b",
    re.I,
)
# General questions, and targets (which no paper gives), are not about a result of hers.
NOT_MY_RESULT = re.compile(
    r"\b(?:mean|means|target|goal|aim|eat|food|drink|when|why|what should|signs?|"
    r"low blood sugar)\b",
    re.I,
)


NEXT_VISIT = re.compile(
    r"\bnext (?:appointment|visit)\b|\bwhen\b.*\b(?:appointment|see (?:my|the) doctor)\b", re.I
)


# What is said, and the exact lines it rests on.
Settled = tuple[str, list[dict]]

ALLERGIES = re.compile(
    r"\b(?:what|which|my|am i|do i|any|list)\b.*\ballerg(?!.*\b(?:why|when|mean|cause))", re.I
)


def _day(value: date) -> str:
    return f"{value:%-d %B %Y}"


def named_medicines(question: str, states: dict[str, MedicineState]) -> list[MedicineState]:
    found = {
        match
        for word in re.findall(r"[a-z]{5,}", question.lower())
        for match in get_close_matches(word, states, n=1, cutoff=0.85)
    }
    return [state for key, state in states.items() if key in found]


def dose_text(state: MedicineState) -> str:
    dose = f"{state.dose_mg:g} mg" if state.dose_mg else ""
    return ", ".join(p for p in (dose, state.how_often, state.timing) if p) or "no dose is written"


def change_text(event: MedicineEvent) -> str | None:
    name, dose = event.medicine.capitalize(), dose_text(event)
    match event.action:
        case Action.STARTED:
            return f"{name} was started: {dose}."
        case Action.CHANGED:
            return f"{name} was changed to {dose}."
        case Action.STOPPED:
            return f"{name} was stopped."
        case Action.COURSE:
            days = f", for {event.days} days" if event.days else ""
            return f"{name} was given as a short course: {dose}{days}."
        case Action.CONTINUED if event.dose_mg:
            return f"{name} was continued: {dose}."
    return None  # a dose she reported is not a change, and is shown as a disagreement instead


def medicine_line(session: Session, state: MedicineState) -> str:
    since = _day(state.since)
    if state.status is Status.STOPPED:
        return f"Your records say {state.medicine.lower()} was stopped on {since}."
    if state.status is Status.FINISHED:
        return (
            f"Your records say {state.medicine.lower()} was a short course from {since}, "
            "and it has ended."
        )
    line = f"Your records say {state.medicine.lower()}: {dose_text(state)}."
    line += f" This was set on {since}."
    for wrong in state.conflicts:
        paper = session.get(Document, wrong.document_id)
        line += (
            f" The {paper.title.lower()} of {_day(paper.date)} says {wrong.dose_mg:g} mg, but that "
            "was what the hospital was told, and it was not checked against your records. "
            f"If you have been taking {wrong.dose_mg:g} mg, tell your doctor."
        )
    return line


def medicine_answer(
    session: Session, question: str, states: dict[str, MedicineState]
) -> Settled | None:
    chosen = named_medicines(question, states)
    if not chosen and ALL_MEDICINES.search(question):
        chosen = [s for s in states.values() if s.status is Status.CURRENT]
    elif not ABOUT_DOSE.search(question):
        return None
    if not chosen:
        return None
    lines = [medicine_line(session, s) for s in chosen]
    return "\n".join(lines), [
        source(session, event) for s in chosen for event in (s.sources[0], *s.conflicts)
    ]


# "Why was it started?", "What is it for?". Not "Why does it upset my stomach?".
WHY = re.compile(r"\bwhy\b|\breason\b|\bwhat for\b", re.I)
WHAT_FOR = re.compile(
    r"\bwhat (?:is|was|are|were)\b.*\bfor\b|\bwhat for\b|"
    r"\bwhy (?:am|was|do|did) i (?:on|tak|need|us|given|get)\w*",
    re.I,
)
STARTS = (Action.STARTED, Action.COURSE)
CHANGES = [
    (re.compile(r"\bst(?:op|opped|opping)\b", re.I), (Action.STOPPED,)),
    (re.compile(r"\b(?:chang|rais|increas|reduc)\w*", re.I), (Action.CHANGED,)),
    (re.compile(r"\b(?:start|begin|began|given|give|prescribe)\w*", re.I), STARTS),
]
REASON_HEADINGS = ("Reason", "Diagnosis", "Assessment")


def reason_answer(
    session: Session, question: str, states: dict[str, MedicineState]
) -> Settled | None:
    """What the paper that started, changed or stopped a medicine says about why.

    The paper's words are shown as they are. Code cannot tell which of them is the reason, so it
    says "the same paper says", and never "because".
    """
    chosen = named_medicines(question, states)
    actions = next((a for words, a in CHANGES if words.search(question)), None)
    if not (WHY.search(question) and actions):
        actions = STARTS if WHAT_FOR.search(question) else None
    if len(chosen) != 1 or not actions:
        return None
    event = session.exec(
        select(MedicineEvent)
        .where(
            func.lower(MedicineEvent.medicine) == chosen[0].medicine.lower(),
            MedicineEvent.action.in_(actions),
            MedicineEvent.confirmed,
        )
        .order_by(MedicineEvent.date.desc())
    ).first()
    section = (
        event
        and session.exec(
            select(Section)
            .join(Document)
            .where(
                Section.document_id == event.document_id,
                Section.heading.in_(REASON_HEADINGS),
                is_trusted(),
            )
            .order_by(Section.id)
        ).first()
    )
    if not section:
        return None
    words = " ".join(section.text.split())
    # A sentence that names the medicine is the closest thing to its reason.
    naming = [s for s in re.split(r"(?<=[a-z]\.) ", words) if event.medicine.lower() in s.lower()]
    words = " ".join(naming) or words
    text = f"On {_day(event.date)}: {change_text(event)} The same paper says: “{words}”"
    sources = [source(session, event) | {"quote": words}, source(session, event)]
    if event.id not in [e.id for e in chosen[0].sources]:  # an old dose must not look like today's
        text += f"\n{medicine_line(session, chosen[0])}"
        sources += [source(session, e) for e in chosen[0].sources]
    return text, sources


WHY_IN_HOSPITAL = re.compile(
    r"\b(?:why (?:was|did) i|reason i was)\s+"
    r"(?:in|admitted|taken to|sent to|kept in|go (?:in)?to|have to (?:go|stay)|end up in|stay in)\b"
    r"(?=.*\b(?:hospital|admitted)\b)",
    re.I,
)


def hospital_answer(session: Session, question: str) -> Settled | None:
    """The diagnosis on her latest discharge paper. The AI gave her symptoms and left it out."""
    if not WHY_IN_HOSPITAL.search(question):
        return None
    found = session.exec(
        select(Section, Document)
        .join(Document)
        .where(
            Section.heading == "Diagnosis",
            func.lower(Document.title).contains("discharge"),
            is_trusted(),
        )
        .order_by(Document.date.desc(), Section.id)
    ).first()
    if not found:
        return None
    section, paper = found
    words = " ".join(section.text.split())
    text = f"Your hospital paper of {_day(paper.date)} gives this diagnosis: “{words}”"
    section_source = {
        "document_id": paper.id,
        "title": paper.title,
        "date": paper.date,
        "quote": words,
        "origin": "added" if paper.added_by_maya else "document",
    }
    return text, [section_source]


def results_answer(session: Session, question: str) -> Settled | None:
    if NOT_MY_RESULT.search(question) or not ABOUT_MY_RESULT.search(question):
        return None
    lines, sources = [], []
    doctor = None
    for test in results_over_time(session):
        if TESTS[test["test"]].search(question):
            sources += [r["source"] for r in test["readings"]]
            doctor = doctor or latest_assessment(session, about=TESTS[test["test"]])
            values = ", then ".join(f"{r['value']} on {_day(r['date'])}" for r in test["readings"])
            lines.append(f"{test['test']} ({test['unit']}): {values}.")
    if not lines:
        return None
    if doctor:
        words = " ".join(doctor["text"].split())
        lines.append(f"On {_day(doctor['date'])} your doctor wrote: “{words}”")
        sources.append(doctor | {"quote": doctor["text"]})
    return "\n".join(lines), sources


def coming_visits(session: Session) -> list[Appointment]:
    """One per date, soonest first. Code can't tell a moved visit from an extra one."""
    visits = session.exec(
        select(Appointment)
        .where(Appointment.confirmed, Appointment.date >= today())
        .order_by(Appointment.date, Appointment.id)
    )
    by_date: dict[date, Appointment] = {}
    for visit in visits:
        by_date.setdefault(visit.date, visit)
    return list(by_date.values())


def visit_answer(session: Session, question: str) -> Settled | None:
    visits = coming_visits(session) if NEXT_VISIT.search(question) else []
    if not visits:
        return None
    first, *later = visits
    lines = [f"Your next visit is on {_day(first.date)}. Your paper says: “{first.quote}”"]
    lines += [f"Your papers also give {_day(v.date)}: “{v.quote}”" for v in later]
    if later:
        lines.append("If you are not sure which date is right, ask your clinic.")
    return "\n".join(lines), [source(session, v) for v in visits]


def allergy_answer(session: Session, question: str) -> Settled | None:
    if not ALLERGIES.search(question) or re.search(r"\b(?:why|when)\b", question, re.I):
        return None
    recorded = recorded_allergies(session)
    lines = [f"Your papers list this allergy: {a['quote'].rstrip('.')}." for a in recorded]
    lines += [
        f"You told us about this allergy: {e.title}."
        for e in list_entries(session)
        if e.category is Category.ALLERGY
    ]
    if not lines:
        return None
    lines.append("I can't tell you about anything else, so ask your doctor.")
    return "\n".join(lines), recorded
