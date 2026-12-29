"""Words that may mean she needs help now. Used by Ask and by the daily check-in."""

import re

URGENT = re.compile(
    r"chest pain|(?:trouble|difficulty|hard|struggling|can'?t|cannot) (?:to )?breath|"
    r"short(?:ness)? of breath|breathless|\bconfus(?:ed|ion)\b(?! about)|faint(?:ed|ing)|"
    r"unconscious|loss of vision|lost (?:my )?(?:vision|sight)|can(?:'?t|not) see|"
    r"chest (?:\w+ ){0,3}(?:hurt|pain|ach|tight|heavy)|"
    r"(?:pain\w*|tight\w*|pressure|ache|aching|hurts?) (?:in|on|across|inside) (?:my|the) chest|"
    r"catch my breath|heart attack|pass(?:ed|ing) out|black(?:ed|ing) out|"
    r"(?:face|lips?|tongue|throat) (?:\w+ ){0,2}sw[eo]l|"
    r"sw(?:elling|oll?en) (?:\w+ ){0,2}(?:face|lips?|tongue|throat)|widespread rash|"
    r"(?:took|taken|swallowed) (?:\w+ ){0,2}too (?:many|much)|overdos|"
    r"kill(?:ing)? myself|suicid|end my life",
    re.I,
)
