from pathlib import Path

import pytest

from app.services.ingestion.loaders import LoaderError, check_signature, load_bytes, load_file

SAMPLES = Path(__file__).resolve().parents[1] / "data" / "sample_clinic"


def test_pdf_keeps_page_numbers():
    loaded = load_file(SAMPLES / "fees.pdf")
    assert loaded.page_count == 2
    assert [page.number for page in loaded.pages] == [1, 2]
    assert "Consultation Fees" in loaded.pages[0].text
    assert "Lab Test Rates" in loaded.pages[1].text


def test_docx_headings_and_tables_become_markdown():
    (page,) = load_file(SAMPLES / "appointment_policy.docx").pages
    lines = page.text.splitlines()
    assert "# Appointment and Follow-up Policy" in lines
    assert "## Late Arrival" in lines
    assert "Showing test reports | Within 7 days | Free" in lines
    assert "- A list of the medicines you take now" in lines
    assert page.number is None


def test_txt_with_bom_is_read_as_utf8():
    (page,) = load_bytes("\ufeffکلینک کے اوقات".encode(), ".txt").pages
    assert page.text == "کلینک کے اوقات"


@pytest.mark.parametrize(
    ("data", "extension", "message"),
    [
        (b"%PDF-1.4 not really a pdf", ".pdf", "could not be read"),
        (b"\xff\xfe\x00bad", ".txt", "UTF-8"),
        (b"   \n", ".txt", "no text"),
        (b"\x89PNG", ".png", "not supported"),
    ],
)
def test_unreadable_files_raise_a_clear_error(data, extension, message):
    with pytest.raises(LoaderError, match=message):
        load_bytes(data, extension)


@pytest.mark.parametrize(
    ("data", "extension"),
    [(b"MZ\x90\x00", ".pdf"), (b"%PDF-1.4", ".docx"), (b"\xff\xfe\x00", ".txt")],
)
def test_content_must_match_the_extension(data, extension):
    with pytest.raises(LoaderError):
        check_signature(data, extension)
