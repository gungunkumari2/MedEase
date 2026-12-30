"""A short daily check-in. Code counts what she told us and shows what her papers say about it.

It never says what a symptom or a reading means. That is for her doctor.
"""

import re
from datetime import date, timedelta

from sqlmodel import Session, select

from app.ask.urgent import URGENT
from app.core.config import today
from app.core.errors import PortalError
from app.core.models import CheckIn, Document, Feeling
from app.results.service import latest_assessment, results_over_time

DAYS = 7
URGENT_MESSAGE = "If this is happening now, get medical help straight away."
VISIT, LEAFLET = "05_visit_note_2026-05-12.pdf", "04_diabetes_leaflet_2026-04-07.pdf"
NOVEMBER = "10_visit_note_2026-11-10.pdf"

# Only symptoms her own papers talk about: key, her words, paper, its exact words, urgent or not.
SYMPTOMS = [
    (
        "dizzy",
        "Dizzy when I stand up",
        VISIT,
        "Stand up slowly at first, as losartan can cause dizziness.",
        False,
    ),
    (
        "ankles",
        "Swollen ankles",
        VISIT,
        "Swelling should ease over the next few weeks. Contact the clinic if it does not, or if "
        "one leg becomes painful or more swollen.",
        False,
    ),
    (
        "muscles",
        "Muscle pain or weakness",
        NOVEMBER,
        "Report any muscle pain or weakness that has no clear cause.",
        False,
    ),
    (
        "foot",
        "A cut, blister or sore on my foot",
        LEAFLET,
        "Tell the clinic about any wound that is not healing.",
        False,
    ),
    (
        "vomiting",
        "Vomiting, or I cannot eat",
        LEAFLET,
        "Keep drinking water, and contact the clinic early if you are vomiting or cannot eat.",
        False,
    ),
    (
        "shaking",
        "Shaking and sweating",
        LEAFLET,
        "Shaking, sweating and confusion can be signs of low blood sugar. Take something sugary "
        "and get medical help if you do not feel better.",
        True,
    ),
    (
        "chest",
        "Chest pain, trouble breathing, confusion or fever",
        "07_discharge_summary_2026-07-19.pdf",
        "You have trouble breathing, chest pain, confusion, or a fever that returns.",
        True,
    ),
    (
        "sight",
        "Sudden loss of sight, new floaters or flashes",
        "08_eye_screening_2026-08-02.pdf",
        "Seek help sooner for sudden loss of vision, new floaters or flashes of light.",
        True,
    ),
]
NONE = "none"  # she looked at the list and had none of them. An empty list means not told
NAMES = {key: name for key, name, *_ in SYMPTOMS}
FEELING_WORDS = {Feeling.GOOD: "good", Feeling.OKAY: "so-so", Feeling.UNWELL: "not well"}


def _source(session: Session, filename: str, quote: str) -> dict:
    paper = session.exec(
        select(Document).where(Document.filename == filename, ~Document.added_by_maya)
    ).one()
    return {
        "document_id": paper.id,
        "title": paper.title,
        "date": paper.date,
        "quote": quote,
        "origin": "document",
    }


def last_week(session: Session) -> list[CheckIn]:
    first = today() - timedelta(days=DAYS - 1)
    return list(
        session.exec(
            select(CheckIn)
            .where(CheckIn.day >= first, CheckIn.day <= today())
            .order_by(CheckIn.day)
        )
    )


def overview(session: Session) -> dict:
    week = last_week(session)
    return {
        "today": today(),
        "days": [today() - timedelta(days=n) for n in range(DAYS)],
        "check_ins": session.exec(select(CheckIn).order_by(CheckIn.day.desc()).limit(60)).all(),
        "symptoms": [
            {"key": key, "name": name, "urgent": urgent, "source": _source(session, file, quote)}
            for key, name, file, quote, urgent in SYMPTOMS
        ],
        "notices": _notices(session, week),
        "last_bp": _last_bp(session),
    }


def _last_bp(session: Session) -> dict | None:
    """Her newest reading on paper, and what the doctor wrote about it that day.

    It is a guide beside the empty boxes. No paper gives a "normal" number, so none is shown.
    """
    pressure = next((t for t in results_over_time(session) if t["test"] == "Blood pressure"), None)
    if pressure is None:
        return None
    reading = pressure["readings"][-1]
    high, low = reading["value"].split("/")
    about = re.compile(r"[^.]*\bblood pressure\b[^.]*\.", re.I)
    note = latest_assessment(session, about)
    same_paper = note and note["document_id"] == reading["source"]["document_id"]
    return {
        "high": int(high),
        "low": int(low),
        "doctor_wrote": about.search(note["text"])[0].strip() if same_paper else "",
        "source": reading["source"],
    }


