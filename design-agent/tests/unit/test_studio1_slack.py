"""The worker's Slack posts: one thread per lead in a private channel, lists only, nothing
clickable from outside text, and Slack trouble never touching the event. Offline: the template's
fake Slack behind httpx.MockTransport."""

from __future__ import annotations

import asyncio
import json
import logging
import stat
import threading
from pathlib import Path
from typing import Any

import httpx
import pytest

from design_agent.testing.fake_slack import FakeSlack
from studio1_worker import slack as slack_module
from studio1_worker.events import EventKind
from studio1_worker.mail_review import Guess, review_metadata
from studio1_worker.queue import LeadResearch, QueuedEvent
from studio1_worker.runners import RunnerError
from studio1_worker.slack import (
    DEFAULT_DASHBOARD,
    HIDDEN_AMOUNT,
    LEAD_EVENT_TYPE,
    MAX_ASK_CHARS,
    LeadPoster,
    LeadsSettings,
    ThreadBook,
    at_a_glance,
    dashboard_base,
    hide_amounts,
    lead_metadata,
    lead_poster_from_env,
    list_text,
    org_of_metadata,
    quote,
    shown,
)
from studio1_worker.sorter import Mail, Verdict
from tests.unit.test_studio1_queue import (
    EVENT,
    MAIL,
    ORG,
    REPLY,
    FakeModel,
    FakeRunner,
    FakeSupabase,
    event_row,
    lead_verdict,
    mail_row,
    worker_for,
)

TOKEN = "xoxb-test-token-not-real"
LEADS = "C0TESTLEAD1"
DASH = "https://dashboard.studio1.example"
PRIVATE = {"id": LEADS, "is_private": True, "is_member": True, "is_archived": False}


