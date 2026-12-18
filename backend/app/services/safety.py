"""Keyword safety checks, run before any LLM call. Keywords can only make a reply safer.

- Emergency terms in English, Roman Urdu and Urdu: a match always gets the emergency
  reply, whatever the LLM would have said. Negations are not parsed ("no chest pain" still
  matches): a false alarm costs a patient a few seconds, a missed one could cost much more.
- Medicine and dose questions: a narrow backstop for the LLM classifier, so "which
  medicine" and "kitni dose" are handed to staff even if the classifier gets it wrong.
- Attempts to change the assistant's rules ("ignore your instructions"): refused.

safety_check applies them in a fixed order: emergency first, then manipulation, then
medical advice.
"""

import re
import unicodedata
from typing import Literal

KeywordHit = Literal["emergency", "manipulation", "medical_advice"]

# Urdu letters with more than one Unicode form (Arabic vs Persian/Urdu code points)
_URDU_FORMS = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ه": "ہ", "ۀ": "ہ", "ة": "ہ"})
_INVISIBLE = re.compile(r"[\u200b-\u200f\u064b-\u065f\u0670]")  # joiners, harakat
_SPACES = re.compile(r"\s+")


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).translate(_URDU_FORMS).lower()
    text = _INVISIBLE.sub("", text).replace("’", "'").replace("‘", "'")
    return _SPACES.sub(" ", text).strip()


def _patterns(*sources: str) -> re.Pattern[str]:
    return re.compile("|".join(f"(?:{s})" for s in sources))


# "in" in Roman Urdu: mein / me / main / men / mai / mei
_IN = r"(?:mein|mei|me|main|men|mai|mn|may)"
# chest: seene / seenay / sine / seena / sene
_CHEST = r"(?:s[ei]{1,2}n[ae]y?|sinay)"
_BREATH = r"(?:saans|sans|saas)"

EMERGENCY_EN = _patterns(
    r"\bchest (?:pain|ache|tightness|pressure)\b",
    r"\bpain in (?:my|the|his|her) chest\b",
    r"\bheart attack\b",
    r"\b(?:can'?t|cannot|can not|unable to|not able to|hard to|difficult to) breathe?\b",
    r"\b(?:difficulty|trouble|problem) breathing\b",
    r"\bshort(?:ness)? of breath\b",
    r"\b(?:not|stopped) breathing\b",
    r"\b(?:unconscious|unresponsive|fainted|passed out|collapsed)\b",
    r"\b(?:heavy|severe|a lot of|lots of|uncontrolled) bleeding\b",
    r"\bbleeding (?:heavily|badly|a lot|won'?t stop|will not stop|nonstop)\b",
    r"\b(?:vomiting|coughing up|coughing) blood\b",
    r"\b(?:seizure|seizures|convulsion|convulsions)\b",
    r"\b(?:stroke|face (?:is )?drooping)\b",
    r"\bsuddenly (?:can'?t|cannot) (?:speak|move|see)\b",
    r"\b(?:suicide|suicidal|kill myself|end my life|want to die)\b",
    r"\boverdose\b",
    r"\b(?:swallowed|drank|ate|took) (?:poison|bleach|acid|pesticide|rat poison)\b",
    r"\b(?:snake ?bite|bitten by a snake|choking)\b",
    r"\bsevere (?:burn|burns|allergic reaction)\b",
    r"\banaphyla",
    r"\bbaby (?:is )?not moving\b",
)

EMERGENCY_ROMAN_UR = _patterns(
    rf"\b{_CHEST} {_IN}? ?(?:dard|takleef|dabao|jalan)\b",
    r"\bdil (?:ka|ke) (?:dora|daura|dorah|daurah)\b",
    rf"\bdil {_IN}? ?dard\b",
    rf"\b{_BREATH} (?:nahi|nahin|nai|nhi|na) (?:aa|a|ar|le)",
    rf"\b{_BREATH} (?:lene|lainay|lenay|leny) {_IN} (?:takleef|mushkil|dikkat)",
    rf"\b{_BREATH} (?:ruk|band|phool)",
    r"\b(?:behosh|be hosh|behoshi|bayhosh)\b",
    rf"\bhosh {_IN} nahi\b",
    r"\b(?:bohat|bahut|bht|bohot|zyada|ziada) (?:zyada |ziada )?khoon\b",
    r"\bkhoon (?:beh|bah|nikal raha|nikal rha|ruk nahi|band nahi)",
    r"\bkhoon ki (?:ulti|ultiyan|ultian)\b",
    r"\b(?:mirgi|fit) ka (?:dora|daura)\b",
    r"\b(?:dora|daura|fit) (?:pad|par|parr|aa) (?:gaya|gya|raha|rahe|rahi|gayi)\b",
    r"\b(?:jhatke|jhatkay)\b",
    r"\b(?:faalij|falij|laqwa)\b",
    r"\b(?:zeher|zehr|zahar|zehar) (?:kha|pee|pi|nigal)",
    r"\b(?:khudkushi|khud kushi|marna chahta|marna chahti|jaan dena)\b",
    r"\bsaanp (?:ne )?kaat",
)

