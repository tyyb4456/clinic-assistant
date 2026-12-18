"""Generate the FAKE sample clinic documents in data/sample_clinic/.

Every name, fee, time and phone number here is made up. The generated files are
committed, so this only needs to run again after changing the content below.

    uv run python -m scripts.make_sample_docs
"""

from pathlib import Path

from docx import Document
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Table,
    TableStyle,
)

OUT_DIR = Path(__file__).resolve().parents[1] / "data" / "sample_clinic"
CLINIC = "Demo Clinic"
PHONE = "0300-0000000"  # deliberately not a real number

styles = getSampleStyleSheet()


def _table(rows: list[list[str]]) -> Table:
    table = Table(rows, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8f5e9")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return table


def _bullets(items: list[str]) -> ListFlowable:
    return ListFlowable(
        [ListItem(Paragraph(item, styles["BodyText"])) for item in items], bulletType="bullet"
    )


def _pdf(name: str, story: list) -> None:
    SimpleDocTemplate(
        str(OUT_DIR / name), pagesize=A4, title=name, author=CLINIC, leftMargin=2 * cm
    ).build(story)


def h1(text: str) -> Paragraph:
    return Paragraph(text, styles["Title"])


def h2(text: str) -> Paragraph:
    return Paragraph(text, styles["Heading2"])


def p(text: str) -> Paragraph:
    return Paragraph(text, styles["BodyText"])


def fees() -> None:
    _pdf(
        "fees.pdf",
        [
            h1(f"{CLINIC} Fee Schedule"),
            p("These fees apply from 1 January 2027."),
            h2("Consultation Fees"),
            _table(
                [
                    ["Doctor", "Specialty", "First Visit", "Follow-up"],
                    ["Dr. Ahmed Raza", "General Physician", "Rs 2,000", "Rs 1,000"],
                    ["Dr. Sana Malik", "Gynecologist", "Rs 3,000", "Rs 1,500"],
                    ["Dr. Bilal Hussain", "Pediatrician", "Rs 2,500", "Rs 1,200"],
                    ["Dr. Ayesha Khan", "Dermatologist", "Rs 3,500", "Rs 2,000"],
                    ["Dr. Usman Tariq", "Cardiologist", "Rs 4,000", "Rs 2,000"],
                ]
            ),
            h2("Follow-up Fee"),
            p(
                "The follow-up fee applies to a visit with the same doctor within 14 days of "
                "the first visit. After 14 days the full consultation fee is charged."
            ),
            PageBreak(),
            h2("Lab Test Rates"),
            _table(
                [
                    ["Test", "Price", "Report Time"],
                    ["Complete Blood Count (CBC)", "Rs 900", "Same day"],
                    ["Fasting Blood Sugar (FBS)", "Rs 300", "Same day"],
                    ["HbA1c", "Rs 1,800", "Next day"],
                    ["Lipid Profile", "Rs 2,200", "Next day"],
                    ["Liver Function Test (LFT)", "Rs 2,000", "Next day"],
                    ["Thyroid Profile (TSH, T3, T4)", "Rs 3,000", "2 days"],
                    ["Urine Complete Examination", "Rs 500", "Same day"],
                    ["Ultrasound Abdomen", "Rs 3,500", "Same day"],
                ]
            ),
            h2("Discounts"),
            p("Senior citizens aged 65 and above get 20% off all lab tests."),
            h2("Payment Methods"),
            p("We accept cash, debit and credit cards, JazzCash and Easypaisa."),
        ],
    )


def doctor_timings() -> None:
    _pdf(
        "doctor_timings.pdf",
        [
            h1(f"{CLINIC} Doctor Timings"),
            h2("Doctor Schedule"),
            _table(
                [
                    ["Doctor", "Days", "Timings"],
                    ["Dr. Ahmed Raza", "Monday to Saturday", "9:00 AM - 1:00 PM"],
                    ["Dr. Sana Malik", "Mon, Wed, Fri", "5:00 PM - 9:00 PM"],
                    ["Dr. Bilal Hussain", "Tue, Thu, Sat", "10:00 AM - 2:00 PM"],
                    ["Dr. Ayesha Khan", "Tuesday and Friday", "4:00 PM - 8:00 PM"],
                    ["Dr. Usman Tariq", "Saturday only", "11:00 AM - 3:00 PM"],
                ]
            ),
            h2("Clinic Hours"),
            p(
                "The clinic is open Monday to Saturday, 9:00 AM to 10:00 PM. "
                "It is closed on Sunday."
            ),
            h2("Laboratory Hours"),
            p(
                "Samples are collected every day from 8:00 AM to 8:00 PM. "
                "On Sunday the laboratory is open from 9:00 AM to 1:00 PM only."
            ),
            h2("Public Holidays"),
            p(
                "The clinic is closed on both Eid holidays. In an emergency, go to the nearest "
                "hospital emergency department."
            ),
        ],
    )


def test_preparation() -> None:
    _pdf(
        "test_preparation.pdf",
        [
            h1(f"{CLINIC} Test Preparation"),
            p("Please follow these instructions so your test results are accurate."),
            h2("Fasting Blood Sugar (FBS)"),
            _bullets(
                [
                    "Do not eat anything for 8 to 10 hours before the test.",
                    "You may drink plain water.",
                    "Come to the laboratory between 8:00 AM and 10:00 AM.",
                    "Ask your doctor before the test whether to take your usual morning medicines.",
                ]
            ),
            h2("Lipid Profile"),
            _bullets(
                [
                    "Do not eat anything for 10 to 12 hours before the test.",
                    "You may drink plain water.",
                    "Avoid fried and fatty food the night before.",
                ]
            ),
            h2("HbA1c"),
            p("No fasting is needed. You can come at any time during laboratory hours."),
            h2("Thyroid Profile"),
            p("No fasting is needed. A morning sample is preferred."),
            h2("Ultrasound Abdomen"),
            _bullets(
                [
                    "Do not eat anything for 6 hours before the scan.",
                    "Drink 4 to 5 glasses of water one hour before the scan.",
                    "Do not pass urine until the scan is done; it needs a full bladder.",
                ]
            ),
            h2("Urine Complete Examination"),
            _bullets(
                [
                    "Bring the first urine sample of the morning.",
                    "Use only the clean container given by our laboratory.",
                ]
            ),
        ],
    )


def appointment_policy() -> None:
    doc = Document()
    doc.add_heading("Appointment and Follow-up Policy", level=0)
    doc.add_heading("Booking an Appointment", level=1)
    doc.add_paragraph(
        f"Call or WhatsApp {PHONE} between 9:00 AM and 9:00 PM, Monday to Saturday, "
        "to book an appointment."
    )
    doc.add_paragraph("Walk-in patients are welcome. Patients with an appointment are seen first.")
    doc.add_heading("Cancelling or Rescheduling", level=1)
    doc.add_paragraph(
        "Please cancel or reschedule at least 2 hours before your appointment time, "
        "by phone or WhatsApp."
    )
    doc.add_heading("Late Arrival", level=1)
    doc.add_paragraph(
        "If you are more than 15 minutes late, you will be seen after the next patient."
    )
    doc.add_heading("Follow-up Visits", level=1)
    table = doc.add_table(rows=1, cols=3)
    table.style = "Table Grid"
    for cell, text in zip(table.rows[0].cells, ["Visit", "When", "Fee"], strict=True):
        cell.text = text
    for row in [
        ["Follow-up with the same doctor", "Within 14 days", "Follow-up fee"],
        ["Showing test reports", "Within 7 days", "Free"],
        ["Visit after 14 days", "After 14 days", "Full consultation fee"],
    ]:
        for cell, text in zip(table.add_row().cells, row, strict=True):
            cell.text = text
    doc.add_heading("What to Bring", level=1)
    for item in [
        "Your previous prescriptions and test reports",
        "A list of the medicines you take now",
        "Your appointment number, if you have one",
    ]:
        doc.add_paragraph(item, style="List Bullet")
    doc.save(str(OUT_DIR / "appointment_policy.docx"))


FAQ_UR = f"""# {CLINIC} — اکثر پوچھے جانے والے سوالات

## کلینک کے اوقات
کلینک پیر سے ہفتہ صبح 9 بجے سے رات 10 بجے تک کھلا رہتا ہے۔ اتوار کو کلینک بند ہوتا ہے۔

## اپوائنٹمنٹ کیسے لیں؟
اپوائنٹمنٹ کے لیے {PHONE} پر صبح 9 بجے سے رات 9 بجے تک کال یا واٹس ایپ کریں۔
بغیر اپوائنٹمنٹ کے بھی آ سکتے ہیں، لیکن اپوائنٹمنٹ والے مریضوں کو پہلے دیکھا جاتا ہے۔

## ڈاکٹر احمد رضا کی فیس
پہلا معائنہ: 2,000 روپے
دوبارہ معائنہ (14 دن کے اندر): 1,000 روپے

## شوگر کے ٹیسٹ سے پہلے
شوگر کے ٹیسٹ (FBS) سے پہلے 8 سے 10 گھنٹے کچھ نہ کھائیں۔ سادہ پانی پی سکتے ہیں۔

## ادائیگی کے طریقے
نقد، ڈیبٹ اور کریڈٹ کارڈ، جاز کیش اور ایزی پیسہ قبول کیے جاتے ہیں۔
"""


def faq_ur() -> None:
    (OUT_DIR / "faq_ur.txt").write_text(FAQ_UR, encoding="utf-8")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    fees()
    doctor_timings()
    test_preparation()
    appointment_policy()
    faq_ur()
    for path in sorted(OUT_DIR.iterdir()):
        print(f"{path.name}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