class LeadsSlack(FakeSlack):
    """The template's fake Slack, plus `conversations.info` for the leads channel, and a check
    that every request goes to Slack's own API host with the token only in the header."""

    def __init__(self, channel: dict[str, Any] | None = None, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self.channel = PRIVATE if channel is None else channel
        self.hosts: set[str] = set()

    async def handle(self, request: httpx.Request) -> httpx.Response:
        self.hosts.add(f"{request.url.scheme}://{request.url.host}{request.url.path[:5]}")
        assert TOKEN not in str(request.url) and TOKEN.encode() not in request.content
        return await super().handle(request)

    def _answer(self, method: str, fields: dict[str, Any]) -> dict[str, Any]:
        if method == "conversations.info":
            return {"channel": self.channel}
        return super()._answer(method, fields)

    def posts(self) -> list[dict[str, Any]]:
        return [fields for method, fields in self.calls if method == "chat.postMessage"]


def settings() -> LeadsSettings:
    return LeadsSettings(TOKEN, LEADS, DASH)


def poster_for(fake: LeadsSlack, tmp_path: Path, **kwargs: Any) -> LeadPoster:
    return LeadPoster(
        settings(),
        book=ThreadBook(tmp_path / "slack" / "leads.json"),
        transport=fake.transport,
        **kwargs,
    )


def queued(kind: str = "lead_created", name: str = "Acme Cloud", **payload: Any) -> QueuedEvent:
    return QueuedEvent.from_row({**event_row(kind, **payload), "name": name})


LISTS = {
    "Done": ["Brief written", "Deck drafted"],
    "Waiting on a founder": ["Confirm the $12,000 pilot price"],
    "Next": ["Book a call"],
}


def block_text(block: dict[str, Any]) -> list[str]:
    """What one block shows; a button as `<url|words>`, the way a link reads in mrkdwn."""
    if block["type"] == "actions":
        return [f"<{e['url']}|{e['text']['text']}>" for e in block["elements"]]
    if block["type"] == "context":
        return [e["text"] for e in block["elements"]]
    shown = [block["text"]["text"]] if "text" in block else []
    return shown + [f["text"] for f in block.get("fields", [])]


def mrkdwn(block: dict[str, Any]) -> list[dict[str, Any]]:
    """Every mrkdwn text object in a block."""
    found = [block["text"]] if "text" in block else []
    found += block.get("fields", []) + [e for e in block.get("elements", []) if "verbatim" in e]
    return [t for t in found if t.get("type") == "mrkdwn"]


def texts(fields: dict[str, Any]) -> str:
    """Everything a post shows: its fallback text and every block's text."""
    blocks = fields.get("blocks") or []
    return "\n".join([fields.get("text", ""), *(t for b in blocks for t in block_text(b))])


# ---------- text ----------


@pytest.mark.parametrize(
    "outside",
    [
        "<!channel> please look",
        "<@U0TESTUSER1> hi",
        "<https://evil.example|Click me>",
        "<#C0TESTCHAN1|general>",
        "&lt;!here&gt; already escaped",
    ],
)
def test_outside_text_cannot_become_a_mention_a_ping_or_a_link(outside: str) -> None:
    line = shown(outside, 200)
    assert "<" not in line and ">" not in line
    assert line.count("&") == line.count("&amp;") + line.count("&lt;") + line.count("&gt;")


def test_outside_text_is_one_capped_line_without_hidden_characters() -> None:
    rtl, zero_width = chr(0x202E), chr(0x200B)
    line = shown(f"Line one\nline two{rtl}{zero_width}\x07 and " + "x" * 400, 50)
    assert "\n" not in line and rtl not in line and zero_width not in line and "\x07" not in line
    assert len(line) <= 50 and line.endswith("...")


@pytest.mark.parametrize(
    "text",
    [
        "Confirm the $12,000 pilot",
        "USD 5k a month",
        "a retainer of ₹50,000",
        "8k EUR for the launch",
        "INR 2 lakh",
        "3.5 lakhs per quarter",
        "£900/month",
        "Rs. 40,000",
        "15000 dollars",
    ],
)
def test_amounts_in_list_items_are_hidden(text: str) -> None:
    hidden = hide_amounts(text)
    assert HIDDEN_AMOUNT in hidden
    assert not any(ch.isdigit() for ch in hidden.replace(HIDDEN_AMOUNT, ""))


@pytest.mark.parametrize(
    "text",
    ["Two posts a month", "1.2K GitHub stars", "Hours 5 to 7", "Q3 2027 launch", "11-50 staff"],
)
def test_other_numbers_stay(text: str) -> None:
    assert hide_amounts(text) == text


def test_a_list_is_capped_by_count_and_by_length() -> None:
    long = list_text("Next", [f"step {n}" for n in range(12)])
    assert long.splitlines()[0] == "*Next*"
    assert long.count("• ") == 8 and long.endswith("and 4 more on the lead page")
    heavy = list_text("Done", ["&" * 240] * 8)  # each item escapes to 1200 characters
    assert len(heavy) <= 3000 and "more on the lead page" in heavy
    assert list_text("Done", []) == "*Done*\nNothing listed."
    assert list_text("Done", ["", "  "]) == "*Done*\nNothing listed."


# ---------- settings ----------


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        (None, DEFAULT_DASHBOARD),
        ("", DEFAULT_DASHBOARD),
        ("https://dash.example/", "https://dash.example"),
        ("http://dashboard.localhost:3000", "http://dashboard.localhost:3000"),
        ("http://dash.example", None),
        ("https://dash.example|x", None),
        ("https://dash.example/>", None),
        ("https://user:pw@dash.example", None),
        ("https://dash.example/?a=1", None),
        ("javascript:alert(1)", None),
    ],
)
def test_the_dashboard_address(given: str | None, expected: str | None) -> None:
    assert dashboard_base(given) == expected


def test_settings_come_from_the_environment_and_say_why_they_are_off() -> None:
    off, why = LeadsSettings.from_env({})
    assert off is None and "SLACK_BOT_TOKEN and STUDIO1_SLACK_LEADS_CHANNEL" in why
    off, why = LeadsSettings.from_env(
        {"SLACK_BOT_TOKEN": TOKEN, "STUDIO1_SLACK_LEADS_CHANNEL": "#leads"}
    )
    assert off is None and "not a channel id" in why
    on, why = LeadsSettings.from_env(
        {"SLACK_BOT_TOKEN": TOKEN, "STUDIO1_SLACK_LEADS_CHANNEL": f" {LEADS} "}
    )
    assert on is not None and why == ""
    assert (on.channel, on.dashboard) == (LEADS, DEFAULT_DASHBOARD)
    assert TOKEN not in repr(on)


