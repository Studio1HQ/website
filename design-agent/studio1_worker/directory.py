"""Where the sorter looks leads up: the local store or the dashboard's database."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlparse

FREE_MAIL = frozenset(
    {
        "gmail.com",
        "googlemail.com",
        "outlook.com",
        "hotmail.com",
        "live.com",
        "msn.com",
        "yahoo.com",
        "ymail.com",
        "icloud.com",
        "me.com",
        "aol.com",
        "proton.me",
        "protonmail.com",
        "pm.me",
        "gmx.com",
        "gmx.net",
        "mail.com",
        "zoho.com",
        "zohomail.com",
        "yandex.com",
        "fastmail.com",
        "hey.com",
        "qq.com",
        "163.com",
    }
)


def host_of(url: str) -> str:
    raw = url.strip()
    if not raw:
        return ""
    host = (urlparse(raw if "://" in raw else f"https://{raw}").hostname or "").lower()
    return host.removeprefix("www.")


def host_matches(sender_domain: str, host: str) -> bool:
    """True when the From domain is the lead's host or a subdomain of it. Free mail never is."""
    if not sender_domain or not host or host in FREE_MAIL or sender_domain in FREE_MAIL:
        return False
    return sender_domain == host or sender_domain.endswith(f".{host}")


#: The second level of a country's domains (acme.co.uk, acme.com.au): the name is one further in.
_SECOND_LEVEL = frozenset({"co", "com", "org", "net", "ac", "gov", "edu", "ltd", "plc"})
#: Words a company name often carries that its domain leaves out, or the other way round.
_NAME_EXTRAS = frozenset(
    {"inc", "llc", "ltd", "gmbh", "corp", "co", "company", "labs", "lab", "hq", "the", "ai", "io"}
)
_HOST_PREFIXES = ("get", "try", "use", "join", "go", "with", "meet")
_HOST_SUFFIXES = ("hq", "app", "labs", "lab", "ai", "dev", "io", "inc", "co", "team", "cloud")


def _compact(text: str) -> str:
    return "".join(ch for ch in text.lower() if ch.isalnum())


def name_from_host(host: str) -> str:
    """A company name read off its domain: acme.dev and app.acme.co.uk are "Acme", acme-labs.io
    is "Acme Labs". Only a fallback: the mail's own name for the company comes first."""
    labels = [part for part in host_of(host).split(".") if part]
    if len(labels) >= 3 and labels[-2] in _SECOND_LEVEL and len(labels[-1]) == 2:
        core = labels[-3]
    else:
        core = labels[-2] if len(labels) >= 2 else (labels[0] if labels else "")
    words = [w for w in core.replace("_", "-").split("-") if w]
    return " ".join(w[:1].upper() + w[1:] for w in words)


def name_fits_host(name: str, host: str) -> bool:
    """Whether a company name and a website look like the same company: Acme and acme.dev,
    getacme.com or acme-labs.io do; Acme and bigagency.com do not. Loose on purpose, and only
    used to decide whether to ask a person: a miss costs one question, never a lead."""
    label = _compact(name_from_host(host))
    words = [w for part in name.split() if (w := _compact(part)) and w not in _NAME_EXTRAS]
    whole = "".join(words)
    if not label or not whole:
        return False
    core = label
    for prefix in _HOST_PREFIXES:
        if core.startswith(prefix) and len(core) - len(prefix) >= 3:
            core = core.removeprefix(prefix)
            break
    for suffix in _HOST_SUFFIXES:
        if core.endswith(suffix) and len(core) - len(suffix) >= 3:
            core = core.removesuffix(suffix)
            break
    return (
        whole in label
        or (len(label) >= 3 and label in whole)
        or (len(core) >= 3 and core in whole)
        or any(len(w) >= 4 and w in label for w in words)
    )


@dataclass(frozen=True)
class LeadRef:
    """A lead that already exists. `key` is what an event is queued against: the local slug, or
    the organization id in the database. `slug` is the one used in the thread id."""

    key: str
    slug: str
    name: str
    url: str
    source: str = "mail"

    @property
    def host(self) -> str:
        return host_of(self.url)


class LeadDirectory(Protocol):
    def find_by_sender_domain(self, domain: str) -> LeadRef | None:
        """The lead whose website is this From domain or a parent of it, else None."""
        ...

    def find_by_name(self, name: str) -> LeadRef | None:
        """The lead whose name makes the same slug, else None."""
        ...
