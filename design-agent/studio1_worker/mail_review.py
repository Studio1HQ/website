"""A held mail that could be a lead: which company it is from, settled by a founder in #leads.

The sorter makes a lead on its own only when it is sure: a request for our work, sent from the
company's own domain, with nothing in the mail pointing to another company (`sorter.classify`,
`serve.Worker._lead_hold_reason`). Any other mail that could be a lead is held, and for each one
the worker:

1. works out the company (`guess_company`): the website the mail names, the sender's own domain,
   a link in the mail, or, when the mail gives a company name and no website that fits it, one
   web search for that name. Only a host that the mail or a search result shows is kept; the name
   is the mail's own, or read off the website;
2. writes the guess into the mail's reason, which the dashboard's review list shows, and asks in
   #leads in a message of its own (`slack.LeadPoster.mail_review`).

A founder answers in that message's thread (`slack_app.py` reads the reply with `parse_answer`,
then `decide` acts on it):

- `yes` makes the guessed company a lead and starts its research. The research posts in the same
  thread: the question becomes the lead's thread.
- a website (`acme.dev`, or `Acme Labs, acmelabs.io`) makes that company the lead instead.
- `no` marks the mail not a lead. It stays in the dashboard's skipped list.

Anything else does nothing. The dashboard's review list holds the same mail, and whichever answer
comes first decides it: the mail is claimed (`held` off, guarded) before a lead is made.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from studio1_router.tools import NON_COMPANY_HOSTS
from studio1_worker.directory import FREE_MAIL, host_of, name_fits_host, name_from_host
from studio1_worker.events import EventKind, plain_text
from studio1_worker.queue import QueueError, Supabase
from studio1_worker.sorter import Label, Mail, SortResult, Verdict

_LOGGER = logging.getLogger(__name__)

#: The metadata event type on the question's message in #leads (letters, digits, underscores).
REVIEW_EVENT_TYPE = "studio1_mail_review"
MAX_NAME_CHARS = 120
#: Other company websites a mail shows, listed under the guess.
MAX_OTHERS = 3
#: How many search results are looked at for a company's website.
SEARCH_RESULTS = 6

#: Links in a mail that are never the sender's company: scheduling, documents, calls, short
#: links, mail tools, chat invites, and our own site.
LINK_HOSTS = frozenset(
    {
        "calendly.com",
        "cal.com",
        "savvycal.com",
        "zcal.co",
        "hubspot.com",
        "hs-sites.com",
        "zoom.us",
        "google.com",
        "forms.gle",
        "goo.gl",
        "notion.so",
        "notion.site",
        "loom.com",
        "figma.com",
        "dropbox.com",
        "box.com",
        "typeform.com",
        "bit.ly",
        "t.co",
        "lnkd.in",
        "tinyurl.com",
        "ow.ly",
        "buff.ly",
        "list-manage.com",
        "mailchimp.com",
        "sendgrid.net",
        "mailtrack.io",
        "superhuman.com",
        "apple.com",
        "microsoft.com",
        "office.com",
        "aka.ms",
        "wa.me",
        "whatsapp.com",
        "t.me",
        "discord.gg",
        "discord.com",
        "slack.com",
        "studio1hq.com",
    }
)

_LINK = re.compile(r"\bhttps?://[^\s<>\"'()\[\]]+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+", re.I)
_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

#: One web search, as the worker runs it: the query in, the results (url, title) out. May raise.
Search = Callable[[str], Sequence[Mapping[str, Any]]]


def _under(host: str, hosts: frozenset[str] | Mapping[str, str]) -> bool:
    return any(host == h or host.endswith(f".{h}") for h in hosts)


def company_site(host: str) -> bool:
    """Whether a host can be a company's own website: not free mail, a social network, a review
    site or directory, a scheduling or document link, or our own site."""
    return (
        "." in host
        and not _under(host, FREE_MAIL)
        and not _under(host, NON_COMPANY_HOSTS)
        and not _under(host, LINK_HOSTS)
    )


def mail_sites(text: str) -> list[str]:
    """The hosts of the company websites a mail links, in the order they first appear."""
    found: list[str] = []
    for match in _LINK.finditer(text):
        host = host_of(match.group().rstrip(".,;:!"))
        if company_site(host) and host not in found:
            found.append(host)
    return found


# ---------- the guess ----------


@dataclass(frozen=True)
class Guess:
    """Which company a held mail is from, as far as code can tell. Every field is ours: the
    hosts come from the mail or a search result, the words from fixed text."""

    name: str = ""
    #: `https://host`, or "" when no website could be found.
    website: str = ""
    #: Why, in a few words ("the mail was sent from it").
    why: str = ""
    #: Other company websites the mail shows, as hosts.
    others: tuple[str, ...] = ()

    @property
    def host(self) -> str:
        return host_of(self.website)

    def line(self) -> str:
        """The guess as one plain line, for the mail's reason."""
        if not self.website:
            return f"We could not tell the company: {self.why}."
        return f"Our guess: {self.name} ({self.host}), as {self.why}."


