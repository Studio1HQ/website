"""`python -m studio1_worker slack`: the template's Slack app, plus hand-over in lead threads.

Slack's Socket Mode gives each event to one connection, so this runs the template's own app
(`design_agent.surfaces.slack.bolt_app.serve`) with an adapter that adds one behaviour:

- Outside the leads channel (`STUDIO1_SLACK_LEADS_CHANNEL`) it is the template's adapter,
  unchanged: a mention starts a turn, so design asks keep working.
- In the leads channel nothing starts an agent turn here. A message that mentions the bot inside a
  lead thread is handled with no model, and queues at most one event for the worker:
  - `notes: ...` queues `call_notes_added` with the rest as `notes`;
  - `answers: ...` queues `founder_answers` with the rest as `answers`;
  - any other text queues an `ask` with it as `ask` and `asker` "founder";
  - a mention with no text gets a short reply naming the three ways and linking the lead page.
  Nothing else can be queued from Slack (`HANDOVER_KINDS`): a follow-up that came due and a
  fresh company lookup come only from the website.
  A lead thread is one whose parent message our own bot posted and which carries our metadata
  (`studio1_worker/slack.py`). Both are checked on every hand-over, because anyone in the channel
  can start a thread. A top-level mention, or one in any other thread, queues nothing.
- Only the Slack member ids in `STUDIO1_SLACK_FOUNDERS` may queue (which is why an ask from Slack
  is always a founder's). Everyone else gets a polite refusal, and an empty list lets nobody.
  Before queuing, the org is read from the database and must be an inbound lead at a stage where
  the website allows that event (`events.can_queue`). `created_by` is `slack:<member id>`.
- In a mail question's thread (a held mail the worker asked about, `mail_review.py`), a founder's
  reply needs no mention: `yes`, a website, or `no` decides the mail (`mail_review.decide`), the
  reply says what happened, and the question's message shows the decision. A `yes` or a website
  that makes a new lead turns the question's message into that lead's thread (its metadata names
  the lead), so the lead's research posts there. Any other reply is left alone, unless it
  mentions the bot: then it gets a line on how to answer.
- Otherwise messages without a mention, bots' messages, edits and other subtypes are ignored. The
  template adapter's dedupe keeps it to one event per Slack message, however often Slack
  delivers it.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import partial
from pathlib import Path
from typing import Any

from design_agent.surfaces.slack.bolt_app import SlackAdapter
from design_agent.surfaces.slack.client import SlackError
from studio1_worker.events import (
    FOUNDER_ASKER,
    MAX_ASK_CHARS,
    EventKind,
    can_queue,
    plain_lines,
    plain_text,
)
from studio1_worker.mail_review import (
    Decision,
    Review,
    decide,
    parse_answer,
    review_of_metadata,
)
from studio1_worker.mail_review import help_text as review_help
from studio1_worker.queue import QueueError, Supabase
from studio1_worker.slack import (
    DEFAULT_DASHBOARD,
    ENV_CHANNEL,
    ENV_DASHBOARD,
    REVIEW_ASK_BLOCK,
    REVIEW_PATH,
    button,
    buttons,
    channel_id,
    dashboard_base,
    escape,
    lead_link,
    lead_metadata,
    org_of_metadata,
    section,
)

_LOGGER = logging.getLogger(__name__)

ENV_FOUNDERS = "STUDIO1_SLACK_FOUNDERS"
#: The dashboard's own limit for notes and answers (`LIMITS` in the website's rules.ts).
MAX_HANDOVER_CHARS = 10_000

_PERSON = re.compile(r"[UW][A-Z0-9]{6,20}")
_TS = re.compile(r"\d{9,11}\.\d{1,7}")
_HANDOVER = re.compile(r"(notes|answers)\s*:(.*)", re.IGNORECASE | re.DOTALL)
_SLACK_MARKUP = re.compile(r"<([^<>]*)>")

_KINDS = {"notes": EventKind.CALL_NOTES_ADDED, "answers": EventKind.FOUNDER_ANSWERS}
#: The only kinds a founder can queue from Slack. Every other kind (a follow-up that came due,
#: a fresh company lookup, a stage change) is queued by the website or its daily job.
HANDOVER_KINDS = frozenset({EventKind.CALL_NOTES_ADDED, EventKind.FOUNDER_ANSWERS, EventKind.ASK})
#: The payload key each kind's text goes in (also the prefix a founder types for the first two).
_FIELD = {
    EventKind.CALL_NOTES_ADDED: "notes",
    EventKind.FOUNDER_ANSWERS: "answers",
    EventKind.ASK: "ask",
}
_WORDS = {
    EventKind.CALL_NOTES_ADDED: "call notes",
    EventKind.FOUNDER_ANSWERS: "founder answers",
    EventKind.ASK: "your ask",
}
_LIMITS = {
    EventKind.CALL_NOTES_ADDED: MAX_HANDOVER_CHARS,
    EventKind.FOUNDER_ANSWERS: MAX_HANDOVER_CHARS,
    EventKind.ASK: MAX_ASK_CHARS,
}
_STAGE_WORDS = {
    "lead": "Lead",
    "replied": "Replied",
    "call_booked": "Call booked",
    "proposal": "Proposal",
    "won": "Won",
    "lost": "Lost",
}

OUTSIDE_THREAD = (
    "In this channel I only take asks, call notes and answers, inside a lead's thread. "
    "Ask for designs in another channel."
)
NOT_A_FOUNDER = "Sorry, only a founder can ask me for things in a lead's thread."
NOT_A_LEAD = "This thread is not one of my lead threads, so I can't queue anything from it."
CHECK_FAILED = "I couldn't check this thread just now. Nothing was queued. Try again in a minute."
DB_FAILED = "I couldn't reach the dashboard's database. Nothing was queued. Try again in a minute."
GONE = "I can't find this lead on the dashboard any more, so nothing was queued."
NOT_INBOUND = "This is not an inbound lead, so nothing was queued."
UNEXPECTED = "Something went wrong on my side. Nothing was queued. Try again in a minute."
NOT_FROM_SLACK = "That can't be queued from Slack. Nothing was queued."
REVIEW_DB_FAILED = (
    "I couldn't reach the dashboard's database. Nothing changed. Try again in a minute."
)
REVIEW_NO_DB = (
    "I can't decide mail from Slack: the dashboard's database is not set up where I run. "
    "Use the review list on the dashboard."
)
REVIEW_UNEXPECTED = "Something went wrong on my side. Check the review list on the dashboard."


# ---------- text ----------


def _readable(match: re.Match[str]) -> str:
    """One piece of Slack markup as the words a person sees."""
    target, _, label = match[1].partition("|")
    if target.startswith(("@", "#")):
        return target[0] + (label.lstrip("@#") or target[1:])
    if target.startswith("!"):
        return label or "@" + target[1:].split("^", 1)[0]
    if target.startswith("mailto:"):
        return label or target.removeprefix("mailto:")
    return f"{label} ({target})" if label and label != target else target


def plain_from_slack(text: str) -> str:
    """A Slack message as plain text: links, mentions and channels as their words, Slack's three
    entities undone, then cleaned as the website cleans typed text (`events.plain_lines`). Not
    capped: the caller refuses what is too long."""
    text = _SLACK_MARKUP.sub(_readable, text)
    return plain_lines(text.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&"))


def parse_handover(text: str, bot_user_id: str) -> tuple[EventKind | None, str]:
    """What a message hands over, once the bot's mention is taken out: call notes after
    `notes:`, answers after `answers:`, any other text as an ask. (None, "") when nothing is
    left; the kind and "" when a prefix has nothing after it."""
    mention = re.compile(rf"<@{re.escape(bot_user_id)}(?:\|[^<>]*)?>")
    rest = mention.sub(" ", text).strip()
    found = _HANDOVER.fullmatch(rest)
    if found is not None:
        return _KINDS[found[1].lower()], plain_from_slack(found[2])
    ask = plain_from_slack(rest)
    return (EventKind.ASK, ask) if ask else (None, "")


def help_text(link: str) -> str:
    return (
        "Mention me with what you want done for this lead, like `@Studio1 Design shorten slide "
        "4`. Start with `notes:` to hand over call notes, or `answers:` for your answers to the "
        f"open questions. Everything else is on the <{link}|lead page>."
    )


# ---------- settings ----------


@dataclass(frozen=True)
class LeadThreads:
    """Where lead threads live, who may hand over, and the database to queue in."""

    channel: str
    founders: frozenset[str]
    dashboard: str = DEFAULT_DASHBOARD
    db: Supabase | None = field(default=None, repr=False)

    @classmethod
    def from_env(
        cls, env: Mapping[str, str] | None = None, *, db: Supabase | None = None
    ) -> tuple[LeadThreads | None, str]:
        """The settings, or None and why lead threads are off."""
        env = os.environ if env is None else env
        raw = (env.get(ENV_CHANNEL) or "").strip()
        if not raw:
            return None, f"{ENV_CHANNEL} is not set"
        channel = channel_id(raw)
        if channel is None:
            return None, f"{ENV_CHANNEL} is not a channel id (it starts with C and has no #)"
        given = [p.strip() for p in (env.get(ENV_FOUNDERS) or "").split(",") if p.strip()]
        founders = frozenset(p for p in given if _PERSON.fullmatch(p))
        if len(founders) < len(set(given)):
            _LOGGER.warning(
                "%s: %s entries are not member ids (they start with U) and were ignored",
                ENV_FOUNDERS,
                len(set(given)) - len(founders),
            )
        dashboard = dashboard_base(env.get(ENV_DASHBOARD))
        if dashboard is None:
            _LOGGER.warning("%s is not a web address; using %s", ENV_DASHBOARD, DEFAULT_DASHBOARD)
            dashboard = DEFAULT_DASHBOARD
        return cls(channel, founders, dashboard, db), ""


# ---------- the adapter ----------


@dataclass
class Studio1SlackAdapter(SlackAdapter):
    """The template's adapter, with hand-over in lead threads (module doc)."""

    leads: LeadThreads | None = None
    _bot_id: str | None = None
    _db_lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def dispatch(self, event: Mapping[str, Any], *, mention: bool) -> None:
        leads = self.leads
        if leads is None or event.get("channel") != leads.channel:
            super().dispatch(event, mention=mention)
            return
        # The leads channel never starts an agent turn, whatever the trigger mode. A thread reply
        # also sent to the channel ("thread_broadcast") is still a founder's own message.
        checked = (
            {**event, "subtype": None} if event.get("subtype") == "thread_broadcast" else event
        )
        # A founder's reply in a thread may answer a mail question without a mention.
        founder_reply = bool(event.get("thread_ts")) and event.get("user") in leads.founders
        if not (mention or founder_reply):
            return
        if not self.accepts(checked, mention=True) or not self.first_time(event):
            return
        task = asyncio.get_running_loop().create_task(
            self.hand_over(event, leads, mention=mention), name="slack lead thread"
        )
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def hand_over(
        self, event: Mapping[str, Any], leads: LeadThreads, *, mention: bool = True
    ) -> None:
        ts = str(event.get("ts") or "")
        thread_ts = str(event.get("thread_ts") or "")
        if not _TS.fullmatch(ts) or (thread_ts and not _TS.fullmatch(thread_ts)):
            return
        try:
            answer = await self._answer(event, leads, ts, thread_ts, mention)
        except Exception as error:  # noqa: BLE001 - the founder hears that it failed, never silence
            _LOGGER.warning("[slack] a lead-thread message failed: %s", type(error).__name__)
            answer = UNEXPECTED if mention else None
        if answer:
            await self._say(leads.channel, thread_ts or ts, answer)

    async def _answer(
        self, event: Mapping[str, Any], leads: LeadThreads, ts: str, thread_ts: str, mention: bool
    ) -> str | None:
        """The reply to post, or None to say nothing (a founder's talk without a mention)."""
        if not thread_ts or thread_ts == ts:
            return OUTSIDE_THREAD if mention else None
        user = str(event.get("user") or "")
        if user not in leads.founders:
            return NOT_A_FOUNDER
        try:
            parent = await self._parent(leads.channel, thread_ts)
        except SlackError as error:
            _LOGGER.warning("[slack] thread %s not checked: %s", thread_ts, error.code)
            return CHECK_FAILED if mention else None
        metadata = parent.get("metadata") if parent is not None else None
        if parent is not None and (review := review_of_metadata(metadata)) is not None:
            return await self._review(event, leads, review, parent, user, mention)
        if not mention:
            return None
        org_id = org_of_metadata(metadata)
        if org_id is None:
            return NOT_A_LEAD
        link = lead_link(leads.dashboard, org_id)
        kind, text = parse_handover(str(event.get("text") or ""), self.bot_user_id)
        if kind is None:
            return help_text(link)
        if not text:
            return (
                f"Write the {_WORDS[kind]} after `{_FIELD[kind]}:` in the same message. "
                "Nothing was queued."
            )
        if len(text) > _LIMITS[kind]:
            return (
                f"That is over {_LIMITS[kind]:,} characters, so nothing was queued. "
                f"Paste it on the <{link}|lead page> instead."
            )
        if leads.db is None:
            return (
                "I can't queue from Slack: the dashboard's database is not set up where I run. "
                f"Use the <{link}|lead page>."
            )
        return await self._queue(leads.db, org_id, kind, text, user)

    async def _queue(self, db: Supabase, org_id: str, kind: EventKind, text: str, user: str) -> str:
        if kind not in HANDOVER_KINDS:
            _LOGGER.warning("[slack] %s cannot be queued from Slack", kind.value)
            return NOT_FROM_SLACK
        words = _WORDS[kind]
        # One database call at a time: the client is shared with nothing else, but calls from
        # two founders at once would otherwise run on two threads.
        async with self._db_lock:
            try:
                org = await asyncio.to_thread(db.get_org_stage, org_id)
                if org is None:
                    return GONE
                if not org.inbound:
                    return NOT_INBOUND
                if not can_queue(org.stage, kind):
                    stage = _STAGE_WORDS.get(org.stage) or escape(plain_text(org.stage, 40))
                    return (
                        f"The agent can't take {words} while the lead is at "
                        f"{stage or 'no stage'}. Nothing was queued."
                    )
                payload = {_FIELD[kind]: text}
                if kind is EventKind.ASK:
                    # Only listed founders get this far, as the website stamps a founder's ask.
                    payload["asker"] = FOUNDER_ASKER
                await asyncio.to_thread(
                    db.queue_event, org_id, kind.value, payload, f"slack:{user}"
                )
            except QueueError as error:
                _LOGGER.warning("[slack] %s for org %s not queued: %s", kind.value, org_id, error)
                return DB_FAILED
        _LOGGER.info("[slack] queued %s for org %s from %s", kind.value, org_id, user)
        return f"Queued: {words}. The result will post here."

    async def _parent(self, channel: str, thread_ts: str) -> Mapping[str, Any] | None:
        """The thread's first message when our bot posted it, else None. Its metadata says
        whose thread it is: a lead's (`org_of_metadata`) or a mail question's."""
        found = await self.client.call(
            "conversations.replies",
            {"channel": channel, "ts": thread_ts, "limit": 1, "include_all_metadata": True},
        )
        messages = found.get("messages")
        parent = messages[0] if isinstance(messages, list) and messages else None
        if not isinstance(parent, Mapping) or parent.get("ts") != thread_ts:
            return None
        return parent if await self._posted_by_us(parent) else None

    # -- a mail question --

    async def _review(
        self,
        event: Mapping[str, Any],
        leads: LeadThreads,
        review: Review,
        parent: Mapping[str, Any],
        user: str,
        mention: bool,
    ) -> str | None:
        mention_mark = re.compile(rf"<@{re.escape(self.bot_user_id)}(?:\|[^<>]*)?>")
        text = plain_from_slack(mention_mark.sub(" ", str(event.get("text") or "")))
        answer = parse_answer(text)
        if answer is None:
            return review_help(review.guess) if mention else None
        if leads.db is None:
            return REVIEW_NO_DB
        thread_ts = str(parent.get("ts") or "")
        async with self._db_lock:
            try:
                decision = await asyncio.to_thread(
                    decide, leads.db, review, answer, user, thread_ts
                )
            except QueueError as error:
                _LOGGER.warning("[slack] mail %s not decided: %s", review.mail_id, error)
                return REVIEW_DB_FAILED
            except Exception as error:  # noqa: BLE001 - the founder hears that it failed
                _LOGGER.warning("[slack] mail %s failed: %s", review.mail_id, type(error).__name__)
                return REVIEW_UNEXPECTED
        _LOGGER.info("[slack] mail %s: %s, from %s", review.mail_id, decision.outcome, user)
        if decision.outcome == "none":
            return decision.text
        shown = await self._mark_decided(leads, parent, decision, user)
        if decision.outcome == "lead" and not shown:
            return f"{decision.text} (If nothing shows here, look for its own thread.)"
        return decision.text

    async def _mark_decided(
        self, leads: LeadThreads, parent: Mapping[str, Any], decision: Decision, user: str
    ) -> bool:
        """Show the decision on the question's message in place of how to answer. A new lead
        also takes the message over as its thread (module doc). False when Slack refused."""
        blocks = parent.get("blocks")
        if not isinstance(blocks, list):
            return False
        metadata: object
        name = escape(plain_text(decision.name, 120))
        host = escape(plain_text(decision.host, 120))
        if decision.outcome == "lead":
            what, metadata = f"a lead, {name} ({host})", lead_metadata(str(decision.org_id))
        elif decision.outcome == "added":
            what, metadata = f"added to {name}, already a lead", parent.get("metadata")
        else:
            what, metadata = "not a lead", parent.get("metadata")
        if decision.org_id:
            link = button(
                "Open the lead page", lead_link(leads.dashboard, decision.org_id), "open_lead"
            )
        else:
            link = button("Open the review list", f"{leads.dashboard}{REVIEW_PATH}", "open_review")
        kept = [
            b
            for b in blocks
            if isinstance(b, Mapping)
            and b.get("block_id") != REVIEW_ASK_BLOCK
            and b.get("type") != "actions"
        ]
        decided = section(f"*Decided by <@{user}>*: {what}.")
        try:
            await self.client.call(
                "chat.update",
                {
                    "channel": leads.channel,
                    "ts": parent.get("ts"),
                    "text": f"Mail decided: {what}",
                    "blocks": [*kept, decided, buttons(link)],
                    "metadata": metadata,
                },
            )
        except SlackError as error:
            _LOGGER.warning("[slack] mail question not updated: %s", error.code)
            return False
        return True

    async def _posted_by_us(self, message: Mapping[str, Any]) -> bool:
        if self._bot_id is None:
            try:
                bot = (await self.client.call("auth.test")).get("bot_id")
                self._bot_id = bot if isinstance(bot, str) else ""
            except SlackError as error:
                _LOGGER.warning("[slack] own bot id not read: %s", error.code)
        ours = self._bot_id or ""
        said = message.get("bot_id")
        if ours and said and said != ours:
            return False
        return message.get("user") == self.bot_user_id or bool(ours and said == ours)

    async def _say(self, channel: str, thread_ts: str, text: str) -> None:
        try:
            await self.client.call(
                "chat.postMessage",
                {
                    "channel": channel,
                    "thread_ts": thread_ts,
                    "text": text,
                    "unfurl_links": False,
                    "unfurl_media": False,
                },
            )
        except SlackError as error:
            _LOGGER.warning("[slack] a lead-thread reply was not posted: %s", error.code)


# ---------- entry point ----------


def serve_slack() -> None:
    """Run the template's Slack app with lead threads switched on when they are set up."""
    from design_agent.config import Settings, project_root
    from design_agent.surfaces.slack.bolt_app import serve

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    db = None
    if Supabase.configured():
        try:
            db = Supabase.from_env()
        except QueueError as error:
            _LOGGER.warning("slack: the dashboard database is not usable (%s)", error)
    leads, why = LeadThreads.from_env(db=db)
    if leads is None:
        _LOGGER.info("slack: lead threads are off (%s); design asks work as usual", why)
    else:
        _LOGGER.info(
            "slack: lead threads in channel %s, %s founders, database %s",
            leads.channel,
            len(leads.founders),
            "set" if db else "not set (nothing can be queued)",
        )
    asyncio.run(
        serve(
            project_root(Path.cwd()),
            Settings(),
            make_adapter=partial(Studio1SlackAdapter, leads=leads),
        )
    )
