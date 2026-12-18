from app.services.retrieval.hybrid import RetrievedChunk


def format_passages(chunks: list[RetrievedChunk]) -> str:
    """Numbered passages for a prompt: [1] (Fee Schedule, page 1) ..."""
    blocks = []
    for number, chunk in enumerate(chunks, start=1):
        source = chunk.document_title
        if chunk.page_number is not None:
            source += f", page {chunk.page_number}"
        blocks.append(f"[{number}] ({source})\n{chunk.content.strip()}")
    return "\n\n".join(blocks)
