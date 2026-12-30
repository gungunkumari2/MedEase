from datetime import date

import numpy as np
import pytest
from sqlmodel import Session

from app.ask import ollama, search, service
from app.ask.checks import problem_with
from app.ask.service import DECISION_NOT_OURS, find_passages
from app.core import security
from app.core.db import engine
from app.core.models import Document, Section

MEDICINES = {"metformin", "losartan", "amlodipine"}
PASSAGE = "Metformin 1000 mg twice daily, set on 2026-05-12"


@pytest.mark.parametrize(
    ("wording", "passes"),
    [
        ("Your papers say metformin 1000 mg, twice daily, since 12 May 2026.", True),
        ("Your papers say metformin 500 mg.", False),
        ("Your papers say two tablets.", False),
        ("Metformin was set in June.", False),
        ("Losartan is also on your list.", False),
        ("You can take metformin 1000 mg.", False),
        ("It is safe to combine them.", False),
        ("Stop taking metformin.", False),
        ("You’ll take 1000 mg of metformin twice daily.", False),
        ("It was changed. Do not take metformin.", False),
        ("You should keep taking metformin.", False),
    ],
)
def test_answer_checks(wording, passes):
    assert (problem_with(wording, PASSAGE, MEDICINES) is None) is passes


@pytest.fixture
def ai(monkeypatch):
    """A stand-in for the model, so these tests check our code and not its mood."""
    quote = {"passage": 1, "words": "Next visit: 9 February 2027"}
    reply = {"answered": True, "answer": "", "quotes": [quote], "supported": True}
    monkeypatch.setattr(ollama, "embed", lambda t, **k: np.ones((len(t), 4)).tolist())
    monkeypatch.setattr(ollama, "chat_json", lambda *a, **k: reply)
    return reply


def ask(client, question, previous=""):
    body = {"question": question, "previous": previous}
    return client.post("/api/v1/ask", json=body).json()


def passages(question):
    with Session(engine) as session:
        return find_passages(session, question)


def test_a_wrong_dose_never_reaches_maya(client, ai):
    ai["answer"] = "Your papers say metformin 850 mg."
    reply = ask(client, "Tell me more about metformin")
    assert reply["kind"] == "quotes"
    assert "850" not in reply["answer"]


def test_a_checked_answer_is_shown(client, ai):
    ai["answer"] = "Your next visit is on 9 February 2027."
    reply = ask(client, "Tell me about my visit")
    assert (reply["kind"], reply["by"]) == ("answer", "ai")


@pytest.mark.parametrize(
    "change",
    [
        {"quotes": [{"passage": 1, "words": "The doctor said medicines are for life."}]},
        {"quotes": [{"passage": 99, "words": "Next visit"}]},
    ],
)
def test_an_answer_without_real_support_is_not_shown(client, ai, change):
    ai.update(answer="Your next visit is on 9 February 2027.", **change)
    assert ask(client, "Tell me about my visit")["kind"] == "passages_only"


def test_if_the_second_check_disagrees_she_sees_only_the_real_words(client, ai):
    ai.update(answer="You must take these for life.", supported=False)
    reply = ask(client, "Tell me about my visit")
    assert reply["kind"] == "quotes"
    assert "for life" not in reply["answer"]
    assert reply["sources"][0]["quotes"] == ["Next visit: 9 February 2027"]


def test_unknown_is_said_plainly(client, ai):
    ai["answered"] = False
    assert ask(client, "What is my blood group?")["kind"] == "not_known"


@pytest.mark.parametrize(
    "words",
    [
        "I have chest pain",
        "My chest hurts",
        "I have pain in my chest",
        "my chest feels tight",
        "I can't catch my breath",
        "I can’t breathe",
        "I can’t see",
        "I have difficulty in breathing",
        "I am shaking and sweating",
        "I think I am having a stroke",
        "I vomited blood",
        "Sudden loss of sight",
        "I see new floaters",
        "my lips are swelling",
        "I passed out",
        "I took too many tablets",
    ],
)
def test_urgent_symptoms_do_not_wait_for_the_ai(client, words):
    reply = ask(client, words)
    assert reply["kind"] == "urgent"
    assert any(s["heading"] == "Come back urgently if" for s in reply["sources"])


