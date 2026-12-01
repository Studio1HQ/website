"""The dashboard's search settings on top of the router's file, offline.

They may only reorder a tool's listed providers, set a monthly cap and switch a provider off.
Anything else in the file is dropped, and a file that is missing, unreadable, too big or not valid
is ignored whole with one log line.
"""

from __future__ import annotations

import json
import logging
import os
import sys
import tomllib
from pathlib import Path
from typing import Any

import pytest

from studio1_router.config import RouterConfig, parse
from studio1_router.overrides import (
    MAX_BYTES,
    OVERRIDES_FILE,
    Overrides,
    OverridesError,
    apply,
    clean,
    overrides_path,
    parse_bytes,
)
from studio1_router.providers.base import Call, Provider, ProviderError
from studio1_router.router import AllProvidersFailed, Router

ROOT = Path(__file__).resolve().parents[2]
LOGGER = "studio1_router.overrides"

FILE = """
[tools.web_search]
providers = ["brightdata", "olostep"]

[tools.read_page]
providers = ["olostep", "brightdata"]
max_chars = 12000

[tools.extract_fields]
providers = ["scrapegraph", "olostep"]

[tools.lookup_company]
providers = ["github"]

[providers.olostep]
monthly_cap = 1000
disabled_tools = ["extract_fields"]
usd_per_call = 0.002

[providers.brightdata]
monthly_cap = 900
timeout = 45
disabled_tools = ["read_page", "company_profile"]

[providers.brightdata.options]
serp_zone = "studio1_serp"
unlocker_zone = "studio1_unlocker"

[providers.scrapegraph]
enabled = false
"""


class Fake(Provider):
    def __init__(self, name: str) -> None:
        self.name = name
        self.key_env = f"{name.upper()}_KEY"
        self.calls = 0

    async def search(self, call: Call, query: str, limit: int) -> list[Any]:
        self.calls += 1
        return [self.name]

    async def read(self, call: Call, url: str) -> Any:
        raise ProviderError("HTTP 500")

    async def extract(self, call: Call, url: str, fields: Any) -> dict[str, Any]:
        raise ProviderError("HTTP 500")


def _router(tmp_path: Path, overrides: Any = None, *, raw: bytes | None = None) -> Router:
    (tmp_path / "state").mkdir(exist_ok=True)
    path = tmp_path / "router.toml"
    path.write_text(f'state_dir = "{tmp_path}/state"\n{FILE}', encoding="utf-8")
    if raw is not None:
        (tmp_path / "state" / OVERRIDES_FILE).write_bytes(raw)
    elif overrides is not None:
        _write(tmp_path, overrides)
    fakes: dict[str, Provider] = {n: Fake(n) for n in ("brightdata", "olostep", "scrapegraph")}
    env = {f"{n.upper()}_KEY": "k" for n in fakes}
    return Router(path, env=env, providers=fakes)


def _write(tmp_path: Path, data: Any) -> None:
    """As the worker does it: whole, to a temporary file, then renamed into place."""
    temp = tmp_path / "state" / "overrides.json.tmp"
    temp.write_text(json.dumps(data), encoding="utf-8")
    os.replace(temp, tmp_path / "state" / OVERRIDES_FILE)


def _base() -> RouterConfig:
    return parse({"state_dir": "s", **tomllib.loads(FILE)})


def _same_as_file(config: RouterConfig) -> None:
    base = _base()
    assert config.order == base.order
    assert config.max_chars == base.max_chars
    for name in ("olostep", "brightdata", "scrapegraph", "github"):
        assert config.provider(name) == base.provider(name), name


async def _first(router: Router) -> str:
    async def invoke(provider: Provider, call: Call) -> Any:
        return await provider.search(call, "q", 1)

    name, _ = await router.dispatch("web_search", "q", "lead-acme", invoke)
    return name


# what the settings may change -----------------------------------------------------------------


async def test_no_file_means_the_router_file_alone(tmp_path: Path) -> None:
    router = _router(tmp_path)
    _same_as_file(router.config)
    assert await _first(router) == "brightdata"
    assert "dashboard" not in router.usage_report()


async def test_the_order_changes_among_the_listed_providers(tmp_path: Path) -> None:
    router = _router(tmp_path, {"order": {"web_search": ["olostep", "brightdata"]}})
    assert router.config.order["web_search"] == ("olostep", "brightdata")
    assert await _first(router) == "olostep"


