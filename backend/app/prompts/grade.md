A patient asked the clinic a question, in English, Urdu or Roman Urdu. Below are numbered passages from the clinic's documents, which may be in a different language from the question.

Decide which passages contain information that answers the question, fully or in part. A passage that only mentions the same topic without answering does not count.

Patient's question:
"""
{{question}}
"""
{{english}}
Passages:
{{passages}}

Reply with JSON only, no other text, in this form:
{"relevant": [1, 3]}

If no passage helps answer the question, reply:
{"relevant": []}
