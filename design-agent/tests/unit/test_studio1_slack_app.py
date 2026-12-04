"""The Studio1 Slack app: design asks work as the template's, and in a lead thread a founder's
call notes or answers become one event, with no model. Offline: the template's fake Slack and a
fake Supabase, both behind httpx.MockTransport."""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path
from typing import Any

import pytest
from click.testing import CliRunner as ClickRunner
from langchain_core.messages import AIMessage, BaseMessage

import studio1_worker.__main__ as cli_module
from design_agent.testing.fake_slack import BOT, CHANNEL, PERSON, TEAM, FakeSlack
from studio1_worker.events import QUEUEABLE, EventKind, can_queue
from studio1_worker.mail_review import ALREADY, Guess, review_metadata
from studio1_worker.slack import REVIEW_ASK_BLOCK, lead_metadata
from studio1_worker.slack_app import (
    CHECK_FAILED,
    DB_FAILED,
    GONE,
    MAX_HANDOVER_CHARS,
    NOT_A_FOUNDER,
    NOT_A_LEAD,
    NOT_INBOUND,
    OUTSIDE_THREAD,
    REVIEW_NO_DB,
    LeadThreads,
    Studio1SlackAdapter,
    parse_handover,
    plain_from_slack,
)
from tests.unit.test_studio1_queue import MAIL, ORG, FakeSupabase, db_for

ROOT = Path(__file__).resolve().parents[2]
WEBSITE_RULES = ROOT.parent / "lib" / "internal" / "inbound" / "rules.ts"
LEADS = "C0TESTLEAD1"
FOUNDER = "U0TESTFNDR1"
DASH = "https://dashboard.studio1.example"
PARENT_TS = "1712345600.000100"
OUR_BOT_ID = "B0TESTBOT01"
LINK = f"<{DASH}/inbound/{ORG}|lead page>"


def parent(**changes: Any) -> dict[str, Any]:
    base = {
        "ts": PARENT_TS,
        "user": BOT,
        "bot_id": OUR_BOT_ID,
        "text": "New lead thread",
        "metadata": lead_metadata(ORG),
    }
    return {**base, **changes}


class LeadsSlack(FakeSlack):
    """The template's fake, with our bot's own id in `auth.test`."""

    def _answer(self, method: str, fields: dict[str, Any]) -> dict[str, Any]:
        if method == "auth.test":
            return {"team_id": TEAM, "user_id": BOT, "bot_id": OUR_BOT_ID}
        if method == "chat.update" and fields["ts"] not in self.posted:
            return {"ok": True}  # the question's message is in `thread`, not posted here
        return super()._answer(method, fields)

    def updates(self) -> list[dict[str, Any]]:
        return [fields for method, fields in self.calls if method == "chat.update"]

    def replies(self) -> list[tuple[str, str]]:
        return [
            (fields.get("thread_ts", ""), fields["text"])
            for method, fields in self.calls
            if method == "chat.postMessage"
        ]


class FakeRuntime:
    """Records agent turns; a turn here would be a model call."""

    def __init__(self) -> None:
        self.turns: list[tuple[str, str]] = []

    async def ask(
        self, message: str, *, thread_id: str, configurable: Any = None
    ) -> list[BaseMessage]:
        self.turns.append((thread_id, message))
        return [AIMessage("Here is the design.")]

    async def attach(self, thread_id: str, files: Any) -> list[str]:
        return []


def org(**changes: Any) -> dict[str, Any]:
    base = {"id": ORG, "name": "Acme Cloud", "stage": "call_booked", "source": "inbound_call"}
    return {**base, **changes}


