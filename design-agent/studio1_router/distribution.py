"""Where a company publishes and distributes, counted from public endpoints. No model, no new key.

Discovery: the home page and the blog, docs and engineering indexes the home page links to are read
for official profiles (social hrefs, `rel=me`, JSON-LD `sameAs`) and own-site sections (blog,
engineering blog, cookbook or examples, changelog, docs, newsletter). A DEV org and a GitHub org
are also tried by the company's name, and taken only when the profile's website is the company's.

Channels and what counts, all from the response and never estimated:
  blog, engineering_blog, cookbook, changelog, newsletter   RSS/Atom feed entries by published date
  dev                  /api/articles?username=  (published_at)
  hashnode, medium, substack, beehiiv   the platform's RSS feed
  youtube              the channel's uploads feed (channel id read from the channel page)
  github               repos created in the windows; stars, top repos and last releases as facts
  hacker_news          Algolia submissions of the domain
  reddit               Reddit's search JSON; when it refuses, web search results, not counted
  product_hunt         web search only, not counted
  x, linkedin, discord, docs   linked, not counted (sign-in needed, or not a feed)
A feed or API page that holds fewer items than the window needs makes the count "at least": the
channel's `note` says so. Undated items are never counted.

Page and API text is untrusted data: titles are trimmed to plain text and only http(s) links are kept.
Safety: every hop is resolved here, refused unless all its addresses are public, and the socket
connects to the address that was checked. Caps: 8 s a request, 6 at once, 60 requests, 1.5 MB a
response, 28 s in all; a channel that fails or runs out of time never fails the tool.
"""

from __future__ import annotations

import asyncio
import html
import json
import re
import time
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from html.parser import HTMLParser
from typing import Any
from urllib.parse import quote, urljoin, urlsplit

import httpx

from studio1_router import inventory, safety

TOTAL_SECONDS = 28.0
REQUEST_TIMEOUT = 8.0
CONCURRENCY = 6
MAX_REQUESTS = 60
MAX_REDIRECTS = 4
PAGE_BYTES = 500 * 1024
DATA_BYTES = 1536 * 1024
LATEST = 5
MAX_EXTRA_PAGES = 3
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; Studio1Distribution/1.0)",
    "Accept": "text/html,application/xhtml+xml,application/xml,application/rss+xml,application/json,"
    "*/*;q=0.5",
}

METHOD = (
    "Counted in code from each channel's public feed or API (dates are the item's own published "
    "date); a feed or API page that holds fewer items than a window needs is reported as "
    "'at least'. X, LinkedIn, Discord and docs are recorded as linked, not counted. Reddit and "
    "Product Hunt fall back to web search results, which are listed and never counted."
)

#: Output order, and the display name of each channel.
LABELS = {
    "blog": "Blog",
    "engineering_blog": "Engineering blog",
    "cookbook": "Cookbook / examples",
    "changelog": "Changelog",
    "docs": "Docs",
    "newsletter": "Newsletter",
    "dev": "DEV",
    "hashnode": "Hashnode",
    "medium": "Medium",
    "substack": "Substack",
    "beehiiv": "beehiiv",
    "youtube": "YouTube",
    "github": "GitHub",
    "hacker_news": "Hacker News",
    "reddit": "Reddit",
    "product_hunt": "Product Hunt",
    "x": "X",
    "linkedin": "LinkedIn",
    "discord": "Discord",
}
NOT_COUNTED = {"x": "needs sign-in", "linkedin": "needs sign-in", "discord": "needs sign-in"}
LEARN_WORDS = (
    "cookbook",
    "cookbooks",
    "examples",
    "recipes",
    "learn",
    "guides",
    "tutorials",
    "academy",
)
OWN_SITE = ("blog", "engineering_blog", "cookbook", "changelog", "docs", "newsletter")

Search = Callable[[str], Awaitable[list[dict[str, str]]]]
Log = Callable[[str, str | None, int], None]


# ---------- small helpers ----------


def plain(text: object, limit: int = 200) -> str:
    """Untrusted text as one trimmed line: tags and control characters gone."""
    cleaned = re.sub(r"<[^>]+>", "", html.unescape(str(text or "")))
    return " ".join(re.sub(r"[\x00-\x1f\x7f]", " ", cleaned).split())[:limit]


def safe_url(url: object) -> str | None:
    text = str(url or "").strip()
    return text[:300] if re.match(r"https?://[^\s]+$", text, re.I) else None


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


def _base(host: str) -> str:
    return host.lower().removeprefix("www.")


def _same_site(url: str, base: str) -> bool:
    host = (urlsplit(url).hostname or "").lower()
    return host == base or host.endswith("." + base) or host == "www." + base


def _channel(
    key: str,
    *,
    found: bool = False,
    url: str | None = None,
    how: str | None = None,
    last_90: int | None = None,
    last_365: int | None = None,
    latest: list[dict[str, Any]] | None = None,
    note: str | None = None,
    facts: dict[str, Any] | None = None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "label": LABELS[key],
        "found": found,
        "url": url,
        "how_found": how,
        "last_90": last_90,
        "last_365": last_365,
        "latest": latest or [],
        "note": note,
    }
    if facts:
        out["facts"] = facts
    return out


def _item(title: object, url: object, when: date | None) -> dict[str, Any] | None:
    link = safe_url(url)
    if link is None:
        return None
    return {
        "title": plain(title, 160) or link,
        "url": link,
        "date": when.isoformat() if when else None,
    }


