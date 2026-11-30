"""The long-running worker: claims events and unsorted mail from the dashboard's database."""

from __future__ import annotations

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
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

from studio1_router.router import Router
from studio1_worker.agent_cli import Spend
from studio1_worker.directory import FREE_MAIL, host_of
from studio1_worker.enrich import Enricher, RefreshError, enrich_lead, refresh_lead
from studio1_worker.events import NOTES_FILENAME, EventKind, house_rules_from, prompt_for
from studio1_worker.handback import DeckEdits, HandBack
from studio1_worker.queue import (
    DbDirectory,
    OrgStage,
    QueuedEvent,
    QueuedMail,
    QueueError,
    Supabase,
)
from studio1_worker.runners import REPO_ROOT, Runner, RunnerError
from studio1_worker.slack import LeadPoster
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
)
#: Kinds outside the runs and dollar limits (a lookup has its own, above).
UNCAPPED_KINDS = frozenset({EventKind.REFRESH_PROFILE})
REFRESH_OFF = "looking the company up is switched off on the worker"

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


def upload_new_files(
    db: Supabase,
    event: QueuedEvent,
    thread: str,
    *,
    out_root: Path = OUT_ROOT,
    state_root: Path = STATE_ROOT,
    deck_link: DeckLink | None = None,
) -> int:
    """Upload what is new or changed in `out/<thread>/` since this thread's last event.

    With `deck_link`, a PowerPoint deck also goes to Google Drive, and the link to its editable
    copy is recorded beside the file.

    The manifest holds name, size and sha256 per file. An entry is written only after its file
    is stored and recorded, so a failed upload is tried again after the next event.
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
    uploaded = 0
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
        path = f"{event.org_id}/{event.id}/{name}"
        content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
        open_url = None
        if deck_link is not None and name.lower().endswith(".pptx"):
            title = f"{event.org_name} {entry.stem}".strip()
            open_url = _slides_link(deck_link, entry, title, thread)
        try:
            db.upload_file(path, data, content_type)
            db.record_file(
                event.org_id,
                event.id,
                name,
                path,
                content_type,
                len(data),
                file_kind(name),
                open_url=open_url,
            )
        except QueueError as error:
            _LOGGER.warning("file %s on %s not stored: %s", name, thread, error)
            continue
        manifest[name] = {"size": len(data), "sha256": digest}
        manifest_path.parent.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
        uploaded += 1
    return uploaded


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
        self.db.finish_mail(
            row.id,
            result.label.value,
            "rules" if bound else _decided_by(result),
            bound or result.reason,
            result.confidence,
            bool(bound) or result.action == "hold",
            result.lead_key,
            excerpt,
        )
        if bound:
            _LOGGER.info("mail %s: held, lead domain not bound to the sender", row.id)
            return
        _LOGGER.info("mail %s: %s, %s", row.id, result.label.value, result.action)
        if not _truthy(settings, "sorter", "apply"):
            return
        self._apply(row, mail, result, settings)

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
            if self.slack is not None:
                self.slack.failed(event, message)
            return True
        self._record_usage(event, used)
        if self.slack is not None:
            self.slack.finished(event, lists)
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
        if event.kind in UNCAPPED_KINDS:
            return self._refresh_profile(event, used)
        # The org row is read when the payload does not say how the lead came, and for a
        # follow-up, whose lead may have moved on since the daily job queued it.
        org = (
            self._read_org(event)
            if event.payload_source is None or event.kind is EventKind.FOLLOW_UP_DUE
            else None
        )
        if event.kind is EventKind.FOLLOW_UP_DUE and org is not None and org.stage != "proposal":
            raise _Refused(NOT_WAITING_ERROR)
        # Read once per event, so a change on the dashboard reaches the next event.
        settings = self.db.get_settings()
        counted = self.db.count_events_today(
            event.org_id, CAP_REFUSALS, tuple(kind.value for kind in UNCAPPED_KINDS)
        )
        if counted > self.daily_cap(settings):
            raise _Refused(CAP_ERROR)
        self._check_spend(event, settings)
        house_rules = house_rules_from(settings)
        if house_rules:
            _LOGGER.info("event %s: %s house rules", event.id, len(house_rules))
        lead_event = event.to_lead_event(
            org.source if org is not None and event.payload_source is None else None
        )
        if event.kind is EventKind.ASK and lead_event.ask is None:
            raise _Refused("the ask is empty")
        thread = event.thread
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
        handback = self._hand_back(thread)
        prompt = prompt_for(
            lead_event, profile=profile, house_rules=house_rules, edited_decks=handback.decks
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
        for problem in outcome.deck_problems:
            _LOGGER.info("event %s: deck not built (%s)", event.id, problem)
        stored = upload_new_files(
            self.db,
            event,
            thread,
            out_root=self.out_root,
            state_root=self.state_root,
            deck_link=self.deck_link,
        )
        lists = parse_report(outcome.result.reply)
        self.db.finish_event(
            event.id,
            outcome.result.reply,
            lists["Done"],
            lists["Waiting on a founder"],
            lists["Next"],
        )
        _LOGGER.info("event %s: done, %s files stored", event.id, stored)
        return lists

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

    def _profile(self, event: QueuedEvent) -> str | None:
        """For a new lead: look the company up and save the profile before the turn. Fails soft:
        any error leaves one line with ids and the event goes on without a profile. It queues no
        event, so it never counts against the daily cap, and its lookups have a time limit."""
        if self.enricher is None or event.kind is not EventKind.LEAD_CREATED:
            return None
        try:
            return enrich_lead(self.db, self.enricher, event)
        except Exception as error:  # noqa: BLE001 - the profile is a help, never a blocker
            _LOGGER.warning(
                "event %s: no profile for org %s (%s)", event.id, event.org_id, type(error).__name__
            )
            return None

    # -- loop --

    def tick(self, stop: threading.Event) -> None:
        self.sort_waiting_mail(stop)
        if not stop.is_set():
            self.run_next_event()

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


def make_stop_event(install: Callable[[int, Any], Any]) -> threading.Event:
    """An event set by SIGINT or SIGTERM. The current event finishes; then the loop ends."""
    import signal

    stop = threading.Event()
    for number in (signal.SIGINT, signal.SIGTERM):
        install(number, lambda *_args: stop.set())
    return stop
