"""End a turn that keeps repeating itself, instead of paying for it until the step limit.

A model can get stuck in two ways, both seen with helpers:

- **The same failure.** A reply cut off at its output limit loses its tool arguments, and the
  model sends the same broken call again and again (`write_file` without `content`, 673 times in
  20 minutes); or every search fails the same way because the providers are out of calls.
- **The same call, the same answer.** The model runs the identical call with identical arguments
  and gets the identical result, round after round: four searches 335 times each, one `grep` every
  two seconds. Nothing fails, so nothing else notices.

Before each model call this looks back over the turn's latest rounds (one model reply with tool
calls, then their results). It ends the turn without calling the model when:

- the last `MAX_SAME_FAILURES` rounds all failed the same way (same tools, same error text,
  whatever the arguments), or
- the last `MAX_SAME_REPEATS` rounds made the same calls with the same arguments and got the same
  results, failed or not.

The note names the tool and is marked partial in code (`response_metadata["partial"]`). A
helper's note goes to the lead, which can try another way; the lead's ends its turn. A round with
any change (another call, other arguments, a new result, a success after failures, a person's
message in between) resets both counts, so a retry that fixes its call or a poll whose output
moves is never stopped.

Results compare by their text: a tool result's content blocks carry ids that differ every time.
"""

from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from typing import Any

from langchain.agents.middleware import AgentMiddleware, ModelRequest, ModelResponse
from langchain_core.messages import AIMessage, AnyMessage, ToolMessage

_LOGGER = logging.getLogger(__name__)

#: Rounds in a row that failed the same way before the turn ends.
MAX_SAME_FAILURES = 3
#: Rounds in a row of the same calls with the same results before the turn ends. One more than
#: for failures: a check repeated while waiting can legitimately see no change for a while.
MAX_SAME_REPEATS = 4
FAILURE_STOP_REASON = "repeated_failure"
REPEAT_STOP_REASON = "repeated_call"
#: How much of an error identifies it; arguments echoed after this do not split a streak.
_ERROR_CHARS = 300


def result_text(message: ToolMessage) -> str:
    """What a tool result says, without the per-call ids of its content blocks."""
    content = message.content
    if isinstance(content, str):
        return content
    parts = []
    for block in content:
        if isinstance(block, str):
            parts.append(block)
        elif isinstance(block, dict):
            parts.append(str(block.get("text") or block.get("type") or ""))
    return "\n".join(parts)


@dataclass(frozen=True)
class Round:
    """One model reply's tool calls and what came back."""

    failed: bool
    #: Tool names and the start of each error: the same failure, whatever the arguments.
    failure: tuple[tuple[str, str], ...]
    #: Tool names, arguments and full results, hashed: the same call with the same answer.
    exact: str
    tool: str
    said: str


def _round(call: AIMessage, results: Sequence[ToolMessage]) -> Round:
    texts = {r.tool_call_id: result_text(r) for r in results}
    failed = all(r.status == "error" for r in results)
    failure = tuple(sorted((r.name or "", texts[r.tool_call_id][:_ERROR_CHARS]) for r in results))
    rows = sorted(
        json.dumps(
            [c["name"], c.get("args") or {}, texts.get(str(c.get("id")), "")],
            sort_keys=True,
            default=str,
        )
        for c in call.tool_calls
    )
    exact = hashlib.sha256("\n".join(rows).encode()).hexdigest()
    first = results[-1]  # collected newest first: this is the round's first result
    return Round(failed, failure, exact, first.name or "a tool", texts[first.tool_call_id])


def latest_rounds(messages: Sequence[AnyMessage], limit: int) -> list[Round]:
    """Up to `limit` of the turn's latest complete rounds, newest first. Stops at anything that
    is not a round (a reply without tools, a person's message)."""
    rounds: list[Round] = []
    i = len(messages) - 1
    while i >= 0 and len(rounds) < limit:
        results: list[ToolMessage] = []
        while i >= 0 and isinstance(messages[i], ToolMessage):
            results.append(messages[i])  # type: ignore[arg-type]
            i -= 1
        call = messages[i] if i >= 0 else None
        if not results or not isinstance(call, AIMessage) or not call.tool_calls:
            break
        rounds.append(_round(call, results))
        i -= 1
    return rounds


def _streak(rounds: Sequence[Round], same: Callable[[Round, Round], bool]) -> int:
    count = 0
    for current in rounds:
        if count and not same(current, rounds[0]):
            break
        count += 1
    return count


def repeat_stop(messages: Sequence[AnyMessage]) -> tuple[str, Round, int] | None:
    """(reason, the repeated round, how many) when the turn should end here, else None."""
    rounds = latest_rounds(messages, max(MAX_SAME_FAILURES, MAX_SAME_REPEATS))
    if not rounds:
        return None
    if rounds[0].failed:
        failures = _streak(rounds, lambda a, b: a.failed and a.failure == b.failure)
        if failures >= MAX_SAME_FAILURES:
            return FAILURE_STOP_REASON, rounds[0], failures
    repeats = _streak(rounds, lambda a, b: a.exact == b.exact)
    if repeats >= MAX_SAME_REPEATS:
        return REPEAT_STOP_REASON, rounds[0], repeats
    return None


def stop_note(reason: str, repeated: Round, count: int) -> str:
    said = " ".join(repeated.said.split())[:200]
    if reason == FAILURE_STOP_REASON:
        what = f"`{repeated.tool}` failed {count} times in a row with the same error"
        change = (
            "The call itself needs to change: a smaller piece (write a long file in parts), "
            "another tool, or another way to the same result."
        )
    else:
        what = (
            f"the same `{repeated.tool}` call ran {count} times in a row with the same arguments "
            "and got the same result"
        )
        change = (
            "Running it again cannot give anything new: use what it returned, try a different "
            "call, or report what is missing."
        )
    return (
        f"Stopped: {what}, so it was not run again. It returned: {said}\n"
        f"Everything finished before this is saved. {change}"
    )


class RepeatStop(AgentMiddleware[Any, Any, Any]):
    """Ends the turn when its latest rounds repeat a failure or a call (module doc)."""

    def _stop(self, request: ModelRequest) -> ModelResponse | None:
        found = repeat_stop(request.messages)
        if found is None:
            return None
        reason, repeated, count = found
        _LOGGER.warning("[repeat] %s: %s x%d; ending the turn", reason, repeated.tool, count)
        note = AIMessage(
            content=stop_note(reason, repeated, count),
            response_metadata={"partial": reason},
        )
        return ModelResponse(result=[note])

    def wrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], ModelResponse],
    ) -> ModelResponse:
        return self._stop(request) or handler(request)

    async def awrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
    ) -> ModelResponse:
        return self._stop(request) or await handler(request)
