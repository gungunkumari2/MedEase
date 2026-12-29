"""Every fact in section 8 of docs/PLAN.md, read back through the real API."""

import pytest


@pytest.fixture
def medicines(client):
    rows = client.get("/api/v1/medicines").json()
    return {m["medicine"]: m for m in rows}


@pytest.mark.parametrize(
    ("name", "status", "dose", "how_often", "timing", "since"),
    [
        ("Metformin", "current", 1000, "twice daily", "with meals", "2026-05-12"),
        ("Losartan", "current", 50, "once daily", "morning", "2026-05-12"),
        ("Atorvastatin", "current", 20, "once daily", "at night", "2026-11-10"),
    ],
)
def test_current_medicines(medicines, name, status, dose, how_often, timing, since):
    m = medicines[name]
    assert (m["status"], m["dose_mg"], m["how_often"], m["timing"], m["since"]) == (
        status,
        dose,
        how_often,
        timing,
        since,
    )


def test_old_medicines(medicines):
    assert medicines["Amlodipine"]["status"] == "stopped"
    assert medicines["Azithromycin"]["status"] == "finished"
    assert len(medicines) == 5


def test_july_dose_is_shown_as_a_conflict(medicines):
    [conflict] = medicines["Metformin"]["conflicts"]
    assert conflict["dose_mg"] == 500
    assert conflict["date"] == "2026-07-19"


def test_november_note_backs_the_may_dose(medicines):
    assert [s["date"] for s in medicines["Metformin"]["sources"]] == [
        "2026-05-12",
        "2026-11-10",
    ]


@pytest.mark.parametrize(
    ("name", "strength", "verdict"),
    [
        ("Losartan", 50, "matches"),
        ("Metformin", 500, "different_strength"),
        ("Atorvastatin", 10, "different_strength"),
        ("Atorvastatin", 20, "matches"),
        ("amlodipine", 5, "stopped"),
        ("Azithromycin", 500, "finished"),
        ("Metformin", None, "needs_strength"),
        ("Cetirizine", 10, "not_found"),
        ("Amlodipine besylate", 5, "similar_name"),
        ("Losartan potassium", 50, "similar_name"),
    ],
)
def test_strip_check(client, name, strength, verdict):
    body = {"category": "medicine", "title": name, "strength_mg": strength}
    assert client.post("/api/v1/history", json=body).status_code == 201
    [strip] = client.get("/api/v1/medicines/strips").json()
    assert strip["verdict"] == verdict


def test_results_over_time(client):
    body = client.get("/api/v1/results").json()
    values = {t["test"]: [r["value"] for r in t["readings"]] for t in body["tests"]}
    assert values == {
        "Blood pressure": ["148/92", "142/90", "138/86", "126/78"],
        "HbA1c": ["8.1", "7.2", "6.8"],
        "LDL cholesterol": ["148", "112", "109"],
    }
    assert "well controlled" in body["assessment"]["text"]


def test_next_visit(client):
    visit = client.get("/api/v1/visit").json()
    assert (visit["date"], visit["days_left"]) == ("2027-02-09", 43)
    follow_up = " ".join(visit["prepare"][0]["text"].split())
    assert "Do not eat for 8 hours before the test. Water is allowed." in follow_up
    assert "Pneumonia vaccine to be discussed" in follow_up


def test_all_ten_documents_load_with_dates(client):
    documents = client.get("/api/v1/documents").json()
    assert len(documents) == 10
    for d in documents:
        assert d["date"] in d["filename"]
        assert client.get(f"/api/v1/documents/{d['id']}").json()["sections"]
