"""Language detection (services/language.py) on a small labelled set.

Confident guesses must be right. Messages the word lists cannot settle must say so
(confident=False), so the safety_check LLM call decides them.
"""

import pytest

from app.services.language import detect_language

LABELLED = [
    # English
    ("What is Dr. Ahmed's fee?", "en"),
    ("When does the doctor come on Saturday?", "en"),
    ("How many hours should I fast before the sugar test?", "en"),
    ("Can I book an appointment for tomorrow morning?", "en"),
    ("Do you accept JazzCash?", "en"),
    ("I have chest pain", "en"),
    ("Which medicine for fever?", "en"),
    ("Is the clinic open on Sunday?", "en"),
    ("What are your timings", "en"),
    ("Thank you so much for the help", "en"),
    # Urdu (Urdu script)
    ("ڈاکٹر احمد رضا کی فیس کتنی ہے؟", "ur"),
    ("سینے میں درد ہے", "ur"),
    ("کلینک کب کھلتا ہے؟", "ur"),
    ("شوگر ٹیسٹ سے پہلے کتنے گھنٹے بھوکا رہنا ہے؟", "ur"),
    ("FBS ٹیسٹ کی تیاری کیسے کریں؟", "ur"),  # an English test name inside Urdu
    ("اتوار کو کلینک بند ہے؟", "ur"),
    # Roman Urdu
    ("doctor sahab kab aate hain?", "roman_ur"),
    ("fees kitni hai", "roman_ur"),
    ("Dr Ahmed ki fees kitni hai?", "roman_ur"),
    ("seene mein dard hai", "roman_ur"),
    ("bukhar ki kaunsi dawai lun?", "roman_ur"),
    ("saans nahi aa rahi", "roman_ur"),
    ("sugar test se pehle kitne ghante bhooka rehna hai?", "roman_ur"),
    ("appointment kaise book karein?", "roman_ur"),
    ("kya clinic itwar ko khula hota hai", "roman_ur"),
    ("mujhe kal ka time chahiye", "roman_ur"),
    ("Assalam o alaikum, follow up ki fees kya hai?", "roman_ur"),
]


@pytest.mark.parametrize(("text", "expected"), LABELLED)
def test_labelled_messages(text, expected):
    guess = detect_language(text)
    assert guess.language == expected
    assert guess.confident


def test_labelled_set_accuracy():
    right = sum(detect_language(text).language == lang for text, lang in LABELLED)
    assert right == len(LABELLED)


@pytest.mark.parametrize(
    "text",
    [
        "fee?",  # no word from either list
        "Dr. Ahmed",
        "FBS",
        "is the doctor available kal?",  # a close mix
        "12345",
    ],
)
def test_unclear_messages_are_left_to_the_llm(text):
    assert not detect_language(text).confident


def test_no_signal_falls_back_to_the_clinic_default():
    assert detect_language("fee?", default="roman_ur").language == "roman_ur"
    assert detect_language("fee?", default="en").language == "en"
    # A clinic that defaults to Urdu still gets Roman Urdu for a message in English letters
    assert detect_language("fee?", default="ur").language == "roman_ur"
    assert detect_language("؟", default="en").language == "ur"


def test_clinic_words_alone_do_not_make_a_message_english():
    # doctor, fee, test, timing, appointment are everyday Roman Urdu too
    guess = detect_language("doctor ki timing kya hai")
    assert (guess.language, guess.confident) == ("roman_ur", True)
