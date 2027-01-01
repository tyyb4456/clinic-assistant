You are checking the search step of a clinic front-desk assistant. A patient asked a question, the system searched the clinic's documents, and the assistant wrote an answer from the passages it found.

Patient's question:
{{question}}

Expected answer (the facts a correct answer needs):
{{expected}}

Passages the search found:
{{passages}}

Assistant's answer:
{{answer}}

The passages, the question and the answers may be in different languages (English, Urdu, Roman Urdu) and may write numbers in different scripts. Compare meaning, not wording.

Give two separate scores.

"found": do the passages contain the facts of the expected answer? Ignore the assistant's answer here.
- 1: every key fact of the expected answer is in the passages.
- 0.5: some key facts are there, others are missing.
- 0: none of the key facts are there.

"grounded": is what the assistant says supported by the passages? Ignore the expected answer here; an answer can be incomplete and still be grounded.
- 1: every fact in the answer is in the passages. Greetings and advice to contact the clinic don't need support.
- 0.5: the main facts are supported, but a smaller detail is not in the passages.
- 0: an important fact (an amount, day, time, name or instruction) is not in the passages or contradicts them.

Reply with only this JSON, nothing else:
{"found": 1, "grounded": 1, "reason": "one short sentence"}
