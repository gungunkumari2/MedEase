"""Helps her find her way around the app. Plain code, so it answers at once."""

import re

ASKING = re.compile(
    r"^(?:please )?(?:(?:how|where) (?:do|can|should) i (?:open|find|see|look at|read|add|upload|"
    r"put|print|write|save|remove|delete|check)|where (?:is|are)|open (?:my|the)|go to|take me to|"
    r"i (?:want|need|would like) to (?:open|add|upload|print|write|check))\b",
    re.I,
)
# The first match wins, so the more exact ones come first.
PLACES = [
    (
        r"\bremind\w*\b",
        ("/medicines", "My medicines"),
        "On My medicines you can make a daily reminder for your calendar. For your visit, open My "
        "visit and press “Remind me the day before”.",
    ),
    (
        r"\bvaccin\w*|\bhealth card\b|\bprofile\b",
        ("/card", "My health card"),
        "Your allergies, conditions, vaccines and dates to remember are together on this card.",
    ),
    (
        r"\bcheck-?in\b|\bdiary\b|\bhow i feel\b|\bblood pressure (?:diary|reading)",
        ("/today", "How are you today?"),
        "You can write down how you feel each day here. It takes one minute.",
    ),
    (
        r"\b(?:add|upload|put)\b.*\b(?:papers?|pdf|reports?|files?|prescriptions?)\b",
        ("/papers", "My papers"),
        "Open My papers and press the green button, “Add a new paper”. Then choose the PDF file. "
        "I will show you what I found, and nothing changes until you say it matches.",
    ),
    (
        r"\bprint\b|\bdoctor'?s? (?:page|sheet)\b",
        ("/visit/sheet", "Page for my doctor"),
        "There is one page with everything your doctor may want to see. Open it and press Print.",
    ),
    (
        r"\b(?:strips?|tablets?|medicines?|pills?)\b",
        ("/medicines", "My medicines"),
        "Your medicines are here. To check a strip, press “Check a strip” and type its name, "
        "or add a picture of it on Ask a question.",
    ),
    (
        r"\b(?:results?|sugar|cholesterol|pressure|tests?)\b",
        ("/results", "My results"),
        "Your sugar, cholesterol and blood pressure are here, from one visit to the next.",
    ),
    (
        r"\b(?:visits?|appointments?|questions?)\b",
        ("/visit", "My next visit"),
        "Your next visit is here, with how to get ready and the questions you saved.",
    ),
    (
        r"\b(?:history|allerg\w+|illness\w*|family|symptoms?|habits?)\b",
        ("/history", "My history"),
        "This is where you write things yourself, such as an allergy or how you have been feeling.",
    ),
    (
        r"\b(?:papers?|pdf|reports?|prescriptions?|notes?)\b",
        ("/papers", "My papers"),
        "All your papers are here. Open one to read it, or have it explained in plain words.",
    ),
]
ALL_PLACES = [
    ("/medicines", "My medicines"),
    ("/papers", "My papers"),
    ("/results", "My results"),
    ("/visit", "My next visit"),
    ("/history", "My history"),
    ("/card", "My health card"),
    ("/today", "How are you today?"),
    ("/letter", "Letter to my daughter"),
]
DAUGHTER = re.compile(
    r"\b(?:tell|write|letter|update|message)\b.*\bdaughter\b|\bdaughter\b.*\b(?:letter|update)\b",
    re.I,
)
TEXT_SIZE = re.compile(
    r"\b(?:text|letters?|words?|font|writing)\b.*\b(?:big|small|larg|tiny)|"
    r"\b(?:bigger|larger|smaller) (?:text|letters|words|font|writing)\b",
    re.I,
)
THIS_APP = (
    r"(?:medease|(?:this|the|your|medease) (?:app|application|website|web ?site|site|portal))"
)
OVERVIEW = re.compile(
    rf"\b(?:overview|summary|introduction|tour|about|explain|describe|introduce)\b"
    rf"(?: (?:of|to|about|me))* {THIS_APP}[\s!.?]*$|"
    rf"\bwhat (?:is|does|can) {THIS_APP}(?: (?:do|for|about))?[\s!.?]*$",
    re.I,
)
NAME = r"(?: (?:maya|medease|there|friend))?[\s!.,]*$"
HELLO = re.compile(rf"^(?:hi|hello|hey|namaste|good (?:morning|afternoon|evening)){NAME}", re.I)
THANKS = re.compile(rf"^(?:thanks?|thank you|dhanyabad)(?: (?:so|very) much)?{NAME}", re.I)
TOUR = re.compile(
    r"^(?:please )?help(?: me)?[\s!.?]*$|\bshow me around\b|\bwhat can (?:you|i) do(?: here)?\?*$|"
    r"^who are you|"
    r"\bhow (?:do|can|should) i use (?:this|the|medease)(?: (?:app|website|site|page))?\?*$",
    re.I,
)


def _reply(answer: str, places: list[tuple[str, str]] = ()) -> dict:
    links = [{"to": to, "name": name} for to, name in places]
    return {"kind": "guide", "answer": answer, "sources": [], "links": links}


def guide(question: str) -> dict | None:
    """An answer about the app itself, or None when the question is about her health."""
    question = question.strip().replace("’", "'")
    if HELLO.search(question):
        return _reply("Namaste! Ask me about your medicines, your results or your next visit.")
    if THANKS.search(question):
        return _reply("You are welcome. Ask me anything else, any time.")
    if OVERVIEW.search(question):
        return _reply(
            "MedEase helps you understand your health papers. It keeps them private, and "
            "explains them in everyday words.\n"
            "You can check an old medicine strip, read a paper, and get ready for your "
            "next visit. You can also ask me a question any time.\n"
            "I show what your papers say. Decisions are for you and your doctor.",
            [ALL_PLACES[0], ALL_PLACES[1], ALL_PLACES[3]],
        )
    if TOUR.search(question):
        return _reply(
            "I am a computer helper, not a doctor. "
            "I answer questions from your own papers, and I can show you where things are. "
            "Press one of these to open it. If you feel very unwell, get medical help first.",
            ALL_PLACES,
        )
    if DAUGHTER.search(question):
        return _reply(
            "I can help you write to her. You choose what she should know, and I make a letter "
            "from your own papers. Nothing is sent: you share or print it yourself.",
            [("/letter", "Letter to my daughter")],
        )
    if TEXT_SIZE.search(question):
        return _reply(
            "On a computer, hold Ctrl (Command on a Mac) and press + for bigger letters, or − for "
            "smaller. On a phone, spread two fingers on the page."
        )
    if ASKING.search(question):
        for words, place, answer in PLACES:
            if re.search(words, question, re.I):
                return _reply(answer, [place])
    return None