def _count(n: int) -> str:
    return "1 day" if n == 1 else f"{n} days"


def _notices(session: Session, week: list[CheckIn]) -> list[dict]:
    """What stands out in the last 7 days, each with the days it comes from.

    Counts only, never a cause or a verdict.
    """
    found = []

    def notice(
        days: list[CheckIn], text: str, source: dict | None = None, question="", urgent=False
    ) -> None:
        found.append(
            {
                "days": [c.day for c in days],
                "text": text,
                "source": source,
                "question": question,
                "urgent": urgent,
            }
        )

    for c in week:
        if URGENT.search(c.note):
            notice([c], f"On {c.day:%-d %B} you wrote: “{c.note}” {URGENT_MESSAGE}", urgent=True)
    for key, name, file, quote, urgent in SYMPTOMS:
        ticked = [c for c in week if key in c.symptoms]
        if times := len(ticked):
            notice(
                ticked,
                f"{name}: you ticked this on {_count(times)} in the last 7."
                + (f" {URGENT_MESSAGE}" if urgent else ""),
                _source(session, file, quote),
                f"I ticked “{name}” on {_count(times)} in one week. What should I know about it?",
                urgent,
            )
    unwell = [c for c in week if c.feeling is Feeling.UNWELL]
    if len(unwell) >= 2:
        notice(
            unwell,
            f"You did not feel well on {_count(len(unwell))} in the last 7.",
            question=f"I did not feel well on {_count(len(unwell))} in one week. "
            "Should we look at it?",
        )
    habits = "Walks about 30 minutes most days and now takes tea without sugar."
    if sweet := [c for c in week if c.sweet_tea]:
        notice(
            sweet,
            f"You had sweet tea on {_count(len(sweet))} in the last 7. "
            "In November you were having tea without sugar.",
            _source(session, NOVEMBER, habits),
        )
    walks = [c for c in week if c.walk_minutes is not None]
    if len(walks) >= 3:
        notice(
            walks,
            f"You told us about walking on {_count(len(walks))}: "
            f"about {round(sum(c.walk_minutes for c in walks) / len(walks))} minutes a day. "
            "In November you were walking about 30 minutes, most days.",
            _source(session, NOVEMBER, habits),
        )
    if measured := [c for c in week if c.bp_high]:
        readings = [f"{c.bp_high}/{c.bp_low} mmHg on {c.day:%-d %B}" for c in measured]
        notice(
            measured,
            f"Blood pressure you measured: {', then '.join(readings)}. "
            "I can’t tell you what these mean. They are on the page for your doctor.",
            _source(session, NOVEMBER, "Blood pressure 126/78 mmHg 138/86 mmHg"),
        )
    return found


def week_in_words(session: Session, to_her: bool = False) -> str:
    """The week in one or two sentences, for her letter ("I") or for the chat ("you")."""
    week = last_week(session)
    if not week:
        return ""
    who = "You" if to_her else "I"
    counts = [
        f"{word} on {_count(n)}"
        for feeling, word in FEELING_WORDS.items()
        if (n := sum(c.feeling is feeling for c in week))
    ]
    words = f"In the last 7 days {who if who == 'I' else 'you'} felt {', '.join(counts)}."
    ticked = [f"“{NAMES[key]}”" for key in NAMES if any(key in c.symptoms for c in week)]
    if ticked:
        words += f" {who} also ticked: {', '.join(ticked)}."
    return words


def save(session: Session, day: date, values: dict) -> dict:
    if not today() - timedelta(days=DAYS - 1) <= day <= today():
        raise PortalError("DAY_CLOSED", "You can write about today and the 6 days before it.", 422)
    if (values["bp_high"] is None) != (values["bp_low"] is None):
        raise PortalError("INVALID", "Blood pressure has two numbers. Please write both.", 422)
    if values["bp_high"] is not None and values["bp_high"] <= values["bp_low"]:
        message = "The upper number (systolic) should be the bigger one. Please check them."
        raise PortalError("INVALID", message, 422)
    if values["symptoms"] != [NONE] and set(values["symptoms"]) - set(NAMES):
        raise PortalError("INVALID", "Please check what you ticked and try again.", 422)
    entry = session.get(CheckIn, day) or CheckIn(day=day, feeling=values["feeling"])
    entry.sqlmodel_update(values)
    session.add(entry)
    session.commit()
    return overview(session)


def delete(session: Session, day: date) -> dict:
    if entry := session.get(CheckIn, day):
        session.delete(entry)
        session.commit()
    return overview(session)
