"""The chat graph.

    retrieve -> grade_context -> generate_answer   (relevant passages found)
                              -> not_in_docs       (none found)

Phase 3 adds detect_language and safety_check in front of retrieve.

Run it with `context=ChatDeps(...)`. Answer text is streamed as custom events
({"token": "..."}); use stream_mode=["custom", "values"] to get tokens and the final state.
"""

from functools import lru_cache

from langgraph.graph import END, START, StateGraph

from app.agents.nodes.generate_answer import generate_answer
from app.agents.nodes.grade_context import grade_context
from app.agents.nodes.not_in_docs import not_in_docs
from app.agents.nodes.retrieve import retrieve
from app.agents.state import ChatDeps, ChatState


def _after_grading(state: ChatState) -> str:
    return "generate_answer" if state.get("context") else "not_in_docs"


@lru_cache
def build_graph():
    graph = StateGraph(ChatState, context_schema=ChatDeps)
    graph.add_node("retrieve", retrieve)
    graph.add_node("grade_context", grade_context)
    graph.add_node("generate_answer", generate_answer)
    graph.add_node("not_in_docs", not_in_docs)

    graph.add_edge(START, "retrieve")
    graph.add_edge("retrieve", "grade_context")
    graph.add_conditional_edges("grade_context", _after_grading, ["generate_answer", "not_in_docs"])
    graph.add_edge("generate_answer", END)
    graph.add_edge("not_in_docs", END)
    return graph.compile()
