"""A tool call from a reply the output limit cut off is never run.

When a reply reaches the model's output limit, the provider stops mid-word. If the model was
writing a tool call, its arguments are whatever came out before the stop, and either kind of
result is bad:

- an argument is missing (`write_file` without `content`), so the call fails on validation with
  an error that does not say why, and the model sends the same call again;
- the arguments still parse, cut short (a brief that ends mid-sentence), so the tool runs and a
  half file is saved as if it were whole, with nothing to say so.

This boundary looks at the reply that asked for the call. When the provider says it stopped at
the limit, the call is not run: the model gets a tool error saying its reply was cut off and to
send less in one call (a long file in parts). The text is fixed, so a model that keeps trying
the same oversized call is stopped by `repeat_stop` after three rounds.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable, Sequence
from typing import Any

from langchain.agents.middleware import AgentMiddleware, ToolCallRequest
from langchain_core.messages import AIMessage, AnyMessage, ToolMessage
from langgraph.types import Command

_LOGGER = logging.getLogger(__name__)

CUT_OFF_REPLY = (
    "Not run: your reply reached the model's output limit before this call was complete, so its "
    "arguments are cut off and nothing was done. Send less in one call: write a long file in "
    "parts (write the first part, then add each next part with edit_file), or shorten it."
)
#: How each provider says a reply stopped at its output limit.
_LIMIT_REASONS = frozenset({"length", "max_tokens", "MAX_TOKENS", "max_output_tokens"})


def cut_off(message: AIMessage) -> bool:
    """Whether the provider stopped this reply at its output limit (Chat Completions, Anthropic,
    Gemini or the Responses API)."""
    meta = message.response_metadata or {}
    reasons = [meta.get("finish_reason"), meta.get("stop_reason")]
    details = meta.get("incomplete_details")
    if isinstance(details, dict):
        reasons.append(details.get("reason"))
    return any(isinstance(r, str) and r in _LIMIT_REASONS for r in reasons)


def asking_reply(messages: Sequence[AnyMessage], call_id: str) -> AIMessage | None:
    """The reply that asked for the call `call_id`: the latest one naming it."""
    for message in reversed(messages):
        if isinstance(message, AIMessage) and any(
            c.get("id") == call_id for c in message.tool_calls
        ):
            return message
    return None


class CutOffCallBoundary(AgentMiddleware[Any, Any, Any]):
    """Returns a tool error instead of running a call from a cut-off reply (module doc)."""

    def _refuse(self, request: ToolCallRequest) -> ToolMessage | None:
        state = request.state
        messages = state.get("messages") if isinstance(state, dict) else None
        call_id = str(request.tool_call.get("id") or "")
        reply = asking_reply(messages or [], call_id)
        if reply is None or not cut_off(reply):
            return None
        name = str(request.tool_call.get("name") or "")
        _LOGGER.warning("[cut-off] %s came from a reply cut off at the output limit; not run", name)
        return ToolMessage(content=CUT_OFF_REPLY, tool_call_id=call_id, name=name, status="error")

    def wrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], ToolMessage | Command[Any]],
    ) -> ToolMessage | Command[Any]:
        return self._refuse(request) or handler(request)

    async def awrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], Awaitable[ToolMessage | Command[Any]]],
    ) -> ToolMessage | Command[Any]:
        return self._refuse(request) or await handler(request)
