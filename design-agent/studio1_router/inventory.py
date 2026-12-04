"""What a company publishes, counted from its sitemaps and feeds. No model, no paid provider.

Discovery (stops at the caps below): robots.txt `Sitemap:` lines, /sitemap.xml and
/sitemap_index.xml, sitemap indexes followed recursively (`.xml.gz` supported), then feeds: the
`<link rel="alternate">` RSS/Atom links on the home page and the blog index, then common paths.
A `blog.<host>` subdomain counts when the home page links to it.

Sections are named by the first path segment (a leading two-letter locale is skipped) or by the
subdomain label: blog (blog, posts, articles, news, engineering), learn (learn, guides, tutorials,
academy, cookbook), docs, changelog (changelog, releases, release-notes), customers (customers,
case-studies, stories), comparisons (compare, vs, alternatives, or a slug containing "-vs-"),
integrations, glossary. Section counts come from sitemaps.

Posts are blog + learn items: feed entries and sitemap URLs under those sections, deduped by
normalized URL. A post's date is, in this order, the feed's published date ("published"), a date in
the URL path ("path"), the sitemap's lastmod ("modified"). Windows and months count published and
path dates only; modified-based counts are reported apart and never mixed in.

Post type comes from the title only ("by title"), by these rules on the lowercased title:
  tutorial      how to, build(ing), tutorial, guide, step-by-step, getting started, "with/using X"
  comparison    vs, versus, alternative(s), compared, "best ... for"
  announcement  introducing, announcing, launch, now available, new, raises, series A-D, funding
  customer      case study, customer, "how X uses"
  research      benchmark, eval(s), evaluation, research, paper, report, state of
  changelog     changelog, release notes, what's new, a version number
  other         no rule matches, or more than one type matches (ambiguous).

Every hop is resolved here, refused unless all its addresses are public, and the socket connects
to the address that was checked. Caps: 15 files, 3 MB each, 50,000 URLs, 25 s in all.
"""

from __future__ import annotations

import asyncio
import contextlib
import html
import json
import re
import time
import zlib
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx

from studio1_router import safety

MAX_FILES = 15
MAX_SITEMAP_FILES = 9
MAX_BYTES = 3 * 1024 * 1024
MAX_URLS = 50_000
BUDGET_SECONDS = 25.0
FILE_TIMEOUT = 8.0
MAX_PAGES = 25
PAGE_BYTES = 200 * 1024
PAGE_CONCURRENCY = 6
#: Seconds of the budget kept back from the page pass for building the report.
RESERVE_SECONDS = 3.0
MAX_REDIRECTS = 4
LATEST = 30
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; Studio1ContentInventory/1.0)",
    "Accept": "text/html,application/xhtml+xml,application/xml,application/rss+xml,*/*;q=0.5",
}

SECTIONS = {
    "blog": ("blog", "posts", "articles", "news", "engineering"),
    "learn": ("learn", "guides", "tutorials", "academy", "cookbook"),
    "docs": ("docs",),
    "changelog": ("changelog", "releases", "release-notes"),
    "customers": ("customers", "case-studies", "stories"),
    "comparisons": ("compare", "vs", "alternatives"),
    "integrations": ("integrations",),
    "glossary": ("glossary",),
}
_SEGMENT_SECTION = {word: name for name, words in SECTIONS.items() for word in words}
POST_SECTIONS = ("blog", "learn")
_NOT_POSTS = {
    "page",
    "tag",
    "tags",
    "category",
    "categories",
    "author",
    "authors",
    "topic",
    "topics",
}
FEED_PATHS = (
    "/rss.xml",
    "/feed.xml",
    "/atom.xml",
    "/feed",
    "/blog/rss.xml",
    "/blog/feed.xml",
    "/blog/feed",
)
DATED_KINDS = ("published", "path", "page")
TYPES = ("tutorial", "comparison", "announcement", "customer", "research", "changelog", "other")

