"""Offline tests for the spend log and the dollar caps: what a run spent reaches agent_usage,
and a run past a cap is refused before it starts."""

from __future__ import annotations

import json
import logging
import math
import os
import stat
import sys
import textwrap
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import httpx
import pytest

from studio1_router.config import ConfigError, parse
from studio1_router.router import Router
from studio1_worker import agent_cli
from studio1_worker.agent_cli import Spend, Tally, read_spend
from studio1_worker.queue import UsageRow
from studio1_worker.runners import CliRunner, RunnerError, TurnResult
from studio1_worker.serve import (
    CAP_ERROR,
    LEAD_SPEND_ERROR,
    MONTH_SPEND_ERROR,
    SPEND_UNKNOWN_ERROR,
    Worker,
)
from studio1_worker.sorter import SorterSettings
from studio1_worker.usage import (
    SearchCalls,
    dollar_cap,
    month_start,
    search_rows,
    spend_caps,
)
from tests.unit.test_studio1_queue import (
    AUTHSERV,
    EVENT,
    ORG,
    REPLY,
    FakeModel,
    FakeRunner,
    FakeSupabase,
    db_for,
    event_row,
    lead_verdict,
)

THREAD = "lead-acme-cloud-11111111"
SPENT = Spend(usd=1.2345, calls=7, model="claude-opus-5-5", input_tokens=900, output_tokens=80)
NOW = datetime(2026, 11, 20, 9, 0, tzinfo=UTC)


class Usage:
    """A usage event as the template's bus carries it."""

    def __init__(self, data: dict[str, Any], thread: str = THREAD, kind: str = "usage") -> None:
        self.kind, self.thread_id, self.data = kind, thread, data


# ---------- the run's model spend (agent_cli) ----------


def test_the_tally_counts_the_threads_usage_events_only() -> None:
    tally = Tally(thread=THREAD)
    tally.record(Usage({"model": "claude-opus-5-5", "usd": 0.5, "input_tokens": 100}))
    tally.record(Usage({"model": "claude-opus-5-5", "usd": 0.25, "output_tokens": 10}))
    tally.record(Usage({"usd": 9.0}, thread="cli-other"))
    tally.record(Usage({"usd": 9.0}, kind="task.done"))
    note = tally.note()
    assert note == {
        "calls": 2,
        "usd": 0.75,
        "unpriced": 0,
        "models": ["claude-opus-5-5"],
        "input_tokens": 100,
        "output_tokens": 10,
    }


def test_one_unpriced_call_makes_the_dollars_unknown(tmp_path: Path) -> None:
    tally = Tally(thread=THREAD)
    tally.record(Usage({"model": "claude-opus-5-5", "usd": 0.5}))
    # The meter publishes a model with no listed price as usd 0.0, priced False.
    tally.record(Usage({"model": "openai:mystery", "usd": 0.0, "priced": False}))
    path = tmp_path / "spend.json"
    tally.write(path)
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    spend = read_spend(path)
    assert spend == Spend(usd=None, calls=2, model="", input_tokens=0, output_tokens=0)


def test_a_run_with_no_model_call_spent_nothing(tmp_path: Path) -> None:
    path = tmp_path / "spend.json"
    Tally(thread=THREAD).write(path)
    assert read_spend(path) == Spend(usd=0.0, calls=0)


@pytest.mark.parametrize(
    "content",
    [
        None,
        "not json",
        "[]",
        json.dumps({"calls": -1, "usd": 1.0, "unpriced": 0}),
        json.dumps({"calls": True, "usd": 1.0, "unpriced": 0}),
        json.dumps({"calls": 2, "usd": 1.0}),
        json.dumps({"calls": 2, "usd": 1.0, "unpriced": "0"}),
    ],
)
def test_a_missing_or_odd_note_is_unknown_spend(tmp_path: Path, content: str | None) -> None:
    path = tmp_path / "spend.json"
    if content is not None:
        path.write_text(content)
    assert read_spend(path) is None


def test_a_note_with_a_bad_amount_keeps_the_calls_but_not_the_dollars(tmp_path: Path) -> None:
    path = tmp_path / "spend.json"
    for usd in ("1.5", -2, math.inf, None, True):
        path.write_text(json.dumps({"calls": 3, "usd": usd, "unpriced": 0}))
        spend = read_spend(path)
        assert spend is not None and spend.calls == 3 and spend.usd is None


