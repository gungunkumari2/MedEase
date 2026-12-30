"""Reads doses, results and dates out of a paper's own lines. No AI here.

The AI only says which medicines a paper mentions. It garbled values when it was asked for
them too (it wrote 108/68 as "108/6:68"), so every value comes from the text itself.
"""

import re
from datetime import date, datetime

from app.core.models import Action

Sections = list[tuple[str, str]]

# Not a change ("by 50 mg"), and not half of "2,5 mg".
MG = r"(?<![\d.,])(?<!\bby )((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*mg\b(?!/)"
DOSE = re.compile(MG, re.I)
NEW_DOSE = re.compile(rf"\bto\s+{MG}", re.I)  # "from 50 mg to 100 mg"
HOW_OFTEN = re.compile(
    r"\b(?:once|twice|(?:one|two|three|four|\d) times)\s+(?:daily|a day|weekly|a week)\b", re.I
)
TIMING = re.compile(
    r"\bwith (?:meals|food)\b|\b(?:before|after) (?:meals|food|breakfast)\b|"
    r"\bat (?:night|bedtime)\b|\bmorning\b|\bevening\b",
    re.I,
)
DAYS = re.compile(r"\bfor (\d+) days\b", re.I)
# "Hold for 3 days" is a pause, not a short course. The list has no word for it, so it is left out.
PAUSE = re.compile(
    r"\b(?:hold|held|paus\w+|withh[eo]ld|skip\w*|omit\w*|suspend\w*|stop\w*|"
    r"(?:do not|don['’]t) (?:take|use))\b(?:\s+[\w-]+){0,2}?(?:\s+[\d.,]+\s*mg)?"
    r"\s+for\s+(?:\w+\s+){1,2}(?:days?|weeks?|months?)\b",
    re.I,
)
ACTIONS = [
    (Action.STARTED, re.compile(r"(?<!not )\b(?:started again|restart(?:ed)?)\b.*\d\s*mg\b", re.I)),
    (
        Action.STOPPED,
        re.compile(
            r"(?<!not )(?<!never )(?<!n['’]t )\b(?:stopped|stop(?!.*\bif\b))\b|"
            r"\b(?:do not|don['’]t) (?:take|continue)\b|\bdiscontinued\b",
            re.I,
        ),
    ),
    (
        Action.CONTINUED,
        re.compile(r"\bnot? changed?\b|\bunchanged\b|\bcontinued?\b|\bas before\b", re.I),
    ),
    (Action.STARTED, re.compile(r"\bstart(?:ed)?\b", re.I)),
    (
        Action.CHANGED,
        re.compile(r"\b(?:increased|reduced|decreased|lowered|raised|changed)\b", re.I),
    ),
]
RESULTS = {
    "HbA1c": (
        re.compile(r"\bHbA1c\s+(\d+(?:\.\d+)?)\s*(?:\([HL]\)\s*)?[\d.]*\s*(?:\([HL]\)\s*)?%"),
        "%",
    ),
    "LDL cholesterol": (
        re.compile(
            r"\bLDL cholesterol\s+(\d+)\s*(?:\([HL]\)\s*)?\d*\s*(?:\([HL]\)\s*)?mg/dL", re.I
        ),
        "mg/dL",
    ),
    "Blood pressure": (re.compile(r"\bBlood pressure\s+(\d{2,3}/\d{2,3})\s*mmHg", re.I), "mmHg"),
}
CLAUSE = re.compile(r"[,;]|\b(?:and|but|then)\b", re.I)
NEXT_VISIT = re.compile(
    r"\b(?:visit|return|appointment|review)\b[^.\n]*?(\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]+ \d{4})",
    re.I,
)


def _statements(sections: Sections):
    for heading, text in sections:
        for line in re.split(r"\n|(?<=\.)\s+", text):
            if line.strip():
                yield heading, line.strip()


def read_medicines(sections: Sections, names: list[str]) -> list[dict]:
    """The first line that gives an instruction about each named medicine."""
    found = []
    for name in dict.fromkeys(n.strip().lower() for n in names if n.strip()):
        others = [n.strip().lower() for n in names if n.strip().lower() not in ("", name)]
        for heading, line in _statements(sections):
            start = re.search(rf"\b{re.escape(name)}\b", line, re.I)
            if not start:
                continue
            # A line can list several medicines; read only as far as the next one.
            part = whole = line[start.start() :]
            for other in others:
                part = re.split(rf"\b{re.escape(other)}\b", part, flags=re.I)[0]
            if part != whole:  # "..., stop" just before the next name belongs to that name
                part = part[: max((c.start() for c in CLAUSE.finditer(part)), default=len(part))]
            before = max((c.end() for c in CLAUSE.finditer(line, 0, start.start())), default=0)
            fact = _instruction(heading, line, line[before : start.start()] + part)
            if fact:
                found.append({"medicine": name.capitalize(), "quote": line, **fact})
                break
    return found


def _action(text: str) -> Action | None:
    return next((action for action, words in ACTIONS if words.search(text)), None)


def _instruction(heading: str, line: str, part: str) -> dict | None:
    if PAUSE.search(part):
        return None
    new = NEW_DOSE.search(part)
    now = part[new.start() :] if new else part  # after "to", so an old dose is left behind
    dose, often = new or DOSE.search(part), HOW_OFTEN.search(now)
    timing, days = TIMING.search(now), DAYS.search(part)
    # Its own clause first ("Losartan stopped, then ..."), then its part, then a shared verb.
    first = CLAUSE.split(part)[0]
    action = _action(part) if "again" in part.lower() else _action(first) or _action(part)
    if action is None and not dose:
        action = _action(line)
    if "told by the patient" in heading.lower():
        action = Action.REPORTED
    elif days and _action(first) is not Action.STOPPED:
        action = Action.COURSE
    elif action is None and dose:
        action = (
            Action.STARTED if re.search(r"\b(?:started|new)\b", heading, re.I) else Action.CHANGED
        )
    if action is None or (action in (Action.CHANGED, Action.STARTED) and not dose):
        return None  # only a mention, such as a side effect
    if action is Action.STOPPED:
        return {"action": action}
    return {
        "action": action,
        "dose_mg": float(dose[1].replace(",", "")) if dose else None,
        "how_often": often[0].lower() if often else "",
        "timing": timing[0].lower() if timing else "",
        "days": int(days[1]) if days else None,
    }


def read_results(sections: Sections) -> list[dict]:
    found = []
    for test, (pattern, unit) in RESULTS.items():
        for _, line in _statements(sections):
            if match := pattern.search(line):
                found.append({"test": test, "value": match[1], "unit": unit, "quote": line})
                break
    return found


def read_next_visit(sections: Sections, paper_date: date) -> dict | None:
    for _, line in _statements(sections):
        if match := NEXT_VISIT.search(line):
            for pattern in ("%Y-%m-%d", "%d %B %Y", "%d %b %Y"):
                try:
                    day = datetime.strptime(match[1], pattern).date()
                except ValueError:
                    continue
                if day > paper_date:
                    return {"date": day, "quote": line}
    return None