_TYPE_RULES: dict[str, re.Pattern[str]] = {
    "tutorial": re.compile(
        r"(?i:\bhow to\b|\bbuild(?:ing)?\b|\btutorial\b|\bguide\b|step-by-step"
        r"|getting started)|\b(?:[Ww]ith|[Uu]sing) [A-Z0-9]"
    ),
    "comparison": re.compile(
        r"\bvs\.?(?=\W|$)|\bversus\b|\balternatives?\b|\bcompared\b|\bbest\b.*\bfor\b", re.I
    ),
    "announcement": re.compile(
        r"\bintroducing\b|\bannouncing\b|\blaunch|now available|\bnew\b|\braises\b"
        r"|\bseries [a-d]\b|\bfunding\b",
        re.I,
    ),
    "customer": re.compile(r"case stud(?:y|ies)|\bcustomers?\b|\bhow (?!to\b)\S.* uses?\b", re.I),
    "research": re.compile(
        r"\bbenchmarks?\b|\bevals?\b|\bevaluation\b|\bresearch\b|\bpaper\b|\breport\b|state of",
        re.I,
    ),
    "changelog": re.compile(
        r"\bchangelog\b|release notes|what's new|\bv?\d+\.\d+(?:\.\d+)?\b", re.I
    ),
}


def classify(title: str) -> str:
    """The post's type by its title; ambiguous or unmatched titles are "other"."""
    matched = [t for t, rule in _TYPE_RULES.items() if rule.search(title)]
    return matched[0] if len(matched) == 1 else "other"


# ---------- parsing ----------


def _loc_blocks(xml: str, tag: str) -> list[tuple[str, str | None]]:
    out = []
    for block in re.findall(rf"<{tag}\b[^>]*>(.*?)</{tag}>", xml, re.S | re.I):
        loc = re.search(r"<loc>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</loc>", block, re.S | re.I)
        if not loc:
            continue
        mod = re.search(r"<lastmod>\s*(.*?)\s*</lastmod>", block, re.S | re.I)
        out.append((html.unescape(loc.group(1).strip()), mod.group(1) if mod else None))
    return out


def parse_date(raw: str | None) -> date | None:
    if not raw:
        return None
    raw = html.unescape(raw).strip()
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        # A date or time with no zone is taken as written; astimezone would read it as local time.
        return parsed.date() if parsed.tzinfo is None else parsed.astimezone(UTC).date()
    except ValueError:
        pass
    try:
        return parsedate_to_datetime(raw).astimezone(UTC).date()
    except (TypeError, ValueError, IndexError):
        return None


_PATH_DATE = re.compile(r"(?<!\d)(20\d\d)[/-](0[1-9]|1[0-2])(?:[/-](0[1-9]|[12]\d|3[01]))?(?!\d)")


def path_date(url: str) -> date | None:
    match = _PATH_DATE.search(urlsplit(url).path)
    if not match:
        return None
    try:
        return date(int(match[1]), int(match[2]), int(match[3] or 1))
    except ValueError:
        return None


def _tag_text(block: str, tag: str) -> str:
    m = re.search(
        rf"<{tag}\b[^>]*>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</{tag}>", block, re.S | re.I
    )
    return html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip() if m else ""


def parse_feed(xml: str, base: str) -> list[tuple[str, str, date | None, str]]:
    """(url, title, date, kind) per RSS item or Atom entry; kind is published or modified."""
    rows = []
    for block in re.findall(r"<(?:item|entry)\b[^>]*>(.*?)</(?:item|entry)>", xml, re.S | re.I):
        link = _tag_text(block, "link")
        if not link:
            for tag in re.findall(r"<link\b[^>]*>", block, re.I):
                href = re.search(r'href=["\']([^"\']+)', tag)
                if href and "self" not in tag and "enclosure" not in tag:
                    link = html.unescape(href.group(1))
                    break
        if not link:
            continue
        published = parse_date(
            _tag_text(block, "pubDate")
            or _tag_text(block, "published")
            or _tag_text(block, "dc:date")
        )
        modified = None if published else parse_date(_tag_text(block, "updated"))
        rows.append(
            (
                urljoin(base, link),
                _tag_text(block, "title"),
                published or modified,
                "published" if published else "modified",
            )
        )
    return rows


class _Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.feeds: list[str] = []
        self.anchors: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): v or "" for k, v in attrs}
        if tag == "link" and "alternate" in a.get("rel", "").lower():
            if re.search(r"application/(?:rss|atom)\+xml", a.get("type", ""), re.I) and a.get(
                "href"
            ):
                self.feeds.append(a["href"])
        elif tag == "a" and a.get("href"):
            self.anchors.append(a["href"])


