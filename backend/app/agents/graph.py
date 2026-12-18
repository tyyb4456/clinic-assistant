"""The chat graph.

    detect_language -> safety_check -> handoff      (emergency, medical advice, refused)
                                    -> smalltalk    (greeting, thanks)
                                    -> retrieve -> grade_context -> generate_answer
                                                                 -> not_in_docs

LLM calls per message: safety_check makes one, unless a keyword already decided (then
none); grade_context one; generate_answer one. So 3 for an answered question, 2 for
"not in the documents", 1 for a handoff the keywords missed, 0 for a keyword handoff.

Run it with `context=ChatDeps(...)`. Reply text is streamed as custom events
({"token": "..."}); use stream_mode=["custom", "values"] to get tokens and the final state.
"""

from functools import lru_cache

from langgraph.graph import END, START, StateGraph

from app.agents.nodes.detect_language import detect_language
from app.agents.nodes.generate_answer import generate_answer
from app.agents.nodes.grade_context import grade_context
from app.agents.nodes.handoff import handoff
from app.agents.nodes.not_in_docs import not_in_docs
from app.agents.nodes.retrieve import retrieve
from app.agents.nodes.safety_check import route_after_safety, safety_check
from app.agents.nodes.smalltalk import smalltalk
from app.agents.state import ChatDeps, ChatState


def _after_grading(state: ChatState) -> str:
    return "generate_answer" if state.get("context") else "not_in_docs"


@lru_cache
def build_graph():
    graph = StateGraph(ChatState, context_schema=ChatDeps)
    graph.add_node("detect_language", detect_language)
    graph.add_node("safety_check", safety_check)
    graph.add_node("handoff", handoff)
    graph.add_node("smalltalk", smalltalk)
    graph.add_node("retrieve", retrieve)
    graph.add_node("grade_context", grade_context)
    graph.add_node("generate_answer", generate_answer)
    graph.add_node("not_in_docs", not_in_docs)

    graph.add_edge(START, "detect_language")
    graph.add_edge("detect_language", "safety_check")
    graph.add_conditional_edges(
        "safety_check", route_after_safety, ["handoff", "smalltalk", "retrieve"]
    )
    graph.add_edge("retrieve", "grade_context")
    graph.add_conditional_edges("grade_context", _after_grading, ["generate_answer", "not_in_docs"])
    for last in ("handoff", "smalltalk", "generate_answer", "not_in_docs"):
        graph.add_edge(last, END)
    return graph.compile()
