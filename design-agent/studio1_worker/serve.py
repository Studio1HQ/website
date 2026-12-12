"""The long-running worker: claims events and unsorted mail from the dashboard's database."""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import mimetypes
import os
import re
import stat
import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

from studio1_router import tools as router_tools
from studio1_router.router import Router
from studio1_worker import posts
from studio1_worker.agent_cli import Spend
from studio1_worker.directory import FREE_MAIL, host_of
from studio1_worker.drafts import MAX_DRAFTS_PER_RUN, is_draft_name, parse_draft
from studio1_worker.enrich import (
    Enricher,
    RefreshError,
    Target,
    enrich_lead,
    kept_stars,
    refresh_lead,
    save_fit,
    stars_now,
)
from studio1_worker.events import (
    NOTES_FILENAME,
    PROSPECT_KINDS,
    WRONG_COMPANY_ERROR,
    EventKind,
    fit_profile_from,
    house_rules_from,
    prompt_for,
)
from studio1_worker.handback import DeckEdits, HandBack
from studio1_worker.logo import LOGO_FILENAME
from studio1_worker.mail_review import Guess, Search, could_be_lead, guess_company
from studio1_worker.overrides import OverridesFile, overrides_path
from studio1_worker.queue import (
    DbDirectory,
    OrgStage,
    QueuedEvent,
    QueuedMail,
    QueueError,
    SignalRow,
    Supabase,
    UsageRow,
    fits_company,
    missing_schema,
)
from studio1_worker.run_notes import RUN_NOTES_NAME, RunRecord, write_run_notes
from studio1_worker.runners import REPO_ROOT, Runner, RunnerError
from studio1_worker.signals import (
    NOT_WATCHED_ERROR,
    SIGNAL_CAP_ERROR,
    SIGNALS_PER_DAY,
    SignalChecker,
    report_line,
    star_signal,
)
from studio1_worker.slack import LeadPoster, at_a_glance
from studio1_worker.sorter import (
    Mail,
    ModelClient,
    SorterSettings,
    SortResult,
    classify,
    excerpt_of,
    is_authenticated,
)
from studio1_worker.store import parse_report
from studio1_worker.turn import OUT_ROOT, run_turn
from studio1_worker.usage import (
    KOLKATA,
    SearchCalls,
    model_row,
    month_start,
    price_of,
    search_rows,
    spend_caps,
    usage_log_path,
)

_LOGGER = logging.getLogger(__name__)
STATE_ROOT = REPO_ROOT / "workspace" / "state" / "queue"
MAX_FILE_BYTES = 100 * 1024 * 1024
DEFAULT_DAILY_CAP = 6
# The exact refusals the website shows and counts on (the shared contract): change neither alone.
CAP_ERROR = "daily cap reached for this lead"
LEAD_SPEND_ERROR = "spend cap reached for this lead"
MONTH_SPEND_ERROR = "spend cap reached for this month"
SPEND_UNKNOWN_ERROR = "spend could not be checked, so the run did not start"
#: A follow-up that came due for a lead that has since replied, been won or been lost.
NOT_WAITING_ERROR = "the lead is no longer waiting on a reply to a proposal"
#: "Look the company up again" spends search credits and runs no model, so it has its own
#: limit per lead per UTC day instead of the runs and dollar limits.
LOOKUPS_PER_LEAD_PER_DAY = 3
LOOKUP_CAP_ERROR = f"this company was already looked up {LOOKUPS_PER_LEAD_PER_DAY} times today"
#: Events refused before a run ran nothing, so they do not count toward the daily cap.
CAP_REFUSALS = (
    CAP_ERROR,
    LEAD_SPEND_ERROR,
    MONTH_SPEND_ERROR,
    SPEND_UNKNOWN_ERROR,
    NOT_WAITING_ERROR,
    LOOKUP_CAP_ERROR,
    WRONG_COMPANY_ERROR,
)
#: Kinds outside the runs-per-day limit and the per-lead dollar limit. A lookup has its own
#: daily limit (above) and no dollar limit; a signal check has its own (2 a day) and stays
#: inside the monthly dollar limit.
UNCAPPED_KINDS = frozenset({EventKind.REFRESH_PROFILE, EventKind.SIGNAL_CHECK})
REFRESH_OFF = "looking the company up is switched off on the worker"
#: Signal checks refused before anything was looked up: they do not count toward the 2 a day.
SIGNAL_REFUSALS = (
    SIGNAL_CAP_ERROR,
    NOT_WATCHED_ERROR,
    WRONG_COMPANY_ERROR,
    MONTH_SPEND_ERROR,
    SPEND_UNKNOWN_ERROR,
    REFRESH_OFF,
)
SIGNALS_TABLE_MISSING = "the signals table is not in the database yet, so nothing was saved"

#: Uploads an editable deck and answers with its link, or None. Given the file and a title.
DeckLink = Callable[[Path, str], str | None]
# The one shape the database accepts for agent_files.open_url: a Slides deck, by its file id.
_DRIVE_FILE_ID = re.compile(r"[A-Za-z0-9_-]{10,100}")
_SLIDES_LINK = re.compile(r"https://docs\.google\.com/presentation/d/[A-Za-z0-9_-]{10,100}/edit")


def slides_link_for(file_id: object) -> str | None:
    """The link to a Slides deck, built from its Drive file id. None for anything else."""
    if not isinstance(file_id, str) or not _DRIVE_FILE_ID.fullmatch(file_id):
        return None
    return f"https://docs.google.com/presentation/d/{file_id}/edit"


