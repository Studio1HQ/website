"""A helper's own ceiling: one task wraps up after `HELPER_MODEL_CALLS` model replies, with tools
off and the reply marked partial; the lead's turns have no ceiling below the graph's."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from typing import Any

from langchain.agents.middleware import ModelResponse
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, ToolMessage

from design_agent.middleware.guards import model_guards
from design_agent.middleware.step_budget import (
    DELEGATED_PARTIAL_MARKER,
    HELPER_MODEL_CALLS,
    PARTIAL_STOP_REASON,
    StepBudgetMiddleware,
    replies_this_task,
)


def _rounds(count: int) -> list[AnyMessage]:
    """`count` rounds whose commands all differ, so nothing else would stop them."""
    messages: list[AnyMessage] = []
    for n in range(count):
        call = {"name": "execute", "args": {"command": f"echo {n}"}, "id": f"c{n}"}
        messages.append(AIMessage(content="", tool_calls=[call]))
        messages.append(ToolMessage(content=str(n), name="execute", tool_call_id=f"c{n}"))
    return messages


@dataclass(frozen=True)
class _Request:
    messages: list[AnyMessage]
    state: dict[str, Any] = field(default_factory=dict)
    model: Any = None
    tool_choice: Any = None

    def override(self, **changes: Any) -> _Request:
        return replace(self, **changes)


async def _ask(guard: StepBudgetMiddleware, messages: list[AnyMessage]) -> tuple[Any, list[Any]]:
    seen: list[Any] = []

    async def handler(request: Any) -> ModelResponse:
        seen.append(request)
        return ModelResponse(result=[AIMessage(content="Wrote company.md; pricing is missing.")])

    response = await guard.awrap_model_call(_Request(messages), handler)  # type: ignore[arg-type]
    return response, seen


def test_replies_are_counted_from_the_latest_instruction() -> None:
    task = HumanMessage(content="Research the company.")
    assert replies_this_task([task]) == 0
    assert replies_this_task([task, *_rounds(7)]) == 7
    # A resumed task, or a summarized history, starts the count again.
    resumed = [task, *_rounds(7), HumanMessage(content="Continue."), *_rounds(2)]
    assert replies_this_task(resumed) == 2


async def test_a_helper_wraps_up_at_its_ceiling_with_tools_off() -> None:
    guard = StepBudgetMiddleware(delegated=True, max_model_calls=5)
    task = HumanMessage(content="Research the company.")

    response, seen = await _ask(guard, [task, *_rounds(4)])
    assert seen[0].tool_choice is None, "under the ceiling the call goes through unchanged"
    assert response.result[0].response_metadata.get("partial") is None

    response, seen = await _ask(guard, [task, *_rounds(5)])
    assert seen[0].tool_choice == "none"
    assert "step limit" in str(seen[0].messages[-1].content)
    [note] = response.result
    assert isinstance(note, AIMessage) and not note.tool_calls
    assert note.response_metadata["partial"] == PARTIAL_STOP_REASON
    assert "pricing is missing" in note.text and DELEGATED_PARTIAL_MARKER in note.text


async def test_the_lead_has_no_ceiling_below_the_graphs() -> None:
    guard = StepBudgetMiddleware()
    task = HumanMessage(content="Make the deck.")
    response, seen = await _ask(guard, [task, *_rounds(HELPER_MODEL_CALLS * 3)])
    assert seen[0].tool_choice is None
    assert response.result[0].response_metadata.get("partial") is None


def test_only_helpers_carry_the_ceiling() -> None:
    def budget(lead: bool) -> StepBudgetMiddleware:
        guards = model_guards(role="r", lead=lead, summaries={}, disclosure=None, servers=())
        return next(g for g in guards if isinstance(g, StepBudgetMiddleware))

    assert budget(lead=True).max_model_calls is None
    assert budget(lead=False).max_model_calls == HELPER_MODEL_CALLS