def test_ai_off_still_shows_her_papers(client):
    reply = ask(client, "ankle swelling")
    assert reply["kind"] == "passages_only"
    assert any("swelling" in s["text"].lower() for s in reply["sources"])


def test_history_is_searchable_labelled_and_removable(client):
    body = {"category": "habit", "title": "Morning yoga", "details": "On Saturdays"}
    entry = client.post("/api/v1/history", json=body).json()
    url = f"/api/v1/history/{entry['id']}"

    assert passages("yoga")[0]["origin"] == "history"
    client.put(url, json=body | {"title": "Morning swimming"})
    assert passages("yoga") == []
    assert passages("swimming")
    assert client.delete(url).status_code == 204
    assert passages("swimming") == []


def test_allergy_differences(client):
    def messages():
        return [d["message"] for d in client.get("/api/v1/history/differences").json()]

    assert "penicillin" in messages()[0]
    for title in ("Penicillin allergy", "Peanuts"):
        client.post("/api/v1/history", json={"category": "allergy", "title": title})
    assert len(messages()) == 1
    assert "Peanuts" in messages()[0]


def test_other_websites_are_refused(client):
    headers = {"origin": "https://example.com"}
    assert client.get("/api/v1/medicines", headers=headers).status_code == 403
    assert client.get("/api/v1/medicines", headers={"host": "example.com"}).status_code == 400


def test_pin(client, monkeypatch):
    monkeypatch.setattr(security, "PIN", "482913")
    security._failed.clear()
    assert client.get("/api/v1/medicines").json()["error"]["code"] == "PIN_NEEDED"
    for _ in range(security.MAX_TRIES):
        assert client.post("/api/v1/unlock", json={"pin": "1"}).status_code == 401
    assert client.post("/api/v1/unlock", json={"pin": "482913"}).status_code == 429
    security._failed.clear()
    assert client.post("/api/v1/unlock", json={"pin": "482913"}).status_code == 204
    assert client.get("/api/v1/medicines").status_code == 200


@pytest.mark.parametrize(
    ("question", "is_decision"),
    [
        ("Can I take two old 500 mg metformin tablets?", True),
        ("Should I stop atorvastatin if my legs ache?", True),
        ("Is it safe to take ibuprofen with losartan?", True),
        ("What if I take two tablets?", True),
        ("Do I need to stop metformin?", True),
        ("Is ibuprofen safe with losartan?", True),
        ("Can metformin and atorvastatin be taken together?", True),
        ("Can atorvastatin be stopped?", True),
        ("When should metformin be taken?", False),
        ("When do I need to take losartan?", False),
        ("When do I take losartan?", False),
        ("What should I do with my old strips?", False),
        ("How much atorvastatin should I be on?", False),
    ],
)
def test_medical_decisions_never_reach_the_ai(client, ai, question, is_decision):
    ai["answer"] = "Your papers say so."
    reply = ask(client, question)
    assert (reply["answer"] == DECISION_NOT_OURS) is is_decision


def test_words_from_a_paper_are_not_called_hers(client, ai):
    ai["answer"] = "You told us that amlodipine was stopped."
    assert ask(client, "Tell me about amlodipine")["kind"] == "quotes"


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("What is my metformin dose now?", "metformin: 1000 mg, twice daily, with meals"),
        ("Do I still take metfornin?", "1000 mg"),
        ("Am I still supposed to be on amlodipine?", "amlodipine was stopped on 12 May 2026"),
        ("The hospital paper says metformin 500 mg. Is that right?", "not checked"),
        ("Which medicines am I on now?", "atorvastatin: 20 mg"),
        ("Is my cholesterol okay?", "LDL cholesterol is still above target"),
        ("When is my next appointment?", "9 February 2027"),
        ("How did my three month sugar test go?", "then 6.8 on 10 November 2026"),
    ],
)
def test_doses_and_results_are_written_by_code(client, question, expected):
    reply = ask(client, question)  # the AI is off, so any answer here is from code
    assert reply["by"] == "records"
    assert expected in reply["answer"]
    assert all(s["document_id"] and s["text"] for s in reply["sources"])
    assert reply["sources"]


