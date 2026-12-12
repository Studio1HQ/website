"""The template's `design-agent` command, plus a note of what the run spent, for `CliRunner`.

`CliRunner` starts `design-agent ask` as
`python -c "from studio1_worker.agent_cli import main; main()"`. That is the template's own
`design_agent.cli.main`, unchanged, with one listener added on the template's event bus
(`design_agent.harness.events.BUS`) before it starts. The listener sees the same `usage` events
the template's cost meter adds up for its "cost: about $X at list prices" footer, one per model
call. When the command ends, done or failed, it writes what it saw to the file named by
`STUDIO1_SPEND_FILE`, for example:

    {"calls": 12, "usd": 0.8431, "unpriced": 0, "models": ["claude-opus-5-5"],
     "input_tokens": 91000, "output_tokens": 7400}

Nothing in the template changes, and without `STUDIO1_SPEND_FILE` this is exactly
`design-agent`. Only calls on the thread in `STUDIO1_SPEND_THREAD` count, as in the footer.

A model the price table (`config/prices.toml`) does not list is published as unpriced; the
template's meter counts such a call as $0, so its footer can be low. Here one unpriced call makes
the run's dollars unknown (None), never a guess.
"""

from __future__ import annotations

import json
import math
import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

SPEND_FILE_ENV = "STUDIO1_SPEND_FILE"
SPEND_THREAD_ENV = "STUDIO1_SPEND_THREAD"
#: The template's event kind for one model call's usage (`design_agent.harness.events.USAGE`).
USAGE_KIND = "usage"
MAX_NOTE_BYTES = 64 * 1024
MAX_MODELS = 20
MAX_MODEL_CHARS = 120


@dataclass(frozen=True)
class Spend:
    """What one run spent on models. `usd` is at list prices, or None when not known."""

    usd: float | None
    calls: int
    #: The model's name when the run used exactly one, else "".
    model: str = ""
    input_tokens: int = 0
    output_tokens: int = 0


def _count(value: object) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return 0
    return value


def _amount(value: object) -> float | None:
    """A finite number of dollars, zero or more, or None."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value) if math.isfinite(value) and value >= 0 else None


@dataclass
class Tally:
    """Adds up the template's `usage` events for one thread."""

    thread: str | None = None
    calls: int = 0
    usd: float = 0.0
    unpriced: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    models: set[str] = field(default_factory=set)

    def record(self, event: Any) -> None:
        if getattr(event, "kind", None) != USAGE_KIND:
            return
        if self.thread and getattr(event, "thread_id", None) != self.thread:
            return
        data = getattr(event, "data", None)
        data = data if isinstance(data, Mapping) else {}
        self.calls += 1
        usd = _amount(data.get("usd"))
        if usd is not None and data.get("priced") is not False:
            self.usd += usd
        else:
            self.unpriced += 1
        usage = data.get("usage")
        usage = usage if isinstance(usage, Mapping) else {}
        self.input_tokens += _count(data.get("input_tokens")) or _count(usage.get("input_tokens"))
        self.output_tokens += _count(data.get("output_tokens")) or _count(
            usage.get("output_tokens")
        )
        model = data.get("model")
        if isinstance(model, str) and model.strip() and len(self.models) < MAX_MODELS:
            self.models.add(model.strip()[:MAX_MODEL_CHARS])

    def note(self) -> dict[str, Any]:
        return {
            "calls": self.calls,
            "usd": round(self.usd, 6),
            "unpriced": self.unpriced,
            "models": sorted(self.models),
            "input_tokens": self.input_tokens,
            "output_tokens": self.output_tokens,
        }

    def write(self, path: Path) -> None:
        """Owner-only, written whole then moved into place, so a reader never sees half."""
        temp = path.with_name(f".{path.name}.tmp")
        handle = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(handle, "w") as stream:
            json.dump(self.note(), stream)
        os.replace(temp, path)


def read_spend(path: Path) -> Spend | None:
    """The spend note `main` wrote, or None when there is none or it cannot be trusted."""
    try:
        if path.is_symlink() or path.stat().st_size > MAX_NOTE_BYTES:
            return None
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    calls, unpriced = data.get("calls"), data.get("unpriced")
    if isinstance(calls, bool) or not isinstance(calls, int) or calls < 0:
        return None
    if isinstance(unpriced, bool) or not isinstance(unpriced, int) or unpriced < 0:
        return None
    usd = _amount(data.get("usd")) if unpriced == 0 else None
    models = data.get("models")
    names = [m for m in models if isinstance(m, str) and m] if isinstance(models, list) else []
    return Spend(
        usd=None if usd is None else round(usd, 4),
        calls=calls,
        model=names[0][:MAX_MODEL_CHARS] if len(names) == 1 else "",
        input_tokens=_count(data.get("input_tokens")),
        output_tokens=_count(data.get("output_tokens")),
    )


def main() -> None:
    """Run the template's command line; with `STUDIO1_SPEND_FILE` set, also write the note."""
    from design_agent.cli import main as agent_main

    target = (os.environ.get(SPEND_FILE_ENV) or "").strip()
    if not target:
        agent_main()
        return
    from design_agent.harness import events as ev

    tally = Tally(thread=(os.environ.get(SPEND_THREAD_ENV) or "").strip() or None)
    unsubscribe = ev.BUS.subscribe(tally.record)
    try:
        agent_main()
    finally:
        unsubscribe()
        try:
            tally.write(Path(target))
        except OSError:
            pass  # the worker reads a missing note as "spend not known"
