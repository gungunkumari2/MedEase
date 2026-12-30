"""Words that may mean she needs help now. Used by Ask and by the daily check-in."""

import re

# A phone types ’ where a laptop types ', so both count.
URGENT = re.compile(
    r"chest pain|(?:trouble|difficulty|hard|struggling|can['’]?t|cannot|unable|not able) "
    r"(?:(?:to|in|with) )?breath|"
    r"breathing (?:is|has become) (?:\w+ )?(?:hard|difficult)|"
    r"short(?:ness)? of breath|breathless|\bconfus(?:ed|ion)\b(?! about)|faint(?:ed|ing)|"
    r"unconscious|loss of (?:vision|sight)|lost (?:my )?(?:vision|sight)|can(?:['’]?t|not) see|"
    r"chest (?:\w+ ){0,3}(?:hurt|pain|ach|tight|heavy)|"
    r"(?:pain\w*|tight\w*|pressure|ache|aching|hurts?) (?:in|on|across|inside) (?:my|the) chest|"
    r"catch my breath|heart attack|pass(?:ed|ing) out|black(?:ed|ing) out|"
    r"(?:face|lips?|tongue|throat) (?:\w+ ){0,2}sw[eo]l|"
    r"sw(?:elling|oll?en) (?:\w+ ){0,2}(?:face|lips?|tongue|throat)|widespread rash|"
    r"(?:took|taken|swallowed) (?:\w+ ){0,2}too (?:many|much)|overdos|"
    r"kill(?:ing)? myself|suicid|end my life|want to die|"
    r"having a (?:stroke|seizure|fit)\b|(?:face|mouth) (?:\w+ ){0,2}droop|"
    r"vomit\w* (?:\w+ ){0,2}blood|cough\w* (?:up )?(?:\w+ )?blood|"
    # The check-in calls these urgent too.
    r"\bshak(?:y|ing)\b[^.?!]{0,30}\bsweat|\bsweat\w*\b[^.?!]{0,30}\bshak(?:y|ing)\b|"
    r"\b(?:new|sudden\w*|seeing|i see)\b (?:\w+ ){0,3}(?:floaters|flashes)",
    re.I,
)