def drive_deck_link() -> DeckLink | None:
    """The uploader for editable decks, or None when Drive is not set up or not signed in."""
    from studio1_worker import drive

    if not (drive.configured() and drive.signed_in()):
        return None

    def link(path: Path, title: str) -> str | None:
        # Built from the file's id: the address Google answers with is never stored. The deck's
        # folder is its thread (`out/<thread>/`), kept so a founder's edits can be handed back.
        uploaded = drive.upload_deck(path, title, thread=path.parent.name)
        return slides_link_for(uploaded.get("id"))

    return link


def _slides_link(deck_link: DeckLink, path: Path, title: str, thread: str) -> str | None:
    """The deck's Google Slides link, or None. A failure never stops the file being stored."""
    try:
        url = deck_link(path, title)
    except Exception as error:  # noqa: BLE001 - Drive is an extra; the deck is still stored
        _LOGGER.warning("deck on %s not sent to Drive (%s)", thread, type(error).__name__)
        return None
    if not isinstance(url, str) or not _SLIDES_LINK.fullmatch(url):
        if url:
            _LOGGER.warning("deck on %s: Drive answered with a link that is not Google's", thread)
        return None
    return url


# The only headers the website stores; a row with others is read as if it had none of them.
# Authentication-Results is not one: a sender can write their own copy, so the website no longer
# stores it and the worker ignores it even if a row carries one. Whether the sender is proven
# is the row's sender_verified, which the website computes from its own provider's verdict.
_HEADER_NAMES = frozenset(
    {
        "auto-submitted",
        "precedence",
        "list-unsubscribe",
        "list-id",
        "return-path",
        "x-autoreply",
        "x-auto-response-suppress",
        "reply-to",
    }
)
_FILE_NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.:-]{0,127}")
_ADDRESS = re.compile(r"[^\s<>,;:\"'\\()\[\]@]+@[^\s<>,;:\"'\\()\[\]@]+")


# ---------- files ----------


def file_kind(name: str) -> str:
    lower = name.lower()
    # The prospect kit's one-page PDF: one-pager.pdf, one-pager-acme.pdf.
    if lower.startswith("one-pager") and lower.endswith(".pdf"):
        return "one_pager"
    if lower.endswith(".pptx"):
        return "deck_pptx"
    if lower.endswith(".pdf") and "deck" in lower:
        return "deck_pdf"
    # The proposal document: proposal.md, proposal.pdf, proposal-acme.pdf; never a deck.
    if lower.startswith("proposal") and lower.endswith((".pdf", ".md")) and "deck" not in lower:
        return "proposal"
    if lower.endswith((".pdf", ".md")) and "brief" in lower:
        return "brief"
    if lower.endswith("outline.json"):
        return "outline"
    return "other"