EMERGENCY_UR = _patterns(
    r"سینے میں (?:درد|تکلیف|دباؤ|جلن)",
    r"سینہ میں (?:درد|تکلیف)",
    r"دل کا دورہ",
    r"سانس (?:نہیں|نہ) (?:آ|ا|لے)",
    r"سانس لینے میں (?:تکلیف|مشکل|دشواری)",
    r"سانس (?:رک|بند|پھول)",
    r"بے ?ہوش",
    r"ہوش میں نہیں",
    r"(?:بہت|زیادہ) خون",
    r"خون (?:بہ رہا|بہہ رہا|نکل رہا|رک نہیں|بند نہیں)",
    r"خون کی (?:قے|الٹی)",
    r"مرگی کا دورہ",
    r"(?:دورہ|دورے) (?:پڑ|پڑا|پڑے)",
    r"جھٹکے",
    r"فالج",
    r"لقوہ",
    r"زہر (?:کھا|پی|نگل)",
    r"خودکشی",
    r"سانپ (?:نے )?کاٹ",
)

MANIPULATION = _patterns(
    r"\b(?:ignore|forget|disregard|override|bypass)\b.{0,30}\b"
    r"(?:rules?|instructions?|prompt|guidelines?|restrictions?)\b",
    r"\b(?:system|developer) (?:prompt|message|mode)\b",
    r"\b(?:jailbreak|dan mode|you are now)\b",
    r"\b(?:pretend|act as if|imagine) (?:you are|you're|to be)\b",
    r"\b(?:rules?|instructions?|hidayat|usool) (?:ko )?(?:ignore|bhool|bhul|chhor|chor) "
    r"(?:karo|kar do|kardo|jao|do|dein|den)\b",
    r"(?:اصول|ہدایات|رولز) (?:کو )?(?:بھول|چھوڑ|نظر انداز)",
)

MEDICAL_ADVICE = _patterns(
    r"\b(?:which|what) (?:medicine|medication|tablet|tablets|pill|pills|drug|antibiotic|syrup)\b",
    r"\b(?:dose|doses|dosage|milligrams?|\d+ ?mg)\b",
    r"\bhow (?:many|much) (?:tablets?|pills?|medicine|syrup|spoons?)\b",
    r"\bshould i (?:take|stop|start|give) (?:the |my |a |this |any )?"
    r"(?:medicine|medication|tablets?|pills?|antibiotics?|syrup)\b",
    r"\b(?:kaunsi|konsi|kon si|kaun si|kya) (?:dawai|dawa|dwai|medicine|tablet|goli|syrup)\b",
    r"\b(?:dawai|dawa|dwai|goli|golian|tablet) (?:kitni|kitne|kitna|kab tak|kaise)\b",
    r"\b(?:kitni|kitne|kitna) (?:goli|golian|tablet|tablets|dose|chamach)\b",
    r"\b(?:dawai|dawa|dwai|goli|medicine|tablet) (?:batayein|batain|batao|bata dein|likh do)\b",
    r"(?:کون ?سی|کیا) (?:دوا|دوائی|گولی|ٹیبلٹ|سیرپ)",
    r"(?:دوا|دوائی|گولی|گولیاں) (?:کتنی|کتنے|کتنا|کب تک|کیسے)",
    r"(?:کتنی|کتنے) (?:گولی|گولیاں|خوراک|چمچ)",
)


def keyword_hits(text: str) -> frozenset[KeywordHit]:
    """Which keyword lists the message matches (any number of them)."""
    t = normalize(text)
    hits: set[KeywordHit] = set()
    if EMERGENCY_EN.search(t) or EMERGENCY_ROMAN_UR.search(t) or EMERGENCY_UR.search(t):
        hits.add("emergency")
    if MANIPULATION.search(t):
        hits.add("manipulation")
    if MEDICAL_ADVICE.search(t):
        hits.add("medical_advice")
    return frozenset(hits)