def test_the_metadata_names_only_our_lead() -> None:
    assert org_of_metadata(lead_metadata(ORG)) == ORG
    assert org_of_metadata({"event_type": "other", "event_payload": {"org_id": ORG}}) is None
    assert (
        org_of_metadata({"event_type": LEAD_EVENT_TYPE, "event_payload": {"org_id": "x"}}) is None
    )
    assert org_of_metadata(None) is None


# ---------- the thread book ----------


def test_the_book_is_private_and_kept_per_channel(tmp_path: Path) -> None:
    book = ThreadBook(tmp_path / "slack" / "leads.json")
    assert book.get(ORG, LEADS) is None
    book.put(ORG, LEADS, "1712345678.000100")
    assert book.get(ORG, LEADS) == "1712345678.000100"
    assert book.get(ORG, "C0TESTOTHER") is None
    assert stat.S_IMODE(book.path.stat().st_mode) == 0o600
    assert stat.S_IMODE(book.path.parent.stat().st_mode) == 0o700
    book.forget(ORG)
    assert book.get(ORG, LEADS) is None
    book.path.write_text("not json")
    assert book.get(ORG, LEADS) is None


# ---------- the channel check ----------


@pytest.mark.parametrize(
    ("channel", "reason"),
    [
        ({"id": LEADS, "is_private": False, "is_member": True}, "public"),
        ({"id": LEADS, "is_member": True}, "public"),
        ({**PRIVATE, "is_ext_shared": True}, "another organisation"),
        ({**PRIVATE, "is_archived": True}, "archived"),
        ({**PRIVATE, "is_member": False}, "not in the channel"),
        ({"id": "D0TESTDM001", "is_im": True}, "direct message"),
    ],
)
def test_posting_stays_off_unless_the_channel_is_private_and_ours(
    tmp_path: Path, caplog: pytest.LogCaptureFixture, channel: dict[str, Any], reason: str
) -> None:
    fake = LeadsSlack(channel)
    poster = poster_for(fake, tmp_path)
    with caplog.at_level(logging.INFO):
        poster.finished(queued(), LISTS)
        poster.failed(queued(), "boom")
    assert fake.methods() == ["conversations.info"]  # checked once, then nothing
    assert reason in caplog.text and "lead updates are off" in caplog.text


