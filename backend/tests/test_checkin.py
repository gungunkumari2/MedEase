from datetime import date

import pytest

from app.checkin.service import SYMPTOMS
from app.core import config
from app.core.config import DOCUMENTS_DIR
from app.documents.pdf import flat, parse_pdf
from tests.test_story import sources

URL = "/api/v1/checkins"
DAY = {"feeling": "good"}


def notices(client):
    return {n["text"]: n for n in client.get(URL).json()["notices"]}


def test_every_symptom_shows_words_that_are_really_in_her_papers():
    for _, _, file, quote, _ in SYMPTOMS:
        assert flat(quote) in flat(parse_pdf((DOCUMENTS_DIR / file).read_bytes()).text)


def test_a_day_is_saved_once_and_can_be_changed_or_removed(client):
    client.put(f"{URL}/2026-12-28", json=DAY | {"sweet_tea": 2})
    client.put(f"{URL}/2026-12-28", json=DAY | {"sweet_tea": 0, "symptoms": ["dizzy"]})
    [saved] = client.get(URL).json()["check_ins"]
    assert (saved["sweet_tea"], saved["symptoms"]) == (0, ["dizzy"])
    assert client.delete(f"{URL}/2026-12-28").json()["check_ins"] == []


@pytest.mark.parametrize(
    ("day", "extra"),
    [
        ("2026-12-29", {}),  # the future
        ("2026-12-21", {}),  # more than a week ago
        ("2026-12-28", {"bp_high": 120}),
        ("2026-12-28", {"bp_high": 80, "bp_low": 120}),
        ("2026-12-28", {"symptoms": ["invented"]}),
    ],
)
def test_wrong_days_and_numbers_are_refused(client, day, extra):
    assert client.put(f"{URL}/{day}", json=DAY | extra).status_code == 422


def test_it_notices_changes_and_shows_her_papers_words(client):
    for day in (26, 27, 28):
        body = DAY | {"symptoms": ["dizzy"], "sweet_tea": 1, "walk_minutes": 10}
        client.put(f"{URL}/2026-12-{day}", json=body)
    found = notices(client)
    dizzy = found["Dizzy when I stand up: you ticked this on 3 days in the last 7."]
    assert "losartan can cause dizziness" in dizzy["source"]["quote"]
    assert any("sweet tea on 3 days" in text for text in found)
    assert any("about 10 minutes a day" in text for text in found)


def test_her_last_reading_on_paper_is_a_guide_and_is_never_saved_by_itself(client):
    guide = client.get(URL).json()["last_bp"]
    assert (guide["high"], guide["low"], guide["source"]["date"]) == (126, 78, "2026-11-10")
    assert guide["doctor_wrote"] == "Blood sugar and blood pressure are well controlled."
    [saved] = client.put(f"{URL}/2026-12-28", json=DAY).json()["check_ins"]
    assert (saved["bp_high"], saved["bp_low"]) == (None, None)


def test_each_notice_says_which_days_it_comes_from(client):
    client.put(f"{URL}/2026-12-27", json={**DAY, "sweet_tea": 0, "symptoms": ["chest"]})
    tea = {**DAY, "sweet_tea": 2, "symptoms": []}
    notices = client.put(f"{URL}/2026-12-28", json=tea).json()["notices"]
    days = {n["text"].split(":")[0].split(" on ")[0]: n["days"] for n in notices}
    assert days["You had sweet tea"] == ["2026-12-28"]
    assert days["Chest pain, trouble breathing, confusion or fever"] == ["2026-12-27"]


def test_none_of_these_is_kept_and_never_counted_as_a_symptom(client):
    saved = client.put(f"{URL}/2026-12-28", json=DAY | {"symptoms": ["none"]})
    assert saved.json()["check_ins"][0]["symptoms"] == ["none"]
    assert notices(client) == {}
    both = client.put(f"{URL}/2026-12-28", json=DAY | {"symptoms": ["none", "chest"]})
    assert both.status_code == 422


def test_home_blood_pressure_is_never_judged_or_mixed_with_clinic_results(client):
    before = client.get("/api/v1/results").json()
    client.put(f"{URL}/2026-12-28", json=DAY | {"bp_high": 170, "bp_low": 100})
    [text] = notices(client)
    assert "170/100 mmHg on 28 December" in text and "I can’t tell you what these mean" in text
    assert client.get("/api/v1/results").json() == before


@pytest.mark.parametrize("extra", [{"symptoms": ["chest"]}, {"note": "I have chest pain"}])
def test_urgent_things_say_get_help(client, extra):
    client.put(f"{URL}/2026-12-28", json=DAY | extra)
    [notice] = notices(client).values()
    assert notice["urgent"] and "get medical help straight away" in notice["text"]


def test_her_week_reaches_the_chat_and_the_letter_only_as_her_own_words(client):
    client.put(f"{URL}/2026-12-28", json=DAY | {"symptoms": ["ankles"]})
    reply = client.post("/api/v1/ask", json={"question": "How have I been this week?"}).json()
    assert reply["answer"].startswith("In the last 7 days you felt good on 1 day.")
    assert reply["sources"][0]["origin"] == "history"
    week = client.get("/api/v1/story/letter").json()[-1]
    assert week["note"] and "not from my papers" in week["text"] and "I felt good" in week["text"]


def test_the_health_card_keeps_papers_and_her_own_words_apart(client):
    body = {"category": "allergy", "title": "Prawns"}
    client.post("/api/v1/history", json=body)
    card = client.get("/api/v1/profile").json()
    groups = {g["name"]: g["items"] for g in card["groups"]}
    paper, own = groups["Allergies"]
    assert paper["text"] == "Penicillin (skin rash)" and paper["source"]["origin"] == "document"
    assert own == {"text": "Prawns", "source": None}
    assert [d["when"] for d in card["dates"]] == [
        "9 February 2027",
        "August 2027",
        "September 2027",
    ]
    names = {d["id"]: d["filename"] for d in client.get("/api/v1/documents").json()}
    for s in sources(card):
        page = flat(parse_pdf((DOCUMENTS_DIR / names[s["document_id"]]).read_bytes()).text)
        assert flat(s["quote"]) in page


def test_today_is_the_real_date_unless_it_is_fixed(monkeypatch):
    assert config.today() == date(2026, 12, 28)
    monkeypatch.setattr(config, "FIXED_TODAY", None)
    assert config.today() == date.today()