def _read_regular(path: Path) -> bytes | None:
    """The file's bytes, or None for a link, a non-regular file or one over the cap. Opening
    without following links closes the gap between checking a name and reading it."""
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    except OSError:
        return None
    with os.fdopen(fd, "rb") as handle:
        info = os.fstat(handle.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_FILE_BYTES:
            return None
        return handle.read()


def unsent_files(
    thread: str, *, out_root: Path = OUT_ROOT, state_root: Path = STATE_ROOT
) -> list[str]:
    """Names in `out/<thread>/` that are new or changed since the thread's last upload (the
    manifest `upload_new_files` keeps): what this run delivered. The run notes are left out."""
    folder = out_root / thread
    if folder.is_symlink() or not folder.is_dir():
        return []
    try:
        manifest = json.loads((state_root / "manifests" / f"{thread}.json").read_text())
    except (OSError, ValueError):
        manifest = {}
    names = []
    for entry in sorted(folder.iterdir(), key=lambda p: p.name):
        name = entry.name
        if name == RUN_NOTES_NAME or not _FILE_NAME.fullmatch(name) or entry.is_symlink():
            continue
        data = _read_regular(entry)
        if data is None:
            continue
        digest = hashlib.sha256(data).hexdigest()
        if manifest.get(name) != {"size": len(data), "sha256": digest}:
            names.append(name)
    return names


@dataclass
class Delivered:
    """What an upload stored that a person opens: whether a Markdown file (a brief, run notes)
    went up, which the Research page shows, and each deck's Google Slides link."""

    research: bool = False
    decks: list[str] = field(default_factory=list)
    #: The brief's "At a glance" lines, when a brief went up.
    glance: list[str] = field(default_factory=list)


def upload_new_files(
    db: Supabase,
    event: QueuedEvent,
    thread: str,
    *,
    out_root: Path = OUT_ROOT,
    state_root: Path = STATE_ROOT,
    deck_link: DeckLink | None = None,
    delivered: Delivered | None = None,
) -> int:
    """Upload what is new or changed in `out/<thread>/` since this thread's last event, and
    turn each new or changed draft file (`draft-<slug>.md`) into a draft for a founder to
    approve instead of a file. Returns how many files and drafts were stored.

    With `deck_link`, a PowerPoint deck also goes to Google Drive, and the link to its editable
    copy is recorded beside the file.

    The manifest holds name, size and sha256 per file. An entry is written only after its file
    is stored and recorded, so a failed upload is tried again after the next event. A draft's
    entry is written once it is saved, or once it is found too big, empty or over the 5 a run,
    so an unchanged draft from an earlier event adds nothing. Where the drafts table is not in
    the database yet, a draft is stored as an ordinary file instead, so it is not lost.
    """
    folder = out_root / thread
    if folder.is_symlink() or not folder.is_dir():
        return 0
    root = folder.resolve()
    manifest_path = state_root / "manifests" / f"{thread}.json"
    try:
        manifest: dict[str, dict[str, Any]] = json.loads(manifest_path.read_text())
    except (OSError, ValueError):
        manifest = {}

    def remember(name: str, size: int, digest: str) -> None:
        manifest[name] = {"size": size, "sha256": digest}
        manifest_path.parent.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")

    uploaded = 0
    drafts = 0
    for entry in sorted(root.iterdir(), key=lambda p: p.name):
        name = entry.name
        if not _FILE_NAME.fullmatch(name) or entry.is_symlink() or not entry.is_file():
            continue
        if entry.resolve().parent != root:
            continue
        data = _read_regular(entry)
        if data is None:
            _LOGGER.warning(
                "skipped %s on %s: not a regular file or over the size cap", name, thread
            )
            continue
        digest = hashlib.sha256(data).hexdigest()
        if manifest.get(name) == {"size": len(data), "sha256": digest}:
            continue
        if is_draft_name(name):
            drafts += 1
            outcome = _save_draft(db, event, thread, name, data, over=drafts > MAX_DRAFTS_PER_RUN)
            if outcome == "saved":
                uploaded += 1
                remember(name, len(data), digest)
            if outcome != "as_file":
                continue
        path = f"{event.org_id}/{event.id}/{name}"
        content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
        open_url = None
        if deck_link is not None and name.lower().endswith(".pptx"):
            title = f"{event.org_name} {entry.stem}".strip()
            open_url = _slides_link(deck_link, entry, title, thread)
        try:
            db.upload_file(path, data, content_type)
            _record(db, event, name, path, content_type, len(data), open_url)
        except QueueError as error:
            _LOGGER.warning("file %s on %s not stored: %s", name, thread, error)
            continue
        remember(name, len(data), digest)
        uploaded += 1
        if delivered is not None:
            delivered.research |= name.lower().endswith(".md")
            if open_url:
                delivered.decks.append(open_url)
            if "brief" in name.lower() and name.lower().endswith(".md") and not delivered.glance:
                delivered.glance = at_a_glance(data.decode("utf-8", "replace"))
    return uploaded


def _record(
    db: Supabase,
    event: QueuedEvent,
    name: str,
    path: str,
    content_type: str,
    size: int,
    open_url: str | None,
) -> None:
    """Record a stored file. A one-pager is recorded as `other` where the database does not
    take the `one_pager` kind yet (its migration has not run), so the file is not lost."""
    kind = file_kind(name)
    try:
        db.record_file(event.org_id, event.id, name, path, content_type, size, kind, open_url)
    except QueueError as error:
        if kind != "one_pager" or error.code != "23514":
            raise
        db.note_missing("agent_files kind one_pager", "a one-pager is stored as another file")
        db.record_file(event.org_id, event.id, name, path, content_type, size, "other", open_url)


def _save_draft(
    db: Supabase, event: QueuedEvent, thread: str, name: str, data: bytes, *, over: bool
) -> str:
    """One draft file into `agent_drafts`. "saved"; "retry" (not saved, or this event already
    saved another text under the name, so it is tried again with the next event); or "as_file"
    (past the 5 a run, too big to read, no message, or the drafts table is not there yet: it is
    stored as an ordinary file on the company, so nothing a run wrote disappears)."""
    if over:
        _LOGGER.warning(
            "draft %s on %s stored as a file: more than %s drafts", name, thread, MAX_DRAFTS_PER_RUN
        )
        return "as_file"
    draft = parse_draft(data)
    if draft is None:
        _LOGGER.warning("draft %s on %s stored as a file: over 32 KB or no message", name, thread)
        return "as_file"
    try:
        if db.insert_draft(event.org_id, event.id, name, draft):
            _LOGGER.info("draft %s on %s saved", name, thread)
            return "saved"
        # This event saved a draft under this name already (a retried event). Only the same text
        # counts as saved: a rewrite waits for the next event, which saves it as a new draft.
        on_file = db.get_draft(event.id, name)
    except QueueError as error:
        if missing_schema(error):
            db.note_missing("agent_drafts", "drafts are stored as files on the company instead")
            return "as_file"
        _LOGGER.warning("draft %s on %s not saved: %s", name, thread, error)
        return "retry"
    if on_file is None or (on_file.subject, on_file.body) != (draft.subject, draft.body):
        _LOGGER.warning(
            "draft %s on %s changed after this event saved it; the new text is saved with the "
            "next event",
            name,
            thread,
        )
        return "retry"
    _LOGGER.info("draft %s on %s was already saved", name, thread)
    return "saved"


# ---------- mail ----------


def mail_from_row(row: QueuedMail) -> Mail | None:
    """The sorter's Mail, or None when the sender address is not one plain address. The sender
    is rebuilt from the row's address, so text in the display name cannot add a second one."""
    address = row.from_address.strip()
    if not _ADDRESS.fullmatch(address):
        return None
    name = re.sub(r"[^\w .'-]", "", row.from_name).strip()
    headers = {
        k.lower(): v
        for k, v in row.headers.items()
        if isinstance(v, str) and k.lower() in _HEADER_NAMES
    }
    return Mail(
        sender=f'"{name}" <{address}>' if name else address,
        reply_to=headers.get("reply-to", ""),
        subject=row.subject,
        body=row.body_text or "",
        headers=headers,
        verified=row.sender_verified,
    )


def _decided_by(result: SortResult) -> str:
    return "rules" if result.decided_pass == 1 else "model"


def _truthy(settings: dict[str, Any], key: str, field: str) -> bool:
    value = settings.get(key)
    return isinstance(value, dict) and value.get(field) is True


# ---------- the worker ----------


@dataclass
class Worker:
    db: Supabase
    runner: Runner
    runner_name: str
    sorter: SorterSettings
    client: ModelClient
    out_root: Path = OUT_ROOT
    state_root: Path = STATE_ROOT
    #: Looks a new lead's company up before its first turn; None switches that off.
    enricher: Enricher | None = None
    #: Sends each editable deck to Google Drive; None when Drive is not set up.
    deck_link: DeckLink | None = None
    #: Posts each finished or failed event to the lead's Slack thread; None when Slack is off.
    slack: LeadPoster | None = None
    #: The search router whose usage log and prices count a run's search calls. The enricher's
    #: router is used when this is None.
    router: Router | None = None
    #: Hands decks a founder edited in Google Slides back to the agent; None when Drive is off.
    deck_edits: DeckEdits | None = None
    #: Now, for the calendar month of the spend cap.
    clock: Callable[[], datetime] = field(default=lambda: datetime.now(UTC))
    #: Where the router reads the founders' search setting; None keeps the router's state folder.
    overrides_file: Path | None = None
    _overrides: OverridesFile | None = field(default=None, init=False, repr=False)
    _posts_due: datetime | None = field(default=None, init=False, repr=False)

    # -- mail --

    def sort_waiting_mail(self, stop: threading.Event) -> int:
        count = 0
        while not stop.is_set() and (row := self.db.claim_mail()) is not None:
            self.sort_one(row)
            count += 1
        return count

    def sort_one(self, row: QueuedMail) -> None:
        body = row.body_text or ""
        try:
            self._sort(row)
        except Exception as error:  # noqa: BLE001 - a mail that fails to sort is held, never dropped
            _LOGGER.warning("mail %s: sorter error (%s)", row.id, type(error).__name__)
            try:
                self.db.finish_mail(
                    row.id, "not_sure", "rules", "sorter error", None, True, None, excerpt_of(body)
                )
            except QueueError as again:
                _LOGGER.error("mail %s: could not record the error (%s)", row.id, again)

    def _sort(self, row: QueuedMail) -> None:
        mail = mail_from_row(row)
        excerpt = excerpt_of(row.body_text or "")
        if mail is None:
            self.db.finish_mail(
                row.id, "not_sure", "rules", "sender address not usable", None, True, None, excerpt
            )
            _LOGGER.info("mail %s: held, sender address not usable", row.id)
            return
        settings = self.db.get_settings()
        leads = DbDirectory(self.db)
        result = classify(mail, leads=leads, client=self.client, settings=self.sorter)
        # Checked before anything is written, and whether or not apply is on, so the review list
        # is truthful in silent mode too.
        bound = self._lead_hold_reason(mail, result)
        held = bool(bound) or result.action == "hold"
        reason = bound or result.reason
        # A held mail that could be a lead gets a guess at its company, on the dashboard and as
        # a question in #leads, so a founder can settle it with one reply (mail_review.py).
        guess: Guess | None = None
        if held and could_be_lead(result):
            guess = guess_company(mail, result.verdict, self._mail_search(row.id))
        self.db.finish_mail(
            row.id,
            result.label.value,
            "rules" if bound else _decided_by(result),
            f"{reason}. {guess.line()}" if guess else reason,
            result.confidence,
            held,
            result.lead_key,
            excerpt,
        )
        if guess is not None and self.slack is not None:
            self.slack.mail_review(row.id, mail, result.verdict, guess, reason)
        if bound:
            _LOGGER.info("mail %s: held, lead domain not bound to the sender", row.id)
            return
        _LOGGER.info("mail %s: %s, %s", row.id, result.label.value, result.action)
        if not _truthy(settings, "sorter", "apply"):
            return
        self._apply(row, mail, result, settings)

    def _mail_search(self, mail_id: str) -> Search | None:
        """One web search through the router for a held mail's company, or None when the
        router or its search is not available. Counted under the mail, not a lead."""
        router = self._usage_router()
        if router is None or not router.available("web_search"):
            return None

        def search(query: str) -> list[dict[str, str]]:
            return asyncio.run(router_tools.web_search(router, query, 6, f"mail-{mail_id}"))

        return search

    def _lead_hold_reason(self, mail: Mail, result: SortResult) -> str | None:
        """Why a new lead must wait for a person, or None when it may be created.

        The website in the mail is whatever the sender (or the model reading the sender's text)
        says. A company's domain is its identity in the database, so a mail may only claim the
        domain it was sent from. Without this, anyone could write in as another company's
        website, take that domain's unique slot before the real company ever writes, and have
        the real company's later mail attach to the attacker's lead.
        """
        if result.action != "create_lead" or result.event is None:
            return None
        claimed = host_of(result.event.company_url)
        sender = mail.sender_domain
        # Exact match only. Accepting "the sender is on a subdomain of the site" would let
        # someone at evil.co.uk or evil.github.io claim co.uk or github.io: without a public
        # suffix list a company's parent domain cannot be told from a suffix shared by strangers.
        # A real sender on a subdomain is held for a person, which costs one click.
        if not claimed or claimed in FREE_MAIL or sender != claimed:
            return f"the sender is not at the website the mail names ({claimed or 'none'})"
        # Orgs of every source count: an outbound prospect or a client owns its domain too,
        # and so does one filed under a subdomain of the claimed site.
        owner = self.db.find_org_by_domain(claimed, sources=None) or self.db.find_org_under_domain(
            claimed
        )
        if owner is not None:
            return f"{claimed} already belongs to {owner.name}"
        return None

    def _apply(
        self, row: QueuedMail, mail: Mail, result: SortResult, settings: dict[str, Any]
    ) -> None:
        event = result.event
        if event is None:
            return
        payload = {"message": event.message or "", "source": "mail"}
        if event.contact_name:
            payload["contact_name"] = event.contact_name
        if result.action == "create_lead":
            org_id = self.db.create_lead(
                event.company_name,
                event.company_url,
                # Only mail our own server vouches for may store the unique domain; an
                # unauthenticated From line could be forged by someone squatting the slot.
                (
                    host_of(event.company_url)
                    if is_authenticated(mail, self.sorter.trusted_authserv)
                    else None
                ),
                event.contact_name,
                mail.sender_addr,
                excerpt_of(result.verdict.asked_for if result.verdict else "", 300),
            )
            try:
                self.db.link_mail(row.id, org_id)
            except QueueError as error:
                _LOGGER.warning("mail %s: not linked to its lead (%s)", row.id, error)
            _LOGGER.info("mail %s: created lead %s", row.id, org_id)
            if _truthy(settings, "auto_start", "mail"):
                self.db.queue_event(org_id, EventKind.LEAD_CREATED.value, payload, "sorter")
                _LOGGER.info("mail %s: queued lead_created for %s", row.id, org_id)
        elif result.action == "reply" and result.lead_key:
            self.db.queue_event(result.lead_key, EventKind.REPLY_RECEIVED.value, payload, "sorter")
            _LOGGER.info("mail %s: queued reply_received for %s", row.id, result.lead_key)

    # -- events --

    def daily_cap(self, settings: dict[str, Any] | None = None) -> int:
        value = (self.db.get_settings() if settings is None else settings).get("caps")
        cap = value.get("events_per_lead_per_day") if isinstance(value, dict) else None
        return (
            cap
            if isinstance(cap, int) and not isinstance(cap, bool) and 1 <= cap <= 50
            else DEFAULT_DAILY_CAP
        )

    def run_next_event(self) -> bool:
        event = self.db.claim_event()
        if event is None:
            return False
        _LOGGER.info(
            "event %s: %s on org %s, attempt %s",
            event.id,
            event.kind.value,
            event.org_id,
            event.attempts,
        )
        used = _RunUsage()
        # A new lead's thread opens as its run starts: the run takes minutes.
        if self.slack is not None and event.kind is EventKind.LEAD_CREATED and event.attempts <= 1:
            self.slack.started(event)
        try:
            lists = self._run(event, used)
        except Exception as error:  # noqa: BLE001 - one bad event must not stop the loop
            message = (
                str(error)
                if isinstance(error, RunnerError | QueueError | _Refused)
                else (f"unexpected error ({type(error).__name__})")
            )
            _LOGGER.warning("event %s: failed (%s)", event.id, message)
            try:
                self.db.fail_event(event.id, message)
            except QueueError as again:
                _LOGGER.error("event %s: could not record the failure (%s)", event.id, again)
            self._record_usage(event, used)
            # A refused signal check is not news: when the month's limit is reached the daily
            # job's checks would post one failure each, some opening new threads.
            refused_check = event.kind is EventKind.SIGNAL_CHECK and isinstance(error, _Refused)
            if self.slack is not None and not refused_check:
                self.slack.failed(event, message)
            return True
        self._record_usage(event, used)
        # A signal check that found nothing new is not posted: the daily checks would fill the
        # channel with "nothing new".
        if self.slack is not None and not used.quiet:
            self.slack.finished(
                event,
                lists,
                research=used.delivered.research,
                decks=used.delivered.decks,
                glance=used.delivered.glance,
            )
        return True

    # -- spend --

    def _usage_router(self) -> Router | None:
        if self.router is not None:
            return self.router
        found = getattr(self.enricher, "router", None)
        return found if isinstance(found, Router) else None

    def _search_calls(self, thread: str) -> SearchCalls | None:
        """From now on, the router's calls that name this run's thread (`usage.py`). None when
        the log cannot be found: counting search calls never stops a run."""
        try:
            return SearchCalls(
                usage_log_path(self._usage_router()), (thread, thread.removeprefix("lead-"))
            )
        except Exception as error:  # noqa: BLE001 - the spend log is a record, never a blocker
            _LOGGER.warning("search usage on %s: not counted (%s)", thread, type(error).__name__)
            return None

    def _record_usage(self, event: QueuedEvent, used: _RunUsage) -> None:
        """Write what the event used, after its result is saved. A failure here is a log line:
        it never fails the event or loses its report."""
        try:
            rows = [model_row(used.spend)] if used.model_ran else []
            rows += used.extra
            if used.search is not None:
                rows += search_rows(used.search.counts(), price_of(self._usage_router()))
            if not rows:
                return
            self.db.record_usage(event.org_id, event.id, rows)
        except Exception as error:  # noqa: BLE001 - the spend log is a record, never a blocker
            reason = str(error) if isinstance(error, QueueError) else type(error).__name__
            _LOGGER.warning("event %s: usage not recorded (%s)", event.id, reason)
            return
        _LOGGER.info("event %s: usage recorded, %s rows", event.id, len(rows))

    def _check_spend(self, event: QueuedEvent, settings: dict[str, Any]) -> None:
        """Refuse the run when the lead's known spend, all time, or this month's across all
        leads has reached its cap. Unknown dollars count as zero. With no dollar cap set nothing
        is read. With one set, a spend that cannot be read (an error, or more rows than the
        bound without reaching the cap) refuses the run too: a cap that cannot be checked is not
        treated as no cap."""
        lead_cap, month_cap = spend_caps(settings)
        if lead_cap is None and month_cap is None:
            return
        try:
            refusal = self._spend_refusal(event, lead_cap, month_cap)
        except Exception as error:  # noqa: BLE001 - any failed read means "could not check"
            reason = str(error) if isinstance(error, QueueError) else type(error).__name__
            _LOGGER.warning("event %s: spend not read, run refused (%s)", event.id, reason)
            refusal = SPEND_UNKNOWN_ERROR
        if refusal is not None:
            raise _Refused(refusal)

    def _spend_refusal(
        self, event: QueuedEvent, lead_cap: Decimal | None, month_cap: Decimal | None
    ) -> str | None:
        if lead_cap is not None:
            found = self.db.known_spend(org_id=event.org_id, enough=lead_cap)
            if found.total >= lead_cap:
                return LEAD_SPEND_ERROR
            if not found.complete:
                _LOGGER.warning("event %s: the lead's spend was not read in full", event.id)
                return SPEND_UNKNOWN_ERROR
        if month_cap is not None:
            found = self.db.known_spend(since=month_start(self.clock()), enough=month_cap)
            if found.total >= month_cap:
                return MONTH_SPEND_ERROR
            if not found.complete:
                _LOGGER.warning("event %s: the month's spend was not read in full", event.id)
                return SPEND_UNKNOWN_ERROR
        return None

    # -- events --

    def _run(self, event: QueuedEvent, used: _RunUsage) -> dict[str, list[str]]:
        # Every event's company is read first: a lead's event only for an inbound lead, a
        # prospect's only for an Outreach prospect. The row also says how a lead came, and
        # whether a follow-up's lead has moved on since the daily job queued it.
        org = self._check_company(event)
        if event.kind is EventKind.REFRESH_PROFILE:
            return self._refresh_profile(event, used)
        if event.kind is EventKind.SIGNAL_CHECK:
            return self._signal_check(event, used)
        if event.kind is EventKind.FOLLOW_UP_DUE and org is not None and org.stage != "proposal":
            raise _Refused(NOT_WAITING_ERROR)
        # Read once per event, so a change on the dashboard reaches the next event.
        settings = self.db.get_settings()
        counted = self.db.count_events_today(
            event.org_id, CAP_REFUSALS, tuple(sorted(kind.value for kind in UNCAPPED_KINDS))
        )
        if counted > self.daily_cap(settings):
            raise _Refused(CAP_ERROR)
        self._check_spend(event, settings)
        house_rules = house_rules_from(settings)
        if house_rules:
            _LOGGER.info("event %s: %s house rules", event.id, len(house_rules))
        fit_profile = fit_profile_from(settings) if event.kind is EventKind.PROSPECT_KIT else ""
        lead_event = event.to_lead_event(
            org.source if org is not None and event.payload_source is None else None
        )
        if event.kind is EventKind.ASK and lead_event.ask is None:
            raise _Refused("the ask is empty")
        thread = event.thread
        started = datetime.now(UTC)
        attachments: list[Path] = []
        if event.kind is EventKind.CALL_NOTES_ADDED:
            notes = event.text("notes")
            if notes is None:
                raise _Refused("the call notes are empty")
            folder = self.state_root / "attachments" / thread
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / NOTES_FILENAME
            path.write_text(notes)
            attachments.append(path)
        used.search = self._search_calls(thread)
        profile = self._profile(event)
        if profile is not None:
            self._post_company(event)
        logo = self._logo_file(thread)
        if logo is not None:
            attachments.append(logo)
        handback = self._hand_back(thread)
        prompt = prompt_for(
            lead_event,
            profile=profile,
            house_rules=house_rules,
            edited_decks=handback.decks,
            fit_profile=fit_profile,
        )
        used.model_ran = True
        try:
            outcome = run_turn(
                self.runner,
                thread,
                prompt,
                [*attachments, *handback.files],
                build_deck=self.runner_name == "cli",
                out_root=self.out_root,
            )
        except RunnerError as error:
            used.spend = error.spend
            raise
        used.spend = outcome.result.spend
        if self.deck_edits is not None:
            # Only once the run went ahead, so an edit a failed run never saw is handed back again.
            self.deck_edits.remember(handback)
        lists = parse_report(outcome.result.reply)
        for problem in outcome.deck_problems:
            _LOGGER.info("event %s: deck not built (%s)", event.id, problem)
            lists["Waiting on a founder"].append(f"The deck was not built: {problem}")
        self._write_run_notes(
            RunRecord(
                event_id=event.id,
                kind=event.kind.value,
                org_name=event.org_name or lead_event.company_name,
                started=started,
                finished=datetime.now(UTC),
                lead=lead_event,
                profile=profile,
                house_rules=house_rules,
                given_files=[path.name for path in [*attachments, *handback.files]],
                calls=used.search.calls() if used.search is not None else None,
                delivered=unsent_files(thread, out_root=self.out_root, state_root=self.state_root),
                deck_problems=outcome.deck_problems,
                report=lists,
            ),
            thread,
        )
        stored = upload_new_files(
            self.db,
            event,
            thread,
            out_root=self.out_root,
            state_root=self.state_root,
            deck_link=self.deck_link,
            delivered=used.delivered,
        )
        self.db.finish_event(
            event.id,
            outcome.result.reply,
            lists["Done"],
            lists["Waiting on a founder"],
            lists["Next"],
        )
        _LOGGER.info("event %s: done, %s files stored", event.id, stored)
        return lists

    def _write_run_notes(self, record: RunRecord, thread: str) -> None:
        """The run's notes beside its files (`run_notes.py`), uploaded with them. Notes are a
        record for review: failing to write them is a log line, never a failed run."""
        try:
            write_run_notes(self.out_root / thread, record)
        except Exception as error:  # noqa: BLE001 - the notes never block a run's result
            _LOGGER.warning("event %s: run notes not written (%s)", record.event_id, error)

    def _refresh_profile(self, event: QueuedEvent, used: _RunUsage) -> dict[str, list[str]]:
        """Look the company up again and replace About, Funding and Why fit. No model run, so
        outside the runs and dollar limits, but at most `LOOKUPS_PER_LEAD_PER_DAY` a day; its
        search calls are still recorded."""
        if self.enricher is None:
            raise _Refused(REFRESH_OFF)
        if self._lookups_today(event) > LOOKUPS_PER_LEAD_PER_DAY:
            raise _Refused(LOOKUP_CAP_ERROR)
        used.search = self._search_calls(event.thread)
        try:
            result = refresh_lead(self.db, self.enricher, event)
        except RefreshError as error:
            raise _Refused(str(error)) from None
        lists = {"Done": [result.done], "Waiting on a founder": [], "Next": []}
        self.db.finish_event(event.id, result.report, lists["Done"], [], [])
        _LOGGER.info("event %s: company looked up again, %s saved", event.id, len(result.saved))
        return lists

    # -- which events fit which company --

    def _check_company(self, event: QueuedEvent) -> OrgStage | None:
        """Refuse an event whose kind is not for its company (the shared contract). A prospect's
        event needs its row: a read that fails fails the event, and no row refuses it. A lead's
        event goes ahead when the row cannot be read, as it always has."""
        if event.kind in PROSPECT_KINDS:
            org = self.db.get_org_stage(event.org_id)
            if org is None or not fits_company(event.kind, org):
                raise _Refused(WRONG_COMPANY_ERROR)
            return org
        org = self._read_org(event)
        if org is not None and not fits_company(event.kind, org):
            raise _Refused(WRONG_COMPANY_ERROR)
        return org

    # -- signal_check --

    def _signal_check(self, event: QueuedEvent, used: _RunUsage) -> dict[str, list[str]]:
        """Look a watched prospect up for a reason to talk now (`signals.py`). No run of the
        agent, so outside the runs-per-day and per-lead dollar limits, but inside the monthly
        one, with its own limit of 2 a day. Its searches and its one small-model call are
        recorded like a run's."""
        if not self.db.get_org_watch(event.org_id):
            raise _Refused(NOT_WATCHED_ERROR)
        if self._signal_checks_today(event) > SIGNALS_PER_DAY:
            raise _Refused(SIGNAL_CAP_ERROR)
        settings = self.db.get_settings()
        self._check_month_spend(event, settings)
        if self.enricher is None:
            raise _Refused(REFRESH_OFF)
        thread = event.thread
        used.search = self._search_calls(thread)
        today = self.clock().astimezone(KOLKATA).date()
        lead = event.to_lead_event()
        target = Target(lead.company_name, lead.company_url)
        look = SignalChecker(self.enricher, self.client).look(target, thread, today)
        if look.model_called:
            used.extra.append(UsageRow("model", self.sorter.model, 1, None))
        found = list(look.news)
        before = kept_stars(self.db, event.org_id)
        stars = star_signal(
            before, stars_now(look.profile, today), look.profile.headline_repo, today
        )
        if stars is not None:
            found.insert(0, stars)
        new = sum(self._save_signal(event, signal) for signal in found)
        # Only once the signals are saved does the kept star count move on: a check that fails
        # before this finds the same GitHub signal again next time.
        save_fit(self.db, event.org_id, look.profile, look.fit, today, compared=True)
        report = report_line(event.org_name, new)
        checked = "GitHub and the news" if look.searched else "GitHub"
        done = f"Looked the company up and checked {checked} for signals: " + (
            f"{new} new" if new else "nothing new"
        )
        lists = {"Done": [done], "Waiting on a founder": [], "Next": []}
        self.db.finish_event(event.id, report, lists["Done"], [], [])
        used.quiet = new == 0
        _LOGGER.info("event %s: signal check, %s found, %s new", event.id, len(found), new)
        return lists

    def _save_signal(self, event: QueuedEvent, signal: SignalRow) -> bool:
        """Save one signal; True when it is new. The database refusing this one signal (a 4xx
        that is not a duplicate) skips it with a log line, so the others are still saved. A
        missing table, a refused sign-in or a server error fails the check."""
        try:
            return self.db.insert_signal(event.org_id, event.id, signal)
        except QueueError as error:
            if missing_schema(error):
                raise _Refused(SIGNALS_TABLE_MISSING) from None
            if error.status is None or not 400 <= error.status < 500 or error.status in (401, 403):
                raise
            _LOGGER.warning(
                "event %s: a %s signal was not saved (HTTP %s %s)",
                event.id,
                signal.kind,
                error.status,
                error.code or "no code",
            )
            return False

    def _signal_checks_today(self, event: QueuedEvent) -> int:
        """This company's signal checks claimed since midnight in India, this one included,
        leaving out ones that were refused. Zero when the count cannot be read, like lookups."""
        midnight = (
            self.clock().astimezone(KOLKATA).replace(hour=0, minute=0, second=0, microsecond=0)
        )
        try:
            return self.db.count_events_today(
                event.org_id,
                SIGNAL_REFUSALS,
                only_kinds=(EventKind.SIGNAL_CHECK.value,),
                since=midnight,
            )
        except Exception as error:  # noqa: BLE001 - an unread count never blocks a check
            reason = str(error) if isinstance(error, QueueError) else type(error).__name__
            _LOGGER.warning(
                "event %s: signal checks today not counted, going ahead (%s)", event.id, reason
            )
            return 0

    def _check_month_spend(self, event: QueuedEvent, settings: dict[str, Any]) -> None:
        """The monthly dollar limit only (a signal check is outside the per-lead one)."""
        _lead_cap, month_cap = spend_caps(settings)
        if month_cap is None:
            return
        try:
            refusal = self._spend_refusal(event, None, month_cap)
        except Exception as error:  # noqa: BLE001 - any failed read means "could not check"
            reason = str(error) if isinstance(error, QueueError) else type(error).__name__
            _LOGGER.warning("event %s: spend not read, check refused (%s)", event.id, reason)
            refusal = SPEND_UNKNOWN_ERROR
        if refusal is not None:
            raise _Refused(refusal)

    def _lookups_today(self, event: QueuedEvent) -> int:
        """This lead's lookups claimed since UTC midnight, this one included, leaving out ones
        the lookup limit refused. Zero when the count cannot be read: a few lookups cost little,
        and a button that fails with no reason is worse."""
        try:
            return self.db.count_events_today(
                event.org_id,
                (LOOKUP_CAP_ERROR,),
                only_kinds=(EventKind.REFRESH_PROFILE.value,),
            )
        except Exception as error:  # noqa: BLE001 - an unread count never blocks a lookup
            reason = str(error) if isinstance(error, QueueError) else type(error).__name__
            _LOGGER.warning(
                "event %s: lookups today not counted, going ahead (%s)", event.id, reason
            )
            return 0

    def _hand_back(self, thread: str) -> HandBack:
        """Decks a founder edited in Google Slides since the last run. Fails soft."""
        if self.deck_edits is None:
            return HandBack()
        try:
            return self.deck_edits.collect(
                thread,
                out_dir=self.out_root / thread,
                attach_dir=self.state_root / "attachments" / thread,
            )
        except Exception as error:  # noqa: BLE001 - the hand-back is a help, never a blocker
            _LOGGER.warning("hand-back on %s: skipped (%s)", thread, type(error).__name__)
            return HandBack()

    def _read_org(self, event: QueuedEvent) -> OrgStage | None:
        """The org's stage and source as they are now, or None when the row cannot be read: then
        the source is unknown and a follow-up goes ahead, as nothing proves the lead moved on."""
        try:
            return self.db.get_org_stage(event.org_id)
        except QueueError as error:
            _LOGGER.warning("event %s: org %s not read (%s)", event.id, event.org_id, error)
            return None

    def _logo_dir(self, thread: str) -> Path:
        """Where a lead's logo lives: the thread's attachments folder, as `logo.png`. The deck
        build reads it from here too."""
        return self.state_root / "attachments" / thread

    def _logo_file(self, thread: str) -> Path | None:
        """The saved logo of a new lead's first run, handed to the agent as an attached file."""
        path = self._logo_dir(thread) / LOGO_FILENAME
        return path if path.is_file() else None

    def _profile(self, event: QueuedEvent) -> str | None:
        """For a new lead: look the company up and save the profile before the turn. Fails soft:
        any error leaves one line with ids and the event goes on without a profile. It queues no
        event, so it never counts against the daily cap, and its lookups have a time limit."""
        if self.enricher is None or event.kind is not EventKind.LEAD_CREATED:
            return None
        try:
            return enrich_lead(self.db, self.enricher, event, logo_dir=self._logo_dir(event.thread))
        except Exception as error:  # noqa: BLE001 - the profile is a help, never a blocker
            _LOGGER.warning(
                "event %s: no profile for org %s (%s)", event.id, event.org_id, type(error).__name__
            )
            return None

    def _post_company(self, event: QueuedEvent) -> None:
        """The lookup's result in the lead's Slack thread, read back from the lead as saved."""
        if self.slack is None:
            return
        try:
            research = self.db.get_lead_research(event.org_id)
        except QueueError as error:
            _LOGGER.warning("event %s: company not posted (%s)", event.id, error)
            return
        if research is not None:
            self.slack.company(event, research)

    # -- loop --

    def tick(self, stop: threading.Event) -> None:
        self.sort_waiting_mail(stop)
        if not stop.is_set():
            self.housekeeping()
        if not stop.is_set():
            self.run_next_event()

    def housekeeping(self) -> None:
        """The small jobs between events, each on its own clock so the loop stays quick: the
        router overrides file at most once a minute, the Monday post at most every five
        minutes. Neither can fail the loop."""
        if self._overrides is None:
            self._overrides = OverridesFile(self._overrides_path, self.db.get_settings, self.clock)
        self._overrides.check()
        now = self.clock()
        if self._posts_due is None or now >= self._posts_due:
            self._posts_due = now + timedelta(seconds=posts.POLL_SECONDS)
            posts.post_reviews(self.db, self.slack, now)

    def _overrides_path(self) -> Path:
        if self.overrides_file is not None:
            return self.overrides_file
        router = self._usage_router()
        return overrides_path(router.config.state_dir if router is not None else None)

    def serve(
        self, *, once: bool, poll_seconds: float, stop: threading.Event | None = None
    ) -> None:
        stop = stop or threading.Event()
        while not stop.is_set():
            try:
                self.tick(stop)
            except QueueError as error:
                if once:
                    raise
                # The database was unreachable or refused a call; try again next tick.
                _LOGGER.error("tick failed: %s", error)
            if once:
                return
            stop.wait(poll_seconds)


class _Refused(Exception):
    """An event the worker will not run; the message is safe to show on the dashboard."""


@dataclass
class _RunUsage:
    """What one event used, gathered as it runs and written when it ends (`_record_usage`)."""

    #: The router's calls from the start of the run on, or None before any could be made.
    search: SearchCalls | None = None
    #: True once a model run started: then the event gets a model row, spend known or not.
    model_ran: bool = False
    spend: Spend | None = None
    #: Rows the worker's own steps add (a signal check's small-model call).
    extra: list[UsageRow] = field(default_factory=list)
    #: True for a finished event that is not worth a Slack post (a check with nothing new).
    quiet: bool = False
    #: What the run's upload produced that a person opens, linked in the Slack post.
    delivered: Delivered = field(default_factory=Delivered)


def make_stop_event(install: Callable[[int, Any], Any]) -> threading.Event:
    """An event set by SIGINT or SIGTERM. The current event finishes; then the loop ends."""
    import signal

    stop = threading.Event()
    for number in (signal.SIGINT, signal.SIGTERM):
        install(number, lambda *_args: stop.set())
    return stop
