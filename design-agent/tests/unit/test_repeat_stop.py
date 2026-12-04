"""The repeat stop: the same failure three rounds running, or the same call with the same result
four rounds running, ends the turn without another model call; any change resets the count."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from langchain.agents.middleware import ModelResponse
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, ToolMessage

from design_agent.middleware.guards import model_guards
from design_agent.middleware.repeat_stop import (
    FAILURE_STOP_REASON,
    MAX_SAME_FAILURES,
    MAX_SAME_REPEATS,
    REPEAT_STOP_REASON,
    RepeatStop,
    repeat_stop,
)

MISSING = (
    "Error invoking tool 'write_file' with kwargs {'file_path': '/workspace/brief.md'} with "
    "error: content: Field required"
)
CAPPED = (
    "web_search could not be served. exa: skipped, monthly cap reached; scrapegraph: skipped, "
    "monthly cap reached"
)
FOUND = '[{"title":"E2B | The Enterprise AI Agent Cloud","url":"https://e2b.dev/"}]'

Call = tuple[str, dict[str, Any], Any, str]  # name, args, content, status


def _round(n: int, *calls: Call) -> list[AnyMessage]:
    """One model reply asking for the calls, then their results."""
    ids = [f"c{n}-{i}" for i in range(len(calls))]
    reply = AIMessage(
        content="",
        tool_calls=[
            {"name": name, "args": args, "id": i}
            for i, (name, args, _, _) in zip(ids, calls, strict=True)
        ],
    )
    results: list[AnyMessage] = [
        ToolMessage(content=content, name=name, tool_call_id=i, status=status)
        for i, (name, _, content, status) in zip(ids, calls, strict=True)
    ]
    return [reply, *results]


def _write(n: int, error: str = MISSING) -> list[AnyMessage]:
    return _round(n, ("write_file", {"file_path": "/workspace/brief.md"}, error, "error"))


def _blocks(text: str, n: int) -> list[dict[str, str]]:
    """A result as MCP tools send it: content blocks whose ids differ on every call."""
    return [{"id": f"lc_{n:032x}", "type": "text", "text": text}]


def _search(n: int, query: str, text: str = FOUND, status: str = "success") -> list[AnyMessage]:
    return _round(n, ("router_web_search", {"query": query}, _blocks(text, n), status))


def _history(*rounds: list[AnyMessage]) -> list[AnyMessage]:
    return [HumanMessage(content="write the brief"), *(m for r in rounds for m in r)]


def test_the_same_failure_three_rounds_running_stops_whatever_the_arguments() -> None:
    ok = _round(0, ("write_file", {"file_path": "/a.md", "content": "x"}, "Updated", "success"))
    found = repeat_stop(_history(ok, _write(1), _write(2), _write(3)))
    assert found is not None
    reason, repeated, count = found
    assert (reason, repeated.tool, count) == (FAILURE_STOP_REASON, "write_file", 3)
    assert repeat_stop(_history(ok, _write(1), _write(2))) is None


def test_failures_compare_by_text_not_by_their_block_ids() -> None:
    # Every search failed the same way; only the blocks' ids differed. Different queries too.
    rounds = [_search(n, f"query {n}", CAPPED, "error") for n in range(MAX_SAME_FAILURES)]
    found = repeat_stop(_history(*rounds))
    assert found is not None and found[0] == FAILURE_STOP_REASON
    assert found[1].said.startswith("web_search could not be served")


def test_the_same_call_with_the_same_answer_stops_after_four_rounds() -> None:
    rounds = [_search(n, 'E2B "E2B Desktop" launch 2026') for n in range(MAX_SAME_REPEATS)]
    assert repeat_stop(_history(*rounds[:-1])) is None
    found = repeat_stop(_history(*rounds))
    assert found is not None
    assert (found[0], found[1].tool, found[2]) == (REPEAT_STOP_REASON, "router_web_search", 4)
    # Four parallel searches repeated as a set count the same way, in any order.
    a, b = (
        ("router_web_search", {"query": "a"}, FOUND, "success"),
        (
            "router_web_search",
            {"query": "b"},
            FOUND,
            "success",
        ),
    )
    pairs = [_round(n, *((a, b) if n % 2 else (b, a))) for n in range(MAX_SAME_REPEATS)]
    assert repeat_stop(_history(*pairs)) is not None


def test_any_change_resets_the_count() -> None:
    same = [_search(n, "q") for n in range(MAX_SAME_REPEATS - 1)]
    # Other arguments.
    assert repeat_stop(_history(*same, _search(9, "another query"))) is None
    # A new result for the same call: a poll whose output moved.
    assert repeat_stop(_history(*same, _search(9, "q", FOUND + " more"))) is None
    # A success after failures.
    fixed = _round(9, ("write_file", {"file_path": "/w.md", "content": "x"}, "Updated", "success"))
    assert repeat_stop(_history(_write(1), _write(2), fixed)) is None
    # A different error.
    assert (
        repeat_stop(_history(_write(1), _write(2, "file_path: Field required"), _write(3))) is None
    )
    # A reply without tools, or a person's note, ends the chain.
    assert (
        repeat_stop([*_history(_write(1), _write(2)), AIMessage(content="ok"), *_write(3)]) is None
    )
    nudged = [*_history(_write(1), _write(2)), HumanMessage(content="write it in parts")]
    assert repeat_stop([*nudged, *_write(3)]) is None
    # One success among parallel failures is progress.
    mixed = _round(3, ("write_file", {}, MISSING, "error"), ("read_file", {}, "text", "success"))
    assert repeat_stop(_history(_write(1), _write(2), mixed)) is None


def test_long_errors_compare_on_their_start_only() -> None:
    # The tail often echoes arguments that differ slightly from try to try.
    head = MISSING + " " * 300
    rounds = [_write(i, head + f"echo {i}") for i in range(MAX_SAME_FAILURES)]
    assert repeat_stop(_history(*rounds)) is not None


async def test_the_stop_ends_the_turn_without_a_model_call() -> None:
    guard = RepeatStop()
    calls: list[Any] = []

    async def handler(request: Any) -> ModelResponse:
        calls.append(request)
        return ModelResponse(result=[AIMessage(content="again")])

    two = SimpleNamespace(messages=_history(_write(1), _write(2)))
    await guard.awrap_model_call(two, handler)  # type: ignore[arg-type]
    assert len(calls) == 1

    three = SimpleNamespace(messages=_history(_write(1), _write(2), _write(3)))
    response = await guard.awrap_model_call(three, handler)  # type: ignore[arg-type]
    assert len(calls) == 1
    [note] = response.result
    assert isinstance(note, AIMessage) and not note.tool_calls
    assert note.response_metadata["partial"] == FAILURE_STOP_REASON
    assert "`write_file` failed 3 times" in str(note.content)
    assert "content: Field required" in str(note.content)

    looped = SimpleNamespace(messages=_history(*[_search(n, "q") for n in range(4)]))
    response = await guard.awrap_model_call(looped, handler)  # type: ignore[arg-type]
    [note] = response.result
    assert note.response_metadata["partial"] == REPEAT_STOP_REASON
    assert "same `router_web_search` call ran 4 times" in str(note.content)
    assert len(calls) == 1


def test_every_agent_carries_the_stop_inside_the_step_budget_and_outside_the_retry() -> None:
    for lead in (True, False):
        names = [
            type(g).__name__
            for g in model_guards(role="r", lead=lead, summaries={}, disclosure=None, servers=())
        ]
        at = names.index("RepeatStop")
        assert names[at - 1] == "StepBudgetMiddleware"
        assert names[at + 1] == "TransientModelRetryMiddleware"
