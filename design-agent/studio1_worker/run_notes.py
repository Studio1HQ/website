"""Run notes: what the agent was given for one event and what it did, written by code after the
run into `out/<thread>/run-notes.md`, so it is stored with the run's files and the founders can
review the run on the dashboard beside the agent's brief.

The brief (`brief.md`) is the agent's own: what it found, and its sources. These notes are the
record around it, from facts the worker holds: the lead details, the company profile and the
lead's words it was handed, every router call that named the thread (tool, what it searched or
read, which provider answered, whether it worked), the files it delivered, decks that were not
built, and its closing report.

Outside text (the lead's words, call notes, the public profile, search queries) is put in code
blocks or code spans, so it is shown as written and never becomes a link or formatting. A link
is made only from a logged page address that is a plain http(s) URL. No spend: every Inbound user
can open a lead's files, and spend is the founders' alone.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from studio1_worker.events import LeadEvent

RUN_NOTES_NAME = "run-notes.md"

#: India keeps UTC+05:30 all year; the founders read times in it.
_IST = timezone(timedelta(hours=5, minutes=30), "IST")

#: Router tools, in the order a reader wants them, and how each is headed.
_TOOLS: tuple[tuple[str, str], ...] = (
    ("web_search", "Web searches"),
    ("read_page", "Pages read"),
    ("extract_fields", "Fields taken from pages"),
    ("content_inventory", "Blogs and content counted"),
    ("distribution", "Channels checked"),
    ("similar_companies", "Similar companies looked up"),
    ("lookup_company", "Company lookups"),
)
#: Tools whose subject is a page, site or domain rather than a query.
_SITE_TOOLS = {
    "read_page",
    "extract_fields",
    "content_inventory",
    "distribution",
    "similar_companies",
}
_URL = re.compile(r"https?://[^\s<>\"'`\\]+")
_DOMAIN = re.compile(r"(?:[a-z0-9-]+\.)+[a-z]{2,}(?:/[^\s<>\"'`\\]*)?", re.IGNORECASE)


@dataclass
class RunRecord:
    """Everything the notes say about one run. The worker fills it as the run goes."""

    event_id: str
    kind: str
    org_name: str
    started: datetime
    finished: datetime
    lead: LeadEvent | None = None
    profile: str | None = None
    house_rules: Sequence[str] = ()
    given_files: Sequence[str] = ()
    #: The router's log lines for this thread (`usage.SearchCalls.calls`); None when unread.
    calls: Sequence[Mapping[str, Any]] | None = None
    delivered: Sequence[str] = ()
    deck_problems: Sequence[str] = ()
    report: Mapping[str, Sequence[str]] = field(default_factory=dict)


def write_run_notes(folder: Path, record: RunRecord) -> Path | None:
    """Write the notes into the thread's out folder; None when the folder is not a real one."""
    if folder.is_symlink():
        return None
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / RUN_NOTES_NAME
    if path.is_symlink():
        path.unlink()
    path.write_text(render_run_notes(record), encoding="utf-8")
    return path


def render_run_notes(record: RunRecord) -> str:
    started = record.started.astimezone(_IST)
    minutes = max(0, round((record.finished - record.started).total_seconds() / 60))
    took = "under a minute" if minutes == 0 else f"{minutes} min"
    lines = [
        f"# Run notes: {_plain(record.org_name) or 'this lead'}",
        "",
        f"{_label(record.kind)} · {started:%d %b %Y, %H:%M} IST · took {took} · event "
        f"`{record.event_id[:8]}`",
        "",
        "Written by the worker after the run, from what it gave the agent and what the router "
        "logged. What the agent found, with its sources, is in its brief.",
        "",
    ]
    lines += _given(record)
    lines += _calls(record.calls)
    lines += _delivered(record)
    lines += _report(record.report)
    return "\n".join(lines).rstrip() + "\n"


# ---------- sections ----------


def _given(record: RunRecord) -> list[str]:
    lines = ["## What it was given", ""]
    lead = record.lead
    if lead is not None:
        details = [
            ("Company", lead.company_name),
            ("Website", lead.company_url),
            ("Came from", lead.source),
            ("Contact", lead.contact_name),
            ("Role", lead.contact_role),
            ("Call at", lead.call_at),
        ]
        lines += [f"- {name}: {_code(value)}" for name, value in details if value]
        lines.append("")
        asker = "a founder" if lead.founder_asked else "the team"
        blocks = [
            (f"The ask, from {asker}", lead.ask),
            ("The founders' answers", lead.answers),
            ("The lead's message", lead.message),
            ("Call notes", lead.notes),
        ]
        for title, text in blocks:
            if text and text.strip():
                lines += [f"**{title}**", "", *_fence(text), ""]
    if record.profile and record.profile.strip():
        lines += [
            "**Company profile** (gathered from public sources before the run, without a model)",
            "",
            *_fence(record.profile),
            "",
        ]
    if record.house_rules:
        lines += [f"**House rules** ({len(record.house_rules)})", ""]
        lines += [*_fence("\n".join(f"- {rule}" for rule in record.house_rules)), ""]
    if record.given_files:
        names = ", ".join(_code(name) for name in record.given_files)
        lines += [f"Files handed in: {names}", ""]
    return lines


