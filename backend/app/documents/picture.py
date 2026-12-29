"""Sorts a paper's own words into parts the screen can draw. No AI, and nothing is added.

A line it does not fully understand stays as plain text, so nothing on the paper goes missing.
"""

import re

from app.documents.pdf import flat

# The first match wins. "found" is for every other heading.
STEPS = [
    ("allergy", r"allerg"),
    ("next", r"follow|next|urgent"),
    ("advice", r"advice|food|activity|foot care|low blood|^after|^when you|regular checks"),
    ("vaccine", r"vaccine given"),
    ("medicines", r"medicine|continue|supply|short course"),
    ("background", r"reason|why|symptom|history|came in|conditions|^details|^what is "),
]
MAIN = re.compile(r"^(?:assessment|result|diagnosis)$", re.I)
URGENT = re.compile(r"\bat once\b|\bhelp sooner\b|\bget\s+medical help\b", re.I)
NOTE = re.compile(r"^[HL] = |^(?:Seen|Prescribed|Discharged|Given|Reported) by: ")
# Not after "Dr." or an initial.
SENTENCE_END = re.compile(r"(?<=[a-z0-9%)]{2}[.!?])\s+(?=[A-Z0-9])")

NUMBER = r"\d+(?:\.\d+)?"
FLAG = r"(?: \([HL]\))?"
LAB_ROW = re.compile(
    rf"(?P<name>[A-Za-z][A-Za-z0-9 ()/]*?) (?P<value>{NUMBER})(?: \((?P<flag>[HL])\))?"
    rf"(?: (?P<before>{NUMBER}){FLAG})? (?P<unit>%|[A-Za-z]+/\S.*?)"
    rf" (?P<limit>below {NUMBER}|above {NUMBER}|{NUMBER} - {NUMBER})(?!\S)"
)
AMOUNT = rf"\d[\d./]*{FLAG}"
TWO_AMOUNTS = re.compile(rf"^(.+?) ({AMOUNT}) (\D\S*) ({AMOUNT}) \3$")
TWO_BARE = re.compile(rf"^(.+?) ({AMOUNT}) ({AMOUNT})$")
TWICE_THE_SAME = re.compile(r"^(.+?) (.+) \2$")
LABELS = (
    r"Blood pressure|Pulse|Weight and height|Weight|Heart and lungs|Feet|Ankles|"
    r"Dose|Where given|Batch number"
)
ONE_LABEL = re.compile(rf"^({LABELS}) (.+)$")
THEN_NOT_RECORDED = re.compile(rf"^({LABELS}) (.+) (Not recorded)$")

DOSE = r"\d[\d.,]* mg"
CHANGE = r"Stopped|Started|Increased|Reduced|Decreased|No change"
MEDICINE_DOSE = re.compile(
    rf"^([A-Z][a-z-]+) ({DOSE}) ((?:Once|Twice|Three times|Four times) daily) ?(.*)$"
)
MEDICINE_CHANGE = re.compile(rf"^([A-Z][a-z-]+) ({CHANGE}) (?:({DOSE}) )?(.+)$")
CHANGE_SENTENCE = re.compile(
    rf"^([A-Z][a-z-]+) (increased|reduced|decreased|changed) to ({DOSE}) (.+?)\.?$"
)
NOT_CERTAIN = re.compile(r"\b(?:if|unless|when|until|may|might|consider)\b", re.I)
CHECK = re.compile(r"^(.+?) (Every .+|At every .+|Once a .+)$")
VACCINE = re.compile(r"^(.+) (\d{4}-\d{2}-\d{2}) ([A-Z][a-z]+ \d{4})$")
PLATE = re.compile(
    r"half your plate with (.+?), a quarter with (.+?),? and a quarter with (.+?)\.?$"
)
DAY = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")

HEADERS = [
    ("measured", re.compile(r"^Measurement (Today|On admission)(?: (.+))?$")),
    ("eyes", re.compile(r"^(Right eye) (Left eye)$")),
    ("medicines", re.compile(r"^Medicine (?:Dose How often|Change New)\b.*$")),
    ("vaccine", re.compile(r"^Vaccine Date given Next due$")),
    ("details", re.compile(r"^Detail Record$")),
    ("checks", re.compile(r"^Check How often\b.*$")),
]


def _lab(text: str) -> list[dict]:
    """A laboratory table. Its rows can break over lines, so it is read as one long line."""
    before_day = DAY.search(text.split("range", 1)[0])
    text = re.sub(r"^Test Result.*?Reference range ", "", text)
    items, end = [], 0
    for row in LAB_ROW.finditer(text):
        items += _words(text[end : row.start()])
        end = row.end()
        items.append(
            {
                "type": "range",
                "words": row[0].strip(),
                "name": row["name"],
                "value": row["value"],
                "unit": row["unit"],
                "limit": row["limit"],
                "before": row["before"],
                "before_date": before_day[0] if before_day else None,
                **_on_a_line(float(row["value"]), row["limit"], row["flag"]),
            }
        )
    return items + _words(text[end:])