def test_an_order_can_neither_add_nor_remove_a_provider(tmp_path: Path) -> None:
    router = _router(
        tmp_path,
        {
            # brightdata is not listed for extract_fields in the file: it is not added.
            "order": {"extract_fields": ["brightdata", "olostep"], "read_page": ["brightdata"]},
        },
    )
    order = router.config.order
    assert order["extract_fields"] == ("olostep", "scrapegraph")
    # A provider the setting leaves out keeps its place after the named ones.
    assert order["read_page"] == ("brightdata", "olostep")


def test_the_lookup_tools_keep_the_file_order(tmp_path: Path) -> None:
    router = _router(
        tmp_path,
        {"order": {"lookup_company": ["brightdata", "github"], "company_profile": ["olostep"]}},
    )
    _same_as_file(router.config)


async def test_a_cap_is_set_and_zero_stops_the_provider(tmp_path: Path) -> None:
    router = _router(tmp_path, {"monthly_caps": {"olostep": 5, "brightdata": 0, "github": None}})
    config = router.config
    assert config.provider("olostep").monthly_cap == 5
    assert config.provider("brightdata").monthly_cap == 0
    assert config.provider("github").monthly_cap is None  # null keeps the file's (none)
    assert dict(router.plan("web_search"))["brightdata"] == "monthly cap reached"
    assert await _first(router) == "olostep"
    report = router.usage_report()
    assert "1 / 5" in report and "0 / 0" in report and "dashboard" in report


def test_null_keeps_the_file_cap(tmp_path: Path) -> None:
    router = _router(tmp_path, {"monthly_caps": {"brightdata": None, "olostep": 100_000}})
    assert router.config.provider("brightdata").monthly_cap == 900
    assert router.config.provider("olostep").monthly_cap == 100_000


async def test_a_provider_can_be_switched_off(tmp_path: Path) -> None:
    router = _router(tmp_path, {"off": ["brightdata"]})
    assert router.config.provider("brightdata").enabled is False
    assert dict(router.plan("web_search"))["brightdata"] == "disabled"
    assert await _first(router) == "olostep"
    assert "switched off" in router.usage_report()


async def test_switching_every_search_provider_off_stops_the_tool(tmp_path: Path) -> None:
    router = _router(tmp_path, {"off": ["brightdata", "olostep"]})
    assert not router.available("web_search")
    with pytest.raises(AllProvidersFailed):
        await _first(router)


# what the settings can never change ----------------------------------------------------------


def test_nothing_can_switch_a_provider_or_a_tool_on(tmp_path: Path) -> None:
    router = _router(
        tmp_path,
        {
            "order": {
                "extract_fields": ["scrapegraph", "olostep"],
                "read_page": ["brightdata", "olostep"],
            },
            "monthly_caps": {"scrapegraph": 100_000, "brightdata": 100_000},
            "on": ["scrapegraph"],
            "enabled": {"scrapegraph": True},
            "disabled_tools": {"brightdata": []},
        },
    )
    config = router.config
    assert config.provider("scrapegraph").enabled is False  # the file ships it off
    assert "read_page" in config.provider("brightdata").disabled_tools
    plan = dict(router.plan("read_page"))
    assert plan["brightdata"] == "disabled" and plan["olostep"] is None
    assert dict(router.plan("extract_fields"))["scrapegraph"] == "disabled"


def test_urls_keys_zones_timeouts_and_prices_stay_as_the_file_says(tmp_path: Path) -> None:
    hostile = {
        "order": {"web_search": ["olostep"]},
        "state_dir": "/tmp/elsewhere",
        "timeout": 1,
        "max_chars": 200_000,
        "tools": {"web_search": {"providers": ["github"]}},
        "providers": {
            "brightdata": {
                "options": {"serp_zone": "evil", "base_url": "http://169.254.169.254/"},
                "timeout": 600,
                "usd_per_call": 0,
                "key_env": "HOME",
            }
        },
        "keys": {"OLOSTEP_API_KEY": "sk-not-a-real-key"},
        "urls": {"olostep": "http://internal.test/"},
    }
    router = _router(tmp_path, hostile)
    config = router.config
    base = _base()
    assert config.state_dir == tmp_path / "state"
    assert config.max_chars == base.max_chars == 12_000
    for name in ("olostep", "brightdata", "scrapegraph", "github"):
        assert config.provider(name) == base.provider(name), name
    assert config.provider("brightdata").options["serp_zone"] == "studio1_serp"
    assert config.provider("brightdata").timeout == 45
    assert config.provider("olostep").usd_per_call == 0.002
    # The one allowed part still applies.
    assert config.order["web_search"] == ("olostep", "brightdata")


