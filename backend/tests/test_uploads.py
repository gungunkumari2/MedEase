import json
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import pytest
from sqlmodel import select

from app.ask import ollama
from app.core.models import Appointment, Document, MedicineEvent, Section
from app.documents import service
from app.documents.extract import read_medicines, read_results
from app.documents.pdf import _parse_date, parse_pdf

SAMPLE = Path(__file__).parents[2] / "samples" / "11_DEMO_visit_note_2026-12-21.pdf"


def upload(client, content=None, **data):
    files = {"file": ("../../evil.pdf", content or SAMPLE.read_bytes(), "application/pdf")}
    return client.post("/api/v1/documents", files=files, data=data)


def losartan(client):
    return next(m for m in client.get("/api/v1/medicines").json() if m["medicine"] == "Losartan")


def pretend_ai_names(monkeypatch, *names):
    monkeypatch.setattr(ollama, "chat_json", lambda *a, **k: {"medicines": list(names)})


def suggest(client, document):
    facts = client.post(f"/api/v1/documents/{document['id']}/suggest").json()
    return {fact["kind"]: fact for fact in facts}


def test_only_confirmed_facts_change_the_medicine_list(client, monkeypatch):
    pretend_ai_names(monkeypatch, "losartan")
    document = upload(client).json()
    url = f"/api/v1/documents/{document['id']}"
    facts = suggest(client, document)
    assert losartan(client)["dose_mg"] == 50

    body = {"kind": "medicine", "fact_id": facts["medicine"]["id"], "accept": True}
    left = client.post(f"{url}/decide", json=body).json()
    assert "medicine" not in {fact["kind"] for fact in left}
    assert losartan(client)["dose_mg"] == 25
    assert losartan(client)["sources"][0]["origin"] == "added"

    assert client.delete(url).status_code == 204
    assert losartan(client)["dose_mg"] == 50


def test_the_demo_paper_is_read_correctly(client, monkeypatch):
    pretend_ai_names(monkeypatch, "Losartan", "Aspirin")  # aspirin is not in the paper
    facts = suggest(client, upload(client).json())
    medicine = facts["medicine"]
    assert (medicine["medicine"], medicine["action"], medicine["dose_mg"]) == (
        "Losartan",
        "changed",
        25,
    )
    assert facts["result"]["value"] == "108/68"
    assert facts["appointment"]["date"] == "2027-02-09"
    assert len(facts) == 3


FACTS = json.loads(service.FACTS_FILE.read_text())


@pytest.mark.parametrize("filename", FACTS)
def test_code_reads_the_same_facts_that_were_checked_by_hand(filename):
    parsed = parse_pdf((service.DOCUMENTS_DIR / filename).read_bytes())
    names = ["Metformin", "Amlodipine", "Losartan", "Atorvastatin", "Azithromycin"]
    keys = ("medicine", "action", "dose_mg", "how_often", "timing", "days")

    def simple(fact):
        return tuple(fact.get(key) or None for key in keys)

    by_hand = {simple(f) for f in FACTS[filename].get("medicines", [])}
    by_code = {simple(f) for f in read_medicines(parsed.sections, names)}
    if filename.startswith("10"):  # "continue all other medicines" names none of them
        by_hand = {f for f in by_hand if f[1] != "continued"}
    assert by_code == by_hand

    results = {(r["test"], r["value"]) for r in read_results(parsed.sections)}
    assert {(r["test"], r["value"]) for r in FACTS[filename].get("results", [])} <= results


def test_a_fact_cannot_be_confirmed_through_another_document(client, monkeypatch):
    pretend_ai_names(monkeypatch, "losartan")
    fact = suggest(client, upload(client).json())["medicine"]
    body = {"kind": "medicine", "fact_id": fact["id"], "accept": True}
    assert client.post("/api/v1/documents/1/decide", json=body).status_code == 404


def test_upload_problems_are_explained(client):
    assert upload(client, b"hello").json()["error"]["code"] == "NOT_A_PDF"
    assert upload(client, b"%PDF-1.4 broken").json()["error"]["code"] == "PDF_UNREADABLE"
    assert upload(client).status_code == 201
    assert upload(client).json()["error"]["code"] == "DUPLICATE"