@pytest.mark.parametrize(
    "question",
    [
        "What does HbA1c mean?",
        "What is my HbA1c target?",
        "Can metformin upset my stomach?",
        "What should I do with my old strips?",
        "What are the signs of low blood sugar?",
    ],
)
def test_other_questions_still_go_to_the_ai(client, question):
    assert "by" not in ask(client, question)


def test_the_ai_may_not_restate_a_dose_or_invent_a_target(client, ai):
    ai["answer"] = "Metformin 500 mg was started for diabetes."
    assert ask(client, "Tell me more about metformin")["kind"] == "quotes"
    assert ask(client, "Tell me about my tablets")["kind"] == "quotes"  # no medicine named
    ai["answer"] = "Your target is 7.2 %."
    assert ask(client, "What is my HbA1c target?")["kind"] == "quotes"


@pytest.mark.parametrize(
    ("second", "kind"),
    [
        ("Your next visit is on 9 February 2027.", "answer"),
        ("Your next visit is on 10 March 2027.", "quotes"),  # still checked, every time
        ("Stop taking metformin.", "quotes"),
        ("", "quotes"),
    ],
)
def test_the_ai_gets_one_more_try_with_the_same_checks(client, ai, monkeypatch, second, kind):
    ai["answer"] = "Your next visit is on 1 January 2027."

    def chat(system, *_, **__):
        return {"answer": second} if system == service.REWORD else ai

    monkeypatch.setattr(ollama, "chat_json", chat)
    reply = ask(client, "Tell me about my visit")
    assert reply["kind"] == kind
    assert "January" not in reply["answer"] and "March" not in reply["answer"]


def test_in_12_months_is_counted_from_the_date_of_the_paper(client, ai, monkeypatch):
    paper = {"document_id": 8, "title": "Eye screening", "date": date(2026, 8, 2)}
    paper |= {"origin": "document", "heading": "Next screening", "text": "Repeat in 12 months."}
    monkeypatch.setattr(service, "find_passages", lambda *_: [paper])
    ai["quotes"] = [{"passage": 2, "words": "Repeat in 12 months."}]
    ai["answer"] = "They need checking again in 12 months."
    reply = ask(client, "When do my eyes need checking?")
    assert reply["answer"].endswith("This paper is from 2 August 2026, so count from that day.")


def test_changing_the_embedding_model_rebuilds_the_vectors(client, monkeypatch):
    for size, model in ((4, "old-model"), (8, "new-model")):
        vectors = lambda texts, size=size, **_: np.ones((len(texts), size)).tolist()  # noqa: E731
        monkeypatch.setattr(ollama, "embed", vectors)
        monkeypatch.setattr(search, "EMBED_MODEL", model)
        assert passages("my feet")


def test_removing_a_paper_while_she_asks_falls_back_to_keywords(client, monkeypatch):
    def remove_meanwhile(texts, **_):
        with engine.begin() as other:
            other.exec_driver_sql("DELETE FROM document WHERE id = 1")
        return np.ones((len(texts), 4)).tolist()

    monkeypatch.setattr(ollama, "embed", remove_meanwhile)
    assert passages("ankle swelling")


@pytest.mark.parametrize(
    ("question", "to"),
    [
        ("Hello", None),
        ("Who are you?", "/medicines"),
        ("give overview of this app", "/medicines"),
        ("Tell me about this app", "/medicines"),
        ("What is MedEase?", "/medicines"),
        ("What does this app do?", "/medicines"),
        ("Show me around", "/medicines"),
        ("What should I tell my daughter?", "/letter"),
        ("Where is my vaccine record?", "/card"),
        ("How do I add a blood pressure reading?", "/today"),
        ("How do I add a paper?", "/papers"),
        ("How do I check an old strip?", "/medicines"),
        ("Where are my results?", "/results"),
        ("I want to print a page for my doctor", "/visit/sheet"),
        ("How can I make the text bigger?", None),
    ],
)
def test_questions_about_the_app_are_answered_at_once(client, question, to):
    reply = ask(client, question)
    assert reply["kind"] == "guide"
    assert (reply["links"][0]["to"] if reply["links"] else None) == to


