import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.alias_generators import to_camel

EMAIL = re.compile(r"^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$")
_PHONE = re.compile(r"^\+?\d{10,15}$")
_PHONE_SEPARATORS = re.compile(r"[\s\-.()]")

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]


class PilotRequestIn(BaseModel):
    """The landing page's "Book a free pilot" form. Same rules as PilotForm.tsx."""

    model_config = ConfigDict(alias_generator=to_camel, extra="forbid")

    clinic_name: Name
    name: Name
    contact: Annotated[str, StringConstraints(strip_whitespace=True, max_length=254)]
    doctors: Literal["1", "2-5", "6+"]
    message: str | None = Field(default=None, max_length=1000)

    @field_validator("contact")
    @classmethod
    def _email_or_phone(cls, value: str) -> str:
        if not EMAIL.match(value) and not _PHONE.match(_PHONE_SEPARATORS.sub("", value)):
            raise ValueError("Enter an email address or a phone number with 10 to 15 digits")
        return value
