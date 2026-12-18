A patient asked the clinic a question. Below are numbered passages from the clinic's documents.

Decide which passages contain information that answers the question, fully or in part. A passage that only mentions the same topic without answering does not count.

Patient's question:
"""
{{question}}
"""

Passages:
{{passages}}

Reply with JSON only, no other text, in this form:
{"relevant": [1, 3]}

If no passage helps answer the question, reply:
{"relevant": []}