def test_a_scan_is_declined(client):
    import io

    from pypdf import PdfWriter

    writer, blank = PdfWriter(), io.BytesIO()
    writer.add_blank_page(200, 200)
    writer.write(blank)
    assert upload(client, blank.getvalue()).json()["error"]["code"] == "PDF_IS_SCAN"


def test_someone_elses_paper_is_questioned(client, monkeypatch):
    monkeypatch.setattr(service, "PATIENT_NAME", "Someone Else")
    assert upload(client).json()["error"]["code"] == "NAME_CHECK"
    assert upload(client, name_ok="true").status_code == 201


def test_uploaded_name_is_not_used_as_a_path(client, session):
    upload(client)
    document = session.exec(select(Document).where(Document.added_by_maya)).one()
    assert document.filename == f"{document.sha256}.pdf"
    assert document.date == date(2026, 12, 21)


def test_supplied_documents_cannot_be_deleted(client):
    assert client.delete("/api/v1/documents/1").status_code == 403


def test_an_explanation_keeps_real_lines_and_drops_untrusted_wording(client, monkeypatch):
    sugar = "Blood sugar is better but still above target."
    effect = "Ankle swelling is likely a side effect of amlodipine."
    pressure = "Blood pressure is improved but not yet at target."
    reply = {
        "points": [
            {"words": "Amlodipine Stopped Do not take", "plain": "You will not take it."},
            {"words": effect, "plain": "Amlodipine made your ankles swell."},
            {"words": sugar, "plain": "Your blood sugar is better, but still above target."},
            {"words": pressure, "plain": "We got your blood pressure down."},
            {"words": "You are cured.", "plain": "You are cured."},
        ],
        "supported": True,
    }
    monkeypatch.setattr(ollama, "chat_json", lambda *a, **k: reply)
    may = next(d for d in client.get("/api/v1/documents").json() if d["filename"].startswith("05"))
    assert client.post(f"/api/v1/documents/{may['id']}/explain").json() == [
        {  # medicine lines are said by code, with their date
            "words": "Amlodipine Stopped Do not take",
            "plain": "On 12 May 2026, this paper said: “Amlodipine, Stopped, Do not take”.",
        },
        {"words": effect, "plain": ""},
        {"words": sugar, "plain": "Your blood sugar is better, but still above target."},
        {"words": pressure, "plain": ""},  # the helper never speaks as the clinic
    ]
    lab = next(d for d in client.get("/api/v1/documents").json() if d["filename"].startswith("06"))
    [sugar_test, *_] = client.post(f"/api/v1/documents/{lab['id']}/explain").json()
    assert sugar_test["plain"] == (
        "HbA1c on 12 May 2026: 7.2 %. The paper marks it as above its range (below 5.7)."
    )


def test_a_medicine_already_in_her_records_is_found_even_if_the_ai_misses_it(client, monkeypatch):
    pretend_ai_names(monkeypatch, "los:artan")
    medicine = suggest(client, upload(client).json())["medicine"]
    assert (medicine["medicine"], medicine["dose_mg"]) == ("Losartan", 25)


def test_a_garbled_name_is_matched_to_the_word_in_the_paper(monkeypatch):
    pretend_ai_names(monkeypatch, "atorv:statin", "Aspirin")
    names = service.find_medicine_names([("Plan", "Atorvastatin increased to 20 mg.")])
    assert names == ["atorvastatin", "Aspirin"]


@pytest.mark.parametrize(
    ("line", "expected"),
    [
        ("Losartan increased from 50 mg to 100 mg.", {"Losartan": ("changed", 100)}),
        ("Metformin changed to 1,000 mg.", {"Metformin": ("changed", 1000)}),
        ("Losartan increased by 50 mg.", {}),
        ("Do not stop metformin.", {}),
        ("Stop losartan if dizzy.", {}),
        ("Continue metformin 500 mg.", {"Metformin": ("continued", 500)}),
        ("Losartan stopped, then started again at 25 mg.", {"Losartan": ("started", 25)}),
        (
            "Stop amlodipine and start losartan 50 mg.",
            {"Amlodipine": ("stopped", None), "Losartan": ("started", 50)},
        ),
        (
            "Amlodipine 5 mg, stop losartan.",
            {"Amlodipine": ("changed", 5), "Losartan": ("stopped", None)},
        ),
        (
            "Stop amlodipine and losartan.",
            dict.fromkeys(("Amlodipine", "Losartan"), ("stopped", None)),
        ),
    ],
)
def test_everyday_dose_wording(line, expected):
    found = read_medicines([("Plan", line)], ["metformin", "losartan", "amlodipine"])
    assert {f["medicine"]: (f["action"], f.get("dose_mg")) for f in found} == expected


