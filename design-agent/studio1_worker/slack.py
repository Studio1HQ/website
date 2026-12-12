"""Each lead's progress in its own thread of a private Slack channel (`#leads`).

For every event the worker finishes or fails, wherever it was started:

- the first time a company comes up, a parent message: the company, how it reached us (or that it
  is an Outreach prospect) and a link to its dashboard page. The parent carries Slack message
  metadata with the org id, so the Slack app (`slack_app.py`) can tell a lead thread from any
  other thread without this machine's files;
- a reply in that thread: the event's plain name and the three lists (Done, Waiting on a
  founder, Next), or the short failure reason.

A lead's links go to its Inbound page, a prospect's (a prospect kit or a signal check) to its
Outreach page. `post_message` posts one message at the top of the channel instead, for the
Monday pipeline review (`posts.py`).

The report body is never posted: prices are founders-only and a report can quote them. Amounts in
list items are hidden as well, for the same reason.

Rules it keeps:

- Off unless `SLACK_BOT_TOKEN` and `STUDIO1_SLACK_LEADS_CHANNEL` are both set and the channel is a
  private channel the bot is in, not shared with another organisation (one `conversations.info`
  check). Off means the worker runs exactly as before, and one log line says why.
- Slack trouble never fails an event and holds it up for at most a few seconds: one log line with
  ids and Slack's error code, never content or the token.
- Everything shown came from strangers or from a model that read their pages. It is cut to one
  line without control characters, capped, escaped for Slack (`&`, `<`, `>`) and sent as text
  Slack is told not to parse (`verbatim`), so it cannot become a mention, a channel ping or a
  link. The only link is the one built here, to the dashboard.
- It talks only to slack.com/api, through the template's `SlackClient`.
- Which thread belongs to which lead is kept in `workspace/state/slack/leads.json` (owner-only,
  written atomically). If the file is lost, the next event starts a new parent.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import httpx

from design_agent.surfaces.slack.client import SlackClient, SlackError
from studio1_worker.drive import _read_json, _write_private
from studio1_worker.events import HEADINGS, PROSPECT_KINDS, EventKind, plain_text
from studio1_worker.queue import QueuedEvent
from studio1_worker.runners import REPO_ROOT

_LOGGER = logging.getLogger(__name__)

ENV_TOKEN = "SLACK_BOT_TOKEN"  # noqa: S105 - the name of the variable, not a secret
ENV_CHANNEL = "STUDIO1_SLACK_LEADS_CHANNEL"
ENV_DASHBOARD = "STUDIO1_DASHBOARD_URL"
DEFAULT_DASHBOARD = "https://dashboard.studio1hq.com"
STATE_PATH = REPO_ROOT / "workspace" / "state" / "slack" / "leads.json"

#: The metadata event type on a lead thread's parent message (letters, digits, underscores).
LEAD_EVENT_TYPE = "studio1_lead"
#: How long one Slack call may take, and all of them for one event together.
CALL_SECONDS = 4.0
EVENT_SECONDS = 10.0

MAX_NAME_CHARS = 120
MAX_ITEM_CHARS = 240
MAX_ITEMS = 8
MAX_REASON_CHARS = 300
#: Slack's limit for one section's text is 3000 characters; escaping can lengthen an item.
SECTION_BUDGET = 2900
#: Answers to a reply in a thread whose parent is gone: start a new parent next time.
LOST_THREAD = frozenset({"thread_not_found", "message_not_found", "invalid_thread_ts"})

#: The dashboard's own words for each event (`KIND_WORDS` in the website's
#: lib/internal/inbound/wording.ts).
KIND_WORDS: Mapping[EventKind, str] = {
    EventKind.LEAD_CREATED: "Research the lead",
    EventKind.CALL_NOTES_ADDED: "Call notes added",
    EventKind.FOUNDER_ANSWERS: "Founder answers",
    EventKind.PROPOSAL_SENT: "Proposal sent",
    EventKind.REPLY_RECEIVED: "Reply received",
    EventKind.WON: "Marked won",
    EventKind.LOST: "Marked lost",
    EventKind.ASK: "Asked the agent",
    EventKind.FOLLOW_UP_DUE: "Follow-up was due",
    EventKind.REFRESH_PROFILE: "Looked the company up again",
    EventKind.PROSPECT_KIT: "Prospect kit",
    EventKind.SIGNAL_CHECK: "Checked for signals",
}
_HOW_IT_CAME = {
    "inbound_call": "Booked a call",
    "booking": "Booked a call",
    "inbound_email": "Wrote to us by email",
    "mail": "Wrote to us by email",
    "manual": "Added on the dashboard",
}

_CHANNEL_ID = re.compile(r"[CG][A-Z0-9]{6,20}")
_TS = re.compile(r"\d{9,11}\.\d{1,7}")
_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
_LOCAL_HOSTS = ("localhost", "127.0.0.1")

# Money in a list item: a symbol or code before a number, or a number before a code or a word.
_SYMBOL = r"(?:US\$|A\$|C\$|S\$|\$|€|£|₹|¥)"
_CODE = r"(?:USD|EUR|GBP|INR|CAD|AUD|SGD|Rs\.?)"
_AMOUNT = r"\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|mn|bn|lakhs?|crores?|thousand|million|billion)(?!\w))?"
_MONEY = re.compile(
    rf"{_SYMBOL}\s?{_AMOUNT}"
    rf"|(?<!\w){_CODE}\s?{_AMOUNT}"
    rf"|(?<![\w.,]){_AMOUNT}\s?(?:{_CODE}|dollars?|euros?|pounds?|rupees?)(?!\w)"
    rf"|(?<![\w.,])\d[\d,]*(?:\.\d+)?\s?(?:lakhs?|crores?)(?!\w)",
    re.IGNORECASE,
)
HIDDEN_AMOUNT = "[amount hidden]"


# ---------- text ----------


def escape(text: str) -> str:
    """Slack's three control characters as entities, so text cannot open a link or a mention."""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def hide_amounts(text: str) -> str:
    return _MONEY.sub(HIDDEN_AMOUNT, text)


