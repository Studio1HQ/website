"""Draft files: a message the agent wrote for someone outside Studio1, for a founder to approve.

The agent writes each one in the run's output folder as `draft-<slug>.md` (the prompt's
`events.DRAFT_RULE`):

    kind: follow_up
    channel: email
    subject: Following up on the proposal
    ---
    Hi Priya,
    ...

The worker turns each new or changed file into one `agent_drafts` row (`serve.upload_new_files`)
instead of storing it as a file. The file is model-written text from outside material, so it is
read as data: header values are checked against fixed lists, everything is cleaned with the same
plain-text helpers as the rest of the worker, and a wrong or missing header never loses the draft.
"""

from __future__ import annotations

import re
from typing import Literal, cast

from studio1_worker.events import plain_lines, plain_text
from studio1_worker.queue import DraftRow

#: At most this many drafts are saved from one run; more are stored as ordinary files.
MAX_DRAFTS_PER_RUN = 5
#: A draft file larger than this is not read as a draft (it is stored as an ordinary file). It is
#: well above 6,000 characters even in a script that takes several bytes a character, so the cut
#: to 6,000 characters is the real limit on a message.
MAX_DRAFT_BYTES = 32 * 1024
#: The table's limits.
MAX_SUBJECT_CHARS = 200
MAX_BODY_CHARS = 6_000
MAX_NAME_CHARS = 128
#: Header lines before the `---` line; a longer head is not a header.
MAX_HEADER_LINES = 8

_NAME = re.compile(r"draft-[A-Za-z0-9][A-Za-z0-9_.-]{0,110}\.md")
_HEADER = re.compile(r"([A-Za-z_]{1,20})\s*:\s?(.*)")
_KINDS = ("first_message", "follow_up", "reply")
_CHANNELS = ("email", "linkedin", "x")
_KEYS = frozenset({"kind", "channel", "subject"})

DraftKind = Literal["first_message", "follow_up", "reply", "other"]
DraftChannel = Literal["email", "linkedin", "x", "other"]


def is_draft_name(name: str) -> bool:
    """`draft-<slug>.md`: a file the worker reads as a draft, never stores as a file."""
    return len(name) <= MAX_NAME_CHARS and bool(_NAME.fullmatch(name))


def _header(lines: list[str]) -> dict[str, str] | None:
    """The header's keys and values, or None when the lines are not a header: every non-empty
    line must be `key: value` with a known key. A text that only happens to have a `---` line
    (a divider in a message) keeps all its lines as the message."""
    if len(lines) > MAX_HEADER_LINES:
        return None
    found: dict[str, str] = {}
    for line in lines:
        if not line.strip():
            continue
        match = _HEADER.fullmatch(line.strip())
        if match is None or match.group(1).lower() not in _KEYS:
            return None
        found.setdefault(match.group(1).lower(), match.group(2))
    return found


def parse_draft(data: bytes) -> DraftRow | None:
    """One draft from a file's bytes, or None when it is over 32 KB or has no message.

    Header lines run until the first line that is exactly `---`. `kind` is first_message,
    follow_up or reply, anything else `other`; `channel` is email, linkedin or x, anything else
    email; `subject` is one line of at most 200 characters, and empty for LinkedIn and X. The
    message is everything after, plain text with its line breaks, at most 6,000 characters.
    No `---` line, or a head that is not a header, makes the whole file the message.
    """
    if len(data) > MAX_DRAFT_BYTES:
        return None
    text = data.decode("utf-8", errors="replace").replace("\r\n", "\n").replace("\r", "\n")
    text = text.removeprefix("﻿")
    lines = text.split("\n")
    head: dict[str, str] = {}
    body = text
    if "---" in lines:
        cut = lines.index("---")
        found = _header(lines[:cut])
        if found is not None:
            head, body = found, "\n".join(lines[cut + 1 :])
    kind_value = plain_text(head.get("kind"), 40).lower()
    channel_value = plain_text(head.get("channel"), 40).lower()
    kind = cast(DraftKind, kind_value if kind_value in _KINDS else "other")
    channel = cast(DraftChannel, channel_value if channel_value in _CHANNELS else "email")
    subject = (
        plain_text(head.get("subject"), MAX_SUBJECT_CHARS, strip_html=False)
        if channel == "email"
        else ""
    )
    message = plain_lines(body, MAX_BODY_CHARS)
    if not message:
        return None
    return DraftRow(kind=kind, channel=channel, subject=subject, body=message)