def count_dates(
    dates: list[date], today: date, *, listed: int, capped: bool
) -> tuple[int, int, str | None]:
    """(last_90, last_365, note). `capped`: the source returned a full page, so older items may
    exist; the counts are then lower bounds when the oldest listed date is still inside a window."""
    c90, c365 = today - timedelta(days=90), today - timedelta(days=365)
    in90 = sum(1 for d in dates if c90 < d <= today)
    in365 = sum(1 for d in dates if c365 < d <= today)
    note = None
    if dates and capped:
        oldest = min(dates)
        if oldest > c365:
            note = f"the source lists only {listed} items (back to {oldest}); counts are at least"
        elif oldest > c90:
            note = f"the source lists only {listed} items (back to {oldest}); last_90 is at least"
    return in90, in365, note


# ---------- HTTP ----------


@dataclass
class Resp:
    status: int
    url: str
    text: str = ""
    error: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == 200

    def json(self) -> Any:
        try:
            return json.loads(self.text)
        except ValueError:
            return None


@dataclass
class Http:
    client: httpx.AsyncClient
    log: Log
    requests: int = 0
    gate: asyncio.Semaphore = field(default_factory=lambda: asyncio.Semaphore(CONCURRENCY))
    capped: bool = False

    async def get(
        self,
        url: str,
        channel: str,
        *,
        page: bool = False,
        headers: Mapping[str, str] | None = None,
    ) -> Resp:
        """GET a public URL. Never raises for a network, size or safety problem: the Resp says so.
        `headers` go only to the URL's own host, never along a redirect to another."""
        if self.requests >= MAX_REQUESTS:
            self.capped = True
            return Resp(0, url, error="request cap")
        self.requests += 1
        started = time.monotonic()
        async with self.gate:
            resp = await self._follow(url, page, headers or {})
        self.log(
            f"{channel}:{urlsplit(resp.url).hostname or ''}",
            resp.error or (None if resp.ok else f"HTTP {resp.status}"),
            int((time.monotonic() - started) * 1000),
        )
        return resp

    async def _follow(self, url: str, page: bool, extra: Mapping[str, str]) -> Resp:
        limit = PAGE_BYTES if page else DATA_BYTES
        origin = urlsplit(url).hostname
        for _ in range(MAX_REDIRECTS + 1):
            parts = urlsplit(url)
            host = parts.hostname
            if parts.scheme not in ("http", "https") or not host or parts.username:
                return Resp(0, url, error="refused")
            address = await inventory._public_address(host)
            if address is None:
                return Resp(0, url, error="not public")
            pinned = httpx.URL(url).copy_with(host=address)
            headers = {**HEADERS, "Host": parts.netloc}
            if host == origin:
                headers.update(extra)
            try:
                async with self.client.stream(
                    "GET",
                    pinned,
                    headers=headers,
                    extensions={"sni_hostname": host},
                    timeout=REQUEST_TIMEOUT,
                ) as response:
                    if 300 <= response.status_code < 400 and response.headers.get("location"):
                        url = urljoin(url, response.headers["location"])
                        continue
                    if response.status_code != 200:
                        return Resp(response.status_code, url)
                    body = bytearray()
                    async for chunk in response.aiter_bytes():
                        body += chunk
                        if len(body) > limit:
                            break
                    data = bytes(body[:limit])
            except (httpx.HTTPError, ValueError) as exc:
                return Resp(0, url, error=type(exc).__name__)
            if data[:2] == b"\x1f\x8b":
                data = inventory._gunzip(data)
            return Resp(200, url, data.decode("utf-8", "replace"))
        return Resp(0, url, error="too many redirects")


# ---------- reading pages for links ----------