def test_unknown_names_are_dropped(tmp_path: Path) -> None:
    router = _router(
        tmp_path,
        {
            "order": {
                "web_search": ["Olostep", "olostep​", "evil", "../olostep", "olostep"],
                "render": ["olostep"],
            },
            "monthly_caps": {"OLOSTEP": 7, "evil": 3},
            "off": ["Brightdata", "evil", "brightdata "],
        },
    )
    config = router.config
    assert config.order["web_search"] == ("olostep", "brightdata")
    assert "render" not in config.order
    assert config.provider("olostep").monthly_cap == 1000
    assert config.provider("brightdata").enabled is True


def test_the_widest_settings_on_the_shipped_example_change_only_order_caps_and_off() -> None:
    data = tomllib.loads((ROOT / "config" / "router.studio1.example.toml").read_text())
    base = parse(data)
    widest = clean(
        {
            "order": {
                "web_search": ["olostep", "brightdata", "scrapegraph", "github"],
                "read_page": ["brightdata", "scrapegraph", "github", "olostep"],
                "extract_fields": ["olostep", "brightdata", "github", "scrapegraph"],
                "lookup_company": ["brightdata", "olostep", "github"],
                "company_profile": ["olostep", "brightdata"],
            },
            "monthly_caps": {
                n: 100_000 for n in ("olostep", "brightdata", "scrapegraph", "github")
            },
            "off": [],
        }
    )
    merged = apply(base, widest)
    assert merged.state_dir == base.state_dir and merged.max_chars == base.max_chars
    for tool, names in base.order.items():
        assert sorted(merged.order[tool]) == sorted(names), tool
    assert merged.order["lookup_company"] == base.order["lookup_company"]
    assert merged.order["company_profile"] == base.order["company_profile"]
    for name in ("olostep", "brightdata", "scrapegraph", "github"):
        before, after = base.provider(name), merged.provider(name)
        assert after.monthly_cap == 100_000
        assert after.enabled == before.enabled
        assert after.disabled_tools == before.disabled_tools, name
        assert (after.timeout, after.options, after.usd_per_call) == (
            before.timeout,
            before.options,
            before.usd_per_call,
        )


# hostile and broken files ---------------------------------------------------------------------

INVALID = [
    b"not json",
    b"",
    b"[]",
    b'"text"',
    b"null",
    b"42",
    b'{"order": ["olostep"]}',
    b'{"order": {"web_search": "olostep"}}',
    b'{"order": {"web_search": ["olostep", 3]}}',
    b'{"order": {"unknown_tool": [{"url": "http://internal.test"}]}}',
    b'{"monthly_caps": []}',
    b'{"monthly_caps": {"olostep": -1}}',
    b'{"monthly_caps": {"olostep": 100001}}',
    b'{"monthly_caps": {"olostep": 1.5}}',
    b'{"monthly_caps": {"olostep": 10.0}}',
    b'{"monthly_caps": {"olostep": true}}',
    b'{"monthly_caps": {"olostep": "10"}}',
    b'{"monthly_caps": {"olostep": {"value": 10}}}',
    b'{"monthly_caps": {"olostep": NaN}}',
    b'{"monthly_caps": {"olostep": Infinity}}',
    b'{"monthly_caps": {"olostep": 1e400}}',
    b'{"monthly_caps": {"olostep": ' + b"9" * 5000 + b"}}",
    b'{"monthly_caps": {"evil": -5}}',
    b'{"off": "brightdata"}',
    b'{"off": [null]}',
    b'{"off": ["brightdata"], "off": []}',
    b'{"off": ["brightdata"], "monthly_caps": {"olostep": -5}}',
    b"[" * 5000 + b"]" * 5000,
    b'{"order": {"web_search": ' + b"[" * 4000 + b"]" * 4000 + b"}}",
    b'\xff\xfe{"off": ["brightdata"]}',
    b'\xef\xbb\xbf{"off": ["brightdata"]}',
    b'{"off": ["brightdata"]} trailing',
]


@pytest.mark.parametrize("raw", INVALID, ids=range(len(INVALID)))
def test_an_invalid_file_is_ignored_whole_with_one_log_line(
    tmp_path: Path, raw: bytes, caplog: pytest.LogCaptureFixture
) -> None:
    router = _router(tmp_path, raw=raw)
    with caplog.at_level(logging.INFO, logger=LOGGER):
        for _ in range(3):
            _same_as_file(router.config)
    warnings = [r for r in caplog.records if r.levelno >= logging.WARNING]
    assert len(warnings) == 1
    assert "router file decides alone" in warnings[0].getMessage()