def could_be_lead(result: SortResult) -> bool:
    """Whether a held mail is worth asking the founders about: the model said lead or could not
    tell, or wants our work, or the model could not be read at all. A low-confidence sales pitch,
    a job ask, a sponsorship ask or a reply that could not be proven stays on the dashboard."""
    if result.label not in (Label.LEAD, Label.NOT_SURE):
        return False
    verdict = result.verdict
    if verdict is None:
        return result.decided_pass == 3
    return verdict.label in ("lead", "not_sure") or verdict.wants_services


def _search_site(name: str, search: Search) -> str:
    """The host of the first search result that is a company site fitting the name, or ""."""
    try:
        hits = search(f"{name} official website")
    except Exception as error:  # noqa: BLE001 - no search result is a weaker guess, never a failure
        _LOGGER.warning(
            "mail review: search for a company's site failed (%s)", type(error).__name__
        )
        return ""
    for hit in list(hits)[:SEARCH_RESULTS]:
        host = host_of(str(hit.get("url") or ""))
        if company_site(host) and name_fits_host(name, host):
            return host
    return ""


def guess_company(mail: Mail, verdict: Verdict | None, search: Search | None = None) -> Guess:
    """Which company the mail is from (module doc). Runs `search` at most once."""
    shown = f"{mail.sender}\n{mail.reply_to}\n{mail.subject}\n{mail.body}".lower()
    name = plain_text(verdict.company_name if verdict else "", MAX_NAME_CHARS)
    named = host_of(verdict.company_url or "") if verdict else ""
    links = mail_sites(mail.body)
    found: list[tuple[str, str]] = []

    def add(host: str, why: str) -> None:
        if company_site(host) and all(host != seen for seen, _ in found):
            found.append((host, why))

    # The model's website counts only when the mail itself shows it: never one it made up.
    if named and named in shown:
        add(named, "the mail links it" if named in links else "the mail names it")
    add(mail.sender_domain, "the mail was sent from it")
    for host in links:
        add(host, "the mail links it")

    pick = next(((h, w) for h, w in found if not name or name_fits_host(name, h)), None)
    if pick is None and name and search is not None:
        if host := _search_site(name, search):
            pick = (host, f"the mail names {name} and a web search found its site")
    if pick is None and found:
        host, why = found[0]
        if name:
            why = f"{why} (the mail also names {name}, which does not look like it)"
        pick = (host, why)
        name = ""
    if pick is None:
        sender = mail.sender_domain or "an unknown address"
        why = f"the mail names no company website and was sent from {sender}"
        if name:
            why = f"the mail names {name}, but no website for it was found"
        return Guess(name=name, why=why)
    host, why = pick
    others = tuple(h for h, _ in found if h != host)[:MAX_OTHERS]
    return Guess(
        name=name or name_from_host(host), website=f"https://{host}", why=why, others=others
    )


# ---------- the question's metadata ----------


@dataclass(frozen=True)
class Review:
    """What the question's message carries: the mail and the guess it showed."""

    mail_id: str
    guess: Guess


def review_metadata(mail_id: str, guess: Guess) -> dict[str, Any]:
    return {
        "event_type": REVIEW_EVENT_TYPE,
        "event_payload": {"mail_id": mail_id, "name": guess.name, "website": guess.website},
    }


def review_of_metadata(metadata: object) -> Review | None:
    """The question our own metadata names, or None for anything else."""
    if not isinstance(metadata, Mapping) or metadata.get("event_type") != REVIEW_EVENT_TYPE:
        return None
    payload = metadata.get("event_payload")
    if not isinstance(payload, Mapping):
        return None
    mail_id = payload.get("mail_id")
    if not isinstance(mail_id, str) or not _UUID.fullmatch(mail_id):
        return None
    host = host_of(str(payload.get("website") or ""))
    website = f"https://{host}" if company_site(host) else ""
    name = plain_text(payload.get("name"), MAX_NAME_CHARS) if website else ""
    return Review(mail_id, Guess(name=name, website=website))


# ---------- a founder's answer ----------


@dataclass(frozen=True)
class Answer:
    kind: Literal["lead", "not_lead"]
    #: `https://host` when the founder gave a website; "" means the guess.
    website: str = ""
    #: The name the founder typed before the website, if any.
    name: str = ""