class Setup:
    def __init__(
        self,
        *,
        thread: list[dict[str, Any]] | None = None,
        founders: frozenset[str] = frozenset({FOUNDER}),
        orgs: list[dict[str, Any]] | None = None,
        with_db: bool = True,
        trigger_mode: str = "mention",
        refuse: dict[str, str] | None = None,
    ) -> None:
        self.slack = LeadsSlack(thread=[parent()] if thread is None else thread, refuse=refuse)
        self.db = FakeSupabase()
        self.db.orgs = [org()] if orgs is None else orgs
        self.runtime = FakeRuntime()
        leads = LeadThreads(LEADS, founders, DASH, db_for(self.db) if with_db else None)
        self.adapter = Studio1SlackAdapter(
            self.slack.client(), TEAM, BOT, trigger_mode, leads=leads
        )
        self.adapter.runtime = self.runtime  # type: ignore[assignment]

    async def send(
        self, text: str, *, mention: bool = True, twice: bool = False, **fields: Any
    ) -> None:
        event = {
            "type": "message",
            "team": TEAM,
            "user": FOUNDER,
            "channel": LEADS,
            "ts": "1712345700.000200",
            "thread_ts": PARENT_TS,
            "text": text,
            **fields,
        }
        self.adapter.dispatch(event, mention=mention)
        if twice:
            self.adapter.dispatch({**event, "type": "app_mention"}, mention=True)
        while self.adapter._tasks:
            await asyncio.gather(*list(self.adapter._tasks))

    def queued(self) -> list[Any]:
        return self.db.calls("POST", "rest/v1/agent_events")

    def said(self) -> list[str]:
        return [text for _, text in self.slack.replies()]


# ---------- the stage rule ----------

# The website's table (QUEUEABLE in lib/internal/inbound/rules.ts), written out.
WEBSITE_TABLE = {
    "lead": {"lead_created", "refresh_profile", "reply_received", "ask", "lost"},
    "replied": {"lead_created", "refresh_profile", "reply_received", "ask", "lost"},
    "call_booked": {
        "lead_created",
        "refresh_profile",
        "call_notes_added",
        "founder_answers",
        "reply_received",
        "ask",
        "proposal_sent",
        "lost",
    },
    "proposal": {
        "refresh_profile",
        "call_notes_added",
        "founder_answers",
        "reply_received",
        "ask",
        "proposal_sent",
        "follow_up_due",
        "won",
        "lost",
    },
    "won": set(),
    "lost": set(),
}


@pytest.mark.parametrize("stage", [*WEBSITE_TABLE, "contacted", "not_now", ""])
@pytest.mark.parametrize("kind", list(EventKind))
def test_can_queue_matches_the_website(stage: str, kind: EventKind) -> None:
    assert can_queue(stage, kind) is (kind.value in WEBSITE_TABLE.get(stage, set()))
    assert can_queue(stage, kind.value) is can_queue(stage, kind)


def website_table() -> dict[str, set[str]]:
    """The website's table, for the kinds the worker knows: a kind the website adds before the
    worker does cannot be queued from Slack anyway."""
    text = WEBSITE_RULES.read_text()
    block = re.search(r"const QUEUEABLE[^=]*=\s*\{(.*?)\n\};", text, re.DOTALL)
    assert block is not None, "QUEUEABLE not found in the website's rules.ts"
    known = {kind.value for kind in EventKind}
    return {
        stage: set(re.findall(r'"([a-z_]+)"', kinds)) & known
        for stage, kinds in re.findall(r"(\w+):\s*\[(.*?)\]", block.group(1), re.DOTALL)
    }


@pytest.mark.skipif(
    not WEBSITE_RULES.is_file(), reason="the website's code is not beside this folder"
)
def test_the_copy_equals_the_website_original() -> None:
    assert website_table() == WEBSITE_TABLE
    assert {stage: {k.value for k in kinds} for stage, kinds in QUEUEABLE.items()} == WEBSITE_TABLE


# ---------- reading a hand-over ----------


@pytest.mark.parametrize(
    ("text", "kind", "rest"),
    [
        (
            f"<@{BOT}> notes: they want two posts a month",
            EventKind.CALL_NOTES_ADDED,
            "they want two posts a month",
        ),
        (f"<@{BOT}> NOTES : x", EventKind.CALL_NOTES_ADDED, "x"),
        (
            f"<@{BOT}|studio1> Answers:\nline one\n\n\n\nline two  \n",
            EventKind.FOUNDER_ANSWERS,
            "line one\n\nline two",
        ),
        (f"<@{BOT}>answers:", EventKind.FOUNDER_ANSWERS, ""),
        (f"<@{BOT}> shorten slide 4", EventKind.ASK, "shorten slide 4"),
        (f"<@{BOT}> my notes: are here", EventKind.ASK, "my notes: are here"),
        (f"hey <@{BOT}> notes: x", EventKind.ASK, "hey   notes: x"),
        (f"<@{BOT}>", None, ""),
        (f"<@{BOT}>  \n ", None, ""),
    ],
)
def test_the_prefix_decides_the_kind(text: str, kind: EventKind | None, rest: str) -> None:
    assert parse_handover(text, BOT) == (kind, rest)


