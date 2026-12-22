import re
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.schemas.pilot import EMAIL
from app.services import mailer

Language = Literal["en", "ur", "roman_ur"]

EMERGENCY_MESSAGE_MAX = 500
_PHONE_CHARS = re.compile(r"^\+?[\d\s()-]+$")


class ClinicSettings(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    default_language: Language
    handoff_contact: str | None
    emergency_message: str | None
    notification_email: str | None

    @computed_field
    @property
    def email_configured(self) -> bool:
        """False: the server has no SMTP settings, so alerts are not sent yet."""
        return mailer.is_configured()


class ClinicSettingsUpdate(BaseModel):
    """Only the fields sent are changed. An empty string clears a field."""

    model_config = ConfigDict(extra="forbid")

    default_language: Language | None = None
    handoff_contact: str | None = Field(default=None, max_length=30)
    emergency_message: str | None = Field(default=None, max_length=EMERGENCY_MESSAGE_MAX)
    notification_email: str | None = Field(default=None, max_length=254)

    @field_validator("handoff_contact")
    @classmethod
    def _phone(cls, value: str | None) -> str | None:
        """Patients see it as "call the clinic at ..." and as a call button (tel: link)."""
        if value is None:
            return None
        value = " ".join(value.split())
        if not value:
            return ""
        digits = sum(ch.isdigit() for ch in value)
        if not _PHONE_CHARS.match(value) or not 7 <= digits <= 15:
            raise ValueError("Enter a phone number, e.g. 0300-1234567 or +92 300 1234567")
        return value

    @field_validator("notification_email")
    @classmethod
    def _email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if value and not EMAIL.match(value):
            raise ValueError("Enter one email address, e.g. frontdesk@clinic.com")
        return value

    @field_validator("emergency_message")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()