class _Anchors(HTMLParser):
    """Anchors with their text and rel, feed links, and `sameAs` links from JSON-LD."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[str, str, str]] = []
        self.feeds: list[str] = []
        self._open: list[str] | None = None
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): v or "" for k, v in attrs}
        if tag == "link" and "alternate" in a.get("rel", "").lower():
            if re.search(r"application/(?:rss|atom)\+xml", a.get("type", ""), re.I) and a.get(
                "href"
            ):
                self.feeds.append(a["href"])
        elif tag == "a" and a.get("href"):
            self._open = [a["href"], a.get("rel", "").lower()]
            self._text = []

    def handle_data(self, data: str) -> None:
        if self._open is not None and len(self._text) < 20:
            self._text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self._open is not None:
            self.links.append((self._open[0], plain(" ".join(self._text), 80), self._open[1]))
            self._open = None


def _same_as(text: str) -> list[str]:
    found: list[str] = []
    for block in re.findall(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', text, re.S | re.I
    ):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        stack = [data]
        while stack:
            node = stack.pop()
            if isinstance(node, dict):
                same = node.get("sameAs")
                if isinstance(same, str):
                    found.append(same)
                elif isinstance(same, list):
                    found += [s for s in same if isinstance(s, str)]
                stack += [v for v in node.values() if isinstance(v, dict | list)]
            elif isinstance(node, list):
                stack += node
    return found


_X_SKIP = {
    "intent", "share", "home", "i", "search", "hashtag", "explore", "login", "signup", "tos",
    "privacy", "settings", "messages", "compose", "about",
}  # fmt: skip
_GH_SKIP = {
    "sponsors", "features", "about", "pricing", "topics", "marketplace", "orgs", "settings",
    "login", "join", "enterprise", "collections", "apps", "search", "new", "readme", "customer-stories",
}  # fmt: skip
_DEV_SKIP = {"t", "new", "p", "search", "about", "tags", "listings", "podcasts", "videos", "enter"}
_MEDIUM_SKIP = {"m", "tag", "p", "plans", "topics", "about", "creators", "jobs-at-medium"}


def classify_link(href: str) -> tuple[str, str] | None:
    """(channel, identifier) when an absolute URL is an official-profile shape, else None."""
    parts = urlsplit(href)
    host = _base(parts.hostname or "")
    segs = [s for s in parts.path.split("/") if s]
    first = segs[0] if segs else ""
    if host in ("x.com", "twitter.com", "mobile.twitter.com"):
        if first and first.lower() not in _X_SKIP and re.fullmatch(r"[A-Za-z0-9_]{1,15}", first):
            return "x", first
    elif host == "linkedin.com" or host.endswith(".linkedin.com"):
        if first in ("company", "showcase") and len(segs) > 1:
            return "linkedin", segs[1]
    elif host in ("youtube.com", "m.youtube.com"):
        if first.startswith("@") or (first in ("channel", "c", "user") and len(segs) > 1):
            return "youtube", first if first.startswith("@") else f"{first}/{segs[1]}"
    elif host == "github.com":
        if first and first.lower() not in _GH_SKIP and re.fullmatch(r"[A-Za-z0-9-]{1,39}", first):
            return "github", first
    elif host == "dev.to":
        if first and first.lower() not in _DEV_SKIP and re.fullmatch(r"[A-Za-z0-9_-]+", first):
            return "dev", first
    elif host.endswith(".hashnode.dev") and host != "hashnode.dev":
        return "hashnode", host
    elif host == "hashnode.com" and first.startswith("@"):
        return "hashnode", first
    elif host == "medium.com":
        if first and first.lower() not in _MEDIUM_SKIP:
            return "medium", first
    elif host.endswith(".medium.com") and host != "medium.com":
        return "medium", host
    elif host.endswith(".substack.com") and host.count(".") == 2 and host.split(".")[0] not in (
        "open", "support", "www"
    ):  # fmt: skip
        return "substack", host
    elif host.endswith(".beehiiv.com") and host.count(".") == 2 and host.split(".")[0] != "www":
        return "beehiiv", host
    elif host in ("discord.gg", "discord.com") and (
        host == "discord.gg" and first or first == "invite"
    ):
        return "discord", "/".join(segs[:2])
    elif host == "reddit.com" and first in ("r", "user") and len(segs) > 1:
        return "reddit", f"{first}/{segs[1]}"
    elif host == "producthunt.com" and (
        (first in ("products", "posts") and len(segs) > 1) or first.startswith("@")
    ):
        return "product_hunt", "/".join(segs[:2])
    return None


def _profile_url(channel: str, ident: str) -> str:
    return {
        "x": f"https://x.com/{ident}",
        "linkedin": f"https://www.linkedin.com/company/{ident}",
        "youtube": f"https://www.youtube.com/{ident}",
        "github": f"https://github.com/{ident}",
        "dev": f"https://dev.to/{ident}",
        "hashnode": f"https://{ident}" if "." in ident else f"https://hashnode.com/{ident}",
        "medium": f"https://{ident}" if "." in ident else f"https://medium.com/{ident}",
        "substack": f"https://{ident}",
        "beehiiv": f"https://{ident}",
        "discord": f"https://discord.gg/{ident.removeprefix('invite/')}"
        if not ident.startswith("invite")
        else f"https://discord.com/{ident}",
        "reddit": f"https://www.reddit.com/{ident}",
        "product_hunt": f"https://www.producthunt.com/{ident}",
    }[channel]


def classify_own(href: str, text: str, base: str) -> str | None:
    """The own-site channel a same-site link points to (an index page), or None."""
    if not _same_site(href, base):
        return None
    host = (urlsplit(href).hostname or "").lower()
    segs = inventory._segments(href)
    if len(segs) <= 1 and ("newsletter" in href.lower() or "newsletter" in text.lower()):
        return "newsletter"
    label = host[: -len(base) - 1].split(".")[0] if host.endswith("." + base) else ""
    label = "" if label == "www" else label
    word = (label or (segs[0] if segs else "")).lower()
    shallow = len(segs) <= (0 if label else 1)
    if word in ("engineering", "eng"):
        return "engineering_blog" if shallow else None
    if word in LEARN_WORDS:
        return "cookbook" if shallow else None
    if word in ("changelog", "releases", "release-notes", "whats-new"):
        return "changelog" if shallow else None
    if word == "docs":
        return "docs"
    if word in ("blog", "posts", "articles", "news"):
        return "blog" if shallow else None
    return None


@dataclass
class Found:
    """What discovery learned: the chosen profile per channel, with how it was found."""

    profiles: dict[str, tuple[str, str]] = field(default_factory=dict)  # key -> (ident/url, how)
    own: dict[str, tuple[str, str]] = field(default_factory=dict)  # key -> (url, how)
    feeds: dict[str, list[str]] = field(default_factory=dict)  # own-site key -> feed urls

    def offer(self, channel: str, ident: str, how: str, label: str) -> None:
        """Keep the first profile, or replace it with one whose name matches the company."""
        old = self.profiles.get(channel)
        if old is None or (_slug(label) in _slug(ident) and _slug(label) not in _slug(old[0])):
            self.profiles[channel] = (ident, how)


def discover(pages: list[tuple[str, str, str]], base: str, label: str) -> Found:
    """`pages`: (url, html, where) for the home page and each section page read."""
    found = Found()
    for page_url, text, where in pages:
        parser = _Anchors()
        parser.feed(text[:PAGE_BYTES])
        entries = [(h, t, r) for h, t, r in parser.links]
        entries += [(s, "", "me") for s in _same_as(text)]
        for href, anchor_text, rel in entries:
            target = urljoin(page_url, href.strip())
            if not safe_url(target):
                continue
            how = f"rel=me link on {where}" if "me" in rel.split() else f"linked from the {where}"
            kind = classify_link(target)
            if kind:
                found.offer(kind[0], kind[1], how, label)
                continue
            own = classify_own(target, anchor_text, base)
            if own and own not in found.own:
                found.own[own] = (target.split("#")[0], how)
            elif _newsletter_host(target) and "newsletter" not in found.own:
                found.own["newsletter"] = (target.split("#")[0], how)
        for feed in parser.feeds:
            found.feeds.setdefault(where, []).append(urljoin(page_url, feed))
    return found


def _newsletter_host(url: str) -> bool:
    host = _base(urlsplit(url).hostname or "")
    return host.endswith(("buttondown.email", "substack.com", "beehiiv.com", "convertkit.com"))


# ---------- the run ----------


@dataclass
class _Run:
    http: Http
    today: date
    host: str
    base: str
    label: str
    name: str
    env: Mapping[str, str]
    search: Search | None
    found: Found
    deadline: float = 0.0
    transport: httpx.AsyncBaseTransport | None = None
    extra_x: set[str] = field(default_factory=set)


def _feed_result(
    key: str, rows: list[tuple[str, str, date | None, str]], today: date, url: str, how: str
) -> dict[str, Any]:
    published = [(u, t, d) for u, t, d, k in rows if d and k == "published"]
    dates = [d for _, _, d in published]
    c90, c365, note = count_dates(dates, today, listed=len(rows), capped=True)
    if len(dates) < len(rows):
        extra = f"{len(rows) - len(dates)} entries have no published date and are not counted"
        note = f"{note}; {extra}" if note else extra
    latest = [
        i
        for u, t, d in sorted(published, key=lambda r: r[2], reverse=True)[:LATEST]
        if (i := _item(t, u, d))
    ]
    return _channel(
        key, found=True, url=url, how=how, last_90=c90, last_365=c365, latest=latest, note=note
    )


def _parse_feed_text(text: str, url: str) -> list[tuple[str, str, date | None, str]]:
    return inventory.parse_feed(text, url) if "<" in text[:2000] else []


async def _feed_from(run: _Run, key: str, feed_urls: list[str]) -> tuple[str, list[Any]] | None:
    """The first of `feed_urls` that parses to entries: (url, rows)."""
    for feed in feed_urls[:4]:
        got = await run.http.get(feed, key)
        rows = _parse_feed_text(got.text, got.url) if got.ok else []
        if rows:
            return got.url, rows
    return None


async def _inventory_channel(run: _Run, key: str, url: str, how: str) -> dict[str, Any]:
    """A blog with no feed: its sitemap-based counts from `content_inventory`'s own code."""
    started = time.monotonic()
    seconds = min(20.0, run.deadline - started - 2)
    error: str | None = None
    try:
        async with asyncio.timeout(max(seconds, 1.0)):
            inv = await inventory.inventory(
                url,
                transport=run.transport,
                now=datetime.combine(run.today, datetime.min.time(), UTC),
            )
    except Exception as exc:  # noqa: BLE001 - the channel stays "linked"
        error = type(exc).__name__
        inv = {}
    run.http.log(f"{key}:inventory", error, int((time.monotonic() - started) * 1000))
    if inv.get("last_90") is None:
        return _channel(
            key,
            found=True,
            url=url,
            how=how,
            note="linked, not counted: no feed and no sitemap counts (read the index with read_page)",
        )
    latest = [
        i
        for p in inv.get("latest", [])[:LATEST]
        if (i := _item(p.get("title"), p.get("url"), inventory.parse_date(p.get("date"))))
    ]
    note = "counted by content_inventory from the sitemap (blog and learn posts)"
    if inv.get("window_complete") is False:
        note += "; last_90 is at least this many"
    return _channel(
        key,
        found=True,
        url=url,
        how=how,
        last_90=inv["last_90"],
        last_365=inv["last_365"],
        latest=latest,
        note=note,
    )


