"""Evals: run a fixed set of questions through the chat graph and score the replies.

questions.jsonl   the questions, with the expected behavior and answer
questions.py      reads the file and syncs it into eval_questions for one clinic
run_eval.py       runs every question through the same graph the chat uses (CLI)
judge.py          LLM-as-judge score for answer correctness
metrics.py        behavior accuracy, citation hit rate, refusal rate, latency, cost
"""
