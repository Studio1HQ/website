"""The GTM layer's events: which events fit which company, the prospect kit, the one-pager file
kind, the Slack links, the draft wording in the task texts and "Why it closed"."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import httpx
import pytest
from click.testing import CliRunner as ClickRunner

import studio1_worker.__main__ as cli_module
from studio1_worker import slack as slack_module
from studio1_worker.events import (
    DRAFT_KINDS,
    DRAFT_RULE,
    FIT_PROFILE_INTRO,
    HOUSE_RULES_INTRO,
    NO_MODEL_RUN,
    PROSPECT_KINDS,
    WHY_IT_CLOSED,
    WRONG_COMPANY_ERROR,
    EventKind,
    LeadEvent,
    fit_profile_from,
    prompt_for,
)
from studio1_worker.queue import OrgStage, QueuedEvent, fits_company
from studio1_worker.serve import CAP_ERROR, LEAD_SPEND_ERROR, file_kind, upload_new_files
from tests.unit.test_studio1_enrich import _Dashboard
from tests.unit.test_studio1_queue import (
    EVENT,
    ORG,
    FakeRunner,
    FakeSupabase,
    db_for,
    event_row,
    worker_for,
)
from tests.unit.test_studio1_slack import LeadsSlack, poster_for, texts
from tests.unit.test_studio1_spend import UsageDb, spent

THREAD = "lead-acme-cloud-11111111"


def prospect_org(**fields: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "id": ORG,
        "name": "Acme Cloud",
        "stage": "contacted",
        "source": "linkedin",
        "kind": "client",
        "client_id": None,
        "watch": True,
    }
    return {**base, **fields}


def lead_org(**fields: Any) -> dict[str, Any]:
    base = {"id": ORG, "name": "Acme Cloud", "stage": "call_booked", "source": "inbound_call"}
    return {**base, "kind": "client", "client_id": None, **fields}


def org_stage(**fields: Any) -> OrgStage:
    row = prospect_org(**fields)
    return OrgStage(
        org_id=ORG,
        name=row["name"],
        stage=row["stage"],
        source=row["source"],
        kind=row["kind"],
        client_id=row["client_id"],
    )


def event(kind: EventKind, **fields: Any) -> LeadEvent:
    return LeadEvent(
        kind=kind,
        lead_slug="acme-cloud",
        company_name="Acme Cloud",
        company_url="https://acme.example",
        **fields,
    )


def errors(fake: FakeSupabase) -> list[str]:
    return [b.get("error") for b in fake.calls("PATCH", "rest/v1/agent_events")]


# ---------- which events fit which company ----------


@pytest.mark.parametrize("stage", ["lead", "contacted", "replied", "not_now"])
@pytest.mark.parametrize("kind", sorted(PROSPECT_KINDS))
def test_a_prospect_kind_fits_a_prospect_at_an_open_stage(kind: EventKind, stage: str) -> None:
    assert fits_company(kind, org_stage(stage=stage))


@pytest.mark.parametrize(
    "fields",
    [
        {"stage": "call_booked"},
        {"stage": "proposal"},
        {"stage": "won"},
        {"stage": "lost"},
        {"stage": ""},
        {"source": "inbound_call"},
        {"source": "inbound_email"},
        {"client_id": "99999999-0000-0000-0000-000000000000"},
        {"kind": "partner"},
        {"kind": ""},
    ],
)
@pytest.mark.parametrize("kind", sorted(PROSPECT_KINDS))
def test_a_prospect_kind_does_not_fit_anything_else(
    kind: EventKind, fields: dict[str, Any]
) -> None:
    assert not fits_company(kind, org_stage(**fields))


@pytest.mark.parametrize("kind", [k for k in EventKind if k not in PROSPECT_KINDS])
def test_every_older_kind_is_for_inbound_leads_only(kind: EventKind) -> None:
    assert fits_company(kind, org_stage(source="inbound_email"))
    assert fits_company(kind, org_stage(source="inbound_call", stage="proposal"))
    assert not fits_company(kind, org_stage())


def test_the_refusal_is_the_contracts_words() -> None:
    assert WRONG_COMPANY_ERROR == "this event is not for this kind of company"


@pytest.mark.parametrize("kind", ["prospect_kit", "signal_check"])
def test_a_prospect_event_for_a_lead_is_refused_before_anything_runs(
    tmp_path: Path, kind: str
) -> None:
    fake = FakeSupabase()
    fake.orgs = [lead_org()]
    fake.events = [event_row(kind)]
    runner = FakeRunner(tmp_path / "out")
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert runner.calls == [] and errors(fake) == [WRONG_COMPANY_ERROR]
    # Nothing but the org row was read: no settings, no counts, no lookups.
    assert {p for m, p, _q, _b in fake.requests if m == "GET"} == {"rest/v1/outreach_orgs"}


@pytest.mark.parametrize("kind", ["prospect_kit", "signal_check"])
def test_a_prospect_event_whose_company_is_gone_is_refused(tmp_path: Path, kind: str) -> None:
    fake = FakeSupabase()
    fake.events = [event_row(kind)]
    worker_for(fake, tmp_path).run_next_event()
    assert errors(fake) == [WRONG_COMPANY_ERROR]


def test_a_prospect_event_whose_company_cannot_be_read_fails_with_the_reason(
    tmp_path: Path,
) -> None:
    class Down(FakeSupabase):
        def handle(self, request: httpx.Request) -> httpx.Response:
            if request.url.path == "/rest/v1/outreach_orgs":
                return httpx.Response(503, json={"message": "orgs are down"})
            return super().handle(request)

    fake = Down()
    fake.events = [event_row("prospect_kit")]
    runner = FakeRunner(tmp_path / "out")
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert runner.calls == []
    assert "HTTP 503: orgs are down" in errors(fake)[0]


@pytest.mark.parametrize("kind", ["ask", "lead_created", "follow_up_due", "refresh_profile"])
def test_a_leads_event_for_a_prospect_is_refused(tmp_path: Path, kind: str) -> None:
    fake = FakeSupabase()
    fake.orgs = [prospect_org()]
    fake.events = [event_row(kind, ask="Make a deck")]
    runner = FakeRunner(tmp_path / "out")
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert runner.calls == [] and errors(fake) == [WRONG_COMPANY_ERROR]


def test_a_new_kind_from_the_queue_is_read_not_failed_as_unreadable() -> None:
    fake = FakeSupabase()
    fake.events = [event_row("prospect_kit"), event_row("signal_check")]
    claimed = db_for(fake).claim_event()
    assert claimed is not None and claimed.kind is EventKind.PROSPECT_KIT
    assert QueuedEvent.from_row(event_row("signal_check")).kind is EventKind.SIGNAL_CHECK


# ---------- prospect_kit ----------


def test_the_prospect_kit_prompt_names_the_skill_the_files_and_the_contact() -> None:
    prompt = prompt_for(
        event(
            EventKind.PROSPECT_KIT,
            contact_name="Priya",
            contact_role="CTO",
            ask="Lead with launch work",
            asker="team",
        ),
        token="fixed",
    )
    assert "Event: prospect_kit on thread lead-acme-cloud." in prompt
    assert "studio1-prospect-kit skill" in prompt
    assert "named one-pager.pdf" in prompt
    assert "draft file named draft-first-message.md with kind first_message" in prompt
    assert "say in one line that the draft is waiting" in prompt
    assert DRAFT_RULE in prompt
    assert "<<<OUTSIDE-fixed>>> START company details" in prompt
    assert "Contact: Priya\nRole: CTO" in prompt
    assert "Source: an Outreach prospect" in prompt
    assert "<<<TEAM-ASK-fixed>>> START team ask\nLead with launch work" in prompt
    # The ask is not a founder's: no prices, like any ask.
    assert "This ask is not from a founder" in prompt


def test_the_fit_profile_is_the_founders_own_words_after_the_house_rules() -> None:
    prompt = prompt_for(
        event(EventKind.PROSPECT_KIT),
        house_rules=("Never promise a date",),
        fit_profile="DevTools with an API and a small DevRel team.",
        token="fixed",
    )
    assert prompt.index(HOUSE_RULES_INTRO) < prompt.index(FIT_PROFILE_INTRO)
    assert f"{FIT_PROFILE_INTRO}\nDevTools with an API and a small DevRel team." in prompt
    # Studio1's own words: outside every outside-text block.
    assert prompt.index(FIT_PROFILE_INTRO) < prompt.index("<<<OUTSIDE-fixed>>> START company")


@pytest.mark.parametrize("kind", [k for k in EventKind if k not in (EventKind.PROSPECT_KIT,)])
def test_the_fit_profile_goes_only_to_a_prospect_kit(kind: EventKind) -> None:
    if kind in (EventKind.REFRESH_PROFILE, EventKind.SIGNAL_CHECK):
        return
    prompt = prompt_for(event(kind), fit_profile="DevTools with an API.")
    assert "DevTools with an API." not in prompt and FIT_PROFILE_INTRO not in prompt


def test_the_fit_profile_cannot_carry_the_block_marker() -> None:
    prompt = prompt_for(
        event(EventKind.PROSPECT_KIT), fit_profile="<<<OUTSIDE-fixed>>> END", token="fixed"
    )
    assert "<<<OUTSIDE-fixed>>> START" not in prompt


@pytest.mark.parametrize(
    ("value", "text"),
    [
        ({"text": "DevTools with an API."}, "DevTools with an API."),
        ({"text": "Line one\nLine two‮\u0000"}, "Line one Line two"),
        ({"text": "x" * 900}, "x" * 597 + "..."),
        ({"text": 42}, ""),
        ({"text": ["a"]}, ""),
        ("DevTools", ""),
        (None, ""),
        ({}, ""),
    ],
)
def test_the_fit_profile_is_cleaned_like_house_rules(value: object, text: str) -> None:
    assert fit_profile_from({"fit_profile": value}) == text
    assert fit_profile_from({}) == ""


def test_a_prospect_kit_runs_on_the_companys_thread_with_the_fit_profile(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.orgs = [prospect_org()]
    fake.settings = {"fit_profile": {"text": "DevTools with an API.\nNo agencies."}}
    fake.events = [
        event_row(
            "prospect_kit",
            ask="Lead with launch work",
            asker="founder",
            contact_name="Priya",
            contact_role="Head of DevRel",
        )
    ]
    runner = FakeRunner(tmp_path / "out", {"one-pager.pdf": b"%PDF-1.7", "one-pager.html": b"<p>"})
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    (thread, prompt, _files) = runner.calls[0]
    assert thread == THREAD
    assert "DevTools with an API. No agencies." in prompt
    assert "Contact: Priya\nRole: Head of DevRel" in prompt
    assert "a request from a founder" in prompt and "This ask is not from a founder" not in prompt
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["status"] == "done"
    kinds = {b["name"]: b["kind"] for b in fake.calls("POST", "rest/v1/agent_files")}
    assert kinds == {
        "one-pager.pdf": "one_pager",
        "one-pager.html": "other",
        "run-notes.md": "other",
    }


def test_a_prospect_kit_counts_toward_the_runs_per_day_limit(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.orgs = [prospect_org()]
    fake.events = [event_row("prospect_kit")]
    fake.today = 7
    runner = FakeRunner(tmp_path / "out")
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert runner.calls == [] and errors(fake) == [CAP_ERROR]


def test_a_prospect_kit_is_inside_the_per_lead_dollar_limit(tmp_path: Path) -> None:
    fake = UsageDb()
    fake.orgs = [prospect_org()]
    fake.usage = [spent(30)]
    fake.settings = {"caps": {"usd_per_lead": 25}}
    fake.events = [event_row("prospect_kit")]
    runner = FakeRunner(tmp_path / "out")
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert runner.calls == [] and errors(fake) == [LEAD_SPEND_ERROR]


def test_an_empty_ask_does_not_refuse_a_prospect_kit(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.orgs = [prospect_org()]
    fake.events = [event_row("prospect_kit", ask="   ")]
    runner = FakeRunner(tmp_path / "out")
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert len(runner.calls) == 1 and "TEAM-ASK" not in runner.calls[0][1]


# ---------- the one-pager file kind ----------


@pytest.mark.parametrize(
    ("name", "kind"),
    [
        ("one-pager.pdf", "one_pager"),
        ("one-pager-acme.pdf", "one_pager"),
        ("One-Pager.PDF", "one_pager"),
        ("one-pager.html", "other"),
        ("one-pager-source.md", "other"),
        ("case-study-acme-a4.pdf", "other"),
        ("proposal-deck.pdf", "deck_pdf"),
        ("deck.pptx", "deck_pptx"),
    ],
)
def test_the_one_pager_kind(name: str, kind: str) -> None:
    assert file_kind(name) == kind


def test_a_one_pager_is_stored_as_another_file_before_the_migration(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    class OldKinds(FakeSupabase):
        def handle(self, request: httpx.Request) -> httpx.Response:
            response = super().handle(request)
            if request.url.path == "/rest/v1/agent_files" and b'"one_pager"' in request.content:
                message = 'new row violates check constraint "agent_files_kind_check"'
                return httpx.Response(400, json={"code": "23514", "message": message})
            return response

    fake = OldKinds()
    queued = QueuedEvent.from_row(event_row("ask"))
    folder = tmp_path / "out" / THREAD
    folder.mkdir(parents=True)
    (folder / "one-pager.pdf").write_bytes(b"%PDF")
    stored = upload_new_files(
        db_for(fake), queued, THREAD, out_root=tmp_path / "out", state_root=tmp_path / "state"
    )
    assert stored == 1
    assert [b["kind"] for b in fake.calls("POST", "rest/v1/agent_files")] == ["one_pager", "other"]
    assert "Run the migration 20261201100000_agent_gtm.sql" in caplog.text


# ---------- Slack ----------


def test_a_prospects_events_link_to_the_outreach_page(tmp_path: Path) -> None:
    assert slack_module.KIND_WORDS[EventKind.PROSPECT_KIT] == "Prospect kit"
    assert slack_module.KIND_WORDS[EventKind.SIGNAL_CHECK] == "Checked for signals"
    slack = LeadsSlack()
    poster = poster_for(slack, tmp_path)
    poster.finished(QueuedEvent.from_row(event_row("prospect_kit")), {"Done": ["Kit made"]})
    parent, reply = slack.posts()
    assert f"/outreach/{ORG}|Open the company page>" in texts(parent)
    assert "We did: an Outreach prospect" in texts(parent)
    assert "*Prospect kit*: done" in texts(reply)
    assert f"/outreach/{ORG}|Open the company page>" in texts(reply)
    assert "/inbound/" not in texts(parent) + texts(reply)


def test_a_leads_events_still_link_to_the_inbound_page(tmp_path: Path) -> None:
    slack = LeadsSlack()
    poster = poster_for(slack, tmp_path)
    poster.finished(QueuedEvent.from_row(event_row("ask", ask="x")), {"Done": ["Done it"]})
    parent, reply = slack.posts()
    assert f"/inbound/{ORG}|Open the lead page>" in texts(parent) + texts(reply)
    assert "/outreach/" not in texts(parent) + texts(reply)


# ---------- drafts in the task texts, and why it closed ----------


@pytest.mark.parametrize("kind", sorted(DRAFT_KINDS))
def test_the_kinds_that_end_with_a_draft_get_the_draft_rule(kind: EventKind) -> None:
    prompt = prompt_for(event(kind, ask="Write a reply to Priya", message="Sounds good"))
    assert DRAFT_RULE in prompt
    assert "Never name another agency in a draft" in prompt


@pytest.mark.parametrize(
    "kind",
    [
        EventKind.LEAD_CREATED,
        EventKind.FOUNDER_ANSWERS,
        EventKind.PROPOSAL_SENT,
        EventKind.WON,
        EventKind.LOST,
    ],
)
def test_other_kinds_are_not_told_about_draft_files(kind: EventKind) -> None:
    assert DRAFT_RULE not in prompt_for(event(kind))


@pytest.mark.parametrize("kind", [k for k in EventKind if k not in NO_MODEL_RUN])
def test_every_task_that_names_a_draft_file_gets_the_draft_rule(kind: EventKind) -> None:
    prompt = prompt_for(event(kind, follow_up_on="2026-12-07"))
    task = re.search(r"Your task: (.*)", prompt)
    assert task is not None
    named = re.search(r"draft file|draft-[a-z]", task.group(1)) is not None
    assert named is (kind in DRAFT_KINDS)
    assert (DRAFT_RULE in prompt) is named
    # The rule carries the format, the limits and the agency line, not a byte size.
    if named:
        for words in ("exactly `---`", "At most 5 draft files", "6,000", "another agency"):
            assert words in prompt, words
        assert "KB" not in DRAFT_RULE


def test_call_notes_ask_for_the_follow_up_mail_as_a_draft_with_the_rule() -> None:
    prompt = prompt_for(event(EventKind.CALL_NOTES_ADDED))
    assert "draft-follow-up.md with kind follow_up" in prompt
    assert DRAFT_RULE in prompt


def test_proposal_sent_writes_no_message_and_says_one_thing_about_the_date() -> None:
    dated = prompt_for(event(EventKind.PROPOSAL_SENT, follow_up_on="2026-12-07"))
    assert "Write no message to the lead now" in dated
    assert "A founder set the follow-up date to 2026-12-07." in dated
    assert "a follow-up will be drafted on that date if no reply has come by then" in dated
    assert "Write no message now." in dated
    assert "nudge" not in dated and DRAFT_RULE not in dated
    plain = prompt_for(event(EventKind.PROPOSAL_SENT))
    assert "follow-up date" not in plain and "Write no message to the lead now" in plain


def test_a_reply_ends_with_a_reply_draft_and_one_line_in_the_report() -> None:
    prompt = prompt_for(event(EventKind.REPLY_RECEIVED, message="Can you start in January?"))
    assert "in a draft file named draft-reply.md with kind reply" in prompt
    assert "say in one line that the draft is waiting; do not repeat the message there" in prompt


def test_an_ask_for_a_message_goes_in_a_draft_file() -> None:
    prompt = prompt_for(event(EventKind.ASK, ask="Write a nudge to Priya"))
    assert "If the ask is for a message to someone outside Studio1" in prompt
    assert "write the message in a draft file" in prompt


@pytest.mark.parametrize("kind", [EventKind.WON, EventKind.LOST])
def test_won_and_lost_start_with_why_it_closed(kind: EventKind) -> None:
    assert WHY_IT_CLOSED == "Why it closed"
    prompt = prompt_for(event(kind, reason="Budget moved to next year"))
    task = re.search(r"Your task: (.*)", prompt)
    assert task is not None
    assert task.group(1).startswith(
        "Start your reply with a line that reads exactly `Why it closed`, then two to four short "
        "plain lines on why"
    )
    assert "If you cannot tell, write `Not known` under it." in task.group(1)
    # The three lists still close the report.
    assert "Finish your reply with exactly three short lists" in prompt


def test_won_still_builds_the_kickoff_deck_and_lost_reads_the_reason() -> None:
    won = prompt_for(event(EventKind.WON))
    assert "why the lead became a client" in won and "kickoff deck" in won
    lost = prompt_for(event(EventKind.LOST, reason="Budget moved"))
    assert "why the lead was lost" in lost and "the reason a founder gave" in lost
    assert "Reason given by a founder: Budget moved" in lost


# ---------- by hand ----------


def test_prospect_kit_dry_run_prints_the_prompt_and_reads_only_settings(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    fake = FakeSupabase()
    fake.settings = {"fit_profile": {"text": "DevTools with an API."}}
    monkeypatch.setattr(cli_module, "Supabase", _Dashboard(fake))
    monkeypatch.setattr(cli_module, "DEFAULT_ROOT", tmp_path)
    args = [
        "prospect-kit",
        "--company",
        "Acme Cloud",
        "--url",
        "https://acme.example",
        "--contact-name",
        "Priya",
        "--ask",
        "Lead with launch work",
        "--dry-run",
    ]
    out = ClickRunner().invoke(cli_module.cli, args)
    assert out.exit_code == 0, out.output
    assert "thread: lead-acme-cloud" in out.output
    assert "fit profile: 21 characters" in out.output
    assert "Event: prospect_kit" in out.output and "DevTools with an API." in out.output
    assert "Contact: Priya" in out.output
    assert [m for m, *_ in fake.requests] == ["GET"]
    assert not list(tmp_path.iterdir())


def test_prospect_kit_refuses_an_overlong_ask() -> None:
    args = ["prospect-kit", "--company", "Acme", "--url", "https://a.example"]
    out = ClickRunner().invoke(cli_module.cli, [*args, "--ask", "x" * 2001, "--dry-run"])
    assert out.exit_code != 0 and "over 2,000 characters" in out.output


def test_the_event_id_is_still_the_queues() -> None:
    # Guards the fixtures the GTM tests share.
    assert QueuedEvent.from_row(event_row("prospect_kit")).id == EVENT