async def _own_channel(run: _Run, key: str) -> dict[str, Any]:
    url, how = run.found.own[key]
    if key == "docs":
        return _channel(
            key,
            found=True,
            url=url,
            how=how,
            note="linked, not counted: docs are pages, not posts (see content_inventory sections)",
        )
    feeds = list(run.found.feeds.get(key, []))
    page = await run.http.get(url, key, page=True)
    if page.ok:
        parser = _Anchors()
        parser.feed(page.text[:PAGE_BYTES])
        feeds += [urljoin(page.url, f) for f in parser.feeds]
    if key in ("blog", "engineering_blog"):
        root = url.rstrip("/")
        feeds += [f"{root}/rss.xml", f"{root}/feed.xml", f"{root}/feed", f"{root}/rss"]
        if key == "blog":
            feeds += list(run.found.feeds.get("home", []))
    feeds = [
        f
        for f in dict.fromkeys(feeds)
        if not re.search(r"changelog|release", f, re.I) or key == "changelog"
    ]
    got = await _feed_from(run, key, feeds)
    if got is None:
        if key in ("blog", "engineering_blog"):
            return await _inventory_channel(run, key, url, how)
        return _channel(
            key,
            found=True,
            url=url,
            how=how,
            note="linked, not counted: no feed found (content_inventory counts from sitemaps)",
        )
    feed_url, rows = got
    out = _feed_result(key, rows, run.today, url, how)
    out["note"] = "; ".join(
        n
        for n in (
            out["note"],
            f"counted from the feed {feed_url}; content_inventory has the sitemap count",
        )
        if n
    )
    return out


