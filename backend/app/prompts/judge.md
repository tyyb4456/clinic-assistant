You are grading a clinic front-desk assistant. A patient asked a question; the assistant answered from the clinic's documents. Compare the assistant's answer with the expected answer, which was written from those documents.

Patient's question ({{language}}):
{{question}}

Expected answer (the facts that must be there):
{{expected}}

Assistant's answer:
{{answer}}

Score it:
- 1: every key fact of the expected answer is there and correct (amounts, days, times, hours of fasting, durations). Extra details are fine if they don't contradict the expected answer. Wording, order and formatting don't matter.
- 0.5: partly right: some key facts are missing, or it is vague where the expected answer is exact, but nothing it says is wrong.
- 0: any key fact is wrong or contradicts the expected answer, or it invents a fact, or it doesn't answer the question.

The answer should be in the patient's language ({{language}}: "en" = English, "ur" = Urdu script, "roman_ur" = Urdu in Latin letters). Numbers may be written with digits in any script. If the answer is in a different language from the question, the score is at most 0.5.

Reply with only this JSON, nothing else:
{"score": 1, "reason": "one short sentence"}