# ---------- classification of URLs ----------


def _segments(url: str) -> list[str]:
    segs = [s for s in urlsplit(url).path.split("/") if s]
    if segs and re.fullmatch(r"[a-z]{2}(?:-[a-z]{2})?", segs[0].lower()) and len(segs) > 1:
        segs = segs[1:]  # a locale prefix such as /en/
    return segs


def section_of(url: str) -> str | None:
    parts = urlsplit(url)
    label = (parts.hostname or "").split(".")[0].lower()
    segs = _segments(url)
    if label in _SEGMENT_SECTION and (parts.hostname or "").count(".") >= 2:
        return _SEGMENT_SECTION[label]
    if segs:
        first = segs[0].lower()
        if first in _SEGMENT_SECTION:
            return _SEGMENT_SECTION[first]
        if "-vs-" in segs[-1].lower() or "-alternatives" in segs[-1].lower():
            return "comparisons"
    return None


def is_post_url(url: str) -> bool:
    """A blog or learn item, not the section's index, a pager or a tag page."""
    if section_of(url) not in POST_SECTIONS:
        return False
    segs = _segments(url)
    host_label = (urlsplit(url).hostname or "").split(".")[0].lower()
    if host_label in _SEGMENT_SECTION and (urlsplit(url).hostname or "").count(".") >= 2:
        return bool(segs) and segs[0].lower() not in _NOT_POSTS
    rest = segs[1:]
    return bool(rest) and rest[0].lower() not in _NOT_POSTS


def normalize(url: str) -> str:
    p = urlsplit(url)
    host = (p.hostname or "").lower().removeprefix("www.")
    return f"{host}{p.path.rstrip('/') or '/'}"


def humanize(url: str) -> str:
    slug = (_segments(url) or [""])[-1]
    slug = re.sub(r"\.\w{2,4}$", "", slug)
    return re.sub(r"[-_]+", " ", slug).strip().capitalize()


# ---------- fetching ----------


async def _public_address(host: str) -> str | None:
    try:
        addresses = (
            [host.strip("[]")]
            if host.replace(".", "").isdigit() or ":" in host
            else await safety.resolve(host)
        )
        if not addresses or not all(safety._is_public(a) for a in addresses):
            return None
    except (OSError, ValueError):
        return None
    return addresses[0]


def _gunzip(data: bytes) -> bytes:
    inflater = zlib.decompressobj(16 + zlib.MAX_WBITS)
    try:
        return inflater.decompress(data, MAX_BYTES)
    except zlib.error:
        return b""


@dataclass
class Fetcher:
    client: httpx.AsyncClient
    files: int = 0
    pages: int = 0
    notes: list[str] = field(default_factory=list)
    refused: Counter[int] = field(default_factory=Counter)

    async def get(self, url: str, *, page: bool = False) -> tuple[str, str] | None:
        """(final url, text) of a public file, or None. Counts against the file cap; a file over
        the size cap is cut and noted. A `page` counts against the page cap instead and only its
        first 200 KB is read."""
        if page:
            if self.pages >= MAX_PAGES:
                return None
            self.pages += 1
        elif self.files >= MAX_FILES:
            if "file cap reached" not in self.notes:
                self.notes.append("file cap reached")
            return None
        else:
            self.files += 1
        limit = PAGE_BYTES if page else MAX_BYTES
        for _ in range(MAX_REDIRECTS + 1):
            parts = urlsplit(url)
            host = parts.hostname
            if parts.scheme not in ("http", "https") or not host or parts.username:
                return None
            address = await _public_address(host)
            if address is None:
                return None
            pinned = httpx.URL(url).copy_with(host=address)
            try:
                async with self.client.stream(
                    "GET",
                    pinned,
                    headers={**HEADERS, "Host": parts.netloc},
                    extensions={"sni_hostname": host},
                    timeout=FILE_TIMEOUT,
                ) as response:
                    if 300 <= response.status_code < 400:
                        where = response.headers.get("location")
                        if not where:
                            return None
                        url = urljoin(url, where)
                        continue
                    if response.status_code != 200:
                        if response.status_code != 404:
                            self.refused[response.status_code] += 1
                        return None
                    body = bytearray()
                    async for chunk in response.aiter_bytes():
                        body += chunk
                        if len(body) > limit:
                            if not page:
                                self.notes.append(f"{host}{parts.path} cut at 3 MB")
                            break
                    data = bytes(body[:limit])
            except (httpx.HTTPError, ValueError):
                return None
            if data[:2] == b"\x1f\x8b":
                data = _gunzip(data)
            return url, data.decode("utf-8", "replace")
        return None