def shown(value: object, limit: int, *, amounts: bool = False) -> str:
    """Outside text as a Slack line: one line, no control characters, at most `limit`
    characters before escaping, amounts hidden unless `amounts`, escaped."""
    line = plain_text(value, limit, strip_html=False)
    return escape(line if amounts else hide_amounts(line))


def section(text: str) -> dict[str, Any]:
    """A block of mrkdwn Slack shows as written: no auto-links, names or mentions."""
    return {"type": "section", "text": {"type": "mrkdwn", "text": text, "verbatim": True}}


def list_text(title: str, items: Sequence[object]) -> str:
    lines = [f"*{title}*"]
    kept = [line for item in items if (line := shown(item, MAX_ITEM_CHARS))]
    if not kept:
        return f"*{title}*\nNothing listed."
    for number, line in enumerate(kept):
        candidate = f"• {line}"
        rest = len(kept) - number
        if number == MAX_ITEMS or sum(map(len, lines)) + len(candidate) > SECTION_BUDGET:
            lines.append(f"and {rest} more on the lead page")
            break
        lines.append(candidate)
    return "\n".join(lines)


# ---------- settings ----------


def dashboard_base(value: str | None) -> str | None:
    """The dashboard's address without a trailing slash, or None when it is not a plain web
    address. http is allowed for this machine only (a local dashboard)."""
    text = (value or "").strip().rstrip("/")
    if not text:
        return DEFAULT_DASHBOARD
    if re.search(r"[\s<>|]", text):
        return None
    try:
        parts = urlsplit(text)
        host = (parts.hostname or "").lower()
        local = host in _LOCAL_HOSTS or host.endswith(".localhost")
        fine = (
            (parts.scheme == "https" or (parts.scheme == "http" and local))
            and bool(host)
            and parts.username is None
            and parts.password is None
            and not parts.query
            and not parts.fragment
        )
    except ValueError:
        return None
    return text if fine else None


def lead_link(base: str, org_id: str) -> str:
    if not _UUID.fullmatch(org_id):
        raise ValueError("an org id is a UUID")
    return f"{base}/inbound/{org_id}"


def research_link(base: str, org_id: str) -> str:
    """The lead's Research page: the newest brief with its sources, and the run's notes."""
    return f"{lead_link(base, org_id)}/research"


#: At most this many deck links in one post; a run makes one deck, rarely two.
MAX_DECK_LINKS = 3