def test_slack_markup_becomes_plain_words() -> None:
    text = (
        "see <https://acme.example/pricing|their page> &amp; <https://acme.example> "
        "ask <@U0TESTUSER1> in <#C0TESTCHAN1|general> <!here> <mailto:a@acme.example|a@acme.example> "
        "a &lt;b&gt; c\x07"
    )
    assert plain_from_slack(text) == (
        "see their page (https://acme.example/pricing) & https://acme.example "
        "ask @U0TESTUSER1 in #general @here a@acme.example a <b> c"
    )
    rtl = chr(0x202E)
    assert plain_from_slack(f"a{rtl}b\r\nc") == "ab\nc"


# ---------- hand-over in a lead thread ----------


async def test_a_founder_hands_over_call_notes() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> notes: They want launch content in January.", twice=True)
    assert setup.queued() == [
        {
            "org_id": ORG,
            "kind": "call_notes_added",
            "payload": {"notes": "They want launch content in January."},
            "created_by": f"slack:{FOUNDER}",
        }
    ]
    assert setup.slack.replies() == [(PARENT_TS, "Queued: call notes. The result will post here.")]
    assert setup.runtime.turns == []


async def test_a_founder_hands_over_answers() -> None:
    setup = Setup(orgs=[org(stage="proposal")])
    await setup.send(f"<@{BOT}> answers: Pilot at the usual rate, start in January")
    assert [(q["kind"], q["payload"]) for q in setup.queued()] == [
        ("founder_answers", {"answers": "Pilot at the usual rate, start in January"})
    ]
    assert setup.said() == ["Queued: founder answers. The result will post here."]


async def test_a_reply_also_sent_to_the_channel_still_counts_once() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> notes: x", subtype="thread_broadcast", twice=True)
    assert [q["kind"] for q in setup.queued()] == ["call_notes_added"]


async def test_a_founder_asks_in_their_own_words() -> None:
    setup = Setup(orgs=[org(stage="lead")])
    await setup.send(f"<@{BOT}> On slide 4, lead with the <https://x.example|ranking> result")
    assert setup.queued() == [
        {
            "org_id": ORG,
            "kind": "ask",
            "payload": {
                "ask": "On slide 4, lead with the ranking (https://x.example) result",
                "asker": "founder",
            },
            "created_by": f"slack:{FOUNDER}",
        }
    ]
    assert setup.said() == ["Queued: your ask. The result will post here."]
    assert setup.runtime.turns == []


@pytest.mark.parametrize(
    ("thread", "founders", "orgs", "said"),
    [
        (None, frozenset(), None, NOT_A_FOUNDER),
        ([parent(metadata=None)], None, None, NOT_A_LEAD),
        (None, None, [org(stage="won")], "can't take your ask while the lead is at Won"),
        (None, None, [org(source="outbound")], NOT_INBOUND),
    ],
)
async def test_an_ask_has_the_same_checks(
    thread: list[dict[str, Any]] | None,
    founders: frozenset[str] | None,
    orgs: list[dict[str, Any]] | None,
    said: str,
) -> None:
    setup = Setup(
        thread=thread, founders=frozenset({FOUNDER}) if founders is None else founders, orgs=orgs
    )
    await setup.send(f"<@{BOT}> redo the cover")
    (reply,) = setup.said()
    assert said in reply
    assert setup.queued() == [] and setup.runtime.turns == []


async def test_an_ask_over_two_thousand_characters_is_refused() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> " + "x" * 2_001)
    (reply,) = setup.said()
    assert "over 2,000 characters" in reply and setup.queued() == []


async def test_a_bare_mention_gets_the_three_ways_and_no_turn() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}>")
    (reply,) = setup.said()
    assert "`notes:`" in reply and "`answers:`" in reply and "shorten slide 4" in reply
    assert LINK in reply
    assert setup.queued() == [] and setup.runtime.turns == []


