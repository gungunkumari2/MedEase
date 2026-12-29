from datetime import date

import pytest
from sqlmodel import select

from app.core.models import Action, MedicineEvent, Section
from app.medicines.rules import Status, Verdict, check_strip, current_medicines

TODAY = date(2026, 12, 28)


def event(medicine, action, when, dose=None, **extra):
    fields = {"document_id": 1, "quote": "q", "confirmed": True} | extra
    return MedicineEvent(
        medicine=medicine,
        action=action,
        date=date.fromisoformat(when),
        dose_mg=dose,
        **fields,
    )


def test_patient_reported_dose_never_overrides_the_prescriber():
    states = current_medicines(
        [
            event("Metformin", Action.CHANGED, "2026-05-12", 1000),
            event("Metformin", Action.REPORTED, "2026-07-19", 500),
        ],
        TODAY,
    )
    assert states["metformin"].dose_mg == 1000
    assert states["metformin"].conflicts[0].dose_mg == 500


def test_unconfirmed_facts_are_ignored():
    states = current_medicines(
        [
            event("Losartan", Action.STARTED, "2026-05-12", 50),
            event("Losartan", Action.STOPPED, "2026-12-01", confirmed=False),
        ],
        TODAY,
    )
    assert states["losartan"].status is Status.CURRENT


@pytest.mark.parametrize(
    ("today", "status"),
    [(date(2026, 7, 21), Status.CURRENT), (date(2026, 7, 22), Status.FINISHED)],
)
def test_short_course_ends(today, status):
    course = event("Azithromycin", Action.COURSE, "2026-07-19", 500, days=3)
    assert current_medicines([course], today)["azithromycin"].status is status


def test_near_match_asks_instead_of_deciding():
    states = current_medicines([event("Metformin", Action.STARTED, "2026-02-10", 500)], TODAY)
    assert check_strip("Metfornin", 500, states)[0] is Verdict.SIMILAR_NAME
    assert check_strip("Crocin", 500, states)[0] is Verdict.NOT_FOUND
    assert check_strip("Metformin 500mg tablets", 500, states)[0] is Verdict.MATCHES


def test_a_continued_line_with_another_dose_is_a_new_instruction():
    started = event("Metformin", Action.CHANGED, "2026-05-12", 1000)
    same = event("Metformin", Action.CONTINUED, "2026-06-01")
    states = current_medicines([started, same], TODAY)
    assert (states["metformin"].dose_mg, len(states["metformin"].sources)) == (1000, 2)
    other = event("Metformin", Action.CONTINUED, "2026-07-01", 500)
    states = current_medicines([started, same, other], TODAY)
    assert (states["metformin"].dose_mg, states["metformin"].sources) == (500, [other])


def test_a_stopped_medicine_that_is_continued_later_is_current():
    stopped = event("Amlodipine", Action.STOPPED, "2026-05-12")
    again = event("Amlodipine", Action.CONTINUED, "2026-06-01")
    assert current_medicines([stopped, again], TODAY)["amlodipine"].status is Status.CURRENT


def test_a_disagreement_ends_when_the_doctor_sets_that_dose():
    events = [
        event("Metformin", Action.CHANGED, "2026-05-12", 1000),
        event("Metformin", Action.REPORTED, "2026-07-19", 500),
        event("Metformin", Action.CHANGED, "2026-08-01", 500),
    ]
    assert current_medicines(events, TODAY)["metformin"].conflicts == []


def test_every_paper_lists_its_own_medicines_even_when_it_has_none(client, session):
    papers = client.get("/api/v1/medicines/papers").json()
    listed = {p["document_id"]: [m["medicine"] for m in p["medicines"]] for p in papers}
    # Counted by hand from the ten PDFs.
    assert {k: len(v) for k, v in listed.items()} == {
        **{1: 2, 2: 0, 3: 3, 4: 0, 5: 4},
        **{6: 0, 7: 4, 8: 0, 9: 0, 10: 3},
    }
    names = {name for found in listed.values() for name in found}
    assert names == {"Metformin", "Amlodipine", "Atorvastatin", "Losartan", "Azithromycin"}
    # Each line shown as proof is really in that paper.
    for paper in papers:
        sections = session.exec(select(Section).where(Section.document_id == paper["document_id"]))
        text = " ".join(" ".join(s.text for s in sections).split())
        for quote in paper["quotes"]:
            assert " ".join(quote.split()) in text, quote
        assert bool(paper["also"]) == (paper["document_id"] in (7, 8, 9))