def test_a_refused_paper_does_not_speak_for_her_doctor(client, monkeypatch):
    def assessment():
        return client.get("/api/v1/results").json()["assessment"]["date"]

    pretend_ai_names(monkeypatch, "losartan")
    document = upload(client).json()
    facts = suggest(client, document)
    assert assessment() == "2026-11-10"
    body = {"kind": "medicine", "fact_id": facts["medicine"]["id"], "accept": True}
    client.post(f"/api/v1/documents/{document['id']}/decide", json=body)
    assert assessment() == "2026-12-21"


def test_the_paper_date_is_not_a_birth_date_or_in_the_future(client, monkeypatch):
    assert _parse_date("Birth Date: 1974-03-02  Date: 2026-12-21") == date(2026, 12, 21)
    monkeypatch.setattr(service, "today", lambda: date(2026, 12, 1))
    late = upload(client).json()["error"]
    assert (late["code"], "after today" in late["message"]) == ("DATE_NEEDED", True)
    assert upload(client, paper_date="2026-11-30").json()["date"] == "2026-11-30"


def test_a_second_visit_date_is_shown_too(client, session):
    for day in (date(2027, 3, 2), date(2027, 2, 9)):  # the second repeats a date she has
        session.add(Appointment(document_id=1, quote="Visit", confirmed=True, date=day))
    session.commit()
    visit = client.get("/api/v1/visit").json()
    assert (visit["date"], [v["date"] for v in visit["later"]]) == ("2027-02-09", ["2027-03-02"])
    answer = client.post("/api/v1/ask", json={"question": "When is my next visit?"}).json()[
        "answer"
    ]
    assert "9 February 2027" in answer and "2 March 2027" in answer


def test_the_same_file_sent_twice_at_once_is_a_duplicate(client):
    with ThreadPoolExecutor(2) as pool:
        replies = [f.result() for f in [pool.submit(upload, client) for _ in range(2)]]
    assert sorted(r.status_code for r in replies) == [201, 409]


@pytest.mark.parametrize(
    ("line", "action"),
    [
        ("Losartan: hold for 3 days.", None),
        ("Stop losartan for 2 days before the scan, then restart.", None),
        ("Do not take losartan 50 mg for five days.", None),
        ("Losartan stopped because of dizziness for 3 days.", "stopped"),
        ("Losartan 50 mg for 5 days, then stop.", "course"),
    ],
)
def test_a_pause_is_not_a_finished_course(line, action):
    facts = read_medicines([("Plan", line)], ["losartan"])
    assert [f["action"] for f in facts] == ([action] if action else [])


def test_allergy_words_count_only_from_accepted_papers_and_none_is_not_an_allergy(client, session):
    def paper(day, allergies, confirmed):
        document = Document(
            title="Note", date=day, filename=str(day), sha256=str(day), added_by_maya=True
        )
        session.add(document)
        session.flush()
        session.add(Section(document_id=document.id, heading="Allergies", text=allergies))
        session.add(
            MedicineEvent(
                document_id=document.id,
                quote="Continue cetirizine",
                confirmed=confirmed,
                medicine="Cetirizine",
                action="continued",
                date=day,
            )
        )
        session.commit()

    def warnings():
        return " ".join(d["message"] for d in client.get("/api/v1/history/differences").json())

    def shown():
        return [a["quote"] for a in client.get("/api/v1/visit").json()["allergies"]]

    client.post("/api/v1/history", json={"category": "allergy", "title": "Peanut"})
    paper(date(2026, 12, 1), "Peanut.", confirmed=False)
    assert "Peanut" in warnings()
    paper(date(2026, 12, 2), "No known drug allergies.", confirmed=True)
    assert shown() == ["Penicillin (skin rash)."]
    paper(date(2026, 12, 3), "No food allergies. Aspirin.", confirmed=True)
    assert "No food allergies. Aspirin." in shown()

    # A paper that gives no dose is not "a different dose".
    strip = {"category": "medicine", "title": "Cetirizine", "strength_mg": 10}
    client.post("/api/v1/history", json=strip)
    assert client.get("/api/v1/medicines/strips").json()[0]["verdict"] == "no_dose"
