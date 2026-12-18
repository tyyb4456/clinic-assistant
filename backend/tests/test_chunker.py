"""Chunking: tables keep their rows whole, Urdu survives, sections and pages are respected."""

from pathlib import Path

import pytest

from app.services.ingestion.chunker import chunk_pages
from app.services.ingestion.loaders import Page, load_file

SAMPLES = Path(__file__).resolve().parents[1] / "data" / "sample_clinic"


def _chunks_containing(chunks, text):
    return [c for c in chunks if text in c.content]


# ── Tables ──
def test_fee_table_is_never_split_mid_row():
    header = "Doctor | Specialty | First Visit | Follow-up"
    rows = [f"Dr. Doctor {i} | Specialty {i} | Rs {1000 + i},000 | Rs {i},500" for i in range(40)]
    page = Page(1, "## Consultation Fees\n\n" + "\n".join([header, *rows]))

    chunks = chunk_pages([page], max_chars=300)

    assert len(chunks) > 1, "the table should need several chunks at this size"
    for row in rows:
        holding = [c for c in chunks if row in c.content.splitlines()]
        assert len(holding) == 1, f"row must be whole in exactly one chunk: {row}"
    for chunk in chunks:
        lines = chunk.content.splitlines()
        assert lines[0] == "Consultation Fees"
        assert lines[1] == header, "every piece of a split table repeats its header row"
        assert len(chunk.content) <= 300


def test_pdf_table_columns_become_one_row_per_line():
    text = (
        "Consultation Fees\n\n"
        "  Doctor             Specialty            First Visit\n"
        "  Dr. Ahmed Raza     General Physician    Rs 2,000\n"
        "  Dr. Sana Malik     Gynecologist         Rs 3,000\n"
    )
    (chunk,) = chunk_pages([Page(1, text)])
    assert "Dr. Ahmed Raza | General Physician | Rs 2,000" in chunk.content.splitlines()


def test_sample_fee_list_keeps_each_doctor_with_the_header_and_page():
    chunks = chunk_pages(load_file(SAMPLES / "fees.pdf").pages)

    (fees,) = _chunks_containing(chunks, "Dr. Ahmed Raza")
    assert "Dr. Ahmed Raza | General Physician | Rs 2,000 | Rs 1,000" in fees.content
    assert "Doctor | Specialty | First Visit | Follow-up" in fees.content
    assert fees.section_title == "Consultation Fees"
    assert fees.page_number == 1

    (lab,) = _chunks_containing(chunks, "Lipid Profile")
    assert "Lipid Profile | Rs 2,200 | Next day" in lab.content
    assert lab.page_number == 2


def test_sample_timings_keep_each_timing_row_whole():
    chunks = chunk_pages(load_file(SAMPLES / "doctor_timings.pdf").pages)
    (schedule,) = _chunks_containing(chunks, "Dr. Sana Malik")
    assert "Dr. Sana Malik | Mon, Wed, Fri | 5:00 PM - 9:00 PM" in schedule.content


# ── Urdu ──
def test_urdu_text_survives_unchanged():
    source = (SAMPLES / "faq_ur.txt").read_text(encoding="utf-8")
    chunks = chunk_pages(load_file(SAMPLES / "faq_ur.txt").pages)
    combined = "\n".join(c.content for c in chunks)

    body_lines = [line for line in source.splitlines() if line and not line.startswith("#")]
    for line in body_lines:
        assert line in combined, f"Urdu line lost or changed: {line}"

    (fee,) = _chunks_containing(chunks, "2,000 روپے")
    assert fee.section_title.endswith("ڈاکٹر احمد رضا کی فیس")
    assert "1,000 روپے" in fee.content


def test_urdu_sentences_split_at_urdu_full_stop():
    sentence = "شوگر کے ٹیسٹ سے پہلے 8 سے 10 گھنٹے کچھ نہ کھائیں۔ "
    page = Page(None, "## ٹیسٹ\n" + sentence * 40)
    chunks = chunk_pages([page], max_chars=300)
    assert len(chunks) > 1
    for chunk in chunks:
        body = chunk.content.split("\n", 1)[1]
        assert body.endswith("کھائیں۔"), "long Urdu text is cut at a sentence end"


# ── Sections, pages, paragraphs ──
def test_each_section_starts_a_new_chunk_with_its_heading():
    text = "# Policy\n\n## Booking\nCall us to book.\n\n## Late Arrival\nPlease be on time."
    chunks = chunk_pages([Page(None, text)])
    assert [c.section_title for c in chunks] == ["Policy > Booking", "Policy > Late Arrival"]
    assert chunks[0].content == "Policy > Booking\nCall us to book."


def test_heading_carries_over_to_the_next_page_but_chunks_do_not():
    pages = [Page(1, "Lab Test Rates\n\nCBC costs Rs 900."), Page(2, "HbA1c costs Rs 1,800.")]
    chunks = chunk_pages(pages)
    assert [(c.page_number, c.section_title) for c in chunks] == [
        (1, "Lab Test Rates"),
        (2, "Lab Test Rates"),
    ]


def test_long_paragraph_is_split_between_lines():
    lines = [f"Line {i}: the clinic accepts cash and cards at the front desk." for i in range(30)]
    chunks = chunk_pages([Page(1, "\n".join(lines))], max_chars=250)
    assert len(chunks) > 1
    for line in lines:
        assert len([c for c in chunks if line in c.content.splitlines()]) == 1


@pytest.mark.parametrize(
    ("line", "is_heading"),
    [
        ("Consultation Fees", True),
        ("Fasting Blood Sugar (FBS)", True),
        ("HbA1c", True),
        ("Please arrive on time", False),
        ("No fasting is needed.", False),
        ("Rs 2,000", False),
        ("- Bring your reports", False),
    ],
)
def test_heading_detection_in_text_without_markup(line, is_heading):
    chunks = chunk_pages([Page(1, f"{line}\nSome body text follows here.")])
    assert (chunks[0].section_title == line) is is_heading


def test_pdf_bullet_glyphs_are_not_mistaken_for_tables():
    text = "Lipid Profile\n\x7f   Do not eat for 10 hours.\n\x7f   You may drink water.\n"
    (chunk,) = chunk_pages([Page(1, text)])
    assert chunk.content == "Lipid Profile\n- Do not eat for 10 hours.\n- You may drink water."


def test_empty_pages_give_no_chunks():
    assert chunk_pages([Page(1, ""), Page(2, "   \n\n")]) == []


def test_token_count_is_estimated():
    (chunk,) = chunk_pages([Page(1, "x" * 400)])
    assert chunk.token_count == 100


@pytest.mark.parametrize("text", ["Version one", "Dr. Ahmed: 9 AM to 1 PM", "Lab Rates\n\n"])
def test_a_short_last_line_is_text_not_a_lost_heading(text):
    (chunk,) = chunk_pages([Page(1, text)])
    assert chunk.content == text.strip()
    assert chunk.section_title is None
