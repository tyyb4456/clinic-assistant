"""Which language did the patient write in: English, Urdu (اردو) or Roman Urdu?

No LLM needed for most messages:
- Urdu: more Arabic-script letters than Latin ones.
- Roman Urdu vs English: count words from two small lists. Words that are common in both
  ("main", "to", "is", "hi", ...) are in neither list.

When the lists cannot tell (no list word, or a close mix), the guess is marked not
confident and the safety_check LLM call breaks the tie.
"""

import re
from dataclasses import dataclass
from typing import Literal

Language = Literal["en", "ur", "roman_ur"]
LANGUAGES: tuple[Language, ...] = ("en", "ur", "roman_ur")

# Arabic script, including the Urdu letters and presentation forms
_ARABIC_LETTER = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]")
_LATIN_LETTER = re.compile(r"[A-Za-z]")
_LATIN_WORD = re.compile(r"[a-z]+")

ROMAN_URDU_WORDS = frozenset(
    """
    aap ap aapka aapki apka apki apna apni apne hum hamara hamari mera meri mere mujhe mjhe
    tum tera uska uski unka unki yeh ye woh wo kuch koi sab
    hai hain hy hn tha thi thay hoga hogi hon hona hota hoti hotay raha rahi rahe rahay
    kya kia kyun kyon kab kahan kaise kese kaisay kaun kon kaunsi konsi kitna kitni kitne
    kitnay jab tab agar lekin magar aur ya bhi nahi nahin nai na mat sirf bas
    ka ki ke ko se mein mai mei pe par tak liye lie wala wali walay wale sath saath baad
    pehle pehlay pele abhi aaj kal parson subah shaam sham raat din hafta hafte mahina
    karna karein karen kare karo kar karta karti karte kiya kiye diya dena dein den
    lena lein lun loon lu le chahiye chahye chahte chahta chahti sakta sakti sakte
    milega milegi milta milti milna aate aata aati aana ana jana jaana jaate jata jati
    batayein batain batao bataen bata batana bataye dekh dekhna puchna poochna
    sahab sahib sahiba sahb janab ji jee shukriya meharbani barah karam
    dawai dawa dwai bukhar bukhaar dard seene seenay sine saans sans takleef pait sar
    khoon behosh ulti chakkar zukam khansi
    theek thik acha accha achha haan han nahi bohat bahut zyada ziada kam thora thoda
    paise paisay rupay rupaye kharcha muft
    """.split()
)

# Function words and everyday verbs only. Clinic words that Roman Urdu borrows as they are
# (doctor, fee, test, timing, appointment, please, available...) count for neither side.
ENGLISH_WORDS = frozenset(
    """
    what when where which who whom whose why how
    are was were be been being am does did doing done have has had having
    can could would should will shall might must
    you your yours im my mine we our they their them it its this that these those
    the a an of for from with without about into onto at by as than then there here
    and or but not no yes any some every each other much many
    today tomorrow morning evening night
    tell know need want get take give show find
    """.split()
)


@dataclass(frozen=True)
class LanguageGuess:
    language: Language
    confident: bool


def detect_language(text: str, default: Language = "en") -> LanguageGuess:
    """Guess the language of a patient's message. `default` is used when there is no signal."""
    arabic = len(_ARABIC_LETTER.findall(text))
    latin = len(_LATIN_LETTER.findall(text))
    if arabic and arabic >= latin:
        return LanguageGuess("ur", True)

    words = _LATIN_WORD.findall(text.lower().replace("'", ""))
    roman = sum(w in ROMAN_URDU_WORDS for w in words)
    english = sum(w in ENGLISH_WORDS for w in words)

    if roman == english == 0:
        # No signal ("fee?"). A clinic that defaults to Urdu gets Roman Urdu for Latin text.
        if latin and default == "ur":
            return LanguageGuess("roman_ur", False)
        return LanguageGuess(default, False)
    if english == 0:
        return LanguageGuess("roman_ur", True)
    if roman == 0:
        return LanguageGuess("en", True)
    # Both appear: a clear majority wins; otherwise lean to the larger side, not confident
    if roman >= 2 * english:
        return LanguageGuess("roman_ur", True)
    if english >= 2 * roman:
        return LanguageGuess("en", True)
    return LanguageGuess("roman_ur" if roman > english else "en", False)
