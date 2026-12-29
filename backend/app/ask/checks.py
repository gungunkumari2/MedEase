"""Checks AI wording against the passages it was given, before Maya sees it."""

import re

NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
# "one" is left out: it is usually not a number ("one of your papers").
WORD_NUMBERS = {
    "two": "2",
    "three": "3",
    "four": "4",
    "five": "5",
    "six": "6",
    "seven": "7",
    "eight": "8",
    "nine": "9",
    "ten": "10",
    "twelve": "12",
}
MONTHS = (
    "january february march april may june july august september october november december"
).split()
# Wording that tells her what to do, rather than what her papers say.
ORDER = (
    r"(?:take|stop|skip|start|double|halve|combine|split|increase|reduce|continue|"
    r"keep (?:taking|using|on))"
)
DIRECTIVE = re.compile(
    r"\b(?:you (?:should|can|could|may|must|need to)|it(?:'s| is) (?:safe|ok|okay|fine) to|"
    r"i (?:recommend|suggest|advise))\s+(?:\w+\s+){0,2}"
    rf"{ORDER}\b|"
    # "You'll take" makes an old course sound like today's.
    r"\byou(?:['’]ll| will| are going to) (?:take|stop|start)\b|"
    # A sentence that opens with an order: "Stop taking it."
    rf"(?:^|[.!?:\n]\s*)(?:please\s+)?(?:(?:do not|don['’]t|never)\s+)?{ORDER}\b",
    re.I,
)


def numbers_in(text: str) -> set[str]:
    found = {n.replace(",", "") for n in NUMBER.findall(text)}
    for iso in re.findall(r"\d{4}-\d{2}-\d{2}", text):
        year, month, day = iso.split("-")
        found |= {year, str(int(month)), str(int(day))}
    found |= {WORD_NUMBERS[w] for w in re.findall(r"[a-z]+", text.lower()) if w in WORD_NUMBERS}
    return found


def _months_in(text: str) -> set[str]:
    # "may" is usually the verb, so it only counts next to a number.
    lowered = text.lower()
    found = {m for m in MONTHS if m != "may" and re.search(rf"\b{m}\b", lowered)}
    if re.search(r"\b\d{1,2} may\b|\bmay \d", lowered):
        found.add("may")
    for iso in re.findall(r"\d{4}-(\d{2})-\d{2}", text):
        if 1 <= int(iso) <= 12:
            found.add(MONTHS[int(iso) - 1])
    return found


def problem_with(answer: str, passages: str, medicines: set[str]) -> str | None:
    """Return why the wording cannot be shown, or None if it passes."""
    if extra := numbers_in(answer) - numbers_in(passages):
        return f"numbers not in the passages: {sorted(extra)}"
    if extra := _months_in(answer) - _months_in(passages):
        return f"months not in the passages: {sorted(extra)}"
    lowered, given = answer.lower(), passages.lower()
    if extra := {m for m in medicines if m in lowered and m not in given}:
        return f"medicines not in the passages: {sorted(extra)}"
    if re.search(r"\bpassages?\b|\[\d", answer, re.I):
        return "talks about passages"
    # No paper gives her target as a number, so a number beside "target" is a mix-up.
    if re.search(r"\b(?:target|goal)\b[^.;]*\d|\d[^.;]*\b(?:target|goal)\b", answer, re.I):
        return "gives a number as a target"
    if DIRECTIVE.search(answer):
        return "tells her what to do"
    return None
