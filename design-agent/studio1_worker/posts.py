"""The Monday pipeline review: a post the website prepares and the worker posts in `#leads`.

The website's weekly job adds one `agent_posts` row, kind `pipeline_review`, whose body is
`{"title": "...", "sections": [{"title": "...", "lines": ["..."]}]}`. Between events the worker
(`serve.Worker.tick`, at most every few minutes):

- marks a post still queued two days after it was made as skipped: it is never posted late;
- leaves queued posts alone when Slack is not set up on this worker, so a second worker or a
  `serve --once` run without Slack settings never cancels the review; the two-day rule above,
  which every worker applies, is what skips a post nobody posted;
- otherwise takes the oldest queued post (queued to posting, only if it is still queued, so two
  workers cannot both take it), posts it as one message at the top of the private leads channel
  with a link to the dashboard's GTM page, and marks it posted, or failed with a short reason.

The row is not trusted. Every string is cleaned again (one plain line, no email addresses or
phone numbers, amounts hidden, escaped for Slack so nothing becomes a link or a mention) and the
sizes are capped again. A table that is not there yet is one log line, and the loop goes on.
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from design_agent.surfaces.slack.client import SlackError
from studio1_worker.enrich import public_text
from studio1_worker.events import plain_text
from studio1_worker.queue import QueueError, Supabase, missing_schema
from studio1_worker.slack import (
    GTM_PATH,
    SECTION_BUDGET,
    LeadPoster,
    SlackOff,
    escape,
    hide_amounts,
    section,
)

_LOGGER = logging.getLogger(__name__)

KIND = "pipeline_review"
#: A post still queued this long after it was made is skipped, not posted late.
STALE_AFTER = timedelta(days=2)
#: A post left in `posting` this long after it was made (a worker stopped mid-post) is failed.
STUCK_AFTER = STALE_AFTER + timedelta(hours=1)
#: How often the worker looks for a post (`serve.Worker`).
POLL_SECONDS = 300.0
MAX_SECTIONS = 6
MAX_LINES = 8
MAX_LINE_CHARS = 200
MAX_TITLE_CHARS = 120
MAX_SECTION_TITLE_CHARS = 80

STALE_ERROR = "not posted within two days, so it was skipped"
STUCK_ERROR = "the worker stopped while posting it"
EMPTY_ERROR = "the post had nothing to show"
UNKNOWN_KIND_ERROR = "the worker does not know this kind of post"


def post_text(value: object, limit: int) -> str:
    """A string from the row as a Slack line: one plain line of at most `limit` characters,
    email addresses and phone numbers taken out, amounts hidden, escaped."""
    return escape(hide_amounts(public_text(value, limit)))


@dataclass(frozen=True)
class Review:
    title: str
    sections: tuple[tuple[str, tuple[str, ...]], ...]


def review_of(body: object) -> Review | None:
    """The review, cleaned and capped, or None when the body has no section with a title."""
    if not isinstance(body, dict):
        return None
    raw = body.get("sections")
    sections: list[tuple[str, tuple[str, ...]]] = []
    for item in raw if isinstance(raw, list) else []:
        if len(sections) == MAX_SECTIONS:
            break
        if not isinstance(item, dict):
            continue
        name = post_text(item.get("title"), MAX_SECTION_TITLE_CHARS)
        if not name:
            continue
        lines_raw = item.get("lines")
        lines: list[str] = []
        for line in lines_raw if isinstance(lines_raw, list) else []:
            if len(lines) == MAX_LINES:
                break
            if text := post_text(line, MAX_LINE_CHARS):
                lines.append(text)
        sections.append((name, tuple(lines)))
    if not sections:
        return None
    title = post_text(body.get("title"), MAX_TITLE_CHARS) or "Pipeline review"
    return Review(title, tuple(sections))


def _section_text(name: str, lines: Sequence[str]) -> str:
    if not lines:
        return f"*{name}*\nNothing here this week."
    kept = [f"*{name}*"]
    for number, line in enumerate(lines):
        candidate = f"• {line}"
        if sum(map(len, kept)) + len(kept) + len(candidate) > SECTION_BUDGET:
            kept.append(f"and {len(lines) - number} more on the GTM page")
            break
        kept.append(candidate)
    return "\n".join(kept)


def review_blocks(review: Review, link: str) -> list[dict[str, Any]]:
    """One message: the title, one block per section and the one link, built here."""
    blocks = [section(f"*{review.title}*")]
    blocks += [section(_section_text(name, lines)) for name, lines in review.sections]
    blocks.append(section(f"<{link}|Open the GTM page>"))
    return blocks


def _why(error: Exception) -> str:
    """A short reason that is safe to show: Slack's error code or the error's type."""
    if isinstance(error, SlackError):
        return f"Slack said {plain_text(error.code, 60) or 'no reason'}"
    if isinstance(error, TimeoutError):
        return "Slack did not answer in time"
    if isinstance(error, SlackOff):
        return "the leads channel did not pass its check"
    return f"could not post ({type(error).__name__})"


def post_reviews(db: Supabase, poster: LeadPoster | None, now: datetime) -> str | None:
    """One pass (module doc). Returns what happened to a post, for the log and the tests:
    "posted", "failed", or None when there was nothing to post. Never raises."""
    try:
        return _post_reviews(db, poster, now)
    except Exception as error:  # noqa: BLE001 - a post is an extra; events go on
        if missing_schema(error):
            db.note_missing("agent_posts", "the Monday pipeline review is not posted")
        else:
            reason = str(error) if isinstance(error, QueueError) else type(error).__name__
            _LOGGER.warning("posts: not checked (%s)", reason)
        return None


def _post_reviews(db: Supabase, poster: LeadPoster | None, now: datetime) -> str | None:
    db.skip_stale_posts(now - STALE_AFTER, STALE_ERROR)
    db.fail_stuck_posts(now - STUCK_AFTER, STUCK_ERROR)
    if poster is None:
        return None
    row = db.next_post()
    if row is None:
        return None
    post_id = str(row["id"])
    if not db.claim_post(post_id):
        _LOGGER.info("post %s: taken by another worker", post_id)
        return None
    review = review_of(row.get("body")) if row.get("kind") == KIND else None
    if review is None:
        error = EMPTY_ERROR if row.get("kind") == KIND else UNKNOWN_KIND_ERROR
        db.finish_post(post_id, "failed", error)
        _LOGGER.warning("post %s: failed (%s)", post_id, error)
        return "failed"
    link = f"{poster.settings.dashboard}{GTM_PATH}"
    try:
        poster.post_message(review_blocks(review, link), "Pipeline review")
    except Exception as error:  # noqa: BLE001 - recorded on the row, never raised
        reason = _why(error)
        db.finish_post(post_id, "failed", reason)
        _LOGGER.warning("post %s: failed (%s)", post_id, reason)
        return "failed"
    db.finish_post(post_id, "posted", "")
    _LOGGER.info("post %s: posted", post_id)
    return "posted"
