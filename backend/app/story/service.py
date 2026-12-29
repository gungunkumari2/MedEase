"""A letter to her daughter, put together by code from checked facts."""

from sqlmodel import Session, select

from app.ask.facts import coming_visits, dose_text
from app.checkin.service import week_in_words
from app.core.models import Document
from app.medicines.rules import Status
from app.medicines.service import load_states, source
from app.results.service import latest_assessment, results_over_time

RESULT_NAMES = {
    "HbA1c": "average blood sugar test (HbA1c)",
    "Blood pressure": "blood pressure",
    "LDL cholesterol": "LDL cholesterol",
}


def quoted_line(document: Document, kind: str, text: str, quote: str) -> dict:
    origin = "added" if document.added_by_maya else "document"
    paper = {"document_id": document.id, "title": document.title, "date": document.date}
    return {"kind": kind, "text": text, "source": paper | {"quote": quote, "origin": origin}}


def supplied_paper(session: Session, filename: str) -> Document:
    return session.exec(
        select(Document).where(Document.filename == filename, ~Document.added_by_maya)
    ).one()


def letter(session: Session) -> list[dict]:
    """Things she may choose to tell her daughter, in her own voice. Each keeps its source.

    Every line says when it was true, so a letter never turns an old fact into a new one.
    """
    topics = []

    def add(key: str, name: str, text: str, sources: list[dict], note: str = "") -> None:
        # Something with a note starts unticked: she decides first.
        topics.append({"key": key, "name": name, "text": text, "sources": sources, "note": note})

    november, july, eyes = (
        supplied_paper(session, name)
        for name in (
            "10_visit_note_2026-11-10.pdf",
            "07_discharge_summary_2026-07-19.pdf",
            "08_eye_screening_2026-08-02.pdf",
        )
    )

    def said(paper: Document, quote: str) -> dict:
        return quoted_line(paper, "letter", "", quote)["source"]

    if words := latest_assessment(session):
        text = " ".join(words["text"].split())
        add(
            "doctor",
            "What my doctor wrote",
            f"On {words['date']:%-d %B %Y} my doctor wrote: “{text}”",
            [words | {"quote": words["text"]}],
        )
    names = {"HbA1c": "My blood sugar", "Blood pressure": "My blood pressure"}
    tests = results_over_time(session)
    for test in sorted(tests, key=lambda t: list(RESULT_NAMES).index(t["test"])):
        # The first and the latest: enough for a letter. Results has every one.
        first, last = test["readings"][0], test["readings"][-1]
        text = f"My {RESULT_NAMES[test['test']]} was {first['value']} {test['unit']} in "
        text += f"{first['date']:%B %Y}."
        if last is not first:
            text += f" In {last['date']:%B %Y} it was {last['value']} {test['unit']}."
        shown = [first] if last is first else [first, last]
        name = names.get(test["test"], "My cholesterol")
        add(test["test"], name, text, [r["source"] for r in shown])
    add(
        "habits",
        "My tea and my walks",
        "At my visit in November 2026 I was having tea without sugar, and walking about "
        "30 minutes most days.",
        [said(november, "Walks about 30 minutes most days and now takes tea without sugar.")],
    )
    add(
        "eyes",
        "My eye test",
        "My eye test in August 2026 found no signs of diabetic eye disease.",
        [said(eyes, "No signs of diabetic eye disease in either eye.")],
    )
    if visits := coming_visits(session):
        dates = " or ".join(f"{v.date:%-d %B %Y}" for v in visits)
        add(
            "visit",
            "My next visit",
            f"My papers give my next clinic visit as {dates}.",
            [source(session, v) for v in visits],
        )
    current = [s for s in load_states(session).values() if s.status is Status.CURRENT]
    if current:
        listed = "; ".join(f"{s.medicine.lower()} ({dose_text(s)})" for s in current)
        add(
            "medicines",
            "My medicines",
            f"The medicines in my papers now are: {listed}.",
            [source(session, s.sources[0]) for s in current],
            "Tick this only if you want her to know.",
        )
    add(
        "hospital",
        "My hospital stay in July",
        "In July 2026 I was in hospital with a chest infection. "
        "By November my doctor wrote that I had fully recovered.",
        [
            said(july, "Diagnosis Chest infection."),
            said(july, "Admitted 2026-07-17. Discharged 2026-07-19."),
            said(november, "Fully recovered from the chest infection in July."),
        ],
        "She may not know about this yet. Tick it only if you want to tell her.",
    )
    if words := week_in_words(session):
        add(
            "week",
            "How I have been this week",
            f"From my own notes, not from my papers: {words}",
            [],
            "This is what you told us in “How are you today?”. Tick it to share it.",
        )
    return topics