def _calls(calls: Sequence[Mapping[str, Any]] | None) -> list[str]:
    if calls is None:
        return [
            "## What it searched and read",
            "",
            "The router's log could not be read for this run, so its calls are not listed.",
            "",
        ]
    failed = sum(1 for call in calls if call.get("ok") is False)
    count = f"{len(calls)} call{'s' if len(calls) != 1 else ''}"
    lines = [f"## What it searched and read ({count}{f', {failed} failed' if failed else ''})", ""]
    if not calls:
        lines += [
            "No router call named this lead's thread. A search the agent made without the "
            "thread id is not listed.",
            "",
        ]
        return lines
    known = {tool for tool, _ in _TOOLS}
    groups: dict[str, list[Mapping[str, Any]]] = {}
    for call in calls:
        tool = str(call.get("tool") or "other")
        groups.setdefault(tool if tool in known else "other", []).append(call)
    for tool, heading in (*_TOOLS, ("other", "Other calls")):
        group = groups.get(tool)
        if not group:
            continue
        lines += [f"### {heading} ({len(group)})", ""]
        lines += [_call_line(tool, call) for call in group]
        lines.append("")
    return lines


def _call_line(tool: str, call: Mapping[str, Any]) -> str:
    subject = _one_line(str(call.get("subject") or ""))
    parts = [_subject(tool, subject) if subject else "(no subject logged)"]
    if tool == "other" and call.get("tool"):
        parts.append(_code(str(call["tool"])))
    provider = call.get("provider")
    if isinstance(provider, str) and provider:
        parts.append(_code(provider))
    when = _time(call.get("ts"))
    if when:
        parts.append(when)
    if call.get("ok") is False:
        error = _one_line(str(call.get("error") or "failed"))[:120]
        parts.append(f"failed: {_code(error)}")
    return "- " + " · ".join(parts)


def _delivered(record: RunRecord) -> list[str]:
    lines = ["## What it delivered", ""]
    if record.delivered:
        lines += [f"- {_code(name)}" for name in record.delivered]
    else:
        lines.append("No new or changed files.")
    for problem in record.deck_problems:
        lines.append(f"- The deck was not built: {_code(_one_line(problem)[:300])}")
    return [*lines, ""]


def _report(report: Mapping[str, Sequence[str]]) -> list[str]:
    if not any(report.values()):
        return []
    lines = ["## Its report", ""]
    for heading, items in report.items():
        if items:
            lines += [f"**{heading}**", "", *(f"- {_plain(item)}" for item in items), ""]
    return lines


# ---------- text ----------


def _label(kind: str) -> str:
    return kind.replace("_", " ").capitalize()


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _plain(text: str) -> str:
    """The agent's or a person's line, on one line, with no raw HTML."""
    return _one_line(text).replace("<", "&lt;")


def _code(text: str) -> str:
    """A code span that shows `text` as written, whatever backticks it holds."""
    text = _one_line(text)
    longest = max((len(run) for run in re.findall(r"`+", text)), default=0)
    ticks = "`" * (longest + 1)
    pad = " " if text.startswith("`") or text.endswith("`") else ""
    return f"{ticks}{pad}{text}{pad}{ticks}"


def _fence(text: str) -> list[str]:
    """A fenced block that `text` cannot close early."""
    longest = max((len(run) for run in re.findall(r"`{3,}", text)), default=2)
    fence = "`" * (longest + 1)
    return [f"{fence}text", text.strip("\n"), fence]


def _subject(tool: str, subject: str) -> str:
    """A page address as a link; a query, or anything else, as written."""
    if _URL.fullmatch(subject):
        return f"<{subject}>"
    if tool in _SITE_TOOLS and _DOMAIN.fullmatch(subject):
        return f"<https://{subject}>"
    return _code(subject)


def _time(value: object) -> str:
    if not isinstance(value, str):
        return ""
    try:
        return f"{datetime.fromisoformat(value).astimezone(_IST):%H:%M}"
    except ValueError:
        return ""