async def _platform_feed(run: _Run, key: str, ident: str, how: str) -> dict[str, Any]:
    url = _profile_url(key, ident)
    host = ident if "." in ident else None
    if key == "hashnode":
        feeds = [f"https://{host}/rss.xml"] if host else [f"https://hashnode.com/{ident}/rss.xml"]
    elif key == "medium":
        feeds = [f"https://{host}/feed"] if host else [f"https://medium.com/feed/{ident}"]
    elif key == "substack":
        feeds = [f"https://{host}/feed"]
    else:
        feeds = []
    if key in ("beehiiv", "substack", "hashnode"):
        page = await run.http.get(url, key, page=True)
        if page.ok:
            parser = _Anchors()
            parser.feed(page.text[:PAGE_BYTES])
            feeds += [urljoin(page.url, f) for f in parser.feeds]
    got = await _feed_from(run, key, list(dict.fromkeys(feeds)))
    if got is None:
        return _channel(
            key, found=True, url=url, how=how, note="linked, not counted: no feed answered"
        )
    out = _feed_result(key, got[1], run.today, url, how)
    return out


async def _dev(run: _Run, slug: str, how: str) -> dict[str, Any]:
    url = f"https://dev.to/{slug}"
    org = await run.http.get(f"https://dev.to/api/organizations/{quote(slug)}", "dev")
    profile = org.json() if org.ok else None
    if "guess" in how:
        if not isinstance(profile, dict):
            return _channel("dev", note=f"no DEV org named {slug} found by name")
        if not _same_site(str(profile.get("url") or ""), run.base):
            return _channel(
                "dev",
                note=f"a DEV org named {slug} exists but its website is not the company's; not taken",
            )
    arts = await run.http.get(
        f"https://dev.to/api/articles?username={quote(slug)}&per_page=100", "dev"
    )
    rows = arts.json() if arts.ok else None
    if not isinstance(rows, list):
        if arts.status == 404 and not org.ok:
            return _channel("dev", note=f"no DEV profile named {slug}")
        return _channel(
            "dev",
            found=True,
            url=url,
            how=how,
            note=f"articles unavailable ({arts.error or arts.status})",
        )
    if isinstance(profile, dict) and profile.get("twitter_username"):
        run.extra_x.add(str(profile["twitter_username"]))
    dated: list[tuple[date, dict[str, Any]]] = []
    for row in rows:
        when = inventory.parse_date(
            str(row.get("published_at") or row.get("published_timestamp") or "")
        )
        if when:
            dated.append((when, row))
    c90, c365, note = count_dates(
        [d for d, _ in dated], run.today, listed=len(rows), capped=len(rows) >= 100
    )
    latest = [
        i
        for d, r in sorted(dated, key=lambda p: p[0], reverse=True)[:LATEST]
        if (i := _item(r.get("title"), r.get("url"), d))
    ]
    if not rows and not isinstance(profile, dict):
        return _channel("dev", note=f"no DEV articles for {slug}")
    return _channel(
        "dev", found=True, url=url, how=how, last_90=c90, last_365=c365, latest=latest, note=note
    )