def company_link(base: str, event: QueuedEvent) -> tuple[str, str]:
    """The dashboard page for the event's company and the link's words: the Outreach page for
    a prospect's event, the Inbound page for a lead's."""
    if event.kind in PROSPECT_KINDS:
        if not _UUID.fullmatch(event.org_id):
            raise ValueError("an org id is a UUID")
        return f"{base}/outreach/{event.org_id}", "Open the company page"
    return lead_link(base, event.org_id), "Open the lead page"


#: A Google Slides link as Drive gives it; anything else is not posted.
_SLIDES = re.compile(r"https://docs\.google\.com/presentation/d/[A-Za-z0-9_-]{10,100}/edit")

#: The dashboard page the Monday pipeline review links to.
GTM_PATH = "/gtm"


def lead_metadata(org_id: str) -> dict[str, Any]:
    return {"event_type": LEAD_EVENT_TYPE, "event_payload": {"org_id": org_id}}


def org_of_metadata(metadata: object) -> str | None:
    """The org id our own metadata names, or None for anything else."""
    if not isinstance(metadata, Mapping) or metadata.get("event_type") != LEAD_EVENT_TYPE:
        return None
    payload = metadata.get("event_payload")
    org_id = payload.get("org_id") if isinstance(payload, Mapping) else None
    return org_id if isinstance(org_id, str) and _UUID.fullmatch(org_id) else None


def channel_id(value: str | None) -> str | None:
    text = (value or "").strip()
    return text if _CHANNEL_ID.fullmatch(text) else None


@dataclass(frozen=True)
class LeadsSettings:
    token: str = field(repr=False)
    channel: str
    dashboard: str

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> tuple[LeadsSettings | None, str]:
        """The settings, or None and why Slack is off. Never names the token's value."""
        env = os.environ if env is None else env
        token = (env.get(ENV_TOKEN) or "").strip()
        raw_channel = (env.get(ENV_CHANNEL) or "").strip()
        missing = [n for n, v in ((ENV_TOKEN, token), (ENV_CHANNEL, raw_channel)) if not v]
        if missing:
            return None, f"{' and '.join(missing)} not set"
        channel = channel_id(raw_channel)
        if channel is None:
            return None, f"{ENV_CHANNEL} is not a channel id (it starts with C and has no #)"
        dashboard = dashboard_base(env.get(ENV_DASHBOARD))
        if dashboard is None:
            _LOGGER.warning("%s is not a web address; using %s", ENV_DASHBOARD, DEFAULT_DASHBOARD)
            dashboard = DEFAULT_DASHBOARD
        return cls(token, channel, dashboard), ""


# ---------- which thread is whose ----------


class ThreadBook:
    """org id -> the parent message of its thread, in one owner-only file."""

    def __init__(self, path: Path = STATE_PATH) -> None:
        self.path = path

    def _leads(self) -> dict[str, Any]:
        leads = _read_json(self.path).get("leads")
        return leads if isinstance(leads, dict) else {}

    def get(self, org_id: str, channel: str) -> str | None:
        """The parent's ts in this channel, or None (another channel's thread does not count)."""
        entry = self._leads().get(org_id)
        if not isinstance(entry, dict) or entry.get("channel") != channel:
            return None
        ts = entry.get("ts")
        return ts if isinstance(ts, str) and _TS.fullmatch(ts) else None

    def put(self, org_id: str, channel: str, ts: str) -> None:
        leads = self._leads()
        leads[org_id] = {"channel": channel, "ts": ts}
        _write_private(self.path, {"leads": leads})

    def forget(self, org_id: str) -> None:
        leads = self._leads()
        if leads.pop(org_id, None) is not None:
            _write_private(self.path, {"leads": leads})


# ---------- posting ----------

#: Reads an org's source from the database (for the parent message). May raise.
SourceOf = Callable[[str], str | None]


class SlackOff(RuntimeError):
    """Posting is off: the channel is not one the worker may post in."""


