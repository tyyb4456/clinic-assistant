import re
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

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


class ClinicSettingsUpdate(BaseModel):
    """Only the fields sent are changed. An empty string clears a field."""

    model_config = ConfigDict(extra="forbid")

    default_language: Language | None = None
    handoff_contact: str | None = Field(default=None, max_length=30)
    emergency_message: str | None = Field(default=None, max_length=EMERGENCY_MESSAGE_MAX)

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

    @field_validator("emergency_message")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()