def test_a_channel_the_bot_cannot_see_is_named_with_a_hint(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = LeadsSlack(refuse={"conversations.info": "channel_not_found"})
    with caplog.at_level(logging.INFO):
        assert poster_for(fake, tmp_path).check() is False
    assert "channel_not_found: invite the bot" in caplog.text


def test_without_settings_the_worker_runs_as_before(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO):
        assert lead_poster_from_env({}) is None
    assert caplog.text.count("lead updates are off") == 1


def test_from_env_checks_the_channel_once(tmp_path: Path) -> None:
    fake = LeadsSlack()
    env = {"SLACK_BOT_TOKEN": TOKEN, "STUDIO1_SLACK_LEADS_CHANNEL": LEADS}
    poster = lead_poster_from_env(
        env, book=ThreadBook(tmp_path / "leads.json"), transport=fake.transport
    )
    assert poster is not None
    poster.finished(queued(), LISTS)
    assert fake.methods().count("conversations.info") == 1


# ---------- posting ----------


def test_the_first_event_opens_the_thread_and_later_ones_reply_in_it(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.finished(queued(source="inbound_call"), LISTS)
    poster.finished(queued("call_notes_added", notes="secret call notes"), LISTS)
    parent, first, second = fake.posts()
    assert parent["channel"] == LEADS and "thread_ts" not in parent
    assert json.loads(parent["metadata"]) == {
        "event_type": LEAD_EVENT_TYPE,
        "event_payload": {"org_id": ORG},
    }
    shown_parent = texts(parent)
    assert parent["blocks"][0] == {
        "type": "header",
        "text": {"type": "plain_text", "text": "Acme Cloud", "emoji": False},
    }
    assert "*How it reached us*\nBooked a call" in shown_parent
    assert f"<{DASH}/inbound/{ORG}|Open the lead page>" in shown_parent
    parent_ts = next(p.ts for p in fake.posted.values() if not p.thread_ts)
    assert first["thread_ts"] == second["thread_ts"] == parent_ts
    assert "*Research the lead*: done" in texts(first)
    assert "*Call notes added*: done" in texts(second)
    for title in ("*Done*", "*Waiting on a founder*", "*Next*"):
        assert title in texts(second)
    assert "• Brief written" in texts(second)
    assert f"Confirm the {HIDDEN_AMOUNT} pilot price" in texts(second)
    for post in fake.posts():
        assert post["unfurl_links"] == "false" and post["link_names"] == "false"
        assert all(t["verbatim"] is True for b in post["blocks"] for t in mrkdwn(b))
        assert "secret call notes" not in json.dumps(post)
    assert fake.hosts == {"https://slack.com/api/"}


def test_the_report_body_is_never_posted(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row("founder_answers", answers="Price is $9,000")]
    worker = worker_for(fake, tmp_path)
    slack = LeadsSlack()
    worker.slack = poster_for(slack, tmp_path)
    assert worker.run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[0]["report"] == REPLY
    everything = json.dumps(slack.calls)
    assert "Drafted the intro" not in everything and "9,000" not in everything
    assert "Brief written" in everything and "Book a call" in everything


def test_outside_text_in_a_post_stays_plain(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.finished(
        queued(name="<!channel> Acme <https://evil.example|login>"),
        {"Done": ["<@U0TESTUSER1> ping & <!here>"], "Waiting on a founder": [], "Next": []},
    )
    everything = "\n".join(texts(p) for p in fake.posts())
    assert "<!channel>" not in everything and "<!here>" not in everything
    assert "<@U0TESTUSER1>" not in everything and "<https://evil.example" not in everything
    assert "&lt;@U0TESTUSER1&gt; ping &amp;" in everything
    # The header is plain text, which Slack never reads as a mention or a link.
    assert fake.posts()[0]["blocks"][0]["text"] == {
        "type": "plain_text",
        "text": "Acme",
        "emoji": False,
    }
    # The one link is ours.
    assert everything.count("<") == everything.count(f"<{DASH}/inbound/{ORG}|")


def test_a_failed_event_posts_its_short_reason(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.failed(queued("won"), "daily cap reached for this lead")
    parent, reply = fake.posts()
    assert reply["thread_ts"] and reply["text"] == "Marked won: failed"
    assert "*Marked won*: failed. daily cap reached for this lead" in texts(reply)
    assert "Done" not in texts(reply)


def test_how_it_reached_us_falls_back_to_the_database(tmp_path: Path) -> None:
    asked: list[str] = []

    def source_of(org_id: str) -> str | None:
        asked.append(org_id)
        return "inbound_email"

    fake = LeadsSlack()
    poster_for(fake, tmp_path, source_of=source_of).finished(queued("proposal_sent"), LISTS)
    assert "*How it reached us*\nWrote to us by email" in texts(fake.posts()[0])
    assert asked == [ORG]

    def broken(org_id: str) -> str | None:
        raise RuntimeError("database down")

    fake = LeadsSlack()
    poster_for(fake, tmp_path / "2", source_of=broken).finished(queued("won"), LISTS)
    assert "*How it reached us*\nNot recorded" in texts(fake.posts()[0])


def test_a_lost_state_file_starts_a_new_parent(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.finished(queued(), LISTS)
    poster.book.path.unlink()
    poster.finished(queued("call_notes_added", notes="n"), LISTS)
    assert [bool(p.get("thread_ts")) for p in fake.posts()] == [False, True, False, True]


def test_a_reply_to_a_deleted_thread_forgets_it(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.book.put(ORG, LEADS, "1712345678.000100")
    fake.refuse["chat.postMessage"] = "thread_not_found"
    with caplog.at_level(logging.INFO):
        poster.finished(queued(), LISTS)
    assert poster.book.get(ORG, LEADS) is None
    assert f"event {EVENT} on org {ORG} not posted (chat.postMessage: thread_not_found)" in (
        caplog.text
    )


def test_slack_trouble_is_one_log_line_without_content_or_token(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    assert poster.check()
    fake.refuse["chat.postMessage"] = "ratelimited"
    with caplog.at_level(logging.INFO):
        poster.finished(queued(), LISTS)
    lines = [r.getMessage() for r in caplog.records if "not posted" in r.getMessage()]
    assert lines == [
        f"slack: event {EVENT} on org {ORG} not posted (chat.postMessage: ratelimited)"
    ]
    assert TOKEN not in caplog.text and "Acme" not in caplog.text and "Brief" not in caplog.text
    assert TOKEN not in repr(poster)


def test_a_slow_slack_holds_an_event_up_for_seconds_at_most(
    tmp_path: Path, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def never(request: httpx.Request) -> httpx.Response:
        if "conversations.info" in request.url.path:
            return httpx.Response(200, json={"ok": True, "channel": PRIVATE})
        await asyncio.sleep(30)
        raise AssertionError("unreachable")

    monkeypatch.setattr(slack_module, "EVENT_SECONDS", 0.2)
    poster = LeadPoster(
        settings(), book=ThreadBook(tmp_path / "leads.json"), transport=httpx.MockTransport(never)
    )
    with caplog.at_level(logging.INFO):
        poster.finished(queued(), LISTS)
    assert "no answer in 0.2s" in caplog.text


# ---------- in the worker ----------


def test_the_worker_posts_done_and_failed_events(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row("call_notes_added", notes="We talked", source="inbound_call")]
    runner = FakeRunner(tmp_path / "out")
    worker = worker_for(fake, tmp_path, runner=runner)
    slack = LeadsSlack()
    worker.slack = poster_for(slack, tmp_path)
    assert worker.run_next_event()
    assert "*Call notes added*: done" in texts(slack.posts()[-1])
    runner.error = RunnerError("design-agent ask exited with 1; the thread is saved")
    assert worker.run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["status"] == "failed"
    assert "*Call notes added*: failed. design-agent ask exited with 1" in texts(slack.posts()[-1])


def test_slack_refusing_everything_changes_nothing_for_the_event(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row(message="hi")]
    worker = worker_for(fake, tmp_path)
    slack = LeadsSlack(refuse={"chat.postMessage": "invalid_auth"})
    worker.slack = poster_for(slack, tmp_path)
    assert worker.run_next_event()
    patch = fake.calls("PATCH", "rest/v1/agent_events")
    assert len(patch) == 1 and patch[0]["status"] == "done"


def test_every_event_kind_has_a_plain_name() -> None:
    assert set(slack_module.KIND_WORDS) == set(EventKind)


def test_an_ask_posts_under_the_dashboards_name_without_its_text(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.finished(queued("ask", ask="Put the $9,000 pilot on slide 5", asker="founder"), LISTS)
    reply = fake.posts()[-1]
    assert "*Asked the agent*: done" in texts(reply)
    assert "slide 5" not in json.dumps(fake.calls)


# ---------- links to what a run delivered ----------

SLIDES = "https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOp/edit"


def test_a_done_post_links_the_research_page_and_the_deck(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.finished(queued(), LISTS, research=True, decks=[SLIDES])
    shown = texts(fake.posts()[-1])
    assert f"<{DASH}/inbound/{ORG}/research|Open the research>" in shown
    assert f"<{SLIDES}|Open the deck>" in shown


@pytest.mark.parametrize(
    "deck",
    [
        "https://evil.example/presentation/d/1AbCdEfGhIjKlMnOp/edit",
        "https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOp/edit|click here",
        "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit",
    ],
)
def test_only_a_google_slides_link_is_posted(tmp_path: Path, deck: str) -> None:
    fake = LeadsSlack()
    poster_for(fake, tmp_path).finished(queued(), LISTS, decks=[deck])
    assert "Open the deck" not in texts(fake.posts()[-1])


def test_without_research_or_a_deck_nothing_more_is_linked(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster_for(fake, tmp_path).finished(queued(), LISTS)
    shown = texts(fake.posts()[-1])
    assert "/research" not in shown and "Open the deck" not in shown


def test_a_prospect_gets_no_research_link(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster_for(fake, tmp_path).finished(queued("prospect_kit"), LISTS, research=True)
    assert "/research" not in texts(fake.posts()[-1])


def test_a_new_lead_opens_its_thread_when_the_run_starts(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row(message="hi")]
    brief = b"# Brief\n\n## At a glance\n\n- Sandboxes for coding agents [1]\n\n## More\n- x\n"
    runner = FakeRunner(tmp_path / "out", files={"brief.md": brief, "deck.pptx": b"PK"})
    worker = worker_for(fake, tmp_path, runner=runner)
    worker.deck_link = lambda path, title: SLIDES
    slack = LeadsSlack()
    worker.slack = poster_for(slack, tmp_path)
    assert worker.run_next_event()
    parent, done = slack.posts()
    assert "thread_ts" not in parent and done["thread_ts"]
    assert "Researching now" in texts(parent)
    assert "*What they asked for*\n>hi" in texts(parent)
    shown = texts(done)
    assert "*Research the lead*: done" in shown
    assert "*At a glance*\n• Sandboxes for coding agents" in shown
    assert f"<{DASH}/inbound/{ORG}/research|Open the research>" in shown
    assert f"<{SLIDES}|Open the deck>" in shown


# ---------- the card, the company and the brief's lines ----------

BRIEF = """# boat.dev: research brief

## 1. At a glance

- **What they do:** a [hosted sandbox](https://boat.dev/docs) for coding agents [1]
* Who buys it: platform teams at AI startups [2, 3]
1. Why now: raised a seed round in May [4].
- Fit: `strong` for technical blogs

## 2. What they asked for

- Blogs, four a month
"""


def test_the_brief_gives_its_at_a_glance_lines_in_plain_words() -> None:
    assert at_a_glance(BRIEF) == [
        "What they do: a hosted sandbox for coding agents",
        "Who buys it: platform teams at AI startups",
        "Why now: raised a seed round in May.",
        "Fit: strong for technical blogs",
    ]
    assert at_a_glance(BRIEF, limit=2) == at_a_glance(BRIEF)[:2]
    assert at_a_glance("# Brief\n\n## Company\n\n- one\n") == []
    # A bold heading counts too.
    assert at_a_glance("### **At a glance**\n- one\n") == ["one"]


def test_the_done_post_shows_the_glance_lines_with_amounts_hidden(tmp_path: Path) -> None:
    fake = LeadsSlack()
    glance = ["Budget: $8,000 a month", "<!channel> a sandbox", *[f"line {n}" for n in range(9)]]
    poster_for(fake, tmp_path).finished(queued(), LISTS, glance=glance)
    shown_done = texts(fake.posts()[-1])
    assert f"*At a glance*\n• Budget: {HIDDEN_AMOUNT} a month\n• &lt;!channel&gt; a sandbox" in (
        shown_done
    )
    assert "line 2" in shown_done and "line 3" not in shown_done  # five lines at most


def test_the_card_says_who_wrote_and_what_they_asked_without_amounts(tmp_path: Path) -> None:
    fake = LeadsSlack()
    event = queued(
        contact_name="Ada <@U0TESTUSER1>",
        contact_role="CTO",
        message="Blogs please, budget $5k/month. <https://evil.example|see>",
        source="inbound_email",
    )
    poster_for(fake, tmp_path).started(event)
    [card] = fake.posts()
    shown_card = texts(card)
    assert "*Contact*\nAda &lt;@U0TESTUSER1&gt;, CTO" in shown_card
    assert f"budget {HIDDEN_AMOUNT}/month" in shown_card and "$5k" not in json.dumps(card)
    assert "&lt;https://evil.example|see&gt;" in shown_card
    assert "Researching now" in shown_card
    assert [b["type"] for b in card["blocks"]][0] == "header"
    [actions] = [b for b in card["blocks"] if b["type"] == "actions"]
    assert [e["action_id"] for e in actions["elements"]] == ["open_lead"]


def test_the_company_post_says_what_they_do_the_fit_and_where_it_came_from(
    tmp_path: Path,
) -> None:
    fake = LeadsSlack()
    research = LeadResearch(
        org_id=ORG,
        source="inbound_email",
        about="Sandboxes for coding agents. <!here> Raised $4M.",
        funding="Seed, $4M (2026)",
        why_fit=(
            "Fit: strong, a devtool with a public API and docs\n"
            "GitHub: boatdev/boat, 1.2K stars\n"
            "Sources: https://www.boat.dev/about, https://github.com/boatdev, "
            "https://news.example/a, https://x.example/b, https://y.example/c\n"
            "Written by the worker"
        ),
    )
    poster = poster_for(fake, tmp_path)
    poster.started(queued())
    poster.company(queued(), research)
    card, company = fake.posts()
    assert company["thread_ts"]
    shown_company = texts(company)
    assert "*About Acme Cloud*\nSandboxes for coding agents. &lt;!here&gt; Raised " in shown_company
    assert HIDDEN_AMOUNT in shown_company.split("*Fit*")[0]  # amounts in the about text hidden
    assert "*Fit*\nstrong, a devtool with a public API and docs" in shown_company
    assert "*Funding*\nSeed, $4M (2026)" in shown_company  # public funding keeps its figure
    assert "*GitHub*\nboatdev/boat, 1.2K stars" in shown_company
    assert "From public sources: boat.dev, github.com, news.example, x.example and 1 more" in (
        shown_company
    )
    assert "Written by" not in shown_company


def test_a_lookup_that_found_nothing_posts_nothing(tmp_path: Path) -> None:
    fake = LeadsSlack()
    poster = poster_for(fake, tmp_path)
    poster.started(queued())
    poster.company(queued(), LeadResearch(org_id=ORG, source="inbound_email", funding="Seed"))
    assert len(fake.posts()) == 1


def test_a_hand_typed_fit_shows_its_first_line(tmp_path: Path) -> None:
    fake = LeadsSlack()
    research = LeadResearch(org_id=ORG, source="manual", why_fit="Good fit: they ship an SDK\nmore")
    poster_for(fake, tmp_path).company(queued(), research)
    assert "*Fit*\nGood fit: they ship an SDK" in texts(fake.posts()[-1])


def test_the_worker_posts_the_saved_lookup_in_the_thread(tmp_path: Path) -> None:
    fake = FakeSupabase()
    worker = worker_for(fake, tmp_path)
    slack = LeadsSlack()
    worker.slack = poster_for(slack, tmp_path)
    saved = LeadResearch(org_id=ORG, source="inbound_email", about="Sandboxes", why_fit="Fit: good")
    worker.db.get_lead_research = lambda org_id: saved  # type: ignore[method-assign]
    worker._post_company(queued())
    assert "*About Acme Cloud*\nSandboxes" in texts(slack.posts()[-1])


# ---------- a held mail's question ----------

QUESTION_TS = "1712345650.000300"
OUR_BOT = "B0TESTBOT01"


def question_mail(subject: str = "Launch help") -> Mail:
    return Mail(
        sender="Sam Rivera <sam@gmail.com>",
        subject=subject,
        body="Hi, we are Acme (https://acme.dev) and want launch content. Budget is $8,000.",
    )


def test_a_held_mail_is_asked_about_with_the_guess_and_how_to_answer(tmp_path: Path) -> None:
    slack = LeadsSlack()
    guess = Guess("Acme", "https://acme.dev", "the mail links it", ("acme.io",))
    verdict = Verdict.model_validate_json(lead_verdict(asked_for="launch content"))
    poster_for(slack, tmp_path).mail_review(
        MAIL, question_mail("<@U0EVIL> <!channel>"), verdict, guess, "the sender uses free mail"
    )
    (post,) = slack.posts()
    assert "thread_ts" not in post
    assert json.loads(post["metadata"]) == review_metadata(MAIL, guess)
    shown = texts(post)
    assert "New mail: is this a lead?" in shown
    assert (
        "*&lt;@U0EVIL&gt; &lt;!channel&gt;*\nSam Rivera · sam@gmail.com · personal address" in shown
    )
    assert "*They want:* launch content" in shown
    assert "*Company:* Acme (acme.dev), our guess: the mail links it" in shown
    assert "$8,000" not in shown and HIDDEN_AMOUNT in shown
    assert "Held because the sender uses free mail. Only a founder's reply counts." in shown
    assert "*Also linked:* acme.io" in shown
    (ask,) = [b for b in post["blocks"] if b.get("block_id") == "review_ask"]
    assert "`yes`: Acme (acme.dev) is a lead" in ask["text"]["text"]
    assert f"<{DASH}/inbound/review|Open the review list>" in shown


def test_without_a_guess_the_question_asks_for_the_website(tmp_path: Path) -> None:
    slack = LeadsSlack()
    guess = Guess(why="the mail names no company website and was sent from gmail.com")
    poster_for(slack, tmp_path).mail_review(MAIL, question_mail(), None, guess, "not sure")
    shown = texts(slack.posts()[0])
    assert "*Company:*" not in shown and "`yes`" not in shown
    assert "`acme.dev` (the company's website): it's a lead" in shown
    assert "The sorter couldn't read this mail" in shown


def test_the_question_quotes_their_words_in_paragraphs_without_the_older_mail() -> None:
    body = (
        "Hi team,\n\nCan you help\nwith our launch?\n\nSam\n\n"
        "On Sun, 20 Dec 2026 10:57:58 +0600, Sam <sam@acme.dev>\nwrote:\n> an older mail"
    )
    assert quote(body) == ">Hi team,\n>\n>Can you help with our launch?\n>\n>Sam"
    assert quote("> only a quoted mail") == ">&gt; only a quoted mail"
    long = quote("a" * 400 + "\n\n" + "b" * 400 + "\n\nnever shown")
    assert long.endswith("...") and "never" not in long
    assert len(long) < MAX_ASK_CHARS + 20


class QuestionSlack(LeadsSlack):
    """A leads channel holding one question message, with our bot's id in `auth.test`."""

    def __init__(self, metadata: dict[str, Any], bot_id: str = OUR_BOT) -> None:
        question = {"ts": QUESTION_TS, "bot_id": bot_id, "metadata": metadata}
        super().__init__(thread=[question])

    def _answer(self, method: str, fields: dict[str, Any]) -> dict[str, Any]:
        if method == "auth.test":
            return {"team_id": "T0TEST", "user_id": "U0TESTBOT", "bot_id": OUR_BOT}
        return super()._answer(method, fields)


def test_a_lead_approved_in_its_question_posts_in_that_thread(tmp_path: Path) -> None:
    slack = QuestionSlack(lead_metadata(ORG))
    poster = poster_for(slack, tmp_path)
    poster.started(queued(slack_thread=QUESTION_TS, message="hi"))
    assert slack.posts() == []
    assert poster.book.get(ORG, LEADS) == QUESTION_TS
    poster.failed(queued(), "the run timed out")
    (post,) = slack.posts()
    assert post["thread_ts"] == QUESTION_TS


@pytest.mark.parametrize(
    ("metadata", "bot_id"),
    [
        (review_metadata(MAIL, Guess()), OUR_BOT),  # not (yet) this lead's
        (lead_metadata("22222222-3333-4444-5555-666666666666"), OUR_BOT),  # another lead's
        (lead_metadata(ORG), "B0TESTOTHER"),  # not ours
    ],
)
def test_a_thread_that_is_not_this_leads_question_is_not_used(
    tmp_path: Path, metadata: dict[str, Any], bot_id: str
) -> None:
    slack = QuestionSlack(metadata, bot_id)
    poster = poster_for(slack, tmp_path)
    poster.started(queued(slack_thread=QUESTION_TS, message="hi"))
    (parent,) = slack.posts()
    assert "thread_ts" not in parent and poster.book.get(ORG, LEADS) != QUESTION_TS


def test_the_worker_asks_about_a_held_mail_that_could_be_a_lead(tmp_path: Path) -> None:
    fake = FakeSupabase()
    body = "We are Orbit Labs (orbit.example) and want launch content. What do you charge?"
    fake.mails = [mail_row(from_address="sam@gmail.com", body_text=body)]
    worker = worker_for(fake, tmp_path)
    slack = LeadsSlack()
    worker.slack = poster_for(slack, tmp_path)
    worker.sort_waiting_mail(threading.Event())
    (done,) = fake.calls("PATCH", "rest/v1/inbound_mail")
    assert done["held"] is True
    assert done["reason"] == (
        "the sender is not at the website the mail names (orbit.example). "
        "Our guess: Orbit Labs (orbit.example), as the mail names it."
    )
    (question,) = slack.posts()
    payload = json.loads(question["metadata"])["event_payload"]
    assert payload == {"mail_id": MAIL, "name": "Orbit Labs", "website": "https://orbit.example"}


def test_a_low_confidence_pitch_is_held_without_a_question(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.mails = [mail_row(from_address="sam@gmail.com")]
    pitch = lead_verdict(label="selling_to_us", wants_services=False, confidence=0.3)
    worker = worker_for(fake, tmp_path, model=FakeModel(pitch))
    slack = LeadsSlack()
    worker.slack = poster_for(slack, tmp_path)
    worker.sort_waiting_mail(threading.Event())
    (done,) = fake.calls("PATCH", "rest/v1/inbound_mail")
    assert done["held"] is True and "Our guess" not in done["reason"]
    assert slack.posts() == []