async def test_without_a_mention_founders_talk_in_peace() -> None:
    setup = Setup(trigger_mode="all")
    await setup.send("notes: just between us", mention=False)
    # Only a look at whose thread it is (a mail question's would read it as an answer).
    assert [method for method, _ in setup.slack.calls] == ["conversations.replies", "auth.test"]
    assert setup.said() == [] and setup.queued() == [] and setup.runtime.turns == []
    # Nobody else's message is even looked at.
    other = Setup(trigger_mode="all")
    await other.send("hello", mention=False, user="U0TESTOTHER")
    assert other.slack.calls == []


@pytest.mark.parametrize(
    "fields",
    [
        {"bot_id": "B0TESTOTHER"},
        {"user": BOT},
        {"subtype": "message_changed"},
        {"team": "T0TESTOTHER"},
    ],
)
async def test_bots_edits_and_other_teams_are_ignored(fields: dict[str, Any]) -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> notes: x", **fields)
    assert setup.slack.calls == [] and setup.queued() == []


@pytest.mark.parametrize("founders", [frozenset(), frozenset({"U0TESTOTHER"})])
async def test_only_listed_founders_may_queue(founders: frozenset[str]) -> None:
    setup = Setup(founders=founders)
    await setup.send(f"<@{BOT}> notes: x")
    assert setup.said() == [NOT_A_FOUNDER]
    assert setup.queued() == [] and setup.db.requests == []


@pytest.mark.parametrize(
    "thread",
    [
        [parent(user=PERSON, bot_id=None)],  # a person's message with our metadata copied
        [parent(user="U0TESTOTHER", bot_id="B0TESTOTHER")],  # another app's message
        [parent(user=None, bot_id="B0TESTOTHER")],
        [parent(metadata=None)],  # ours, but not a lead
        [parent(metadata={"event_type": "other", "event_payload": {"org_id": ORG}})],
        [parent(ts="1712345600.000999")],  # not the thread's parent
        [],
    ],
)
async def test_only_our_own_lead_parents_count(thread: list[dict[str, Any]]) -> None:
    setup = Setup(thread=thread)
    await setup.send(f"<@{BOT}> notes: x")
    assert setup.said() == [NOT_A_LEAD]
    assert setup.queued() == [] and setup.runtime.turns == []


async def test_the_parent_is_read_with_its_metadata() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> notes: x")
    (read,) = [f for m, f in setup.slack.calls if m == "conversations.replies"]
    assert read == {
        "channel": LEADS,
        "ts": PARENT_TS,
        "limit": "1",
        "include_all_metadata": "true",
    }


async def test_a_top_level_mention_in_the_leads_channel_starts_no_turn() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> make me a banner", thread_ts=None)
    assert setup.slack.replies() == [("1712345700.000200", OUTSIDE_THREAD)]
    assert setup.db.requests == []
    assert setup.runtime.turns == [] and setup.queued() == []


@pytest.mark.parametrize(
    ("text", "said"),
    [
        (f"<@{BOT}> notes:   ", "Write the call notes after `notes:` in the same message."),
        (f"<@{BOT}> answers: " + "x" * (MAX_HANDOVER_CHARS + 1), "over 10,000 characters"),
    ],
)
async def test_empty_or_long_text_is_refused(text: str, said: str) -> None:
    setup = Setup()
    await setup.send(text)
    (reply,) = setup.said()
    assert said in reply and "nothing was queued" in reply.lower()
    assert setup.queued() == []


async def test_the_stage_rule_applies() -> None:
    setup = Setup(orgs=[org(stage="lead")])
    await setup.send(f"<@{BOT}> notes: x")
    assert setup.said() == [
        "The agent can't take call notes while the lead is at Lead. Nothing was queued."
    ]
    assert setup.queued() == []


@pytest.mark.parametrize(
    ("orgs", "said"),
    [([], GONE), ([org(source="outbound")], NOT_INBOUND), ([org(stage="won")], None)],
)
async def test_only_an_inbound_lead_that_exists_gets_an_event(
    orgs: list[dict[str, Any]], said: str | None
) -> None:
    setup = Setup(orgs=orgs)
    await setup.send(f"<@{BOT}> notes: x")
    (reply,) = setup.said()
    if said is None:
        assert "while the lead is at Won" in reply
    else:
        assert reply == said
    assert setup.queued() == []


