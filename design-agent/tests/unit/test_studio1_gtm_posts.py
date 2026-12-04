"""The Monday pipeline review: cleaned again, posted once by one worker, skipped when stale or
when Slack is off, and never a reason for the loop to stop."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
import pytest

from studio1_worker import posts as posts_module
from studio1_worker.posts import (
    EMPTY_ERROR,
    STALE_ERROR,
    STUCK_ERROR,
    UNKNOWN_KIND_ERROR,
    post_reviews,
    review_blocks,
    review_of,
)
from studio1_worker.slack import HIDDEN_AMOUNT
from tests.unit.test_studio1_queue import FakeSupabase, db_for, worker_for
from tests.unit.test_studio1_slack import DASH, LeadsSlack, poster_for, texts

NOW = datetime(2026, 12, 7, 4, 0, tzinfo=UTC)
POST = "cccccccc-dddd-eeee-ffff-000000000000"
OTHER = "cccccccc-dddd-eeee-ffff-111111111111"


def body(**fields: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "title": "Pipeline review, 7 Dec 2026",
        "sections": [
            {"title": "No next step", "lines": ["Acme Cloud", "Orbit Labs"]},
            {"title": "Waiting on a founder", "lines": ["3 waiting, oldest: Acme Cloud"]},
            {"title": "Drafts and files to approve", "lines": []},
        ],
    }
    return {**base, **fields}


def post(
    status: str = "queued", age: timedelta = timedelta(hours=1), **fields: Any
) -> dict[str, Any]:
    return {
        "id": POST,
        "created_at": (NOW - age).isoformat(),
        "kind": "pipeline_review",
        "body": body(),
        "status": status,
        **fields,
    }


# ---------- cleaning ----------


def test_every_string_is_cleaned_again() -> None:
    review = review_of(
        body(
            title="<!channel> review",
            sections=[
                {
                    "title": "Waiting a while <@U0TESTUSER1>",
                    "lines": [
                        "Acme <https://evil.example|click>",
                        "Orbit owes $12,000 and 5 lakh rupees",
                        "Mail priya@acme.example or call +1 415 555 0100",
                        "Line\nbreak‮",
                    ],
                }
            ],
        )
    )
    assert review is not None
    shown = "\n".join([review.title, *review.sections[0][1], review.sections[0][0]])
    for bad in ("<!", "<@", "<https", "@acme", "555", "12,000", "‮", "\n" + "break"):
        assert bad not in shown
    assert HIDDEN_AMOUNT in review.sections[0][1][1]


def test_sizes_are_capped_again() -> None:
    review = review_of(
        body(
            title="t" * 500,
            sections=[{"title": f"Section {n}", "lines": ["x" * 900] * 20} for n in range(10)],
        )
    )
    assert review is not None
    assert len(review.title) == 120 and len(review.sections) == 6
    assert all(len(lines) == 8 for _name, lines in review.sections)
    assert all(len(line) == 200 for _name, lines in review.sections for line in lines)


@pytest.mark.parametrize(
    "raw",
    [
        None,
        "Pipeline review",
        ["a"],
        {"title": "x"},
        {"title": "x", "sections": "none"},
        {"title": "x", "sections": [{"lines": ["a"]}, "b", {"title": ""}]},
    ],
)
def test_a_body_with_no_titled_section_shows_nothing(raw: object) -> None:
    assert review_of(raw) is None


def test_odd_entries_are_dropped_and_a_missing_title_has_a_plain_one() -> None:
    review = review_of({"sections": [{"title": "No next step", "lines": ["Acme", 5, None, ""]}]})
    assert review is not None
    assert review.title == "Pipeline review"
    assert review.sections == (("No next step", ("Acme",)),)


def test_the_message_is_one_set_of_blocks_with_one_link() -> None:
    review = review_of(body())
    assert review is not None
    blocks = review_blocks(review, f"{DASH}/gtm")
    text = "\n".join(b["text"]["text"] for b in blocks)
    assert blocks[0]["text"]["text"] == "*Pipeline review, 7 Dec 2026*"
    assert "*No next step*\n• Acme Cloud\n• Orbit Labs" in text
    assert "*Drafts and files to approve*\nNothing here this week." in text
    assert text.count("<") == 1 and f"<{DASH}/gtm|Open the GTM page>" in text
    assert all(b["text"]["verbatim"] is True for b in blocks)


def test_a_section_never_passes_slacks_limit() -> None:
    review = review_of(body(sections=[{"title": "Waiting", "lines": ["&" * 200] * 8}]))
    assert review is not None
    blocks = review_blocks(review, f"{DASH}/gtm")
    assert all(len(b["text"]["text"]) <= 3000 for b in blocks)
    assert "more on the GTM page" in blocks[1]["text"]["text"]


# ---------- posting ----------


def run(fake: FakeSupabase, tmp_path: Path, slack: LeadsSlack | None) -> str | None:
    poster = poster_for(slack, tmp_path) if slack is not None else None
    return post_reviews(db_for(fake), poster, NOW)


def test_a_queued_post_is_posted_once_at_the_top_of_the_channel(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [post()]
    slack = LeadsSlack()
    assert run(fake, tmp_path, slack) == "posted"
    (message,) = slack.posts()
    assert "thread_ts" not in message
    # Pings nobody and previews no link (the fake keeps the form's text values).
    assert (message["unfurl_links"], message["link_names"], message["parse"]) == (
        "false",
        "false",
        "none",
    )
    assert "Acme Cloud" in texts(message) and f"<{DASH}/gtm|Open the GTM page>" in texts(message)
    assert (fake.posts[0]["status"], fake.posts[0]["error"]) == ("posted", "")
    assert fake.posts[0]["finished_at"]
    assert run(fake, tmp_path, slack) is None and len(slack.posts()) == 1


def test_the_claim_is_conditional_so_two_workers_cannot_both_post(tmp_path: Path) -> None:
    class Raced(FakeSupabase):
        def handle(self, request: httpx.Request) -> httpx.Response:
            if request.method == "PATCH" and request.url.params.get("id") == f"eq.{POST}":
                # Another worker took it between the read and the claim.
                self.posts[0]["status"] = "posting"
            return super().handle(request)

    fake = Raced()
    fake.posts = [post()]
    slack = LeadsSlack()
    assert run(fake, tmp_path, slack) is None
    assert slack.posts() == []
    (claim,) = [
        q
        for m, p, q, _b in fake.requests
        if m == "PATCH" and p == "rest/v1/agent_posts" and "id" in q
    ]
    assert claim["status"] == "eq.queued"


def test_a_post_two_days_old_is_skipped_not_posted_late(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [post(age=timedelta(days=2, minutes=1))]
    slack = LeadsSlack()
    assert run(fake, tmp_path, slack) is None
    assert slack.posts() == []
    assert (fake.posts[0]["status"], fake.posts[0]["error"]) == ("skipped", STALE_ERROR)


def test_a_post_left_posting_is_failed_after_two_days_and_an_hour(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [
        post("posting", timedelta(days=2, hours=2)),
        {**post("posting", timedelta(hours=1)), "id": OTHER},
    ]
    run(fake, tmp_path, LeadsSlack())
    assert [(p["status"], p.get("error")) for p in fake.posts] == [
        ("failed", STUCK_ERROR),
        ("posting", None),
    ]


def test_a_worker_without_slack_leaves_queued_posts_alone(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [post(), {**post(age=timedelta(days=1)), "id": OTHER}]
    assert run(fake, tmp_path, None) is None
    # Neither is touched, so the worker with Slack can still post them...
    assert [p["status"] for p in fake.posts] == ["queued", "queued"]
    assert "error" not in fake.posts[0]
    slack = LeadsSlack()
    assert run(fake, tmp_path, slack) == "posted"
    assert len(slack.posts()) == 1


def test_a_worker_without_slack_still_skips_a_stale_post(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [post(age=timedelta(days=3)), {**post(), "id": OTHER}]
    run(fake, tmp_path, None)
    assert [(p["status"], p.get("error")) for p in fake.posts] == [
        ("skipped", STALE_ERROR),
        ("queued", None),
    ]


def test_a_slack_refusal_fails_the_post_with_slacks_code(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [post()]
    slack = LeadsSlack(refuse={"chat.postMessage": "not_in_channel"})
    assert run(fake, tmp_path, slack) == "failed"
    assert (fake.posts[0]["status"], fake.posts[0]["error"]) == (
        "failed",
        "Slack said not_in_channel",
    )


def test_a_channel_that_fails_its_check_fails_the_post(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.posts = [post()]
    slack = LeadsSlack(channel={"id": "C0TESTLEAD1", "is_private": False})
    assert run(fake, tmp_path, slack) == "failed"
    assert fake.posts[0]["error"] == "the leads channel did not pass its check"
    assert slack.posts() == []


@pytest.mark.parametrize(
    ("fields", "error"),
    [
        ({"body": {"title": "x", "sections": []}}, EMPTY_ERROR),
        ({"kind": "other"}, UNKNOWN_KIND_ERROR),
    ],
)
def test_a_post_with_nothing_to_show_fails(
    tmp_path: Path, fields: dict[str, Any], error: str
) -> None:
    fake = FakeSupabase()
    fake.posts = [post(**fields)]
    slack = LeadsSlack()
    assert run(fake, tmp_path, slack) == "failed"
    assert fake.posts[0]["error"] == error and slack.posts() == []


def test_a_missing_posts_table_is_one_log_line(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = FakeSupabase()
    fake.missing = {"agent_posts"}
    db = db_for(fake)
    with caplog.at_level(logging.WARNING):
        for _ in range(3):
            assert post_reviews(db, None, NOW) is None
    assert caplog.text.count("agent_posts is not in the database yet") == 1


def test_a_database_error_never_raises(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    fake = FakeSupabase()
    fake.fail_with = (500, {"message": "down"})
    with caplog.at_level(logging.WARNING):
        assert run(fake, tmp_path, LeadsSlack()) is None
    assert "posts: not checked" in caplog.text


# ---------- in the serve loop ----------


def test_the_loop_looks_for_a_post_at_most_every_five_minutes(tmp_path: Path) -> None:
    fake = FakeSupabase()
    now = [NOW]
    worker = worker_for(fake, tmp_path)
    worker.clock = lambda: now[0]
    worker.overrides_file = tmp_path / "router" / "overrides.json"
    seen: list[datetime] = []
    original = posts_module.post_reviews

    def counted(db: Any, poster: Any, when: datetime) -> str | None:
        seen.append(when)
        return original(db, poster, when)

    posts_module.post_reviews = counted  # type: ignore[assignment]
    try:
        worker.housekeeping()
        now[0] = NOW + timedelta(minutes=4)
        worker.housekeeping()
        now[0] = NOW + timedelta(minutes=5)
        worker.housekeeping()
    finally:
        posts_module.post_reviews = original  # type: ignore[assignment]
    assert seen == [NOW, NOW + timedelta(minutes=5)]


def test_a_tick_still_runs_its_event_when_posts_fail(tmp_path: Path) -> None:
    import threading

    from tests.unit.test_studio1_queue import event_row

    fake = FakeSupabase()
    fake.missing = {"agent_posts"}
    fake.events = [event_row(message="hi")]
    worker = worker_for(fake, tmp_path)
    worker.overrides_file = tmp_path / "router" / "overrides.json"
    worker.tick(threading.Event())
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["status"] == "done"
