"""Reads the words on a picture of a strip. The AI only copies words; code picks the name."""

import re

from app.ask.ollama import read_picture
from app.core.errors import PortalError
from app.medicines.rules import normalise_name

PICTURE_STARTS = (b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")
MG = {"mcg": 0.001, "µg": 0.001, "mg": 1, "g": 1000}
STRENGTH = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(mcg|µg|mg|g)\b", re.I)
# Words printed after a name. A word that changes the medicine, such as "prolonged", is kept.
AFTER_NAME = set("hydrochloride hcl calcium potassium besylate besilate ip bp usp".split())
UNCLEAR = "I can’t read a medicine name here. Try a closer, brighter picture, or type the name."
REQUEST = "Copy the printed words on this medicine strip. Only the words."


def _name(line: str) -> str:
    before_number = re.split(r"\d", line)[0]  # what follows is the batch, dates and so on
    words = normalise_name(before_number if before_number.strip() else line).split()
    while len(words) > 1 and words[-1] in AFTER_NAME:
        words.pop()
    return " ".join(words)


def find_medicine(text: str, known: list[str]) -> tuple[str, float | None]:
    lines = [line for line in text.splitlines() if _name(line)]
    strengths = {
        round(float(n.replace(",", "")) * MG[u.lower()], 4) for n, u in STRENGTH.findall(text)
    }
    of_known = {k: [ln for ln in lines if k in normalise_name(ln).split()] for k in known}
    of_known = {k: found for k, found in of_known.items() if found}
    is_joined = any(
        re.search(r"[+&]|[a-z] ?/ ?[a-z]|\band\b", ln, re.I)
        for found in of_known.values()
        for ln in found
    )
    if len(strengths) > 1 or len(of_known) > 1 or is_joined:
        raise PortalError(
            "MORE_THAN_ONE",
            "I see more than one medicine or strength. Use a picture of one strip. "
            "If one tablet holds two medicines, show it to your pharmacist.",
        )
    if of_known:
        [(known_name, found)] = of_known.items()
        names = [_name(line) for line in found]
        name = known_name if known_name in names else names[0]
    else:
        # Not one of hers. Only a line that looks like a medicine counts, never just any words.
        likely = [
            ln for ln in lines if STRENGTH.search(ln) or re.search(r"tablet|capsule", ln, re.I)
        ]
        if not likely and not strengths:
            raise PortalError("PICTURE_UNCLEAR", UNCLEAR)
        name = _name((likely or lines or [""])[0])
    if not name:
        raise PortalError("PICTURE_UNCLEAR", UNCLEAR)
    strength = strengths.pop() if strengths else None
    return name[:120].capitalize(), strength if strength and 0.01 <= strength <= 5000 else None


def read_strip(content: bytes, known: list[str]) -> dict:
    """What the strip seems to say. Maya checks it first. The picture is not kept."""
    if not content.startswith(PICTURE_STARTS):
        raise PortalError("NOT_A_PICTURE", "Please choose a picture, such as a JPG or PNG.")
    try:
        text = read_picture(content, REQUEST)
    except PortalError as error:
        raise PortalError(
            "PICTURES_OFF", "I can’t read pictures right now. You can type the name instead.", 503
        ) from error
    name, strength = find_medicine(text, known)
    return {"name": name, "strength_mg": strength}
