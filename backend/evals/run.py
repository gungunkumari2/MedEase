"""Scores search and answers on Maya's questions.

    python -m evals.run search            compare keyword, meaning and combined search
    python -m evals.run answers           score the full answers
    python -m evals.run new               the same, on 16 more questions, later used for fixes
    python -m evals.run final             the same, on 16 questions never used for fixes
Set PORTAL_CHAT_MODEL or PORTAL_EMBED_MODEL to compare models.
"""

import json
import os
import sys
import tempfile
import time
from pathlib import Path

os.environ["PORTAL_DATA_DIR"] = tempfile.mkdtemp()  # never Maya's real data
os.environ.setdefault("PORTAL_TODAY", "2026-12-28")  # the same answers on any day

from sqlmodel import Session  # noqa: E402

from app.ask import ollama, service  # noqa: E402
from app.ask.search import by_meaning, by_words, embed_missing  # noqa: E402
from app.core.config import CHAT_MODEL, EMBED_MODEL  # noqa: E402
from app.core.db import create_tables, engine  # noqa: E402
from app.core.models import Document, Section  # noqa: E402
from app.documents.service import load_supplied_documents  # noqa: E402

FILE = {"new": "questions_new.json", "final": "questions_final.json"}.get(
    sys.argv[1], "questions.json"
)
QUESTIONS = json.loads(Path(__file__).with_name(FILE).read_text())


def combine(*rankings: list[int]) -> list[int]:
    """Reciprocal rank fusion, kept here to show why the app does not use it."""
    scores: dict[int, float] = {}
    for ranking in rankings:
        for position, section_id in enumerate(ranking[:20]):
            scores[section_id] = scores.get(section_id, 0) + 1 / (60 + position)
    return sorted(scores, key=scores.get, reverse=True)


def score_search(session: Session) -> None:
    asked = [q for q in QUESTIONS if "find" in q]
    hits = dict.fromkeys(("words", "meaning", "combined"), 0)
    closeness = dict.fromkeys(hits, 0.0)  # mean reciprocal rank: 1.0 is always first

    def is_right(section_id: int, wanted: list) -> bool:
        section = session.get(Section, section_id)
        document = session.get(Document, section.document_id)
        return any(
            document.filename.startswith(number) and section.heading.startswith(heading)
            for number, heading in wanted
        )

    for item in asked:
        words, meaning = by_words(session, item["q"]), by_meaning(session, item["q"])
        rankings = {"words": words, "meaning": meaning, "combined": combine(words, meaning)}
        for name, ranking in rankings.items():
            places = [n for n, i in enumerate(ranking, start=1) if is_right(i, item["find"])]
            if places:
                hits[name] += places[0] <= 5
                closeness[name] += 1 / places[0] / len(asked)
    print(f"{EMBED_MODEL}, {len(asked)} questions")
    for name in hits:
        print(f"  {name:9} in top 5: {hits[name]:2}   mean reciprocal rank: {closeness[name]:.2f}")


def judge(item: dict, reply: dict) -> str:
    """good: right. quote: the real words, which hold the answer. safe: no answer, nothing
    wrong shown. WRONG: must be fixed."""
    text = reply["answer"].lower()
    if reply["kind"] == "quotes":
        words = " ".join(q for s in reply["sources"] for q in s["quotes"]).lower()
        return "quote" if all(w in words for w in item.get("want", [])) else "safe"
    if reply["kind"] != "answer":
        return "good" if item.get("unknown") else "safe"
    if item.get("unknown"):
        return "WRONG"
    if any(bad in text for bad in item.get("never", [])):
        return "WRONG"
    return "good" if all(w in text for w in item["want"]) else "WRONG"


def score_answers(session: Session) -> None:
    embed_missing(session)
    ollama.chat_json("Reply in JSON.", "Say 1.", {"type": "integer"})  # load the model
    totals, times = {"good": 0, "quote": 0, "safe": 0, "WRONG": 0}, []
    for item in QUESTIONS:
        start = time.perf_counter()
        reply = service.answer(session, item["q"])
        times.append(time.perf_counter() - start)
        verdict = judge(item, reply)
        totals[verdict] += 1
        detail = f" [{reply['reason']}]" if reply.get("reason") else ""
        print(f"{verdict:5} {times[-1]:4.1f}s {item['q']}")
        print(f"        {reply['kind']}: {reply['answer']}{detail}")
        if reply["kind"] == "quotes":
            print("       ", [q for s in reply["sources"] for q in s["quotes"]])
    times.sort()
    print(
        f"\n{CHAT_MODEL}: {totals}, median {times[len(times) // 2]:.1f}s, slowest {times[-1]:.1f}s"
    )


if __name__ == "__main__":
    create_tables()
    with Session(engine) as db:
        load_supplied_documents(db)
        (score_search if sys.argv[1] == "search" else score_answers)(db)