class LeadPoster:
    """Posts each finished or failed event to its lead's thread (module doc). Never raises."""

    def __init__(
        self,
        settings: LeadsSettings,
        *,
        book: ThreadBook | None = None,
        source_of: SourceOf | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.settings = settings
        self.book = book or ThreadBook()
        self._source_of = source_of
        self._transport = transport
        self._ready: bool | None = None

    def __repr__(self) -> str:
        return f"LeadPoster(channel={self.settings.channel!r})"

    def _client(self) -> SlackClient:
        return SlackClient(self.settings.token, transport=self._transport, timeout=CALL_SECONDS)

    def _run[T](self, work: Callable[[SlackClient], Awaitable[T]]) -> T:
        """One short-lived client and event loop for a few calls, under one time limit."""

        async def go() -> T:
            client = self._client()
            try:
                return await asyncio.wait_for(work(client), EVENT_SECONDS)
            finally:
                await client.aclose()

        return asyncio.run(go())

    # -- the channel check --

    def check(self) -> bool:
        """Whether posting is on: checked once per process (module doc), with one log line."""
        if self._ready is None:
            reason = self._why_not_ready()
            self._ready = reason is None
            if reason is None:
                _LOGGER.info("slack: lead updates go to channel %s", self.settings.channel)
            else:
                _LOGGER.warning("slack: lead updates are off (%s)", reason)
        return self._ready

    def _why_not_ready(self) -> str | None:
        async def info(client: SlackClient) -> dict[str, Any]:
            return await client.call("conversations.info", {"channel": self.settings.channel})

        try:
            found = self._run(info)
        except SlackError as error:
            hint = (
                ": invite the bot to the channel"
                if error.code == "channel_not_found"
                else ": add the groups:read scope and reinstall"
                if error.code == "missing_scope"
                else ""
            )
            return f"could not check channel {self.settings.channel}, Slack said {error.code}{hint}"
        except Exception as error:  # noqa: BLE001 - Slack is an extra; the worker goes on
            return f"could not check channel {self.settings.channel} ({type(error).__name__})"
        channel = found.get("channel") if isinstance(found, dict) else None
        if not isinstance(channel, dict):
            return "Slack sent no channel"
        if channel.get("is_im") or channel.get("is_mpim"):
            return "the channel id is a direct message"
        if channel.get("is_private") is not True:
            return "the channel is public; lead updates go only to a private channel"
        if channel.get("is_ext_shared") or channel.get("is_pending_ext_shared"):
            return "the channel is shared with another organisation"
        if channel.get("is_archived"):
            return "the channel is archived"
        if channel.get("is_member") is False:
            return "the bot is not in the channel"
        return None

    # -- events --

    def started(self, event: QueuedEvent) -> None:
        """A new lead's first post, as its run starts, so the thread is there while it works."""
        label = KIND_WORDS.get(event.kind, "Event")
        words = "The research and the pitch deck link here when they are done."
        self._post(event, [section(f"*{label}*: started. {words}")], f"{label}: started")

    def finished(
        self,
        event: QueuedEvent,
        lists: Mapping[str, Sequence[str]],
        *,
        research: bool = False,
        decks: Sequence[str] = (),
    ) -> None:
        """The event's lists, and links to what it delivered: the Research page when a brief or
        run notes went up, and each deck in Google Slides. A prospect's research lives on its
        Outreach page, which the post already links."""
        label = KIND_WORDS.get(event.kind, "Event")
        blocks = [section(f"*{label}*: done")]
        blocks += [section(list_text(title, lists.get(title) or ())) for title in HEADINGS]
        links = []
        if research and event.kind not in PROSPECT_KINDS:
            url = research_link(self.settings.dashboard, event.org_id)
            links.append(f"*Research:* <{url}|the brief, its sources and the run's notes>")
        for url in list(decks)[:MAX_DECK_LINKS]:
            if _SLIDES.fullmatch(url):
                links.append(f"*Deck:* <{url}|open in Google Slides>")
        if links:
            blocks.append(section("\n".join(links)))
        self._post(event, blocks, f"{label}: done")

    def failed(self, event: QueuedEvent, reason: str) -> None:
        label = KIND_WORDS.get(event.kind, "Event")
        why = shown(reason, MAX_REASON_CHARS) or "no reason given"
        self._post(event, [section(f"*{label}*: failed. {why}")], f"{label}: failed")

    def _post(self, event: QueuedEvent, blocks: list[dict[str, Any]], fallback: str) -> None:
        try:
            if not self.check():
                return
            link, words = company_link(self.settings.dashboard, event)
            blocks = [*blocks, section(f"<{link}|{words}>")]
            parent = self.book.get(event.org_id, self.settings.channel)
            parent_blocks = None if parent else self._parent_blocks(event, link, words)

            async def work(client: SlackClient) -> None:
                await self._send(client, event, parent, parent_blocks, blocks, fallback)

            self._run(work)
        except SlackError as error:
            _LOGGER.warning(
                "slack: event %s on org %s not posted (%s: %s)",
                event.id,
                event.org_id,
                error.method,
                error.code,
            )
        except TimeoutError:
            _LOGGER.warning(
                "slack: event %s on org %s not posted (no answer in %ss)",
                event.id,
                event.org_id,
                EVENT_SECONDS,
            )
        except Exception as error:  # noqa: BLE001 - Slack is an extra; the event already finished
            _LOGGER.warning(
                "slack: event %s on org %s not posted (%s)",
                event.id,
                event.org_id,
                type(error).__name__,
            )

    async def _send(
        self,
        client: SlackClient,
        event: QueuedEvent,
        parent: str | None,
        parent_blocks: list[dict[str, Any]] | None,
        blocks: list[dict[str, Any]],
        fallback: str,
    ) -> None:
        channel = self.settings.channel
        if parent is None:
            posted = await client.call(
                "chat.postMessage",
                {
                    **_quiet(channel),
                    "text": "New lead thread",
                    "blocks": parent_blocks,
                    "metadata": lead_metadata(event.org_id),
                },
            )
            ts = posted.get("ts")
            if not isinstance(ts, str) or not _TS.fullmatch(ts):
                raise SlackError("chat.postMessage", "no_ts")
            self.book.put(event.org_id, channel, ts)
            parent = ts
        try:
            await client.call(
                "chat.postMessage",
                {**_quiet(channel), "thread_ts": parent, "text": fallback, "blocks": blocks},
            )
        except SlackError as error:
            if error.code in LOST_THREAD:
                self.book.forget(event.org_id)
            raise

    def _parent_blocks(self, event: QueuedEvent, link: str, words: str) -> list[dict[str, Any]]:
        if event.kind in PROSPECT_KINDS:
            name = shown(event.org_name, MAX_NAME_CHARS, amounts=True) or "Unnamed company"
            return [
                section(f"*{name}*\nAn Outreach prospect: we are the ones reaching out"),
                section(f"<{link}|{words}>"),
            ]
        name = shown(event.org_name, MAX_NAME_CHARS, amounts=True) or "Unnamed lead"
        how = _HOW_IT_CAME.get(event.text("source") or "") or self._how_from_database(event)
        return [
            section(f"*{name}*\nHow it reached us: {how}"),
            section(f"<{link}|{words}>"),
        ]

    # -- a message of its own in the channel (the Monday pipeline review) --

    def post_message(self, blocks: list[dict[str, Any]], fallback: str) -> None:
        """Post one message at the top of the leads channel, not in a thread. Unlike the event
        posts it raises (SlackError, TimeoutError and the like), so the caller can record why a
        post failed. Off (the channel check failed) raises `SlackOff`."""
        if not self.check():
            raise SlackOff("the leads channel did not pass its check")

        async def work(client: SlackClient) -> None:
            await client.call(
                "chat.postMessage",
                {**_quiet(self.settings.channel), "text": fallback, "blocks": blocks},
            )

        self._run(work)

    def _how_from_database(self, event: QueuedEvent) -> str:
        if self._source_of is not None:
            try:
                found = _HOW_IT_CAME.get(self._source_of(event.org_id) or "")
            except Exception as error:  # noqa: BLE001 - a missing line, never a missing post
                _LOGGER.warning(
                    "slack: source of org %s not read (%s)", event.org_id, type(error).__name__
                )
                found = None
            if found:
                return found
        return "Not recorded"


def _quiet(channel: str) -> dict[str, Any]:
    """Fields for a post that pings nobody and previews no link."""
    return {
        "channel": channel,
        "unfurl_links": False,
        "unfurl_media": False,
        "link_names": False,
        "parse": "none",
    }


def lead_poster_from_env(
    env: Mapping[str, str] | None = None,
    *,
    source_of: SourceOf | None = None,
    book: ThreadBook | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> LeadPoster | None:
    """The poster when Slack is set up and the channel passes the check, else None. Logs once
    either way."""
    settings, why = LeadsSettings.from_env(env)
    if settings is None:
        _LOGGER.info("slack: lead updates are off (%s)", why)
        return None
    poster = LeadPoster(settings, book=book, source_of=source_of, transport=transport)
    return poster if poster.check() else None