_YES = frozenset(
    {
        "yes",
        "y",
        "yep",
        "yeah",
        "yup",
        "sure",
        "ok",
        "okay",
        "correct",
        "right",
        "approve",
        "approved",
        "go",
        "go ahead",
        "start",
        "start it",
        "lead",
        "its a lead",
        "yes its a lead",
        "yes go ahead",
        "yes start",
        "yes start it",
        "yes please",
        "yes correct",
        "thats right",
        "looks right",
        "👍",
        "✅",
        ":+1:",
        ":thumbsup:",
        ":white_check_mark:",
    }
)
_NO = frozenset(
    {
        "no",
        "n",
        "nope",
        "nah",
        "no thanks",
        "not a lead",
        "no not a lead",
        "its not a lead",
        "not lead",
        "skip",
        "spam",
        "ignore",
        "junk",
        "👎",
        "❌",
        ":-1:",
        ":thumbsdown:",
        ":x:",
    }
)
_SITE = re.compile(
    r"(?:https?://)?(?:www\.)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})"
    r"(?=$|[/:?#\s),.;!>|])",
    re.I,
)
#: A website with whatever path follows it, to take it out of a reply and keep the words.
_SITE_AND_PATH = re.compile(_SITE.pattern + r"[^\s),;>|]*", re.I)
#: Endings of file names and code that look like a country's domain ("node.js", "notes.md").
_FILE_ENDINGS = frozenset(
    {
        "js",
        "ts",
        "py",
        "md",
        "json",
        "yaml",
        "yml",
        "txt",
        "pdf",
        "png",
        "jpg",
        "jpeg",
        "gif",
        "css",
        "html",
        "htm",
        "php",
        "rb",
        "java",
        "exe",
        "zip",
        "csv",
        "doc",
        "docx",
        "xls",
        "xlsx",
        "ppt",
        "pptx",
        "mov",
        "mp4",
    }
)
#: Words before a website that are not its name: "no, it's acme.dev", "use acme.dev instead".
_LEAD_IN = re.compile(
    r"^(?:(?:no|nope|nah|yes|yeah|yep|ok|okay|actually|rather|wrong|not quite|use|try|make it|"
    r"it'?s|it is|its|the company is|company is|they are|they'?re|it should be|should be|instead)"
    r"\b[\s,:;.\-–—]*)+",
    re.I,
)
_LEAD_OUT = re.compile(r"[\s,:;.\-–—]*\b(?:instead|please)\b[\s,:;.]*$", re.I)
#: The longest reply read as an answer. Longer ones are a conversation, not an answer.
MAX_ANSWER_CHARS = 200
MAX_NAME_WORDS = 6


def _key(text: str) -> str:
    flat = text.lower().replace("’", "'").replace("'", "")
    return " ".join(re.sub(r"[.,!]+", " ", flat).split())


def parse_answer(text: str) -> Answer | None:
    """A founder's reply as an answer, or None when it is not one (then nothing happens). Plain
    text, with the bot's mention already taken out. Strict on purpose: a question ("could it be
    acme.dev?"), two websites, or a long message are talk between founders, not an answer."""
    flat = " ".join(text.split())
    if not flat or len(flat) > MAX_ANSWER_CHARS or "?" in flat:
        return None
    hosts = {
        host
        for m in _SITE.finditer(flat)
        if (host := host_of(m.group(1))).rsplit(".", 1)[-1] not in _FILE_ENDINGS
    }
    if len(hosts) > 1:
        return None
    if hosts:
        rest = _SITE_AND_PATH.sub(
            lambda m: " " if host_of(m.group(1)) in hosts else m.group(), flat
        )
        rest = _LEAD_OUT.sub("", _LEAD_IN.sub("", rest.strip()))
        rest = " ".join(re.sub(r"[()\[\],;:]", " ", rest).split()).strip(" -–—.")
        words = rest.split()
        if len(words) > MAX_NAME_WORDS:
            return None
        name = plain_text(rest, MAX_NAME_CHARS) if any(c.isalpha() for c in rest) else ""
        return Answer("lead", website=f"https://{hosts.pop()}", name=name)
    key = _key(flat)
    if key in _YES:
        return Answer("lead")
    if key in _NO:
        return Answer("not_lead")
    return None


def help_text(guess: Guess) -> str:
    """How to answer, for a mention the reply did not read as an answer."""
    lead = (
        f"`yes` to make {_slack(guess.name)} ({_slack(guess.host)}) a lead and start its research, "
        if guess.website
        else ""
    )
    return (
        f"Reply here with {lead}the company's website (like `acme.dev`) to make that company the "
        "lead, or `no` if it isn't a lead."
    )


# ---------- acting on it ----------


@dataclass(frozen=True)
class Decision:
    """What an answer did. `text` is the reply in the thread, ready for Slack."""

    outcome: Literal["lead", "added", "not_lead", "none"]
    text: str
    org_id: str | None = None
    name: str = ""
    host: str = ""


