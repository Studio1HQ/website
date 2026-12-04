"""The dashboard's search settings, applied on top of the router's own file within fixed limits.

The founders may change three things about the router from the dashboard (the `search` row of
`agent_settings`). The router has no database access, so the worker copies that row to
`<state_dir>/overrides.json`, written whole and renamed into place. The router reads the file again
whenever it changes, the same way it reads its own file, and cleans it here without trusting the
worker:

- `order`: a new order for `web_search`, `read_page` or `extract_fields`, among the providers the
  router's file already lists for that tool. A provider the file does not list for the tool is
  dropped, and one the setting leaves out keeps its place after the named ones, so nothing is
  added to a tool or taken away from it.
- `monthly_caps`: a whole number from 0 to 100000 per provider (0 stops it), or null to keep the
  file's cap.
- `off`: providers to switch off for every tool.

Nothing else can change: not a URL, a key, a zone, a timeout, the page length, a price, a tool the
file ships off, or which providers a tool may use. Unknown tool and provider names are dropped.
A file that is missing, unreadable, larger than 16 KB or not valid is ignored whole, with one log
line, and the router's file decides alone.
"""

from __future__ import annotations

import json
import logging
import os
import stat
from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any

from studio1_router.config import RouterConfig

_LOGGER = logging.getLogger(__name__)

#: The file's name inside the router's `state_dir`. The worker writes it; the router only reads it.
OVERRIDES_FILE = "overrides.json"
MAX_BYTES = 16 * 1024
MAX_CAP = 100_000
#: The tools whose provider order the dashboard may change. The lookups keep the file's order.
REORDERABLE = ("web_search", "read_page", "extract_fields")
#: The provider names the dashboard knows. Any other name is dropped.
PROVIDERS = ("exa", "olostep", "brightdata", "scrapegraph", "github")


class OverridesError(ValueError):
    """The overrides file cannot be used. The message is plain and never repeats the file."""


@dataclass(frozen=True)
class Overrides:
    """A cleaned `search` setting. Empty means the router's file decides alone."""

    order: Mapping[str, tuple[str, ...]] = field(default_factory=dict)
    monthly_caps: Mapping[str, int] = field(default_factory=dict)
    off: frozenset[str] = frozenset()

    @property
    def empty(self) -> bool:
        return not (self.order or self.monthly_caps or self.off)

    def as_json(self) -> dict[str, Any]:
        """The same object in the setting's shape, for the worker to write. `clean` of this gives
        the same settings back."""
        return {
            "order": {tool: list(names) for tool, names in self.order.items()},
            "monthly_caps": dict(self.monthly_caps),
            "off": sorted(self.off),
        }

    def summary(self) -> str:
        parts = [f"order for {', '.join(sorted(self.order))}"] if self.order else []
        if self.monthly_caps:
            parts.append(f"caps for {', '.join(sorted(self.monthly_caps))}")
        if self.off:
            parts.append(f"off: {', '.join(sorted(self.off))}")
        return "; ".join(parts) or "nothing to change"


def overrides_path(config: RouterConfig) -> Path:
    return config.state_dir / OVERRIDES_FILE


def _section(value: Any, name: str) -> dict[str, Any]:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise OverridesError(f"{name} must be an object")
    return value


def _names(value: Any, what: str) -> list[str]:
    if not isinstance(value, list) or not all(isinstance(n, str) for n in value):
        raise OverridesError(f"{what} must be a list of provider names")
    return value


def clean(data: Any) -> Overrides:
    """Check the shape strictly and keep only what the limits allow. A value of the wrong type or
    out of range makes the whole setting invalid; an unknown tool, provider or key is dropped."""
    if not isinstance(data, dict):
        raise OverridesError("it is not a JSON object")
    order: dict[str, tuple[str, ...]] = {}
    for tool, raw in _section(data.get("order"), "order").items():
        names = _names(raw, "each order")
        kept = tuple(dict.fromkeys(n for n in names if n in PROVIDERS))
        if tool in REORDERABLE and kept:
            order[tool] = kept
    caps: dict[str, int] = {}
    for name, cap in _section(data.get("monthly_caps"), "monthly_caps").items():
        if cap is None:
            continue  # null keeps the file's cap
        if isinstance(cap, bool) or not isinstance(cap, int) or not 0 <= cap <= MAX_CAP:
            raise OverridesError(f"a monthly cap must be a whole number from 0 to {MAX_CAP}")
        if name in PROVIDERS:
            caps[name] = cap
    off_raw = data.get("off")
    off = frozenset(n for n in _names([] if off_raw is None else off_raw, "off") if n in PROVIDERS)
    return Overrides(order=order, monthly_caps=caps, off=off)


