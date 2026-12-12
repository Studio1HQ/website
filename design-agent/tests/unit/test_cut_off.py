"""A tool call from a reply cut off at the output limit is refused with a fixed tool error; any
other call runs."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import pytest
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from design_agent.middleware.cut_off import CUT_OFF_REPLY, CutOffCallBoundary, cut_off
from design_agent.middleware.guards import model_guards
from design_agent.middleware.repeat_stop import FAILURE_STOP_REASON, repeat_stop


def _reply(meta: dict[str, Any], *ids: str) -> AIMessage:
    calls = [{"name": "write_file", "args": {"file_path": "/w/brief.md"}, "id": i} for i in ids]
    return AIMessage(content="", tool_calls=calls, response_metadata=meta)


@pytest.mark.parametrize(
    ("meta", "expected"),
    [
        ({"finish_reason": "length"}, True),  # Chat Completions (Nebius, OpenAI)
        ({"stop_reason": "max_tokens"}, True),  # Anthropic
        ({"finish_reason": "MAX_TOKENS"}, True),  # Gemini
        ({"status": "incomplete", "incomplete_details": {"reason": "max_output_tokens"}}, True),
        ({"finish_reason": "tool_calls"}, False),
        ({"stop_reason": "tool_use"}, False),
        ({}, False),
    ],
)
def test_each_providers_limit_stop_is_recognised(meta: dict[str, Any], expected: bool) -> None:
    assert cut_off(_reply(meta, "c1")) is expected


def _request(messages: list[Any], call_id: str) -> Any:
    call = {"name": "write_file", "args": {"file_path": "/w/brief.md"}, "id": call_id}
    return SimpleNamespace(tool_call=call, state={"messages": messages}, runtime=None)


async def test_a_call_from_a_cut_off_reply_is_not_run() -> None:
    ran: list[str] = []

    async def handler(request: Any) -> ToolMessage:
        ran.append(request.tool_call["id"])
        return ToolMessage(content="Updated file", tool_call_id=request.tool_call["id"])

    boundary = CutOffCallBoundary()
    history = [HumanMessage(content="write the brief"), _reply({"finish_reason": "length"}, "c1")]
    refused = await boundary.awrap_tool_call(_request(history, "c1"), handler)
    assert ran == []
    assert isinstance(refused, ToolMessage)
    assert refused.status == "error" and refused.content == CUT_OFF_REPLY
    assert refused.tool_call_id == "c1" and refused.name == "write_file"

    # A complete reply's call runs, even after an earlier cut-off one.
    history += [refused, _reply({"finish_reason": "tool_calls"}, "c2")]
    done = await boundary.awrap_tool_call(_request(history, "c2"), handler)
    assert ran == ["c2"] and isinstance(done, ToolMessage) and done.status == "success"


def test_the_refusal_is_fixed_text_so_the_repeat_stop_counts_it() -> None:
    history: list[Any] = [HumanMessage(content="write the brief")]
    for n in range(3):
        call_id = f"c{n}"
        history.append(_reply({"finish_reason": "length"}, call_id))
        refused = CutOffCallBoundary()._refuse(_request(history, call_id))
        assert refused is not None
        history.append(refused)
    found = repeat_stop(history)
    assert found is not None and found[0] == FAILURE_STOP_REASON


def test_every_agent_carries_the_boundary() -> None:
    for lead in (True, False):
        guards = model_guards(role="r", lead=lead, summaries={}, disclosure=None, servers=())
        assert any(isinstance(g, CutOffCallBoundary) for g in guards)
