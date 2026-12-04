"""What one run used, for the `agent_usage` table, and the dollar caps checked before a run.

Model spend comes from the runner (`runners.TurnResult.spend`, filled by `agent_cli.py`).

Search calls come from the router's usage log, `usage.jsonl`, which gets one line per provider
call: from the agent's searches (through the router's MCP server, a separate process) and from
the worker's own enrichment lookups (in this process). The Slack design app can use the same
router in the same minutes, so time alone cannot say which calls were this run's. Two things do:

- the log is append-only, so the lines written between the start and the end of the run are
  read by their position in the file (`SearchCalls`), and
- of those, only lines whose `context` is the lead's thread id count. The enrichment step passes
  it itself; the agent is asked to in its prompt (`events.prompt_for`).

A line with no context, or another one, is never counted: a search the agent made without the
thread id is missing from the count rather than guessed. A log that shrank or cannot be read
gives no search rows at all.
"""

from __future__ import annotations

import json
import logging
import math
from collections import Counter
from collections.abc import Callable, Iterable, Mapping
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

from studio1_router.config import ConfigError
from studio1_router.providers import ALL as PROVIDERS
from studio1_router.router import Router
from studio1_worker.agent_cli import Spend
from studio1_worker.queue import UsageRow

_LOGGER = logging.getLogger(__name__)

#: India has kept UTC+05:30 all year since 1945, so a fixed offset is the calendar's own.
KOLKATA = timezone(timedelta(hours=5, minutes=30), "Asia/Kolkata")
#: The dashboard's bounds for a dollar cap (`CAP_LIMITS` in the website's schema.ts).
USD_CAP_MIN = Decimal(1)
USD_CAP_MAX = Decimal(10_000)
#: One run never reads more of the usage log than this.
MAX_LOG_BYTES = 8 * 1024 * 1024


# ---------- caps ----------


def dollar_cap(value: object) -> Decimal | None:
    """A dollar cap from the `caps` setting, or None for no cap. Only a real number from 1 to
    10,000 is a cap: null, a missing key, a bool, text, a negative or an absurd value is not."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    if isinstance(value, float) and not math.isfinite(value):
        return None
    amount = Decimal(str(value))
    return amount if USD_CAP_MIN <= amount <= USD_CAP_MAX else None


def spend_caps(settings: Mapping[str, Any]) -> tuple[Decimal | None, Decimal | None]:
    """`usd_per_lead` and `usd_per_month` from the `caps` setting, each a cap or None."""
    caps = settings.get("caps")
    if not isinstance(caps, Mapping):
        return None, None
    lead, month = caps.get("usd_per_lead"), caps.get("usd_per_month")
    for name, raw in (("usd_per_lead", lead), ("usd_per_month", month)):
        if raw is not None and dollar_cap(raw) is None:
            _LOGGER.warning("caps: %s is not a number from 1 to 10000, so it is no cap", name)
    return dollar_cap(lead), dollar_cap(month)


def month_start(now: datetime) -> datetime:
    """Midnight on the first of `now`'s calendar month in India (Asia/Kolkata)."""
    local = now.astimezone(KOLKATA)
    return local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


# ---------- search calls ----------


class SearchCalls:
    """The router's usage log from the moment this is made, and the calls in it whose context
    names one run's thread (module doc)."""

    def __init__(self, path: Path | None, contexts: Iterable[str]) -> None:
        self.path = path
        self.contexts = frozenset(c.strip().lower() for c in contexts if c and c.strip())
        self.start = self._size()

    def _size(self) -> int | None:
        if self.path is None:
            return None
        try:
            return self.path.stat().st_size
        except FileNotFoundError:
            return 0  # no call logged yet: the run's will be the first lines
        except OSError as error:
            _LOGGER.warning("search usage: the log could not be read (%s)", type(error).__name__)
            return None

    def _new_rows(self) -> list[dict[str, Any]] | None:
        """Every whole line logged since the start, parsed. None when unknown."""
        if self.path is None or self.start is None or not self.contexts:
            return None
        try:
            with self.path.open("rb") as handle:
                end = handle.seek(0, 2)
                if end < self.start:
                    _LOGGER.warning("search usage: the log got shorter during the run, not counted")
                    return None
                handle.seek(self.start)
                data = handle.read(min(end - self.start, MAX_LOG_BYTES))
        except FileNotFoundError:
            return []
        except OSError as error:
            _LOGGER.warning("search usage: the log could not be read (%s)", type(error).__name__)
            return None
        rows: list[dict[str, Any]] = []
        # Only whole lines: one the router is still writing is left for nobody.
        for raw in data.split(b"\n")[:-1]:
            try:
                row = json.loads(raw)
            except ValueError:
                continue
            if isinstance(row, dict):
                rows.append(row)
        return rows

    def _mine(self, row: Mapping[str, Any]) -> bool:
        context = row.get("context")
        return isinstance(context, str) and context.strip().lower() in self.contexts

    def calls(self) -> list[dict[str, Any]] | None:
        """This run's calls since the start, as the router logged them (tool, provider, subject,
        ok, error, time), every provider included. None when the log cannot be read."""
        rows = self._new_rows()
        return None if rows is None else [row for row in rows if self._mine(row)]

    def counts(self) -> dict[str, int]:
        """Calls per provider since the start, for this run only. Empty when unknown."""
        counts: Counter[str] = Counter()
        unclaimed = 0
        for row in self._new_rows() or []:
            provider = row.get("provider")
            if not isinstance(provider, str) or provider not in PROVIDERS:
                continue
            if self._mine(row):
                counts[provider] += 1
            else:
                unclaimed += 1
        if unclaimed:
            _LOGGER.info(
                "search usage: %s calls in the same minutes did not name this run", unclaimed
            )
        return dict(counts)


def usage_log_path(router: Router | None) -> Path | None:
    """Where the router logs its calls, from its config; None when that cannot be read."""
    if router is None:
        return None
    try:
        return router.usage.path
    except ConfigError as error:
        _LOGGER.warning("search usage: the router config could not be read (%s)", error)
        return None


def price_of(router: Router | None) -> Callable[[str], float | None]:
    """Dollars per call for a provider, from `usd_per_call` in the router config, or None."""

    def price(provider: str) -> float | None:
        if router is None:
            return None
        try:
            return router.config.provider(provider).usd_per_call
        except ConfigError:
            return None

    return price


# ---------- rows ----------


def model_row(spend: Spend | None) -> UsageRow:
    """The run's model row. Unknown spend is no dollars (null) and no calls counted."""
    if spend is None:
        return UsageRow(source="model", provider="", calls=0, usd=None)
    return UsageRow(
        source="model",
        provider=spend.model,
        calls=spend.calls,
        usd=spend.usd,
        input_tokens=spend.input_tokens,
        output_tokens=spend.output_tokens,
    )


def search_rows(counts: Mapping[str, int], price: Callable[[str], float | None]) -> list[UsageRow]:
    """One row per provider called. Dollars only when that provider has a price per call."""
    rows = []
    for provider in sorted(counts):
        calls = counts[provider]
        if calls <= 0:
            continue
        each = price(provider)
        rows.append(
            UsageRow(
                source="search",
                provider=provider,
                calls=calls,
                usd=None if each is None else round(calls * each, 4),
            )
        )
    return rows