def _slack(text: str) -> str:
    """A name or host in a reply: one line, Slack's three control characters as entities."""
    return (
        plain_text(text, MAX_NAME_CHARS)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


ALREADY = "This mail was already decided, on the dashboard or here. Nothing changed."
GONE = "I can't find this mail on the dashboard any more (mail is kept 15 days). Nothing changed."
INBOUND = ("mail", "booking")  # LeadRef.source of an inbound lead


def decide(db: Supabase, review: Review, answer: Answer, member: str, thread_ts: str) -> Decision:
    """Act on a founder's answer (module doc). Raises QueueError when the database fails before
    anything changed; after the lead is made, a failure to start its research is a reply."""
    mail = db.get_mail(review.mail_id)
    if mail is None or mail.status != "sorted":
        return Decision("none", GONE)
    if mail.org_id or not mail.held:
        return Decision("none", ALREADY)
    by = f"slack:{member}"
    if answer.kind == "not_lead":
        reason = f"Not a lead, said {member} in Slack."
        if not db.settle_mail(mail.id, was_held=True, held=False, org_id=None, reason=reason):
            return Decision("none", ALREADY)
        return Decision(
            "not_lead",
            "Marked not a lead. It stays in the dashboard's skipped mail for 15 days, in case "
            "that changes.",
        )

    host = host_of(answer.website or review.guess.website)
    if not host:
        return Decision(
            "none", "I don't know this company's website. Reply with it, like `acme.dev`."
        )
    if not company_site(host):
        return Decision(
            "none",
            f"{_slack(host)} is not a company's own website. Reply with the company's site, "
            "like `acme.dev`. Nothing changed.",
        )
    same = host == review.guess.host
    name = answer.name or (review.guess.name if same else "") or name_from_host(host)

    owner = db.find_org_by_domain(host, sources=None) or db.find_org_under_domain(host)
    if owner is not None:
        if owner.source not in INBOUND:
            return Decision(
                "none",
                f"{_slack(owner.name)} ({_slack(host)}) is already in Outreach or Clients. "
                "Follow it up there, or answer `no` here. Nothing changed.",
            )
        reason = f"Added to the lead {owner.name} by {member} in Slack."
        if not db.settle_mail(mail.id, was_held=True, held=False, org_id=owner.key, reason=reason):
            return Decision("none", ALREADY)
        return Decision(
            "added",
            f"Added this mail to {_slack(owner.name)}, which is already a lead. Nothing new "
            "was started.",
            owner.key,
            owner.name,
            host,
        )

    # Claimed first, so a second answer finds it decided and no lead is made twice.
    claim = f"Being made a lead by {member} in Slack."
    if not db.settle_mail(mail.id, was_held=True, held=False, org_id=None, reason=claim):
        return Decision("none", ALREADY)
    try:
        org_id = db.create_lead(
            name,
            f"https://{host}",
            # A founder vouched for the company, so its domain is the lead's.
            host,
            plain_text(mail.from_name, 120) or None,
            mail.from_address or None,
            plain_text(mail.excerpt, 300),
            created_by=by,
        )
    except QueueError:
        try:
            db.settle_mail(mail.id, was_held=False, held=True, org_id=None, reason=mail.reason)
        except QueueError as error:
            _LOGGER.warning("mail %s: not put back after a failed lead (%s)", mail.id, error)
        raise
    reason = f"Made the lead {name} ({host}) by {member} in Slack."
    try:
        db.settle_mail(mail.id, was_held=False, held=False, org_id=org_id, reason=reason)
    except QueueError as error:
        _LOGGER.warning("mail %s: not linked to its new lead (%s)", mail.id, error)
    payload: dict[str, Any] = {
        "message": plain_text("\n\n".join(p for p in (mail.subject, mail.excerpt) if p), 1000),
        "source": "mail",
        # The lead's research posts in the thread where it was approved (`slack.py`).
        "slack_thread": thread_ts,
    }
    if contact := plain_text(mail.from_name, 120):
        payload["contact_name"] = contact
    words = f"*{_slack(name)}* ({_slack(host)})"
    try:
        db.queue_event(org_id, EventKind.LEAD_CREATED.value, payload, by)
    except QueueError as error:
        _LOGGER.warning("org %s: research not queued from Slack (%s)", org_id, error)
        return Decision(
            "lead",
            f"Made {words} a lead, but its research could not be started. Start it from the "
            "lead page.",
            org_id,
            name,
            host,
        )
    return Decision(
        "lead",
        f"Made {words} a lead. Its research is starting and will post in this thread.",
        org_id,
        name,
        host,
    )
