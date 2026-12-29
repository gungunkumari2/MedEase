import json
import re

import pytest

from app.core.config import DOCUMENTS_DIR, ROOT
from app.documents.pdf import parse_pdf
from app.documents.picture import draw

PAPERS = [*DOCUMENTS_DIR.glob("*.pdf"), *(ROOT / "samples").glob("*.pdf")]
TABLE_HEADINGS = (
    "Test Result Previous Unit Reference range Measurement Today Medicine Dose How often Notes "
    "Change New instruction Vaccine Date given Next due Detail Record Check for most people"
)


def words(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", text.lower()))


@pytest.mark.parametrize("path", PAPERS, ids=lambda p: p.name)
def test_no_word_of_a_paper_goes_missing_or_is_added(path):
    for heading, text in parse_pdf(path.read_bytes()).sections:
        items = draw(heading, text)["items"]
        shown = words(json.dumps(items, ensure_ascii=False))
        missing = words(text) - shown - words(TABLE_HEADINGS)
        assert missing <= {"h", "l", "to", "1", "2"}, (heading, missing)
        numbers = [i[k] for i in items for k in ("value", "dose", "before", "date") if i.get(k)]
        assert words(" ".join(numbers)) <= words(text), heading


def one(heading: str, text: str) -> dict:
    [item] = draw(heading, text)["items"]
    return item


def test_a_result_is_placed_by_the_papers_own_flag_and_range():
    table = "Test Result Unit Reference range\n"
    high = one("Diabetes", table + "HbA1c 8.1 (H) % below 5.7")
    assert (high["place"], high["spot"] > high["band"][1]) == ("above", True)
    inside = one("Kidney", table + "Creatinine 0.8 mg/dL 0.6 - 1.1")
    assert (inside["place"], inside["band"], 25 < inside["spot"] < 75) == ("inside", [25, 75], True)
    # Outside the range but not marked by the paper: no claim is made.
    assert one("Kidney", table + "Creatinine 1.4 mg/dL 0.6 - 1.1")["place"] is None


def test_a_change_is_read_from_old_to_new():
    item = one("Findings", "Measurement Today Last visit\nWeight 69 kg 71 kg")
    assert [s["value"] for s in item["sides"]] == ["71 kg", "69 kg"]


@pytest.mark.parametrize(
    "line",
    [
        "Losartan increased to 100 mg once daily if blood pressure stays high.",
        "Losartan should not be increased to 100 mg.",
        "Medicines to discuss: losartan 50 mg.",
    ],
)
def test_an_uncertain_medicine_line_stays_as_words(line):
    assert one("Medicine changes", line) == {"type": "text", "text": line}


def test_an_unknown_table_line_stays_as_words():
    item = one("Findings", "Measurement Today Last visit\nGait steady slightly slow")
    assert item == {"type": "text", "text": "Gait steady slightly slow"}