def _no_repeats(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    if len({key for key, _ in pairs}) != len(pairs):
        raise OverridesError("a name appears twice")
    return dict(pairs)


def _no_constants(_name: str) -> Any:
    raise OverridesError("it is not valid JSON")


def parse_bytes(raw: bytes) -> Overrides:
    if len(raw) > MAX_BYTES:
        raise OverridesError(f"it is larger than {MAX_BYTES // 1024} KB")
    try:
        data = json.loads(
            raw.decode("utf-8"), object_pairs_hook=_no_repeats, parse_constant=_no_constants
        )
    except OverridesError:
        raise
    except (ValueError, RecursionError) as exc:  # bad UTF-8, bad JSON, huge numbers, deep nesting
        raise OverridesError("it is not valid JSON") from exc
    return clean(data)


def _read(path: Path) -> bytes | None:
    """The file's bytes, or None when there is none. Never follows a link, never waits on a pipe,
    never reads more than the size limit."""
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    try:
        fd = os.open(path, flags)
    except FileNotFoundError:
        return None
    except OSError as exc:
        raise OverridesError("it could not be read") from exc
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            raise OverridesError("it is not a plain file")
        if info.st_size > MAX_BYTES:
            raise OverridesError(f"it is larger than {MAX_BYTES // 1024} KB")
        chunks: list[bytes] = []
        left = MAX_BYTES + 1
        while left > 0 and (chunk := os.read(fd, left)):
            chunks.append(chunk)
            left -= len(chunk)
        return b"".join(chunks)
    except OSError as exc:
        raise OverridesError("it could not be read") from exc
    finally:
        os.close(fd)


def _signature(path: Path) -> tuple[int, int, int] | str:
    try:
        info = os.stat(path, follow_symlinks=False)
    except FileNotFoundError:
        return "missing"
    except OSError:
        return "unreadable"
    return (info.st_mtime_ns, info.st_size, info.st_ino)


def apply(config: RouterConfig, overrides: Overrides) -> RouterConfig:
    """The router file's settings with the overrides on top, within the limits above."""
    if overrides.empty:
        return config
    order = dict(config.order)
    for tool, wanted in overrides.order.items():
        listed = config.order.get(tool, ())
        first = [name for name in wanted if name in listed]
        order[tool] = (*first, *(name for name in listed if name not in first))
    providers = dict(config.providers)
    for name in {*overrides.monthly_caps, *overrides.off}:
        base = config.provider(name)
        providers[name] = replace(
            base,
            enabled=base.enabled and name not in overrides.off,
            monthly_cap=overrides.monthly_caps.get(name, base.monthly_cap),
        )
    return replace(config, order=order, providers=providers)


class OverridesFile:
    """`overrides.json` in the router's state folder, read again when it changes. Any problem
    means no overrides (not the last good ones), logged once per change of the file."""

    def __init__(self) -> None:
        self._path: Path | None = None
        self._signature: tuple[int, int, int] | str | None = None
        self._overrides = Overrides()
        self._base: RouterConfig | None = None
        self._merged: RouterConfig | None = None

    def get(self, state_dir: Path) -> Overrides:
        path = state_dir / OVERRIDES_FILE
        signature = _signature(path)
        if path == self._path and signature == self._signature:
            return self._overrides
        self._path, self._signature = path, signature
        self._overrides = self._load(path)
        self._merged = None
        return self._overrides

    def apply_to(self, config: RouterConfig) -> RouterConfig:
        overrides = self.get(config.state_dir)
        if self._merged is None or self._base is not config:
            self._base, self._merged = config, apply(config, overrides)
        return self._merged

    @staticmethod
    def _load(path: Path) -> Overrides:
        try:
            raw = _read(path)
            if raw is None:
                _LOGGER.info("no search settings from the dashboard at %s", path)
                return Overrides()
            overrides = parse_bytes(raw)
        except OverridesError as error:
            _LOGGER.warning(
                "search settings from the dashboard at %s ignored, so the router file decides "
                "alone: %s",
                path,
                error,
            )
            return Overrides()
        _LOGGER.info("search settings from the dashboard at %s: %s", path, overrides.summary())
        return overrides
