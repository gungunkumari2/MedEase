"""Her health card: who she is, in the words of her papers, with what she added beside it."""

from sqlmodel import Session

from app.ask.facts import coming_visits
from app.core.config import PATIENT_NAME
from app.core.models import Category
from app.history.service import list_entries, recorded_allergies
from app.medicines.service import source
from app.story.service import quoted_line, supplied_paper

FEBRUARY = "01_visit_note_2026-02-10.pdf"
EYES = "08_eye_screening_2026-08-02.pdf"
VACCINES = "09_vaccination_record_2026-09-15.pdf"
FLU = "Influenza (seasonal) 2026-09-15 September 2027"
PNEUMONIA = "Pneumonia vaccine was mentioned but not given."

# Written by hand from the supplied papers. A test compares every quote with its PDF.
CONDITIONS = [
    ("Type 2 diabetes, since February 2026", FEBRUARY, "Type 2 diabetes, newly diagnosed."),
    (
        "High blood pressure, since February 2026",
        FEBRUARY,
        "High blood pressure. Raised on two readings today and at a pharmacy check last month.",
    ),
]
VACCINATIONS = [
    ("Flu vaccine: given on 15 September 2026", VACCINES, FLU),
    ("Pneumonia vaccine: not given yet, to discuss with your doctor", VACCINES, PNEUMONIA),
]
# Dates written without a day keep only the month. Nothing is added.
LATER = [
    ("August 2027", "Next eye screening", EYES, "Repeat in 12 months."),
    ("September 2027", "Next flu vaccine", VACCINES, FLU),
]


def card(session: Session) -> dict:
    def from_papers(rows) -> list[dict]:
        return [
            quoted_line(supplied_paper(session, file), "fact", text, quote)
            for text, file, quote in rows
        ]

    entries = list_entries(session)

    def told(category: Category) -> list[dict]:
        return [
            {"text": ": ".join(p for p in (e.title, e.details) if p), "source": None}
            for e in entries
            if e.category is category
        ]

    allergies = [{"text": a["quote"].rstrip("."), "source": a} for a in recorded_allergies(session)]
    dates = [
        {"when": f"{v.date:%-d %B %Y}", "text": "Clinic visit", "source": source(session, v)}
        for v in coming_visits(session)
    ]
    dates += [
        {"when": when} | quoted_line(supplied_paper(session, file), "date", text, quote)
        for when, text, file, quote in LATER
    ]
    return {
        "name": PATIENT_NAME,
        "groups": [
            {"name": "Allergies", "items": allergies + told(Category.ALLERGY)},
            {"name": "Health conditions", "items": from_papers(CONDITIONS)},
            {"name": "Past illnesses you told us", "items": told(Category.ILLNESS)},
            {"name": "Vaccines", "items": from_papers(VACCINATIONS)},
        ],
        "dates": dates,
    }