@dataclass
class Item:
    url: str
    title: str = ""
    feed_date: date | None = None
    feed_kind: str = "published"
    path_date: date | None = None
    page_date: date | None = None
    lastmod: date | None = None

    def dated(self) -> tuple[date | None, str | None]:
        if self.feed_date and self.feed_kind == "published":
            return self.feed_date, "published"
        if self.path_date:
            return self.path_date, "path"
        if self.page_date:
            return self.page_date, "page"
        if self.feed_date:
            return self.feed_date, "modified"
        if self.lastmod:
            return self.lastmod, "modified"
        return None, None


def _same_site(url: str, base: str) -> bool:
    host = (urlsplit(url).hostname or "").lower()
    return host == base or host.endswith("." + base)


async def inventory(
    url: str, *, transport: httpx.AsyncBaseTransport | None = None, now: datetime | None = None
) -> dict[str, Any]:
    """Raises safety.UnsafeUrl for a URL that is not a public http(s) address."""
    url = await safety.ensure_public_url(url)
    today = (now or datetime.now(UTC)).date()
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    base = host.removeprefix("www.")
    origin = f"{parts.scheme}://{parts.netloc}"
    state = _State(sections=Counter(), sitemap_urls=[], items={}, sources=[])
    started = time.monotonic()
    async with httpx.AsyncClient(transport=transport, trust_env=False) as client:
        fetcher = Fetcher(client)
        try:
            async with asyncio.timeout(BUDGET_SECONDS):
                await _discover(fetcher, state, url, origin, base)
        except TimeoutError:
            state.notes.append("25 s budget reached; counts may be partial")
        left = BUDGET_SECONDS - RESERVE_SECONDS - (time.monotonic() - started)
        await _page_pass(fetcher, state, base, left)
    state.notes.extend(fetcher.notes)
    for code, n in sorted(fetcher.refused.items()):
        state.notes.append(
            f"{n} file(s) refused with HTTP {code}; the site may block automated reads"
        )
    return _report(state, host, today, round(time.monotonic() - started, 1))


