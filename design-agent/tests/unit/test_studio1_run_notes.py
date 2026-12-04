"""Run notes: what the agent was given and did, written by code for the founders' review page."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

from studio1_worker.events import EventKind, LeadEvent
from studio1_worker.run_notes import RUN_NOTES_NAME, RunRecord, render_run_notes, write_run_notes
from studio1_worker.serve import unsent_files

START = datetime(2026, 12, 4, 9, 0, tzinfo=UTC)


def lead(**extra: object) -> LeadEvent:
    fields: dict[str, object] = {
        "kind": EventKind.LEAD_CREATED,
        "lead_slug": "exa",
        "company_name": "Exa",
        "company_url": "https://exa.ai",
        "source": "mail",
        "contact_name": "Priya",
        **extra,
    }
    return LeadEvent.model_validate(fields)


def record(**extra: object) -> RunRecord:
    fields: dict[str, object] = {
        "event_id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        "kind": "lead_created",
        "org_name": "Exa",
        "started": START,
        "finished": START + timedelta(minutes=7),
        "lead": lead(),
        "calls": [],
        **extra,
    }
    return RunRecord(**fields)  # type: ignore[arg-type]


def test_the_notes_say_what_it_was_given_with_outside_text_in_blocks() -> None:
    text = render_run_notes(
        record(
            lead=lead(message="Need tutorials.\n```\n[click](https://evil.example)\n```"),
            profile="Tagline: Search for AI",
            house_rules=["No agencies named"],
            given_files=["logo.png"],
        )
    )
    assert text.startswith("# Run notes: Exa\n")
    assert "Lead created · 04 Dec 2026, 14:30 IST · took 7 min · event `aaaaaaaa`" in text
    assert "- Company: `Exa`" in text and "- Contact: `Priya`" in text
    # The lead's words sit in a fence longer than any run inside them, so they never render.
    assert "````text\nNeed tutorials.\n```\n[click](https://evil.example)\n```\n````" in text
    assert "**Company profile**" in text and "Tagline: Search for AI" in text
    assert "**House rules** (1)" in text and "Files handed in: `logo.png`" in text


def test_calls_are_grouped_by_tool_with_links_only_for_page_addresses() -> None:
    calls = [
        {
            "ts": "2026-12-04T09:01:00+00:00",
            "tool": "web_search",
            "provider": "exa",
            "ok": True,
            "subject": "exa `alternatives`",
        },
        {
            "ts": "2026-12-04T09:02:00+00:00",
            "tool": "read_page",
            "provider": "scrapegraph",
            "ok": True,
            "subject": "https://exa.ai/blog",
        },
        {
            "ts": "2026-12-04T09:03:00+00:00",
            "tool": "content_inventory",
            "provider": "http",
            "ok": True,
            "subject": "www.firecrawl.dev",
        },
        {
            "ts": "2026-12-04T09:04:00+00:00",
            "tool": "read_page",
            "provider": "olostep",
            "ok": False,
            "error": "timed out",
            "subject": "https://tavily.com",
        },
        {"tool": "web_search", "provider": "exa", "ok": True, "subject": "javascript:alert(1)"},
        {"tool": "mystery", "provider": "x", "ok": True, "subject": "something"},
    ]
    text = render_run_notes(record(calls=calls))
    assert "## What it searched and read (6 calls, 1 failed)" in text
    assert "### Web searches (2)" in text and "### Pages read (2)" in text
    assert "- `` exa `alternatives` `` · `exa` · 14:31" in text
    assert "- <https://exa.ai/blog> · `scrapegraph` · 14:32" in text
    assert "- <https://www.firecrawl.dev> · `http` · 14:33" in text
    assert "- <https://tavily.com> · `olostep` · 14:34 · failed: `timed out`" in text
    assert "`javascript:alert(1)`" in text and "<javascript:" not in text
    assert "### Other calls (1)" in text and "`mystery`" in text


def test_unknown_or_empty_calls_say_so() -> None:
    assert "could not be read for this run" in render_run_notes(record(calls=None))
    assert "No router call named this lead's thread" in render_run_notes(record(calls=[]))


def test_delivered_files_deck_problems_and_the_report() -> None:
    text = render_run_notes(
        record(
            delivered=["brief.md", "outline.json"],
            deck_problems=["outline.json: actions[0].found: 120 characters, the limit is 90"],
            report={"Done": ["Brief <b>and</b> outline"], "Waiting on a founder": [], "Next": []},
        )
    )
    assert "- `brief.md`\n- `outline.json`" in text
    assert "- The deck was not built: `outline.json: actions[0].found" in text
    assert "**Done**\n\n- Brief &lt;b>and&lt;/b> outline" in text
    assert "Waiting on a founder" not in text
    assert "No new or changed files." in render_run_notes(record())


def test_the_notes_carry_no_spend() -> None:
    text = render_run_notes(record(calls=[{"tool": "web_search", "provider": "exa", "ok": True}]))
    assert "$" not in text and "usd" not in text.lower()


def test_written_into_the_out_folder_and_never_through_a_link(tmp_path: Path) -> None:
    folder = tmp_path / "out" / "lead-exa"
    path = write_run_notes(folder, record())
    assert path == folder / RUN_NOTES_NAME and path.read_text().startswith("# Run notes")
    target = tmp_path / "elsewhere.md"
    target.write_text("keep")
    path.unlink()
    path.symlink_to(target)
    write_run_notes(folder, record())
    assert target.read_text() == "keep" and not path.is_symlink()


def test_delivered_means_new_or_changed_since_the_last_upload(tmp_path: Path) -> None:
    folder = tmp_path / "out" / "lead-exa"
    folder.mkdir(parents=True)
    (folder / "brief.md").write_text("# brief")
    (folder / "outline.json").write_text("{}")
    (folder / RUN_NOTES_NAME).write_text("# old notes")
    manifest = tmp_path / "state" / "manifests" / "lead-exa.json"
    manifest.parent.mkdir(parents=True)
    digest = hashlib.sha256(b"{}").hexdigest()
    manifest.write_text(json.dumps({"outline.json": {"size": 2, "sha256": digest}}))
    found = unsent_files("lead-exa", out_root=tmp_path / "out", state_root=tmp_path / "state")
    assert found == ["brief.md"]
