"""The router overrides file: the founders' `search` setting, cleaned, written whole and only
when it changed, at most once a minute."""

from __future__ import annotations

import json
import logging
import stat
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from studio1_worker.overrides import (
    OverridesFile,
    clean_search,
    file_text,
    overrides_path,
    sync_file,
    write_atomic,
)
from tests.unit.test_studio1_queue import FakeSupabase, worker_for
from tests.unit.test_studio1_spend import router_at

NOW = datetime(2026, 12, 1, 4, 30, tzinfo=UTC)
FULL = {
    "order": {
        "web_search": ["brightdata", "olostep"],
        "read_page": ["olostep", "brightdata"],
        "extract_fields": ["scrapegraph", "olostep"],
    },
    "monthly_caps": {"olostep": 1000, "brightdata": 1000, "scrapegraph": 500},
    "off": ["scrapegraph"],
}


# ---------- cleaning ----------


def test_the_contracts_example_is_kept_as_it_is() -> None:
    assert clean_search(FULL) == FULL


@pytest.mark.parametrize("value", [None, "{}", [], 5, True, {}, {"unknown": 1}])
def test_anything_unusable_is_the_empty_object(value: object) -> None:
    assert clean_search(value) == {}


def test_unknown_tools_and_providers_are_dropped() -> None:
    cleaned = clean_search(
        {
            "order": {
                "web_search": ["olostep", "evil", "olostep", 3, "brightdata"],
                "lookup_company": ["github"],
                "company_profile": ["brightdata"],
                "read_page": "olostep",
                "extract_fields": ["nobody"],
            },
            "off": ["github", "brightdata", "ghost", None, "github"],
            "url": "https://evil.example",
            "keys": {"olostep": "secret"},
            "timeout": 1,
        }
    )
    assert cleaned == {
        "order": {"web_search": ["olostep", "brightdata"]},
        "off": ["github", "brightdata"],
    }


@pytest.mark.parametrize(
    ("cap", "kept"),
    [
        (0, 0),
        (1000, 1000),
        (100_000, 100_000),
        (None, None),
        (100_001, "dropped"),
        (-1, "dropped"),
        (10.5, "dropped"),
        (1000.0, "dropped"),
        ("1000", "dropped"),
        (True, "dropped"),
        ([5], "dropped"),
    ],
)
def test_a_cap_is_a_whole_number_from_0_to_100000_or_null(cap: object, kept: object) -> None:
    cleaned = clean_search({"monthly_caps": {"olostep": cap, "nobody": 5}})
    if kept == "dropped":
        assert cleaned == {}
    else:
        assert cleaned == {"monthly_caps": {"olostep": kept}}


# ---------- the file ----------


def test_the_file_is_the_cleaned_object_written_whole(tmp_path: Path) -> None:
    path = tmp_path / "router" / "overrides.json"
    assert sync_file(path, {**FULL, "extra": True}) is True
    assert json.loads(path.read_text()) == FULL
    assert path.read_text() == file_text(FULL)
    assert stat.S_IMODE(path.stat().st_mode) == 0o644
    # No temporary file is left beside it.
    assert [p.name for p in path.parent.iterdir()] == ["overrides.json"]


def test_it_is_written_only_when_it_changed(tmp_path: Path) -> None:
    path = tmp_path / "overrides.json"
    assert sync_file(path, FULL) is True
    mtime = path.stat().st_mtime_ns
    assert sync_file(path, json.loads(json.dumps(FULL))) is False
    assert path.stat().st_mtime_ns == mtime
    assert sync_file(path, {"off": ["olostep"]}) is True
    assert json.loads(path.read_text()) == {"off": ["olostep"]}


def test_an_empty_setting_writes_nothing_until_there_is_a_file_to_clear(tmp_path: Path) -> None:
    path = tmp_path / "overrides.json"
    assert sync_file(path, {}) is False and not path.exists()
    assert sync_file(path, None) is False and not path.exists()
    sync_file(path, FULL)
    assert sync_file(path, {}) is True
    assert json.loads(path.read_text()) == {}


def test_a_file_someone_else_changed_is_put_back(tmp_path: Path) -> None:
    path = tmp_path / "overrides.json"
    sync_file(path, FULL)
    path.write_text('{"order": {"web_search": ["evil"]}}')
    assert sync_file(path, FULL) is True
    assert json.loads(path.read_text()) == FULL


def test_a_failed_write_leaves_the_old_file_and_no_temporary_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import os

    path = tmp_path / "overrides.json"
    path.write_text(file_text(FULL))

    def broken(src: Any, dst: Any) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(os, "replace", broken)
    with pytest.raises(OSError, match="disk full"):
        write_atomic(path, file_text({}))
    assert json.loads(path.read_text()) == FULL
    assert [p.name for p in tmp_path.iterdir()] == ["overrides.json"]


def test_the_default_path_is_in_the_routers_state_folder(tmp_path: Path) -> None:
    assert overrides_path(None) == Path("workspace/state/router/overrides.json")
    assert overrides_path(tmp_path) == tmp_path / "overrides.json"


# ---------- at most once a minute ----------


def test_the_setting_is_read_at_most_once_a_minute(tmp_path: Path) -> None:
    path = tmp_path / "overrides.json"
    now = [NOW]
    reads: list[int] = []
    setting: dict[str, Any] = {"search": {"off": ["olostep"]}}

    def read() -> dict[str, Any]:
        reads.append(1)
        return setting

    keeper = OverridesFile(lambda: path, read, lambda: now[0])
    assert keeper.check() is True
    setting["search"] = {"off": ["brightdata"]}
    now[0] = NOW + timedelta(seconds=59)
    assert keeper.check() is False and len(reads) == 1
    now[0] = NOW + timedelta(seconds=60)
    assert keeper.check() is True and len(reads) == 2
    assert json.loads(path.read_text()) == {"off": ["brightdata"]}


def test_a_settings_read_that_fails_is_a_log_line(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    def broken() -> dict[str, Any]:
        raise RuntimeError("database down with secret-token-123")

    keeper = OverridesFile(lambda: tmp_path / "o.json", broken, lambda: NOW)
    with caplog.at_level(logging.WARNING):
        assert keeper.check() is False
    assert "router overrides: not checked (RuntimeError)" in caplog.text
    assert "secret-token-123" not in caplog.text


def test_the_worker_writes_the_file_in_the_routers_state_folder(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.settings = {"search": {"off": ["scrapegraph"], "monthly_caps": {"olostep": 0}}}
    worker = worker_for(fake, tmp_path)
    worker.router = router_at(tmp_path)
    worker.clock = lambda: NOW
    worker.housekeeping()
    written = tmp_path / "router" / "overrides.json"
    assert json.loads(written.read_text()) == {
        "monthly_caps": {"olostep": 0},
        "off": ["scrapegraph"],
    }