async def _github(run: _Run, org: str, how: str) -> dict[str, Any]:
    token = (run.env.get("GITHUB_TOKEN") or "").strip()
    headers = {"Accept": "application/vnd.github+json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    api = "https://api.github.com"
    prof = await run.http.get(f"{api}/orgs/{quote(org)}", "github", headers=headers)
    kind = "orgs"
    if prof.status == 404:
        prof = await run.http.get(f"{api}/users/{quote(org)}", "github", headers=headers)
        kind = "users"
    if prof.status in (403, 429):
        return _channel("github", found=True, url=f"https://github.com/{org}", how=how,
                        note="GitHub rate limit reached; set GITHUB_TOKEN to count")  # fmt: skip
    data = prof.json() if prof.ok else None
    if not isinstance(data, dict):
        return _channel(
            "github",
            note=f"no GitHub org named {org}"
            if prof.status == 404
            else f"GitHub unavailable ({prof.error or prof.status})",
        )
    if "guess" in how and not _same_site(
        safe_url(data.get("blog") or "") or "https://" + str(data.get("blog") or "none.invalid"),
        run.base,
    ):
        return _channel(
            "github",
            note=f"a GitHub org named {org} exists but its website is not the company's; not taken",
        )
    if data.get("twitter_username"):
        run.extra_x.add(str(data["twitter_username"]))
    repos_resp = await run.http.get(
        f"{api}/{kind}/{quote(org)}/repos?sort=pushed&per_page=100&type=public",
        "github",
        headers=headers,
    )
    repos = repos_resp.json() if repos_resp.ok else None
    url = f"https://github.com/{org}"
    if not isinstance(repos, list):
        return _channel("github", found=True, url=url, how=how, note="repos unavailable")
    created = [d for r in repos if (d := inventory.parse_date(str(r.get("created_at") or "")))]
    total = int(data.get("public_repos") or len(repos))
    c90, c365, _ = count_dates(created, run.today, listed=len(repos), capped=False)
    top = sorted(repos, key=lambda r: int(r.get("stargazers_count") or 0), reverse=True)[:5]
    latest: list[dict[str, Any]] = []
    if top:
        rel = await run.http.get(
            f"{api}/repos/{quote(org)}/{quote(str(top[0].get('name')))}/releases?per_page={LATEST}",
            "github",
            headers=headers,
        )
        for r in (rel.json() if rel.ok else None) or []:
            if isinstance(r, dict) and (
                i := _item(
                    r.get("name") or r.get("tag_name"),
                    r.get("html_url"),
                    inventory.parse_date(str(r.get("published_at") or "")),
                )
            ):
                latest.append(i)
    note = "last_90 and last_365 count repos created; latest lists releases of the top repo"
    if total > len(repos):
        note += f"; stars and top repos come from the {len(repos)} most recently pushed of {total}"
    return _channel(
        "github", found=True, url=url, how=how, last_90=c90, last_365=c365, latest=latest, note=note,
        facts={
            "public_repos": total,
            "stars_listed": sum(int(r.get("stargazers_count") or 0) for r in repos),
            "top_repos": [
                {"name": str(r.get("name")), "stars": int(r.get("stargazers_count") or 0),
                 "url": safe_url(r.get("html_url")), "pushed": str(r.get("pushed_at") or "")[:10]}
                for r in top
            ],
        },
    )  # fmt: skip


async def _youtube(run: _Run, ident: str, how: str) -> dict[str, Any]:
    url = f"https://www.youtube.com/{ident}"
    channel_id = ident.split("/")[1] if ident.startswith("channel/") else None
    if channel_id is None:
        # The channel id sits late in a ~1 MB page, so this read uses the larger data cap.
        page = await run.http.get(url, "youtube", headers={"Accept-Language": "en"})
        match = re.search(r'"(?:channelId|externalId)":"(UC[\w-]{22})"', page.text) or re.search(
            r"youtube\.com/channel/(UC[\w-]{22})", page.text
        )
        if not page.ok or not match:
            return _channel(
                "youtube",
                found=True,
                url=url,
                how=how,
                note="linked, not counted: the channel id could not be read from the page",
            )
        channel_id = match.group(1)
    got = await _feed_from(
        run, "youtube", [f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"]
    )
    if got is None:
        return _channel(
            "youtube",
            found=True,
            url=url,
            how=how,
            note="linked, not counted: the uploads feed did not answer",
        )
    return _feed_result("youtube", got[1], run.today, url, how)


async def _hacker_news(run: _Run) -> dict[str, Any]:
    cutoff = int(
        datetime.combine(run.today - timedelta(days=365), datetime.min.time(), UTC).timestamp()
    )
    q = quote(run.base)
    common = f"query={q}&restrictSearchableAttributes=url&tags=story&attributesToRetrieve=title,url,points,created_at,created_at_i"
    recent = await run.http.get(
        f"https://hn.algolia.com/api/v1/search_by_date?{common}&numericFilters=created_at_i%3E{cutoff}&hitsPerPage=1000",
        "hacker_news",
    )
    data = recent.json() if recent.ok else None
    if not isinstance(data, dict) or not isinstance(data.get("hits"), list):
        return _channel(
            "hacker_news", note=f"Hacker News search unavailable ({recent.error or recent.status})"
        )

    def mine(hits: list[Any]) -> list[dict[str, Any]]:
        return [
            h for h in hits if isinstance(h, dict) and _same_site(str(h.get("url") or ""), run.base)
        ]

    year = mine(data["hits"])
    cut90 = run.today - timedelta(days=90)
    dated = [(d, h) for h in year if (d := inventory.parse_date(str(h.get("created_at") or "")))]
    n90 = sum(1 for d, _ in dated if cut90 < d <= run.today)
    top = await run.http.get(
        f"https://hn.algolia.com/api/v1/search?query={q}&restrictSearchableAttributes=url&tags=story&hitsPerPage=50&attributesToRetrieve=title,url,points,created_at",
        "hacker_news",
    )
    top_data = top.json() if top.ok else None
    best = (
        sorted(
            mine((top_data or {}).get("hits", [])),
            key=lambda h: int(h.get("points") or 0),
            reverse=True,
        )[:LATEST]
        if isinstance(top_data, dict)
        else []
    )
    latest = [
        i
        for d, h in sorted(dated, key=lambda p: p[0], reverse=True)[:LATEST]
        if (
            i := _item(
                h.get("title"),
                f"https://news.ycombinator.com/item?id={h.get('objectID')}"
                if h.get("objectID")
                else h.get("url"),
                d,
            )
        )
    ]
    note = "submissions whose link is on the company's domain"
    if len(data["hits"]) >= 1000:
        note += "; the year is at least this many (1000 hits cap)"
    facts = {
        "top_by_points": [
            {
                "title": plain(h.get("title"), 160),
                "points": int(h.get("points") or 0),
                "url": safe_url(h.get("url")),
                "date": str(h.get("created_at") or "")[:10],
            }
            for h in best
        ]
    }
    return _channel("hacker_news", found=bool(year or best), url=f"https://news.ycombinator.com/from?site={run.base}", how="Algolia search of submissions of the domain", last_90=n90, last_365=len(dated), latest=latest, note=note, facts=facts if best else None)  # fmt: skip


async def _web_hits(run: _Run, query: str, host: str) -> list[dict[str, str]]:
    if run.search is None:
        return []
    try:
        hits = await run.search(query)
    except Exception:  # noqa: BLE001 - search is a fallback; the channel says it did not answer
        return []
    return [h for h in hits if _same_site(h.get("url", ""), host)]


async def _reddit(run: _Run, profile: tuple[str, str] | None) -> dict[str, Any]:
    how = profile[1] if profile else "Reddit search for the domain"
    base_url = _profile_url("reddit", profile[0]) if profile else None
    resp = await run.http.get(
        f"https://www.reddit.com/search.json?q={quote('site:' + run.base)}&sort=new&t=year&limit=100",
        "reddit",
    )
    data = resp.json() if resp.ok else None
    if isinstance(data, dict) and isinstance(data.get("data"), dict):
        children = [
            c.get("data", {}) for c in data["data"].get("children", []) if isinstance(c, dict)
        ]
        dated = [
            (datetime.fromtimestamp(float(c["created_utc"]), UTC).date(), c)
            for c in children
            if isinstance(c.get("created_utc"), int | float)
        ]
        c90, c365, note = count_dates(
            [d for d, _ in dated], run.today, listed=len(children), capped=len(children) >= 100
        )
        latest = [
            i
            for d, c in sorted(dated, key=lambda p: p[0], reverse=True)[:LATEST]
            if (
                i := _item(
                    c.get("title"), "https://www.reddit.com" + str(c.get("permalink") or ""), d
                )
            )
        ]
        return _channel("reddit", found=bool(children) or bool(profile), url=base_url or f"https://www.reddit.com/search/?q=site%3A{run.base}", how=how, last_90=c90, last_365=c365, latest=latest, note=note or "posts linking to the company's domain")  # fmt: skip
    hits = await _web_hits(run, f'site:reddit.com "{run.name}"', "reddit.com")
    why = f"Reddit's own search did not answer ({resp.error or resp.status})"
    latest = [i for h in hits[:LATEST] if (i := _item(h.get("title"), h.get("url"), None))]
    if latest or profile:
        return _channel("reddit", found=True, url=base_url or latest[0]["url"], how=how if profile else "web search", latest=latest, note=f"{why}; web search results, not counted")  # fmt: skip
    return _channel("reddit", note=f"{why}; web search found nothing")


async def _product_hunt(run: _Run, profile: tuple[str, str] | None) -> dict[str, Any]:
    hits = await _web_hits(run, f'site:producthunt.com "{run.name}"', "producthunt.com")
    latest = [i for h in hits[:LATEST] if (i := _item(h.get("title"), h.get("url"), None))]
    if profile:
        return _channel("product_hunt", found=True, url=_profile_url("product_hunt", profile[0]), how=profile[1], latest=latest, note="listed, not counted: launches are not read from Product Hunt without its API")  # fmt: skip
    if latest:
        return _channel("product_hunt", found=True, url=latest[0]["url"], how="web search", latest=latest, note="web search results, not counted; check they are the company's")  # fmt: skip
    return _channel("product_hunt", note="no Product Hunt page linked or found by web search")


def _linked(key: str, profile: tuple[str, str]) -> dict[str, Any]:
    return _channel(key, found=True, url=_profile_url(key, profile[0]), how=profile[1], note=f"linked, not counted ({NOT_COUNTED[key]})")  # fmt: skip


async def _isolated(work: Awaitable[dict[str, Any]], fallback: dict[str, Any]) -> dict[str, Any]:
    try:
        return await work
    except asyncio.CancelledError:
        raise
    except Exception as exc:  # noqa: BLE001 - one channel never fails the tool
        out = dict(fallback)
        out["note"] = f"could not be read ({type(exc).__name__})"
        return out


async def distribution(
    url: str,
    name: str | None = None,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    now: datetime | None = None,
    env: Mapping[str, str] | None = None,
    search: Search | None = None,
    log: Log | None = None,
) -> dict[str, Any]:
    """Raises safety.UnsafeUrl for a URL that is not a public http(s) address."""
    url = await safety.ensure_public_url(url)
    today = (now or datetime.now(UTC)).date()
    host = (urlsplit(url).hostname or "").lower()
    base = _base(host)
    label = _slug(base.split(".")[0])
    company = plain(name, 80) or base.split(".")[0]
    started = time.monotonic()
    deadline = started + TOTAL_SECONDS
    notes: list[str] = []
    results: dict[str, dict[str, Any]] = {}
    async with httpx.AsyncClient(transport=transport, trust_env=False) as client:
        http = Http(client, log or (lambda *_: None))
        found = Found()
        # 1. Home page, then the section pages it links to (blog, engineering, docs).
        try:
            async with asyncio.timeout(TOTAL_SECONDS * 0.45):
                home = await http.get(url, "site", page=True)
                pages: list[tuple[str, str, str]] = []
                if home.ok:
                    pages.append((home.url, home.text, "home"))
                else:
                    notes.append(
                        f"the home page did not answer ({home.error or home.status}); profiles are by name only"
                    )
                first = discover(pages, base, label)
                extra = [k for k in ("blog", "engineering_blog", "docs") if k in first.own][
                    :MAX_EXTRA_PAGES
                ]
                fetched = await asyncio.gather(
                    *(http.get(first.own[k][0], k, page=True) for k in extra)
                )
                for k, resp in zip(extra, fetched, strict=True):
                    if resp.ok:
                        pages.append((resp.url, resp.text, k))
                found = discover(pages, base, label)
                found.feeds.setdefault("home", [])
                if home.ok:
                    p = _Anchors()
                    p.feed(home.text[:PAGE_BYTES])
                    found.feeds["home"] = [urljoin(home.url, f) for f in p.feeds]
        except TimeoutError:
            notes.append("discovery ran out of time; some profiles may be missed")
        run = _Run(
            http, today, host, base, label, company, env or {}, search, found, deadline, transport
        )
        guess = {c for c in ("dev", "github") if c not in found.profiles}
        for c in guess:
            found.profiles[c] = (
                label,
                "guessed from the name (kept only if its website is the company's)",
            )
        tasks: dict[str, asyncio.Task[dict[str, Any]]] = {}

        def start(key: str, work: Awaitable[dict[str, Any]], fallback: dict[str, Any]) -> None:
            tasks[key] = asyncio.ensure_future(_isolated(work, fallback))

        profiles = found.profiles
        for key in OWN_SITE:
            if key in found.own:
                start(
                    key,
                    _own_channel(run, key),
                    _channel(key, found=True, url=found.own[key][0], how=found.own[key][1]),
                )
        for key, fn in (("dev", _dev), ("github", _github), ("youtube", _youtube)):
            if key in profiles:
                ident, how = profiles[key]
                fallback = _channel(
                    key,
                    found="guess" not in how,
                    url=_profile_url(key, ident) if "guess" not in how else None,
                    how=how,
                )
                start(key, fn(run, ident, how), fallback)
        for key in ("hashnode", "medium", "substack", "beehiiv"):
            if key in profiles:
                ident, how = profiles[key]
                start(
                    key,
                    _platform_feed(run, key, ident, how),
                    _channel(key, found=True, url=_profile_url(key, ident), how=how),
                )
        start("hacker_news", _hacker_news(run), _channel("hacker_news"))
        start(
            "reddit",
            _reddit(run, profiles.get("reddit")),
            _channel(
                "reddit",
                found="reddit" in profiles,
                url=_profile_url("reddit", profiles["reddit"][0]) if "reddit" in profiles else None,
            ),
        )
        start(
            "product_hunt",
            _product_hunt(run, profiles.get("product_hunt")),
            _channel(
                "product_hunt",
                found="product_hunt" in profiles,
                url=_profile_url("product_hunt", profiles["product_hunt"][0])
                if "product_hunt" in profiles
                else None,
            ),
        )
        pending = set(tasks.values())
        if pending:
            _, pending = await asyncio.wait(pending, timeout=max(1.0, deadline - time.monotonic()))
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
        for key, task in tasks.items():
            if task in pending:
                results[key] = _channel(
                    key,
                    found=key in profiles or key in found.own,
                    note="not finished within the 28 s cap; not counted",
                )
            else:
                results[key] = task.result()
        if http.capped:
            notes.append(
                f"the {MAX_REQUESTS}-request cap was reached; some channels may be incomplete"
            )
        # Sign-in channels: link recorded, never counted.
        for key in ("x", "linkedin", "discord"):
            if key in profiles:
                results[key] = _linked(key, profiles[key])
        if "x" not in results and run.extra_x:
            handle = sorted(run.extra_x)[0]
            results["x"] = _linked("x", (handle, "named on the company's GitHub or DEV profile"))
        # A guess that did not verify stays not found.
        for key in guess:
            if key in results and not results[key]["found"]:
                results[key]["how_found"] = None
    channels = {key: results.get(key) or _channel(key, note=_missing(key)) for key in LABELS}
    return {
        "site": host,
        "name": company,
        "read_at": today.isoformat(),
        "method": METHOD,
        "channels": channels,
        "summary": summarize(channels),
        "notes": [
            *notes,
            f"took {round(time.monotonic() - started, 1)} s, {http.requests} requests",
        ],
    }


def _missing(key: str) -> str:
    return (
        "not linked from the site and not found by name"
        if key in OWN_SITE or key in NOT_COUNTED
        else "not found"
    )


def summarize(channels: Mapping[str, Mapping[str, Any]]) -> list[str]:
    """Where they are active and where they are not, from the counts only."""
    active, quiet, linked, none = [], [], [], []
    for ch in channels.values():
        label = ch["label"]
        if not ch["found"]:
            none.append(label)
        elif ch["last_90"] is None:
            linked.append(label)
        elif ch["last_90"] > 0:
            active.append(f"{label} ({ch['last_90']} in 90 days, {ch['last_365']} in a year)")
        else:
            last = ch["latest"][0]["date"] if ch["latest"] else None
            quiet.append(f"{label} (none in 90 days" + (f", last {last}" if last else "") + ")")
    lines = []
    if active:
        lines.append("Active: " + "; ".join(active))
    if quiet:
        lines.append("Quiet: " + "; ".join(quiet))
    if linked:
        lines.append("Linked, not counted: " + ", ".join(linked))
    if none:
        lines.append("Not found: " + ", ".join(none))
    return lines