class _Page(HTMLParser):
    """The publish date and title a post page declares."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}
        self.itemprop: str | None = None
        self.time_in_article: str | None = None
        self.title = ""
        self._in_title = False
        self._article = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): v or "" for k, v in attrs}
        if tag == "title":
            self._in_title = True
        elif tag in ("article", "main"):
            self._article += 1
        elif tag == "meta":
            key = (a.get("property") or a.get("name") or a.get("itemprop") or "").lower()
            if key and "content" in a:
                self.meta.setdefault(key, a["content"])
        if a.get("itemprop", "").lower() == "datepublished" and self.itemprop is None:
            self.itemprop = a.get("content") or a.get("datetime") or None
        if tag == "time" and self._article and self.time_in_article is None and a.get("datetime"):
            self.time_in_article = a["datetime"]

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False
        elif tag in ("article", "main") and self._article:
            self._article -= 1

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data


def _json_ld_date(html_text: str) -> str | None:
    for block in re.findall(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        html_text,
        re.S | re.I,
    ):
        try:
            found = _find_key(json.loads(block), "datePublished")
        except ValueError:
            continue
        if found:
            return found
    return None


def _find_key(node: Any, key: str) -> str | None:
    if isinstance(node, dict):
        if isinstance(node.get(key), str):
            return str(node[key])
        node = list(node.values())
    if isinstance(node, list):
        for child in node:
            if (got := _find_key(child, key)) is not None:
                return got
    return None


def clean_title(title: str, site_label: str) -> str:
    """The page title without a trailing " | Site" or " - Site" suffix."""
    title = " ".join(html.unescape(title).split())
    match = re.search(r"\s+([|\u00b7])\s+([^|\u00b7]{1,40})$", title)
    if match is None:
        match = re.search(r"\s+[-\u2013\u2014]\s+([^-\u2013\u2014]{1,40})$", title)
        if match is not None:
            tail = match.group(1)
            if len(tail.split()) > 3 and site_label not in re.sub(r"[^a-z0-9]", "", tail.lower()):
                match = None
    return title[: match.start()].strip() if match else title


def parse_page(text: str, site_label: str) -> tuple[date | None, str]:
    """(publish date, title) a post page declares. Date order: JSON-LD datePublished,
    article:published_time, meta date/publish-date/pubdate, itemprop datePublished, the first
    <time datetime> inside <article> or <main>."""
    parser = _Page()
    with contextlib.suppress(Exception):  # broken markup: use what was read so far
        parser.feed(text)
    meta = parser.meta
    raws = (
        _json_ld_date(text),
        meta.get("article:published_time"),
        meta.get("date") or meta.get("publish-date") or meta.get("pubdate"),
        parser.itemprop,
        parser.time_in_article,
    )
    when = next((d for raw in raws if (d := parse_date(raw))), None)
    title = meta.get("og:title") or parser.title
    return when, clean_title(title, site_label)


async def _page_pass(f: Fetcher, st: _State, base: str, seconds: float) -> None:
    """Date and title the newest posts from their own pages when feeds and URLs did not."""
    posts = [i for i in st.items.values() if is_post_url(i.url) or i.feed_date or i.title]
    needy = [i for i in posts if i.dated()[1] not in DATED_KINDS or not i.title]
    if not needy:
        return
    # Newest lastmod first; sitemap order (kept by the dict) when there is none.
    order = {id(i): n for n, i in enumerate(posts)}
    needy.sort(
        key=lambda i: (
            i.lastmod is None,
            -(i.lastmod.toordinal() if i.lastmod else 0),
            order[id(i)],
        )
    )
    chosen = needy[:MAX_PAGES]
    if seconds <= 1:
        st.notes.append("no time left for reading post pages")
        return
    label = re.sub(r"[^a-z0-9]", "", base.split(".")[0].lower())
    gate = asyncio.Semaphore(PAGE_CONCURRENCY)
    done = 0

    async def one(item: Item) -> None:
        nonlocal done
        async with gate:
            got = await f.get(item.url, page=True)
        if got is None:
            return
        when, title = parse_page(got[1], label)
        done += 1
        if when and item.page_date is None:
            item.page_date = when
        if title and not item.title:
            item.title = title

    try:
        async with asyncio.timeout(seconds):
            await asyncio.gather(*(one(i) for i in chosen))
    except TimeoutError:
        st.notes.append(f"time budget reached: {done} of {len(chosen)} post pages read")
    st.page_sample = len(chosen)
    st.page_read = done


@dataclass
class _State:
    sections: Counter[str]
    sitemap_urls: list[tuple[str, date | None]]
    items: dict[str, Item]
    sources: list[dict[str, Any]]
    blog_index: str | None = None
    notes: list[str] = field(default_factory=list)
    found_any: bool = False
    capped: bool = False
    page_sample: int = 0
    page_read: int = 0

    def item(self, url: str) -> Item:
        return self.items.setdefault(normalize(url), Item(url))


async def _discover(f: Fetcher, st: _State, url: str, origin: str, base: str) -> None:
    origins = [origin]
    robots = await f.get(urljoin(origin, "/robots.txt"))
    robot_maps = (
        [m.strip() for m in re.findall(r"(?im)^\s*sitemap:\s*(\S+)", robots[1])] if robots else []
    )
    page = await f.get(urljoin(origin, "/"))
    links = _Links()
    if page:
        links.feed(page[1][:500_000])
    for href in links.anchors:
        target = urljoin(page[0] if page else origin, href)
        label = (urlsplit(target).hostname or "").lower()
        if label == f"blog.{base}" and f"https://{label}" not in origins:
            origins.append(f"{urlsplit(target).scheme}://{label}")
        elif (
            st.blog_index is None
            and _same_site(target, base)
            and (segs := _segments(target))
            and len(segs) == 1
            and _SEGMENT_SECTION.get(segs[0].lower()) == "blog"
        ):
            st.blog_index = target.split("#")[0]
    if section_of(url) in POST_SECTIONS and len(_segments(url)) <= 1:
        st.blog_index = url
    feeds = [urljoin(origin, h) for h in links.feeds]

    queue: list[str] = []
    for m in robot_maps:
        if _same_site(m, base):
            queue.append(m)
    for o in origins:
        queue += [urljoin(o, "/sitemap.xml"), urljoin(o, "/sitemap_index.xml")]
    queue = list(dict.fromkeys(queue))
    # Roots first: the first that parses, plus any other listed in robots.txt.
    pending: list[str] = []
    seen: set[str] = set()
    for root in queue:
        if root in seen or len(seen) >= 3:
            continue
        seen.add(root)
        got = await f.get(root)
        if got:
            pending += await _read_sitemap(st, got[0], got[1], base)
            if st.found_any and root not in robot_maps:
                break

    index_page = None
    if st.blog_index:
        index_page = await f.get(st.blog_index)
        if index_page:
            sub = _Links()
            sub.feed(index_page[1][:500_000])
            feeds += [urljoin(index_page[0], h) for h in sub.feeds]
    for o in origins[1:]:
        feeds.append(urljoin(o, "/feed"))
    common = [urljoin(origin, p) for p in FEED_PATHS]
    got_feed = False
    failures = 0
    for feed_url in dict.fromkeys(feeds + common):
        if got_feed or failures >= 4:
            break
        if re.search(r"changelog|release", urlsplit(feed_url).path, re.I):
            continue
        got = await f.get(feed_url)
        rows = parse_feed(got[1], got[0]) if got and "<" in got[1][:2000] else []
        if got is None or not rows:
            failures += 1
            continue
        got_feed = True
        st.sources.append({"url": got[0], "kind": "feed", "urls": len(rows)})
        for link, title, when, kind in rows:
            item = st.item(link)
            item.title = item.title or title
            if when and (item.feed_date is None or kind == "published"):
                item.feed_date, item.feed_kind = when, kind
    # Child sitemaps with what is left of the file budget, the likely blog ones first.
    pending.sort(key=lambda u: not re.search(r"blog|post|article|learn|guide|news|page", u, re.I))
    children = pending[: MAX_SITEMAP_FILES - len(st.sources)]
    if len(pending) > len(children):
        st.notes.append(f"{len(pending) - len(children)} child sitemaps not read (file cap)")
    for child in children:
        got = await f.get(child)
        if got:
            more = await _read_sitemap(st, got[0], got[1], base)
            pending += more
            for sub_map in more[: max(0, MAX_FILES - f.files)]:
                sub_got = await f.get(sub_map)
                if sub_got:
                    await _read_sitemap(st, sub_got[0], sub_got[1], base)


async def _read_sitemap(st: _State, url: str, xml: str, base: str) -> list[str]:
    """Record a urlset's URLs; return an index's child sitemap URLs."""
    if re.search(r"<sitemapindex", xml, re.I):
        kids = [loc for loc, _ in _loc_blocks(xml, "sitemap") if _same_site(loc, base)]
        st.sources.append({"url": url, "kind": "sitemap index", "urls": len(kids)})
        return kids
    rows = _loc_blocks(xml, "url")
    st.sources.append({"url": url, "kind": "sitemap", "urls": len(rows)})
    for loc, mod in rows:
        if len(st.sitemap_urls) >= MAX_URLS:
            if not st.capped:
                st.capped = True
                st.notes.append("50,000 URL cap reached")
            break
        if not _same_site(loc, base):
            continue
        st.found_any = True
        st.sitemap_urls.append((loc, parse_date(mod)))
        section = section_of(loc)
        if section and (_segments(loc) or section == "blog"):
            st.sections[section] += 1
        if is_post_url(loc):
            item = st.item(loc)
            item.path_date = item.path_date or path_date(loc)
            item.lastmod = item.lastmod or parse_date(mod)
    return []


def _report(st: _State, host: str, today: date, seconds: float) -> dict[str, Any]:
    notes = list(st.notes)
    method = (
        "Counted in code from sitemaps and RSS/Atom feeds; dates are feed-published, then URL-path, "
        "then sitemap lastmod (kept apart); types are by title only."
    )
    feed_ok = any(s["kind"] == "feed" for s in st.sources)
    empty: dict[str, Any] = {
        "site": host,
        "read_at": today.isoformat(),
        "method": method,
        "sources": st.sources,
        "notes": notes,
        "sections": None,
        "posts_total": None,
        "last_30": None,
        "last_90": None,
        "last_365": None,
        "per_month": None,
        "modified_last_30": None,
        "modified_last_90": None,
        "modified_last_365": None,
        "types_last_90": None,
        "types_latest": None,
        "latest": [],
        "blog_index": st.blog_index,
        "type_basis": "by title",
        "dated_sample": None,
        "window_complete": None,
    }
    posts = [i for i in st.items.values() if is_post_url(i.url) or i.feed_date or i.title]
    if not st.found_any and not feed_ok:
        notes.append("no sitemap or feed found; read the blog index with read_page instead")
        return empty
    dated = [(i, *i.dated()) for i in posts]
    out = dict(empty)
    out["sections"] = {name: st.sections.get(name, 0) for name in SECTIONS}
    out["posts_total"] = len(posts)

    def window(days: int, kinds: tuple[str, ...]) -> int:
        cutoff = today - timedelta(days=days)
        return sum(1 for _, d, k in dated if d and k in kinds and cutoff < d <= today)

    for days in (30, 90, 365):
        out[f"last_{days}"] = window(days, DATED_KINDS)
        out[f"modified_last_{days}"] = window(days, ("modified",))
    months = []
    y, m = today.year, today.month
    for _ in range(12):
        months.append(f"{y:04d}-{m:02d}")
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    per = dict.fromkeys(months, 0)
    for _, d, k in dated:
        if d and k in DATED_KINDS and f"{d.year:04d}-{d.month:02d}" in per:
            per[f"{d.year:04d}-{d.month:02d}"] += 1
    out["per_month"] = dict(reversed(list(per.items())))
    cutoff90 = today - timedelta(days=90)
    out["types_last_90"] = {
        t: n
        for t, n in _tally(
            classify(i.title or humanize(i.url))
            for i, d, k in dated
            if d and k in DATED_KINDS and cutoff90 < d <= today
        ).items()
    }
    ranked = sorted(dated, key=lambda r: (r[1] is None, -(r[1].toordinal() if r[1] else 0)))
    latest = []
    for i, d, k in ranked[:LATEST]:
        title = i.title or humanize(i.url)
        latest.append(
            {
                "title": title,
                "url": i.url,
                "date": d.isoformat() if d else None,
                "date_kind": k,
                "type": classify(title),
            }
        )
    out["latest"] = latest
    out["types_latest"] = _tally(x["type"] for x in latest)
    page_dated = [d for _, d, k in dated if k == "page" and d]
    out["dated_sample"] = len(page_dated)
    undated = [1 for _, d, k in dated if k in (None, "modified")]
    old = bool(page_dated) and min(page_dated) < today - timedelta(days=90)
    out["window_complete"] = not undated or old
    if undated and page_dated and not old:
        notes.append(
            f"last_90 is at least {out['last_90']}: the {len(page_dated)} newest posts were "
            "dated from their pages, all within 90 days"
        )
    elif undated and not page_dated:
        notes.append("last_90 is a lower bound: no post could be dated from a feed, URL or page")
    if any(not i.title for i, _, _ in dated):
        notes.append("some titles come from URL slugs, so their types are less reliable")
    known = [k for _, _, k in dated if k]
    if known and sum(1 for k in known if k == "modified") * 2 > len(known):
        notes.append(
            "most posts only have a sitemap lastmod; use the modified_ counts, which show "
            "updates and can overstate how much is new"
        )
    if not posts:
        notes.append("sitemaps and feeds listed no blog or learn items")
    notes.append(f"took {seconds} s")
    return out


def _tally(types: Any) -> dict[str, int]:
    counted = Counter(types)
    return {t: counted.get(t, 0) for t in TYPES}
