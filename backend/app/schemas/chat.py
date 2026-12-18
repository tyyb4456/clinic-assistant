from typing import Annotated

from pydantic import BaseModel, StringConstraints

MAX_MESSAGE_LENGTH = 1000


class ChatRequest(BaseModel):
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_MESSAGE_LENGTH)
    ]