def test_a_linked_or_huge_note_is_not_read(tmp_path: Path) -> None:
    real = tmp_path / "real.json"
    real.write_text(json.dumps({"calls": 1, "usd": 1.0, "unpriced": 0}))
    link = tmp_path / "spend.json"
    link.symlink_to(real)
    assert read_spend(link) is None
    big = tmp_path / "big.json"
    big.write_text(" " * (agent_cli.MAX_NOTE_BYTES + 1))
    assert read_spend(big) is None


def test_the_entry_point_writes_the_note_even_when_the_run_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import design_agent.cli as template_cli
    from design_agent.harness import events as ev

    def failing_run() -> None:
        ev.BUS.publish(ev.Event(kind=ev.USAGE, thread_id=THREAD, source="lead", data={"usd": 0.4}))
        raise SystemExit(1)

    monkeypatch.setattr(template_cli, "main", failing_run)
    note = tmp_path / "spend.json"
    monkeypatch.setenv(agent_cli.SPEND_FILE_ENV, str(note))
    monkeypatch.setenv(agent_cli.SPEND_THREAD_ENV, THREAD)
    with pytest.raises(SystemExit) as exit_info:
        agent_cli.main()
    assert exit_info.value.code == 1
    assert read_spend(note) == Spend(usd=0.4, calls=1)
    # The listener is gone afterwards: a later event changes nothing.
    ev.BUS.publish(ev.Event(kind=ev.USAGE, thread_id=THREAD, source="lead", data={"usd": 5.0}))
    assert read_spend(note) == Spend(usd=0.4, calls=1)