async def test_database_and_slack_trouble_get_a_plain_reply() -> None:
    setup = Setup()
    setup.db.fail_with = (503, {"message": "unavailable"})
    await setup.send(f"<@{BOT}> notes: x")
    assert setup.said() == [DB_FAILED]

    setup = Setup(refuse={"conversations.replies": "ratelimited"})
    await setup.send(f"<@{BOT}> notes: x")
    assert setup.said() == [CHECK_FAILED]
    assert setup.db.requests == []

    setup = Setup(with_db=False)
    await setup.send(f"<@{BOT}> notes: x")
    (reply,) = setup.said()
    assert "database is not set up" in reply and LINK in reply


# ---------- everywhere else: the template ----------


async def test_a_design_ask_elsewhere_is_the_templates_turn() -> None:
    setup = Setup()
    await setup.send(f"<@{BOT}> notes: a banner please", channel=CHANNEL, thread_ts=None)
    assert setup.runtime.turns == [
        (f"slack-{TEAM}-{CHANNEL}-1712345700.000200", "notes: a banner please")
    ]
    assert setup.queued() == []
    assert setup.slack.replies()[-1] == ("1712345700.000200", "Here is the design.")


async def test_without_lead_threads_the_adapter_is_the_templates() -> None:
    setup = Setup()
    setup.adapter.leads = None
    await setup.send(f"<@{BOT}> notes: x")
    assert len(setup.runtime.turns) == 1 and setup.queued() == []


# ---------- settings and the entry point ----------


def test_lead_threads_settings(caplog: pytest.LogCaptureFixture) -> None:
    off, why = LeadThreads.from_env({})
    assert off is None and "STUDIO1_SLACK_LEADS_CHANNEL is not set" in why
    on, _ = LeadThreads.from_env(
        {
            "STUDIO1_SLACK_LEADS_CHANNEL": LEADS,
            "STUDIO1_SLACK_FOUNDERS": f" {FOUNDER}, @someone ,,U0TESTFNDR2",
            "STUDIO1_DASHBOARD_URL": "http://dash.example",
        }
    )
    assert on is not None
    assert on.founders == {FOUNDER, "U0TESTFNDR2"}
    assert on.dashboard == "https://dashboard.studio1hq.com"
    assert "1 entries are not member ids" in caplog.text