def _on_a_line(value: float, limit: str, flag: str | None) -> dict:
    """Where the marker and the paper's own range go, from 0 to 100."""
    numbers = [float(n) for n in re.findall(NUMBER, limit)]
    if limit.startswith("below"):
        band, spot, inside = [0, 60], 60 * value / numbers[0], value < numbers[0]
    elif limit.startswith("above"):
        band, spot, inside = [40, 100], 40 * value / numbers[0], value > numbers[0]
    else:
        low, high = numbers
        band, spot = [25, 75], 25 + 50 * (value - low) / ((high - low) or 1)
        inside = low <= value <= high
    # The paper's own H or L decides. Without one, say "inside" only when the numbers agree.
    place = {"H": "above", "L": "below"}.get(flag, "inside" if inside else None)
    return {"band": band, "spot": round(min(97, max(3, spot))), "place": place}


def _row(kind: str, line: str, columns: tuple, heading: str) -> dict | None:
    """One line of a table, or None when it is not certain where the columns split."""
    if kind in ("measured", "eyes"):
        first, second = columns
        if second:
            if m := TWO_AMOUNTS.match(line):
                name, a, b = m[1], f"{m[2]} {m[3]}", f"{m[4]} {m[3]}"
            elif m := (
                TWO_BARE.match(line) or THEN_NOT_RECORDED.match(line) or TWICE_THE_SAME.match(line)
            ):
                name, a, b = m[1], m[2], m[m.lastindex]
            else:
                return None
            if first == "Today":  # the paper puts today first; a picture reads from old to new
                first, a, second, b = second, b, first, a
            sides = [{"label": first, "value": a}, {"label": second, "value": b}]
            return {"type": "eyes" if kind == "eyes" else "compare", "name": name, "sides": sides}
    if kind in ("measured", "details"):
        m = ONE_LABEL.match(line)
        return m and {"type": "fact", "name": m[1], "value": m[2]}
    if kind == "checks":
        m = CHECK.match(line)
        return m and {"type": "check", "name": m[1], "value": m[2]}
    if kind == "vaccine":
        m = VACCINE.match(line)
        return m and {"type": "vaccine", "name": m[1], "date": m[2], "next": m[3]}
    if m := MEDICINE_CHANGE.match(line):
        return _medicine(m[1], m[2], m[3], [m[4]])
    if m := MEDICINE_DOSE.match(line):
        action = (
            "Started" if re.match(r"(?:new medicines?|medicines? started)$", heading, re.I) else ""
        )
        return _medicine(m[1], action, m[2], [m[3], m[4]])
    return None


def _medicine(name: str, action: str, dose: str | None, details: list[str]) -> dict:
    details = [d for d in details if d]
    return {"type": "medicine", "name": name, "action": action, "dose": dose, "details": details}


def _words(text: str, heading: str = "") -> list[dict]:
    """Sentences, each as its own short line."""
    items = []
    for sentence in SENTENCE_END.split(text.strip()):
        if not sentence:
            continue
        change = CHANGE_SENTENCE.match(sentence)
        if change and not NOT_CERTAIN.search(sentence):
            items.append(_medicine(change[1], change[2].capitalize(), change[3], [change[4]]))
        elif NOTE.match(sentence):
            items.append({"type": "note", "text": sentence})
        elif URGENT.search(sentence) or "urgent" in heading.lower():
            items.append({"type": "urgent", "text": sentence})
        elif re.search(r"\bnext visit\b", sentence, re.I) and (day := DAY.search(sentence)):
            items.append({"type": "date", "date": day[0], "text": sentence})
        elif MAIN.match(heading):
            items.append({"type": "main", "text": re.sub(r"^\d+\. ", "", sentence)})
        else:
            items.append({"type": "text", "text": sentence})
    return items


def _bullet(text: str) -> dict:
    if m := PLATE.search(text):
        return {"type": "plate", "text": text, "half": m[1], "quarters": [m[2], m[3]]}
    return {"type": "urgent" if URGENT.search(text) else "tip", "text": text}


def _items(heading: str, text: str) -> list[dict]:
    items: list[dict] = []
    waiting: list[str] = []  # lines of one sentence or bullet, until it ends
    table, columns = "", ()

    def close():
        if waiting:
            words = flat(" ".join(waiting))
            items.extend([_bullet(words[2:])] if words[0] == "•" else _words(words, heading))
            waiting.clear()

    lines = text.split("\n")
    for number, line in enumerate(lines):
        if line.startswith("Test Result"):
            close()
            return items + _lab(flat(" ".join(lines[number:])))
        header = next(((k, m) for k, p in HEADERS if (m := p.match(line))), None)
        if header:
            close()
            table, columns = header[0], header[1].groups()
        elif table and (row := _row(table, line, columns, heading)):
            close()
            items.append(row)
        elif table and line[0].islower() and items and items[-1].get("details"):
            items[-1]["details"][-1] += f" {line}"  # the end of a note in the row above
        else:
            if NOTE.match(line) or re.match(r"•|\d+\. ", line) or table:
                close()
            waiting.append(line)
    close()
    return items


def draw(heading: str, text: str) -> dict:
    step = next((s for s, words in STEPS if re.search(words, heading, re.I)), "found")
    return {"step": step, "items": _items(heading, text)}