def test_without_the_setting_it_is_just_the_template(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import design_agent.cli as template_cli

    ran: list[int] = []
    monkeypatch.setattr(template_cli, "main", lambda: ran.append(1))
    monkeypatch.delenv(agent_cli.SPEND_FILE_ENV, raising=False)
    agent_cli.main()
    assert ran == [1]
    assert list(tmp_path.iterdir()) == []


class ScriptRunner(CliRunner):
    """The real CliRunner around a stand-in for `design-agent ask`."""

    def __init__(self, root: Path, script: str) -> None:
        super().__init__(root)
        self.script = script

    def command(self, thread_id: str, prompt: str, attachments: Sequence[Path]) -> list[str]:
        return [sys.executable, "-c", self.script]


STAND_IN = textwrap.dedent(
    """
    import json, os, sys
    assert os.environ["STUDIO1_SPEND_THREAD"] == "lead-acme-cloud-11111111"
    print("Drafted the intro.")
    print("cost: about $9.99 at list prices (this line is not the reply)")
    with open(os.environ["STUDIO1_SPEND_FILE"], "w") as f:
        json.dump({"calls": 4, "usd": 0.5, "unpriced": 0, "models": ["claude-opus-5-5"]}, f)
    sys.exit(int(sys.argv[1]) if len(sys.argv) > 1 else CODE)
    """
)


def test_the_cli_runner_reads_the_spend_of_a_finished_run(tmp_path: Path) -> None:
    runner = ScriptRunner(tmp_path, STAND_IN.replace("CODE", "0"))
    result = runner.run(THREAD, "prompt")
    assert result.spend == Spend(usd=0.5, calls=4, model="claude-opus-5-5")
    assert result.reply == "Drafted the intro."


def test_the_cli_runner_reads_the_spend_of_a_failed_run(tmp_path: Path) -> None:
    runner = ScriptRunner(tmp_path, STAND_IN.replace("CODE", "1"))
    with pytest.raises(RunnerError) as failed:
        runner.run(THREAD, "prompt")
    assert failed.value.spend == Spend(usd=0.5, calls=4, model="claude-opus-5-5")
    assert str(failed.value) == "design-agent ask exited with 1; the thread is saved"


def test_a_run_that_wrote_no_note_has_unknown_spend(tmp_path: Path) -> None:
    runner = ScriptRunner(tmp_path, "print('hi')")
    assert runner.run(THREAD, "prompt").spend is None


def test_the_cli_runner_starts_the_template_through_the_spend_entry() -> None:
    cmd = CliRunner().command(THREAD, "prompt", [])
    assert cmd[1:3] == ["-c", "from studio1_worker.agent_cli import main; main()"]
    assert cmd[3:] == ["ask", "prompt", "--thread", THREAD]


# ---------- the caps setting ----------


@pytest.mark.parametrize(
    ("value", "cap"),
    [
        (None, None),
        (True, None),
        (False, None),
        ("50", None),
        (-5, None),
        (0, None),
        (0.5, None),
        (10_000.01, None),
        (1e12, None),
        (math.nan, None),
        (math.inf, None),
        ([50], None),
        (1, Decimal(1)),
        (12.5, Decimal("12.5")),
        (10_000, Decimal(10_000)),
    ],
)
def test_a_dollar_cap_is_a_number_from_1_to_10000(value: object, cap: Decimal | None) -> None:
    assert dollar_cap(value) == cap


def test_the_caps_setting_is_read_defensively(caplog: pytest.LogCaptureFixture) -> None:
    assert spend_caps({}) == (None, None)
    assert spend_caps({"caps": "lots"}) == (None, None)
    assert spend_caps({"caps": {"usd_per_lead": 20, "usd_per_month": None}}) == (
        Decimal(20),
        None,
    )
    with caplog.at_level(logging.WARNING):
        assert spend_caps({"caps": {"usd_per_lead": -1, "usd_per_month": 500}}) == (
            None,
            Decimal(500),
        )
    assert "usd_per_lead is not a number from 1 to 10000" in caplog.text


@pytest.mark.parametrize(
    ("now", "start"),
    [
        # 20:00 UTC on 30 Nov is already 1 December in India.
        (datetime(2026, 11, 30, 20, 0, tzinfo=UTC), datetime(2026, 11, 30, 18, 30, tzinfo=UTC)),
        (datetime(2026, 11, 30, 18, 29, tzinfo=UTC), datetime(2026, 10, 31, 18, 30, tzinfo=UTC)),
        (datetime(2027, 1, 1, 0, 0, tzinfo=UTC), datetime(2026, 12, 31, 18, 30, tzinfo=UTC)),
    ],
)
def test_the_month_is_the_calendar_month_in_india(now: datetime, start: datetime) -> None:
    assert month_start(now) == start


# ---------- search calls from the router's log ----------


def log_line(provider: str, context: str | None, tool: str = "web_search") -> str:
    return json.dumps({"ts": "2026-11-20T09:00:00+00:00", "tool": tool, "provider": provider,
                       "ok": True, "context": context, "subject": "x"}) + "\n"  # fmt: skip


def test_only_this_runs_calls_after_its_start_are_counted(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    log = tmp_path / "usage.jsonl"
    log.write_text(log_line("olostep", THREAD) * 3)  # an earlier run's calls
    calls = SearchCalls(log, (THREAD, THREAD.removeprefix("lead-")))
    with log.open("a") as handle:
        handle.write(log_line("brightdata", THREAD))
        handle.write(log_line("brightdata", " LEAD-ACME-CLOUD-11111111 "))
        handle.write(log_line("github", "acme-cloud-11111111", "lookup_company"))
        handle.write(log_line("olostep", "slack-C123-1700000000.1"))  # the Slack design app
        handle.write(log_line("olostep", None))  # no context: never guessed
        handle.write(log_line("someone", THREAD))  # not a provider the router has
        handle.write("{torn line")
        handle.write(log_line("olostep", THREAD).rstrip("\n"))  # still being written
    with caplog.at_level(logging.INFO):
        assert calls.counts() == {"brightdata": 2, "github": 1}
    assert "2 calls in the same minutes did not name this run" in caplog.text


def test_a_log_that_did_not_exist_yet_counts_from_its_first_line(tmp_path: Path) -> None:
    log = tmp_path / "router" / "usage.jsonl"
    calls = SearchCalls(log, (THREAD,))
    log.parent.mkdir()
    log.write_text(log_line("olostep", THREAD))
    assert calls.counts() == {"olostep": 1}


def test_a_log_that_shrank_or_cannot_be_found_counts_nothing(tmp_path: Path) -> None:
    log = tmp_path / "usage.jsonl"
    log.write_text(log_line("olostep", THREAD) * 5)
    calls = SearchCalls(log, (THREAD,))
    log.write_text(log_line("olostep", THREAD))
    assert calls.counts() == {}
    assert SearchCalls(None, (THREAD,)).counts() == {}


def test_a_price_per_call_turns_calls_into_dollars() -> None:
    prices = {"brightdata": 0.0015, "github": 0.0}
    rows = search_rows({"github": 3, "brightdata": 2, "olostep": 4, "x": 0}, prices.get)
    assert rows == [
        UsageRow(source="search", provider="brightdata", calls=2, usd=0.003),
        UsageRow(source="search", provider="github", calls=3, usd=0.0),
        UsageRow(source="search", provider="olostep", calls=4, usd=None),
    ]


def test_the_router_config_takes_a_price_per_call() -> None:
    config = parse({"providers": {"brightdata": {"usd_per_call": 0.0015}}})
    assert config.provider("brightdata").usd_per_call == 0.0015
    assert config.provider("olostep").usd_per_call is None
    for bad in (True, "0.01", -0.01, 101, math.nan):
        with pytest.raises(ConfigError, match="usd_per_call"):
            parse({"providers": {"olostep": {"usd_per_call": bad}}})


# ---------- the database ----------


class UsageDb(FakeSupabase):
    """FakeSupabase with an agent_usage table PostgREST-style: filters, order, limit, offset."""

    def __init__(self) -> None:
        super().__init__()
        self.usage: list[dict[str, Any]] = []
        self.usage_fails = False

    def handle(self, request: httpx.Request) -> httpx.Response:
        response = super().handle(request)
        if request.url.path != "/rest/v1/agent_usage":
            return response
        if self.usage_fails:
            return httpx.Response(500, json={"message": "usage is down"})
        if request.method != "GET":
            return response
        query = dict(request.url.params)
        rows = [r for r in self.usage if r.get("usd") is not None and float(r["usd"]) > 0]
        if "org_id" in query:
            rows = [r for r in rows if query["org_id"] == f"eq.{r['org_id']}"]
        if "created_at" in query:
            since = datetime.fromisoformat(query["created_at"].removeprefix("gte."))
            rows = [r for r in rows if datetime.fromisoformat(r["created_at"]) >= since]
        rows.sort(key=lambda r: -float(r["usd"]))
        start, size = int(query.get("offset", 0)), int(query["limit"])
        return httpx.Response(200, json=[{"usd": r["usd"]} for r in rows[start : start + size]])

    def gets(self) -> list[dict[str, str]]:
        return [q for m, p, q, _b in self.requests if m == "GET" and p == "rest/v1/agent_usage"]


def spent(usd: Any, org: str = ORG, at: str = "2026-11-10T00:00:00+00:00") -> dict[str, Any]:
    return {"org_id": org, "usd": usd, "created_at": at}


def test_usage_rows_go_in_one_insert_with_only_the_granted_columns() -> None:
    fake = FakeSupabase()
    rows = [
        UsageRow("model", "x" * 200, 7, 1.23456, 900, 80),
        UsageRow("search", "brightdata", 2, None),
        UsageRow("search", "olostep", 1, math.nan),
        UsageRow("search", "github", 1, 1e9),
    ]
    db_for(fake).record_usage(ORG, EVENT, rows)
    (body,) = fake.calls("POST", "rest/v1/agent_usage")
    assert [set(row) for row in body] == [
        {
            "org_id",
            "event_id",
            "source",
            "provider",
            "calls",
            "input_tokens",
            "output_tokens",
            "usd",
        }
    ] * 4
    assert body[0]["provider"] == "x" * 120 and body[0]["usd"] == 1.2346
    assert (body[0]["calls"], body[0]["input_tokens"], body[0]["output_tokens"]) == (7, 900, 80)
    assert [row["usd"] for row in body[1:]] == [None, None, None]
    db_for(fake).record_usage(ORG, EVENT, [])
    assert len(fake.calls("POST", "rest/v1/agent_usage")) == 1


def test_known_spend_reads_the_largest_rows_first_and_stops_at_enough() -> None:
    fake = UsageDb()
    fake.usage = [spent(5), spent("2.5"), spent(None), spent(0), spent(9, org="other")]
    db = db_for(fake)
    found = db.known_spend(org_id=ORG)
    assert (found.total, found.complete) == (Decimal("7.5"), True)
    (query,) = fake.gets()
    assert query == {
        "select": "usd",
        "usd": "gt.0",
        "order": "usd.desc,id.asc",
        "limit": "1000",
        "offset": "0",
        "org_id": f"eq.{ORG}",
    }
    since = datetime(2026, 10, 31, 18, 30, tzinfo=UTC)
    month = db.known_spend(since=since)
    assert month.total == Decimal("16.5")
    assert fake.gets()[-1]["created_at"] == "gte.2026-10-31T18:30:00+00:00"
    assert "org_id" not in fake.gets()[-1]


def test_known_spend_pages_are_bounded(monkeypatch: pytest.MonkeyPatch) -> None:
    import studio1_worker.queue as queue

    monkeypatch.setattr(queue, "USAGE_PAGE_ROWS", 2)
    monkeypatch.setattr(queue, "USAGE_MAX_PAGES", 3)
    fake = UsageDb()
    fake.usage = [spent(1) for _ in range(10)]
    db = db_for(fake)
    found = db.known_spend(org_id=ORG)
    assert (found.total, found.complete) == (Decimal(6), False)
    assert [q["offset"] for q in fake.gets()] == ["0", "2", "4"]
    fake.requests.clear()
    # Enough is known after the first page: no more reads.
    assert db.known_spend(org_id=ORG, enough=Decimal(2)).total == Decimal(2)
    assert len(fake.gets()) == 1


# ---------- the worker ----------


class SpendRunner(FakeRunner):
    """A runner that reports spend and makes router calls while it runs."""

    def __init__(self, out_root: Path, log: Path | None = None) -> None:
        super().__init__(out_root)
        self.log = log
        self.spend: Spend | None = SPENT
        self.fail_with_spend = False

    def run(self, thread_id: str, prompt: str, attachments: Sequence[Path] = ()) -> TurnResult:
        if self.log is not None:
            with self.log.open("a") as handle:
                handle.write(log_line("brightdata", thread_id))
                handle.write(log_line("brightdata", thread_id))
                handle.write(log_line("olostep", "someone-else"))
        if self.fail_with_spend:
            self.calls.append((thread_id, prompt, list(attachments)))
            raise RunnerError("design-agent ask exited with 1; the thread is saved", spend=SPENT)
        result = super().run(thread_id, prompt, attachments)
        result.spend = self.spend
        return result


def router_at(tmp_path: Path, prices: str = "") -> Router:
    config = tmp_path / "router.toml"
    config.write_text(f'state_dir = "{tmp_path / "router"}"\n{prices}')
    return Router(config, env={})


def make_worker(fake: FakeSupabase, tmp_path: Path, runner: FakeRunner, **kw: Any) -> Worker:
    return Worker(
        db_for(fake),
        runner,
        "cli",
        SorterSettings(trusted_authserv=AUTHSERV),
        FakeModel(lead_verdict()),
        out_root=tmp_path / "out",
        state_root=tmp_path / "state",
        clock=lambda: NOW,
        **kw,
    )


def usage_rows(fake: FakeSupabase) -> list[dict[str, Any]]:
    posts = fake.calls("POST", "rest/v1/agent_usage")
    return [row for body in posts for row in body]


def test_a_finished_run_records_its_model_spend_and_its_search_calls(tmp_path: Path) -> None:
    router = router_at(tmp_path, "[providers.brightdata]\nusd_per_call = 0.0015\n")
    log = tmp_path / "router" / "usage.jsonl"
    log.parent.mkdir()
    log.write_text(log_line("brightdata", THREAD) * 4)  # an earlier event's calls
    fake = FakeSupabase()
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out", log)
    make_worker(fake, tmp_path, runner, router=router).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["status"] == "done"
    rows = usage_rows(fake)
    assert rows == [
        {
            "org_id": ORG,
            "event_id": EVENT,
            "source": "model",
            "provider": "claude-opus-5-5",
            "calls": 7,
            "input_tokens": 900,
            "output_tokens": 80,
            "usd": 1.2345,
        },
        {
            "org_id": ORG,
            "event_id": EVENT,
            "source": "search",
            "provider": "brightdata",
            "calls": 2,
            "input_tokens": 0,
            "output_tokens": 0,
            "usd": 0.003,
        },
    ]
    # The report was saved before the usage rows.
    kinds = [(m, p) for m, p, _q, _b in fake.requests if m in ("PATCH", "POST")]
    assert kinds.index(("PATCH", "rest/v1/agent_events")) < kinds.index(
        ("POST", "rest/v1/agent_usage")
    )
    # The agent is asked to name the thread on its searches, so they can be counted.
    assert f"set its `context` to `{THREAD}`" in runner.calls[0][1]


def test_a_failed_run_still_records_what_it_spent(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    runner.fail_with_spend = True
    make_worker(fake, tmp_path, runner).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["status"] == "failed"
    (row,) = usage_rows(fake)
    assert (row["source"], row["calls"], row["usd"]) == ("model", 7, 1.2345)


def test_spend_a_runner_cannot_report_is_null_never_a_guess(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    runner.spend = None  # the HTTP API runner reports no cost
    make_worker(fake, tmp_path, runner).run_next_event()
    (row,) = usage_rows(fake)
    assert (row["source"], row["provider"], row["calls"], row["usd"]) == ("model", "", 0, None)
    # An unexpected error during the run: a model row with unknown spend too.
    fake.requests.clear()
    runner.error = RuntimeError("boom")
    make_worker(fake, tmp_path, runner).run_next_event()
    (row,) = usage_rows(fake)
    assert (row["calls"], row["usd"]) == (0, None)


def test_a_refused_event_records_no_usage(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row()]
    fake.today = 99
    make_worker(fake, tmp_path, SpendRunner(tmp_path / "out")).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == CAP_ERROR
    assert usage_rows(fake) == []


def test_a_failed_usage_write_never_fails_the_event_or_loses_the_report(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = UsageDb()
    fake.usage_fails = True
    fake.events = [event_row("reply_received", message="yes")]
    with caplog.at_level(logging.WARNING):
        assert make_worker(fake, tmp_path, SpendRunner(tmp_path / "out")).run_next_event()
    (done,) = fake.calls("PATCH", "rest/v1/agent_events")
    assert done["status"] == "done" and "Drafted the intro." in done["report"]
    assert "usage not recorded" in caplog.text and "usage is down" in caplog.text


# ---------- the caps, before a run ----------


def capped(fake: UsageDb, **caps: Any) -> None:
    fake.settings = {"caps": {"events_per_lead_per_day": 6, **caps}}


def test_a_lead_at_its_cap_is_refused_before_the_run(tmp_path: Path) -> None:
    fake = UsageDb()
    fake.usage = [spent(15), spent(5.0), spent(None), spent(50, org="other")]
    capped(fake, usd_per_lead=20, usd_per_month=None)
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    make_worker(fake, tmp_path, runner).run_next_event()
    assert runner.calls == []
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == LEAD_SPEND_ERROR
    assert LEAD_SPEND_ERROR == "spend cap reached for this lead"
    assert usage_rows(fake) == []
    # Under the cap, the run goes ahead.
    capped(fake, usd_per_lead=20.01)
    make_worker(fake, tmp_path, runner).run_next_event()
    assert len(runner.calls) == 1


def test_the_month_at_its_cap_is_refused_for_every_lead(tmp_path: Path) -> None:
    fake = UsageDb()
    fake.usage = [
        spent(60, org="other", at="2026-11-02T00:00:00+00:00"),
        spent(40, at="2026-11-19T00:00:00+00:00"),
        # 23:00 UTC on 31 Oct is 1 November in India: this month.
        spent(1, org="other", at="2026-10-31T23:00:00+00:00"),
        spent(500, org="other", at="2026-10-15T00:00:00+00:00"),  # last month
    ]
    capped(fake, usd_per_lead=None, usd_per_month=101)
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    make_worker(fake, tmp_path, runner).run_next_event()
    assert runner.calls == []
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == MONTH_SPEND_ERROR
    assert MONTH_SPEND_ERROR == "spend cap reached for this month"
    assert fake.gets()[-1]["created_at"] == "gte.2026-10-31T18:30:00+00:00"
    capped(fake, usd_per_month=102)
    make_worker(fake, tmp_path, runner).run_next_event()
    assert len(runner.calls) == 1


def test_no_dollar_cap_reads_no_usage(tmp_path: Path) -> None:
    fake = UsageDb()
    fake.usage = [spent(5000)]
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    for caps in ({}, {"usd_per_lead": None}, {"usd_per_lead": True, "usd_per_month": -3}):
        capped(fake, **caps)
        make_worker(fake, tmp_path, runner).run_next_event()
    assert len(runner.calls) == 3 and fake.gets() == []


@pytest.mark.parametrize("caps", [{"usd_per_lead": 1}, {"usd_per_month": 1}])
def test_a_set_cap_whose_spend_cannot_be_read_refuses_the_run(
    tmp_path: Path, caplog: pytest.LogCaptureFixture, caps: dict[str, Any]
) -> None:
    fake = UsageDb()
    fake.usage_fails = True
    capped(fake, **caps)
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    with caplog.at_level(logging.WARNING):
        make_worker(fake, tmp_path, runner).run_next_event()
    assert runner.calls == []
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == SPEND_UNKNOWN_ERROR
    assert SPEND_UNKNOWN_ERROR == "spend could not be checked, so the run did not start"
    assert "spend not read, run refused (GET rest/v1/agent_usage failed" in caplog.text
    assert usage_rows(fake) == []


def test_a_broken_usage_answer_refuses_too(tmp_path: Path) -> None:
    class Garbled(UsageDb):
        def handle(self, request: httpx.Request) -> httpx.Response:
            if request.url.path == "/rest/v1/agent_usage" and request.method == "GET":
                super().handle(request)
                return httpx.Response(200, content=b"not json")
            return super().handle(request)

    fake = Garbled()
    capped(fake, usd_per_lead=5)
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    make_worker(fake, tmp_path, runner).run_next_event()
    assert runner.calls == []
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == SPEND_UNKNOWN_ERROR


def test_with_no_dollar_cap_an_unreadable_table_changes_nothing(tmp_path: Path) -> None:
    fake = UsageDb()
    fake.usage_fails = True
    capped(fake, usd_per_lead=None, usd_per_month=None)
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    make_worker(fake, tmp_path, runner).run_next_event()
    assert len(runner.calls) == 1 and fake.gets() == []


def test_a_sum_that_hit_its_bound_without_reaching_the_cap_refuses(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    import studio1_worker.queue as queue

    monkeypatch.setattr(queue, "USAGE_PAGE_ROWS", 1)
    monkeypatch.setattr(queue, "USAGE_MAX_PAGES", 2)
    fake = UsageDb()
    fake.usage = [spent(1), spent(1), spent(1)]
    capped(fake, usd_per_lead=3)
    fake.events = [event_row("reply_received", message="yes")]
    runner = SpendRunner(tmp_path / "out")
    with caplog.at_level(logging.WARNING):
        make_worker(fake, tmp_path, runner).run_next_event()
    assert runner.calls == []
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == SPEND_UNKNOWN_ERROR
    assert "the lead's spend was not read in full" in caplog.text
    # Reaching the cap inside the bound is the ordinary refusal.
    capped(fake, usd_per_lead=2)
    make_worker(fake, tmp_path, runner).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == LEAD_SPEND_ERROR
    # The month's sum is bounded the same way.
    capped(fake, usd_per_lead=None, usd_per_month=3)
    make_worker(fake, tmp_path, runner).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == SPEND_UNKNOWN_ERROR


def test_the_spend_check_runs_after_the_daily_cap(tmp_path: Path) -> None:
    fake = UsageDb()
    fake.today = 7
    capped(fake, usd_per_lead=1)
    fake.events = [event_row()]
    make_worker(fake, tmp_path, SpendRunner(tmp_path / "out")).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["error"] == CAP_ERROR
    assert fake.gets() == []


def test_the_spend_note_reaches_the_report_path_unchanged(tmp_path: Path) -> None:
    """The reply the runner gives is still the report: spend rides beside it."""
    fake = FakeSupabase()
    fake.events = [event_row("reply_received", message="yes")]
    make_worker(fake, tmp_path, SpendRunner(tmp_path / "out")).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["report"] == REPLY


def test_the_spend_folder_is_private(tmp_path: Path) -> None:
    seen: list[int] = []
    script = textwrap.dedent(
        """
        import os, stat
        folder = os.path.dirname(os.environ["STUDIO1_SPEND_FILE"])
        print(stat.S_IMODE(os.stat(folder).st_mode))
        """
    )
    result = ScriptRunner(tmp_path, script).run(THREAD, "prompt")
    seen.append(int(result.reply))
    assert seen == [0o700]
    assert os.environ.get(agent_cli.SPEND_FILE_ENV) is None