@pytest.mark.parametrize(
    "question",
    [
        "How do I stop metformin?",
        "How can I check my feet?",
        "Help my chest hurts",
        "Why did I get a rash?",
    ],
)
def test_health_questions_are_never_taken_for_help_with_the_app(client, question):
    assert ask(client, question)["kind"] != "guide"


def test_it_means_the_medicine_she_just_asked_about(client):
    first = ask(client, "What is my losartan dose now?")
    second = ask(client, "Do I still take it?", first["about"])
    assert second["about"] == "Do I still take losartan?"
    assert "losartan: 50 mg" in second["answer"]
    # Two medicines before, or none: do not guess.
    unclear = ask(client, "Do I still take it?", "Is losartan or metformin new?")
    assert unclear["about"] == "Do I still take it?"
    assert ask(client, "Can I stop it?", first["about"])["answer"] == DECISION_NOT_OURS


def test_allergies_come_from_her_papers_and_her_own_words(client):
    client.post("/api/v1/history", json={"category": "allergy", "title": "Peanuts"})
    answer = ask(client, "What am I allergic to?")["answer"]
    assert "papers list this allergy: Penicillin (skin rash)" in answer
    assert "You told us about this allergy: Peanuts" in answer
    [recorded] = client.get("/api/v1/visit").json()["allergies"]
    assert (recorded["quote"], recorded["origin"]) == ("Penicillin (skin rash).", "document")


def test_a_sugar_question_gets_the_doctors_words_about_sugar(client, session):
    note = Document(title="Eye check", date=date(2026, 12, 1), filename="x", sha256="x")
    session.add(note)
    session.flush()
    session.add(Section(document_id=note.id, heading="Assessment", text="Eyes are healthy."))
    session.commit()
    answer = ask(client, "Is my sugar getting better?")["answer"]
    assert "Blood sugar and blood pressure are well controlled" in answer
    assert "Eyes" not in answer


@pytest.mark.parametrize(
    ("question", "words"),
    [
        ("Why was atorvastatin started?", "treatment to lower cholesterol is recommended"),
        ("What is atorvastatin for?", "treatment to lower cholesterol is recommended"),
        ("Why was amlodipine stopped?", "“Ankle swelling is likely a side effect of amlodipine.”"),
        ("Why was my metformin increased?", "Blood sugar is better but still above target"),
        ("What was azithromycin for?", "Chest infection"),
    ],
)
def test_why_about_a_medicine_quotes_the_paper_that_changed_it(client, question, words):
    reply = ask(client, question)  # the AI is off in tests, so this is code alone
    assert (reply["kind"], reply["by"]) == ("answer", "records")
    assert words in reply["answer"]
    assert "because" not in reply["answer"]


@pytest.mark.parametrize(
    "question",
    [
        "Why does metformin upset my stomach?",
        "Why was losartan stopped?",
        "Should I stop losartan?",
    ],
)
def test_a_reason_is_never_given_for_something_her_papers_do_not_record(client, question):
    assert "The same paper says" not in ask(client, question)["answer"]


@pytest.mark.parametrize(
    "question", ["Why was I in hospital?", "Why did I have to go to the hospital in July?"]
)
def test_why_she_was_in_hospital_gives_the_diagnosis(client, question):
    reply = ask(client, question)
    assert reply["by"] == "records"
    assert "“Chest infection.”" in reply["answer"]
    assert reply["sources"][0]["title"] == "Discharge summary"


def test_other_hospital_questions_are_not_answered_with_the_diagnosis(client):
    assert "by" not in ask(client, "Why did they give me fluids in hospital?")


def test_the_reason_for_an_old_dose_also_gives_the_dose_now(client):
    answer = ask(client, "Why was atorvastatin started?")["answer"]
    assert "10 mg" in answer
    assert "Your records say atorvastatin: 20 mg" in answer
