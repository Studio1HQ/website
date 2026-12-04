"""The router overrides file: the founders' `search` setting, copied where the router reads it.

The router has no database access. The worker reads the `search` setting at most once a minute,
cleans it, and when the cleaned object differs from what the file holds, writes it whole to
`<router state_dir>/overrides.json` through a temporary file and a rename, so the router never
reads half a file. The file is the same JSON object as the setting:

    {"order": {"web_search": ["brightdata", "olostep"]},
     "monthly_caps": {"olostep": 1000, "scrapegraph": null},
     "off": ["scrapegraph"]}

Every part is optional and `{}` means the router's own file decides. Cleaning here keeps only the
known tools and provider names, whole-number caps from 0 to 100,000 (or null), and drops the
rest. The router cleans it again and applies it only within its own file's limits: it can
reorder providers the file lists, set a cap and switch a provider off, never add one.
"""

from __future__ import annotations

import contextlib
import json
import logging
import os
import tempfile
from collections.abc import Callable, Mapping
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

_LOGGER = logging.getLogger(__name__)

FILE_NAME = "overrides.json"
DEFAULT_STATE_DIR = Path("workspace/state/router")
#: How often the setting is read.
CHECK_EVERY = timedelta(minutes=1)
PROVIDERS = ("exa", "olostep", "brightdata", "scrapegraph", "github")
#: The tools whose provider order the founders may change.
TOOLS = ("web_search", "read_page", "extract_fields")
MAX_CAP = 100_000


def _names(value: object) -> list[str]:
    """Known provider names from a list, in order, each once."""
    if not isinstance(value, list):
        return []
    return list(
        dict.fromkeys(name for name in value if isinstance(name, str) and name in PROVIDERS)
    )


def clean_search(value: object) -> dict[str, Any]:
    """The `search` setting cleaned (module doc). Anything that is not understood is dropped,
    and an empty part is left out, so a setting with nothing usable is `{}`."""
    if not isinstance(value, Mapping):
        return {}
    cleaned: dict[str, Any] = {}
    order = value.get("order")
    if isinstance(order, Mapping):
        tools = {tool: names for tool in TOOLS if (names := _names(order.get(tool)))}
        if tools:
            cleaned["order"] = tools
    caps = value.get("monthly_caps")
    if isinstance(caps, Mapping):
        kept: dict[str, int | None] = {}
        for name in PROVIDERS:
            if name not in caps:
                continue
            cap = caps[name]
            if cap is None:
                kept[name] = None
            elif isinstance(cap, int) and not isinstance(cap, bool) and 0 <= cap <= MAX_CAP:
                kept[name] = cap
        if kept:
            cleaned["monthly_caps"] = kept
    off = _names(value.get("off"))
    if off:
        cleaned["off"] = off
    return cleaned


def file_text(cleaned: Mapping[str, Any]) -> str:
    """The file's exact text: the same object always gives the same text."""
    return json.dumps(cleaned, indent=2, sort_keys=True) + "\n"


def write_atomic(path: Path, text: str) -> None:
    """Write the whole file through a temporary file in the same folder and a rename."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(prefix=".overrides-", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as stream:
            stream.write(text)
            stream.flush()
            os.fsync(stream.fileno())
        # Not a secret, and the router may run as another user on the same volume.
        os.chmod(temp_name, 0o644)
        os.replace(temp_name, path)
    except BaseException:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(temp_name)
        raise


def sync_file(path: Path, setting: object) -> bool:
    """Write the cleaned setting to `path` when it differs from what the file holds. A missing
    file and an empty setting are the same thing (the router's file decides), so nothing is
    written for them. True when the file was written."""
    cleaned = clean_search(setting)
    try:
        current: str | None = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        current = None
    except OSError:
        current = ""
    wanted = file_text(cleaned)
    if current == wanted or (current is None and not cleaned):
        return False
    write_atomic(path, wanted)
    return True


class OverridesFile:
    """Keeps the file in step with the setting, checking at most once a minute (module doc)."""

    def __init__(
        self,
        path_of: Callable[[], Path],
        read_settings: Callable[[], Mapping[str, Any]],
        clock: Callable[[], datetime],
    ) -> None:
        self._path_of = path_of
        self._read_settings = read_settings
        self._clock = clock
        self._next: datetime | None = None

    def check(self) -> bool:
        """One check when one is due. True when the file was written. Never raises: the router
        keeps working from its own file meanwhile."""
        now = self._clock()
        if self._next is not None and now < self._next:
            return False
        self._next = now + CHECK_EVERY
        try:
            path = self._path_of()
            written = sync_file(path, self._read_settings().get("search"))
        except Exception as error:  # noqa: BLE001 - the router falls back to its own file
            _LOGGER.warning("router overrides: not checked (%s)", type(error).__name__)
            return False
        if written:
            _LOGGER.info("router overrides: written to %s", path)
        return written


def overrides_path(state_dir: Path | None) -> Path:
    return (state_dir or DEFAULT_STATE_DIR) / FILE_NAME
