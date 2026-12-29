import pytest

from app.core.errors import PortalError
from app.medicines import photo
from app.medicines.photo import find_medicine

HERS = ["metformin", "amlodipine", "losartan", "atorvastatin", "azithromycin"]
JPEG = b"\xff\xd8\xff picture"


@pytest.mark.parametrize(
    ("words", "expected"),
    [
        ("Metformin Hydrochloride\n1000 mg\n10 tablets", ("Metformin", 1000)),
        ("Metformin Hydrochloride Tablets IP 1,000mg\nEXP 03/2028", ("Metformin", 1000)),
        ("Glycomet\nMetformin Hydrochloride Tablets 1 g", ("Metformin", 1000)),
        ("Paracetamol Tablets 500 mg", ("Paracetamol", 500)),
        ("Calcium Carbonate Tablets 500 mg", ("Calcium carbonate", 500)),
        ("Losartan Potassium Tablets 50 mg B.No. S1 MFG 04/2026 EXP 03/2028", ("Losartan", 50)),
        ("Losartan Potassium", ("Losartan", None)),
        # Another kind of the same medicine must not pass as hers.
        ("Metformin Prolonged-release Tablets 500 mg", ("Metformin prolonged-release", 500)),
    ],
)
def test_code_picks_the_name_and_strength(words, expected):
    assert find_medicine(words, HERS) == expected


@pytest.mark.parametrize(
    ("words", "code"),
    [
        ("Laxative Promesse", "PICTURE_UNCLEAR"),  # what the AI made of a very blurry picture
        ("MedEase", "PICTURE_UNCLEAR"),
        ("", "PICTURE_UNCLEAR"),
        ("500 mg", "PICTURE_UNCLEAR"),
        ("Metformin 500 mg\nGlimepiride 2 mg", "MORE_THAN_ONE"),
        ("Metformin and Glimepiride Tablets", "MORE_THAN_ONE"),
        ("Losartan/Amlodipine Tablets", "MORE_THAN_ONE"),
        ("Losartan 50 mg\nAmlodipine 50 mg", "MORE_THAN_ONE"),
    ],
)
def test_an_unclear_picture_is_never_guessed(words, code):
    with pytest.raises(PortalError) as problem:
        find_medicine(words, HERS)
    assert problem.value.code == code


def test_a_picture_is_read_but_nothing_is_saved_until_she_confirms(client, monkeypatch):
    monkeypatch.setattr(photo, "read_picture", lambda content, request: "Amlodipine Besylate 5 mg")
    answer = client.post("/api/v1/medicines/photo", files={"file": ("a.jpg", JPEG)})
    assert answer.json() == {"name": "Amlodipine", "strength_mg": 5}
    assert client.get("/api/v1/medicines/strips").json() == []


def test_a_wrong_file_and_a_missing_model_are_explained(client):
    def code(content):
        answer = client.post("/api/v1/medicines/photo", files={"file": ("a", content)})
        return answer.json()["error"]["code"]

    assert code(b"%PDF-1.4") == "NOT_A_PICTURE"
    assert code(JPEG) == "PICTURES_OFF"
    assert code(JPEG + b"0" * 10 * 1024 * 1024) == "TOO_LARGE"