def test_the_slack_command_runs_the_templates_app_with_our_adapter(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import design_agent.config
    import design_agent.surfaces.slack.bolt_app as bolt_app

    seen: dict[str, Any] = {}

    async def fake_serve(project_root: Path, settings: Any, *, make_adapter: Any) -> None:
        seen["adapter"] = make_adapter(FakeSlack().client(), TEAM, BOT, "mention")

    monkeypatch.setattr(bolt_app, "serve", fake_serve)
    monkeypatch.setattr(design_agent.config, "Settings", lambda: object())
    for name in ("STUDIO1_SUPABASE_URL", "STUDIO1_SUPABASE_APIKEY", "STUDIO1_SUPABASE_WORKER_JWT"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("STUDIO1_SLACK_LEADS_CHANNEL", LEADS)
    monkeypatch.setenv("STUDIO1_SLACK_FOUNDERS", FOUNDER)
    result = ClickRunner().invoke(cli_module.cli, ["slack"])
    assert result.exit_code == 0, result.output
    adapter = seen["adapter"]
    assert isinstance(adapter, Studio1SlackAdapter)
    assert (adapter.team_id, adapter.bot_user_id, adapter.trigger_mode) == (TEAM, BOT, "mention")
    assert adapter.leads is not None and adapter.leads.channel == LEADS
    assert adapter.leads.db is None

    monkeypatch.delenv("STUDIO1_SLACK_LEADS_CHANNEL")
    assert ClickRunner().invoke(cli_module.cli, ["slack"]).exit_code == 0
    assert seen["adapter"].leads is None


# ---------- a held mail's question ----------


def question(guess: Guess | None = None) -> dict[str, Any]:
    """The question's message as Slack returns it: our blocks and our metadata."""
    guess = guess or Guess("Acme", "https://acme.dev", "the mail links it")
    blocks = [
        {"type": "header", "text": {"type": "plain_text", "text": "New mail: is this a lead?"}},
        {"type": "section", "block_id": "who", "text": {"type": "mrkdwn", "text": "*From* Sam"}},
        {"type": "section", "block_id": REVIEW_ASK_BLOCK, "text": {"type": "mrkdwn", "text": "?"}},
        {"type": "actions", "elements": []},
    ]
    return parent(metadata=review_metadata(MAIL, guess), blocks=blocks)


def held(**fields: Any) -> dict[str, Any]:
    base = {
        "id": MAIL,
        "from_address": "sam@gmail.com",
        "from_name": "Sam Rivera",
        "subject": "Launch help",
        "excerpt": "We need launch content.",
        "status": "sorted",
        "held": True,
        "org_id": None,
        "reason": "the sender uses free mail",
    }
    return {**base, **fields}


def asking(**mail: Any) -> Setup:
    setup = Setup(thread=[question()], orgs=[])
    setup.db.sorted = [held(**mail)]
    return setup


async def test_yes_without_a_mention_makes_the_lead_and_the_thread_becomes_its_own() -> None:
    setup = asking()
    await setup.send("yes", mention=False)
    (event,) = setup.queued()
    assert event["kind"] == "lead_created" and event["payload"]["slack_thread"] == PARENT_TS
    assert setup.said() == [
        "Made *Acme* (acme.dev) a lead. Its research is starting and will post in this thread."
    ]
    (update,) = setup.slack.updates()
    assert update["ts"] == PARENT_TS
    assert json.loads(update["metadata"]) == lead_metadata(ORG)
    blocks = update["blocks"]
    assert [b.get("block_id") for b in blocks[:2]] == [None, "who"]
    assert blocks[2]["text"]["text"] == f"*Decided by <@{FOUNDER}>*: a lead, Acme (acme.dev)."
    assert blocks[3]["elements"][0]["url"] == f"{DASH}/inbound/{ORG}"
    assert setup.runtime.turns == []


async def test_a_website_answer_works_as_slack_sends_it() -> None:
    setup = asking()
    await setup.send("<http://quiver.dev|quiver.dev>", mention=False)
    (org,) = setup.db.calls("POST", "rest/v1/outreach_orgs")
    assert (org["name"], org["domain"]) == ("Quiver", "quiver.dev")
    assert setup.said()[0].startswith("Made *Quiver* (quiver.dev) a lead.")


async def test_no_marks_it_not_a_lead_and_the_question_shows_it() -> None:
    setup = asking()
    await setup.send("not a lead", mention=False)
    assert setup.queued() == [] and setup.db.calls("POST", "rest/v1/outreach_orgs") == []
    assert setup.said()[0].startswith("Marked not a lead.")
    (update,) = setup.slack.updates()
    assert json.loads(update["metadata"])["event_type"] == "studio1_mail_review"
    assert "not a lead." in update["blocks"][2]["text"]["text"]


async def test_talk_in_the_question_thread_is_left_alone_unless_it_mentions_the_bot() -> None:
    setup = asking()
    await setup.send("hmm, could this be spam?", mention=False)
    assert setup.said() == [] and setup.slack.updates() == []
    assert [r for r in setup.db.requests if r[0] != "GET"] == []
    await setup.send(f"<@{BOT}> what now", ts="1712345800.000300")
    (help_line,) = setup.said()
    assert help_line.startswith("Reply here with `yes` to make Acme (acme.dev) a lead")


async def test_only_a_founder_decides_a_mail() -> None:
    setup = asking()
    await setup.send("yes", mention=False, user="U0TESTOTHER")
    assert setup.slack.calls == [] and setup.queued() == []
    await setup.send(f"<@{BOT}> yes", user="U0TESTOTHER", ts="1712345800.000300")
    assert setup.said() == [NOT_A_FOUNDER] and setup.queued() == []


async def test_a_mail_decided_on_the_dashboard_first_is_left_as_it_is() -> None:
    setup = asking(held=False)
    await setup.send("yes", mention=False)
    assert setup.said() == [ALREADY] and setup.slack.updates() == []
    assert setup.queued() == []


async def test_without_the_database_nothing_is_decided() -> None:
    setup = Setup(thread=[question()], with_db=False)
    await setup.send("yes", mention=False)
    assert setup.said() == [REVIEW_NO_DB]
