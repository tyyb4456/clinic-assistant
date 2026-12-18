import json
from collections.abc import Iterator
from typing import Any

_decoder = json.JSONDecoder()


def json_objects(reply: str) -> Iterator[dict[str, Any]]:
    """Every JSON object in a model's reply, in order, ignoring any text around them
    (models add ```json fences or a sentence despite being told not to)."""
    start = reply.find("{")
    while start != -1:
        try:
            value, end = _decoder.raw_decode(reply, start)
        except ValueError:
            start = reply.find("{", start + 1)
            continue
        if isinstance(value, dict):
            yield value
        start = reply.find("{", end)