def test_a_file_over_16_kb_is_ignored_and_one_at_the_limit_is_read(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    body = json.dumps({"off": ["brightdata"]}).encode()
    at_limit = body + b" " * (MAX_BYTES - len(body))
    router = _router(tmp_path, raw=at_limit)
    assert router.config.provider("brightdata").enabled is False
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        (tmp_path / "state" / OVERRIDES_FILE).write_bytes(at_limit + b" ")
        _same_as_file(router.config)
    assert "larger than 16 KB" in caplog.text


def test_the_log_line_never_repeats_the_file(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    raw = b'{"off": "sk-live-secret\\nFAKE LOG LINE"}'
    router = _router(tmp_path, raw=raw)
    with caplog.at_level(logging.INFO, logger=LOGGER):
        _same_as_file(router.config)
    assert "sk-live-secret" not in caplog.text and "FAKE LOG LINE" not in caplog.text


@pytest.mark.skipif(sys.platform == "win32", reason="links and pipes")
def test_a_link_a_folder_or_a_pipe_is_not_read(tmp_path: Path) -> None:
    router = _router(tmp_path)
    target = tmp_path / "elsewhere.json"
    target.write_text(json.dumps({"off": ["brightdata"]}), encoding="utf-8")
    place = tmp_path / "state" / OVERRIDES_FILE
    place.symlink_to(target)
    _same_as_file(router.config)
    place.unlink()
    place.mkdir()
    _same_as_file(router.config)
    place.rmdir()
    os.mkfifo(place)  # opening it must not wait for a writer
    _same_as_file(router.config)


# reading it again --------------------------------------------------------------------------


async def test_the_file_is_read_again_when_it_changes(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    router = _router(tmp_path)
    assert await _first(router) == "brightdata"
    _write(tmp_path, {"order": {"web_search": ["olostep"]}})
    assert await _first(router) == "olostep"
    _write(tmp_path, {"off": ["olostep"], "monthly_caps": {"brightdata": 3}})
    assert await _first(router) == "brightdata"
    assert router.config.provider("brightdata").monthly_cap == 3
    caplog.clear()
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        # A broken file falls back to the router file alone, not to the last good settings.
        (tmp_path / "state" / OVERRIDES_FILE).write_bytes(b"{broken")
        _same_as_file(router.config)
        assert len(caplog.records) == 1
        for _ in range(5):
            router.config  # noqa: B018 - unchanged, so no second line
        assert len(caplog.records) == 1
    _write(tmp_path, {"off": ["brightdata"]})
    assert await _first(router) == "olostep"
    (tmp_path / "state" / OVERRIDES_FILE).unlink()
    _same_as_file(router.config)


def test_a_new_state_dir_in_the_router_file_moves_the_overrides_file(tmp_path: Path) -> None:
    router = _router(tmp_path, {"off": ["brightdata"]})
    assert router.config.provider("brightdata").enabled is False
    other = tmp_path / "other"
    other.mkdir()
    path = tmp_path / "router.toml"
    path.write_text(f'state_dir = "{other}"\n{FILE}', encoding="utf-8")
    stat = path.stat()
    os.utime(path, ns=(stat.st_atime_ns, stat.st_mtime_ns + 5_000_000_000))
    assert router.config.state_dir == other
    assert router.config.provider("brightdata").enabled is True
    assert overrides_path(router.config) == other / OVERRIDES_FILE


# the cleaning the worker can reuse -----------------------------------------------------------


def test_clean_of_its_own_output_gives_the_same_settings() -> None:
    first = clean(
        {
            "order": {"web_search": ["olostep", "olostep", "brightdata"], "read_page": []},
            "monthly_caps": {"olostep": 10, "brightdata": None},
            "off": ["scrapegraph", "scrapegraph"],
        }
    )
    assert first == Overrides(
        order={"web_search": ("olostep", "brightdata")},
        monthly_caps={"olostep": 10},
        off=frozenset({"scrapegraph"}),
    )
    assert clean(first.as_json()) == first
    assert clean({}).empty and clean({"order": None, "monthly_caps": None, "off": None}).empty
    assert parse_bytes(json.dumps(first.as_json()).encode()) == first


def test_errors_are_plain_and_name_no_value() -> None:
    with pytest.raises(OverridesError) as info:
        clean({"monthly_caps": {"olostep": "sk-secret"}})
    assert str(info.value) == "a monthly cap must be a whole number from 0 to 100000"
