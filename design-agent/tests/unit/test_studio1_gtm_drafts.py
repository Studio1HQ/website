"""Draft files: the agent's messages for someone outside become drafts for a founder, never
files, once per new or changed file, and never twice for a retried event."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import httpx
import pytest

from studio1_worker.drafts import (
    MAX_BODY_CHARS,
    MAX_DRAFT_BYTES,
    MAX_DRAFTS_PER_RUN,
    is_draft_name,
    parse_draft,
)
from studio1_worker.queue import DraftRow, QueuedEvent
from studio1_worker.serve import upload_new_files
from tests.unit.test_studio1_queue import (
    EVENT,
    ORG,
    FakeRunner,
    FakeSupabase,
    db_for,
    event_row,
    worker_for,
)

THREAD = "lead-acme-cloud-11111111"
OTHER_EVENT = "bbbbbbbb-cccc-dddd-eeee-ffffffffffff"
GOOD = b"""kind: follow_up
channel: email
subject: Following up on the proposal
---
Hi Priya,

Checking in on the proposal.

Arindam
"""


def draft(text: str | bytes) -> DraftRow | None:
    return parse_draft(text.encode() if isinstance(text, str) else text)


# ---------- the file ----------


def test_a_draft_file_is_read_as_the_contract_shows() -> None:
    assert draft(GOOD) == DraftRow(
        kind="follow_up",
        channel="email",
        subject="Following up on the proposal",
        body="Hi Priya,\n\nChecking in on the proposal.\n\nArindam",
    )


@pytest.mark.parametrize(
    ("head", "kind", "channel", "subject"),
    [
        ("kind: first_message\nchannel: linkedin\nsubject: Hello", "first_message", "linkedin", ""),
        ("kind: reply\nchannel: x\nsubject: ", "reply", "x", ""),
        ("KIND: Reply\nChannel: EMAIL\nSubject: Re: pilot", "reply", "email", "Re: pilot"),
        ("kind: invoice\nchannel: fax\nsubject: Hi", "other", "email", "Hi"),
        ("kind:\nchannel:\nsubject:", "other", "email", ""),
        ("channel: email", "other", "email", ""),
        ("", "other", "email", ""),
        (
            "kind: follow_up\n\nsubject: Gap lines are fine",
            "follow_up",
            "email",
            "Gap lines are fine",
        ),
        ("kind: reply\nkind: first_message", "reply", "email", ""),
    ],
)
def test_a_wrong_or_missing_header_never_loses_the_draft(
    head: str, kind: str, channel: str, subject: str
) -> None:
    found = draft(f"{head}\n---\nHi Priya,\nthe message.")
    assert found is not None
    assert (found.kind, found.channel, found.subject) == (kind, channel, subject)
    assert found.body == "Hi Priya,\nthe message."


def test_without_a_dashes_line_the_whole_file_is_the_message() -> None:
    found = draft("kind: follow_up\nHi Priya,\nthe message.")
    assert found == DraftRow("other", "email", "", "kind: follow_up\nHi Priya,\nthe message.")


def test_a_divider_in_a_message_does_not_eat_its_first_lines() -> None:
    text = "Hi Priya,\n\nHere is the plan.\n---\nP.S. See you Tuesday."
    found = draft(text)
    assert found is not None and found.body == text and found.kind == "other"


def test_a_head_with_a_key_the_worker_does_not_know_is_kept_as_message() -> None:
    text = "to: priya\nkind: reply\n---\nHi Priya"
    found = draft(text)
    assert found is not None and found.body == text and found.kind == "other"


def test_a_long_head_is_not_a_header() -> None:
    head = "\n".join(["subject: x"] * 9)
    found = draft(f"{head}\n---\nHi")
    assert found is not None and found.body.startswith("subject: x")


def test_the_subject_is_one_clean_line_of_at_most_200() -> None:
    found = draft(f"subject: Re: ‮pilot\u0007 {'x' * 300}\n---\nHi")
    assert found is not None
    assert "‮" not in found.subject and "\u0007" not in found.subject
    assert len(found.subject) == 200 and found.subject.startswith("Re: pilot x")


def test_the_message_keeps_its_line_breaks_and_loses_hidden_characters() -> None:
    found = draft("kind: reply\r\n---\r\nHi Priya,\r\n\r\n\r\n\r\nThanks​,‮\r\nA  \r\n")
    assert found is not None and found.body == "Hi Priya,\n\nThanks,\nA"


def test_a_byte_order_mark_and_bad_bytes_are_harmless() -> None:
    found = draft(b"\xef\xbb\xbfkind: reply\n---\nHi \xff Priya")
    assert found is not None and found.kind == "reply" and found.body == "Hi � Priya"


def test_the_message_is_cut_to_6000_characters() -> None:
    found = draft("kind: reply\n---\n" + "a" * 7000)
    assert found is not None and len(found.body) == MAX_BODY_CHARS


@pytest.mark.parametrize("size", [MAX_DRAFT_BYTES + 1, 50_000])
def test_a_file_over_32_kb_is_not_read_as_a_draft(size: int) -> None:
    head = b"kind: reply\n---\n"
    assert parse_draft(head + b"a" * (size - len(head))) is None


def test_a_message_in_a_wide_script_reaches_6000_characters_before_the_byte_limit() -> None:
    # Three bytes a character: 21 KB for 7,000 characters, far past the old 8 KB.
    found = draft("kind: reply\n---\n" + "\u0928" * 7000)
    assert found is not None and found.body == "\u0928" * MAX_BODY_CHARS


def test_a_file_of_exactly_32_kb_is_one() -> None:
    head = b"kind: reply\n---\n"
    found = parse_draft(head + b"a" * (MAX_DRAFT_BYTES - len(head)))
    assert found is not None and len(found.body) == MAX_BODY_CHARS


@pytest.mark.parametrize("text", ["", "kind: reply\n---\n", "kind: reply\n---\n \n​\n"])
def test_a_draft_with_no_message_is_none(text: str) -> None:
    assert draft(text) is None


@pytest.mark.parametrize(
    ("name", "ok"),
    [
        ("draft-follow-up.md", True),
        ("draft-first-message-linkedin.md", True),
        ("draft-reply.md", True),
        ("draft-.md", False),
        ("draft.md", False),
        ("drafts-reply.md", False),
        ("draft-reply.txt", False),
        ("draft-reply.md.pdf", False),
        ("Draft-reply.md", False),
        ("../draft-reply.md", False),
        ("draft-" + "a" * 130 + ".md", False),
    ],
)
def test_which_names_are_drafts(name: str, ok: bool) -> None:
    assert is_draft_name(name) is ok


# ---------- from the run's folder ----------


def queued(event_id: str = EVENT) -> QueuedEvent:
    return QueuedEvent.from_row({**event_row("follow_up_due"), "id": event_id})


def write(tmp_path: Path, files: dict[str, bytes]) -> None:
    folder = tmp_path / "out" / THREAD
    folder.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (folder / name).write_bytes(data)


def upload(fake: FakeSupabase, tmp_path: Path, event_id: str = EVENT) -> int:
    return upload_new_files(
        db_for(fake),
        queued(event_id),
        THREAD,
        out_root=tmp_path / "out",
        state_root=tmp_path / "state",
    )


def test_a_draft_becomes_a_row_and_never_a_file(tmp_path: Path) -> None:
    fake = FakeSupabase()
    write(tmp_path, {"draft-follow-up.md": GOOD, "deck.pdf": b"%PDF"})
    assert upload(fake, tmp_path) == 2
    assert fake.drafts == [
        {
            "org_id": ORG,
            "event_id": EVENT,
            "name": "draft-follow-up.md",
            "kind": "follow_up",
            "channel": "email",
            "subject": "Following up on the proposal",
            "body": "Hi Priya,\n\nChecking in on the proposal.\n\nArindam",
        }
    ]
    assert [u.rsplit("/", 1)[1] for u in fake.uploads] == ["deck.pdf"]
    assert [b["name"] for b in fake.calls("POST", "rest/v1/agent_files")] == ["deck.pdf"]
    manifest = json.loads((tmp_path / "state" / "manifests" / f"{THREAD}.json").read_text())
    assert set(manifest) == {"draft-follow-up.md", "deck.pdf"}


def test_an_unchanged_draft_from_an_earlier_event_adds_no_row(tmp_path: Path) -> None:
    fake = FakeSupabase()
    write(tmp_path, {"draft-follow-up.md": GOOD})
    upload(fake, tmp_path)
    assert upload(fake, tmp_path, OTHER_EVENT) == 0
    assert len(fake.drafts) == 1 and len(fake.calls("POST", "rest/v1/agent_drafts")) == 1
    # Changed by a later run: one more row, for that event.
    write(tmp_path, {"draft-follow-up.md": GOOD.replace(b"Checking", b"Just checking")})
    assert upload(fake, tmp_path, OTHER_EVENT) == 1
    assert [d["event_id"] for d in fake.drafts] == [EVENT, OTHER_EVENT]


def test_a_retried_event_adds_no_second_row(tmp_path: Path) -> None:
    fake = FakeSupabase()
    write(tmp_path, {"draft-reply.md": GOOD})
    upload(fake, tmp_path)
    # The manifest was lost (or never written): the same event saves the same file again.
    (tmp_path / "state" / "manifests" / f"{THREAD}.json").unlink()
    upload(fake, tmp_path)
    assert len(fake.calls("POST", "rest/v1/agent_drafts")) == 2
    assert len(fake.drafts) == 1


def stored_files(fake: FakeSupabase) -> list[str]:
    return sorted(u.rsplit("/", 1)[1] for u in fake.uploads)


def test_past_five_drafts_a_run_the_rest_are_stored_as_files(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = FakeSupabase()
    write(tmp_path, {f"draft-{n}.md": GOOD + str(n).encode() for n in range(7)})
    with caplog.at_level(logging.WARNING):
        assert upload(fake, tmp_path) == 7
    assert len(fake.drafts) == MAX_DRAFTS_PER_RUN == 5
    assert stored_files(fake) == ["draft-5.md", "draft-6.md"]
    assert caplog.text.count("stored as a file: more than 5 drafts") == 2
    # Nothing comes back with the next event.
    assert upload(fake, tmp_path, OTHER_EVENT) == 0 and len(fake.drafts) == 5


def test_a_draft_too_big_to_read_is_stored_as_a_file(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = FakeSupabase()
    write(tmp_path, {"draft-huge.md": b"kind: reply\n---\n" + b"a" * 40_000})
    with caplog.at_level(logging.WARNING):
        assert upload(fake, tmp_path) == 1
    assert fake.drafts == [] and stored_files(fake) == ["draft-huge.md"]
    assert "over 32 KB or no message" in caplog.text and "aaaa" not in caplog.text
    assert upload(fake, tmp_path, OTHER_EVENT) == 0
    assert fake.calls("POST", "rest/v1/agent_drafts") == []


def test_a_draft_with_no_message_is_stored_as_a_file(tmp_path: Path) -> None:
    fake = FakeSupabase()
    write(tmp_path, {"draft-empty.md": b"kind: reply\n---\n\n"})
    assert upload(fake, tmp_path) == 1
    assert fake.drafts == [] and stored_files(fake) == ["draft-empty.md"]


def test_a_long_draft_in_a_wide_script_is_saved_cut_to_6000(tmp_path: Path) -> None:
    fake = FakeSupabase()
    write(tmp_path, {"draft-reply.md": ("kind: reply\n---\n" + "\u0928" * 7000).encode()})
    assert upload(fake, tmp_path) == 1
    assert fake.uploads == [] and len(fake.drafts[0]["body"]) == MAX_BODY_CHARS


def test_a_retried_event_that_rewrote_a_draft_keeps_the_new_text_for_the_next_event(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = FakeSupabase()
    manifest = tmp_path / "state" / "manifests" / f"{THREAD}.json"
    write(tmp_path, {"draft-reply.md": GOOD})
    upload(fake, tmp_path)
    # Attempt 1 died after storing v1; attempt 2 of the same event wrote v2.
    write(tmp_path, {"draft-reply.md": GOOD.replace(b"Checking in", b"Following up")})
    with caplog.at_level(logging.WARNING):
        assert upload(fake, tmp_path) == 0
    assert [d["body"] for d in fake.drafts] == [
        "Hi Priya,\n\nChecking in on the proposal.\n\nArindam"
    ]
    assert caplog.text.count("changed after this event saved it") == 1
    assert "Following up" not in caplog.text
    # The new text's hash is not recorded, so the next event saves it as a new draft.
    assert json.loads(manifest.read_text())["draft-reply.md"]["size"] == len(GOOD)
    assert upload(fake, tmp_path, OTHER_EVENT) == 1
    assert [d["event_id"] for d in fake.drafts] == [EVENT, OTHER_EVENT]
    assert fake.drafts[1]["body"].startswith("Hi Priya,\n\nFollowing up")


def test_a_retried_event_with_the_same_draft_records_it_once(tmp_path: Path) -> None:
    fake = FakeSupabase()
    manifest = tmp_path / "state" / "manifests" / f"{THREAD}.json"
    write(tmp_path, {"draft-reply.md": GOOD})
    upload(fake, tmp_path)
    manifest.unlink()
    assert upload(fake, tmp_path) == 1
    assert len(fake.drafts) == 1 and "draft-reply.md" in json.loads(manifest.read_text())
    assert upload(fake, tmp_path, OTHER_EVENT) == 0 and len(fake.drafts) == 1


def test_before_the_migration_a_draft_is_stored_as_a_file_and_logged_once(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    fake = FakeSupabase()
    fake.missing = {"agent_drafts"}
    write(tmp_path, {"draft-follow-up.md": GOOD, "draft-reply.md": GOOD + b"!"})
    with caplog.at_level(logging.WARNING):
        assert upload(fake, tmp_path) == 2
    assert sorted(u.rsplit("/", 1)[1] for u in fake.uploads) == [
        "draft-follow-up.md",
        "draft-reply.md",
    ]
    assert caplog.text.count("agent_drafts is not in the database yet") == 1
    assert "Hi Priya" not in caplog.text


def test_a_draft_the_database_refused_is_tried_again_after_the_next_event(
    tmp_path: Path,
) -> None:
    class Flaky(FakeSupabase):
        down = True

        def handle(self, request: httpx.Request) -> httpx.Response:
            if request.url.path == "/rest/v1/agent_drafts" and self.down:
                return httpx.Response(503, json={"message": "unavailable"})
            return super().handle(request)

    fake = Flaky()
    write(tmp_path, {"draft-reply.md": GOOD})
    assert upload(fake, tmp_path) == 0 and fake.uploads == []
    fake.down = False
    assert upload(fake, tmp_path, OTHER_EVENT) == 1
    assert [d["event_id"] for d in fake.drafts] == [OTHER_EVENT]


def test_a_follow_up_run_leaves_its_draft_for_a_founder(tmp_path: Path) -> None:
    fake = FakeSupabase()
    fake.events = [event_row("follow_up_due", due_on="2026-12-07")]
    runner = FakeRunner(tmp_path / "out", {"draft-follow-up.md": GOOD})
    worker_for(fake, tmp_path, runner=runner).run_next_event()
    assert fake.calls("PATCH", "rest/v1/agent_events")[-1]["status"] == "done"
    assert [(d["event_id"], d["kind"]) for d in fake.drafts] == [(EVENT, "follow_up")]
    assert [u.rsplit("/", 1)[1] for u in fake.uploads] == ["run-notes.md"]
