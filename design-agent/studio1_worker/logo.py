"""A company's logo from its own website, saved as `logo.png` (and `logo.svg` when one was found).

The picking rules match the dashboard's `lib/internal/clients/logo.ts` and `logo-pick.ts`, so a
prospect's logo is the same on the dashboard and on our deck:

1. what the home page declares: a header logo image or inline SVG, then its `<link>` icons
   (an SVG first, then a PNG of 64 px or more, then the Apple touch icon, then smaller ones);
2. `/apple-touch-icon.png`, then `/favicon.ico`;
3. last resort, Google's favicon service, asked for the host name only.

Only public http(s) hosts are fetched. Every hop's name is resolved here, refused unless all its
addresses are public, and the socket then connects to the address that was checked, so a name
cannot pass the check and point somewhere private afterwards. Nothing about the lead but the
company's own host name is ever sent.

No SVG renderer is installed in this environment, so an SVG is kept beside the PNG, and the PNG is
always a raster the site published (a real logo when it has one, else its best icon).
"""

from __future__ import annotations

import asyncio
import contextlib
import io
import ipaddress
import logging
import re
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx
from PIL import Image, UnidentifiedImageError

from studio1_router.safety import UnsafeUrl, resolve

_LOGGER = logging.getLogger(__name__)

LOGO_FILENAME = "logo.png"
MAX_PAGE_BYTES = 512 * 1024
MAX_IMAGE_BYTES = 1024 * 1024
TIMEOUT = 5.0
MAX_REDIRECTS = 4
#: The whole search stops here; Google's go (the last resort) still gets its own request.
SEARCH_SECONDS = 20.0
MIN_SIDE = 64
MAX_SIDE = 1024
MAX_TRIES = 6
HEADERS = {
    # Some sites turn away requests without a browser-like agent.
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/130.0 Safari/537.36"
    ),
    "Accept-Language": "en",
}
_IMAGE_ACCEPT = "image/avif,image/webp,image/svg+xml,image/*;q=0.8,*/*;q=0.5"
_LOGO_WORD = re.compile(r"logo|brand|wordmark", re.IGNORECASE)
_INLINE_SVG = re.compile(r"<svg\b[^>]*>.*?</svg>", re.IGNORECASE | re.DOTALL)
_SIZES = re.compile(r"(\d+)\s*x\s*(\d+)", re.IGNORECASE)


@dataclass(frozen=True)
class Candidate:
    score: float
    url: str | None = None
    svg: bytes | None = None  # an inline SVG taken from the page itself


class _Page(HTMLParser):
    """The `<link>` icons and the logo images of a home page's head and first screen."""

    def __init__(self, base: str) -> None:
        super().__init__(convert_charrefs=True)
        self.base = base
        self.found: list[Candidate] = []
        self._header_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "base" and a.get("href"):
            self.base = urljoin(self.base, a["href"])
        elif tag in ("header", "nav"):
            self._header_depth += 1
        elif tag == "link":
            self._link(a)
        elif tag == "img" and self._header_depth and len(self.found) < 60:
            hint = " ".join(
                [a.get("src", ""), a.get("alt", ""), a.get("class", ""), a.get("id", "")]
            )
            if _LOGO_WORD.search(hint):
                self._add(a.get("src", ""), 450, a)

    def handle_endtag(self, tag: str) -> None:
        if tag in ("header", "nav") and self._header_depth:
            self._header_depth -= 1

    def _add(self, href: str, score: float, a: dict[str, str]) -> None:
        href = href.strip()
        if not href or href.lower().startswith(("data:", "javascript:")):
            return
        url = urljoin(self.base, href)
        if urlsplit(url).scheme not in ("http", "https"):
            return
        if url.lower().split("?")[0].endswith(".svg") or "svg" in a.get("type", "").lower():
            score += 50  # an SVG is sharp at any size
        self.found.append(Candidate(score, url=url))

    def _link(self, a: dict[str, str]) -> None:
        rel = a.get("rel", "").lower().split()
        touch = "apple-touch-icon" in rel or "apple-touch-icon-precomposed" in rel
        mask = "mask-icon" in rel
        if not (touch or mask or "icon" in rel):
            return
        sizes = [int(n) for pair in _SIZES.findall(a.get("sizes", "")) for n in pair]
        size = max(sizes, default=0)
        svg = "svg" in a.get("type", "").lower() or a.get("href", "").lower().split("?")[
            0
        ].endswith(".svg")
        if mask:
            score = 50.0  # a one-colour Safari pin: only when nothing else is left
        elif svg:
            score = 400
        elif touch:
            score = 200 + min(size or 180, 512) / 1000
        elif size >= MIN_SIDE:
            score = 300 + min(size, 512) / 1000
        else:
            score = 100 + size / 1000
        href = a.get("href", "").strip()
        if not href or href.lower().startswith(("data:", "javascript:")):
            return
        url = urljoin(self.base, href)
        if urlsplit(url).scheme in ("http", "https"):
            self.found.append(Candidate(score, url=url))


def pick_candidates(html: str, page_url: str) -> list[Candidate]:
    """What the page offers, best first: header logos (SVG, then raster), then its icons."""
    parser = _Page(page_url)
    with contextlib.suppress(Exception):  # broken markup: use what was read so far
        parser.feed(html)
    found = list(parser.found)
    header = re.search(r"<(?:header|nav)\b.*?</(?:header|nav)>", html, re.IGNORECASE | re.DOTALL)
    for tag in _INLINE_SVG.findall(header.group(0) if header else ""):
        opening = tag[: tag.find(">") + 1]
        if _LOGO_WORD.search(opening) and b"<script" not in tag.lower().encode():
            if "xmlns" not in opening:
                tag = tag.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"', 1)
            found.append(Candidate(500, svg=tag.encode()))
    seen: set[str] = set()
    ordered: list[Candidate] = []
    for i, c in sorted(enumerate(found), key=lambda p: (-p[1].score, p[0])):
        key = c.url or f"inline-{i}"
        if key not in seen:
            seen.add(key)
            ordered.append(c)
    return ordered


# ---------- fetching ----------


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return ip.is_global


async def _public_address(host: str) -> str | None:
    """One address of the host, when every address it resolves to is public."""
    if host.replace(".", "").isdigit() or ":" in host:
        addresses = [host.strip("[]")]
    else:
        try:
            addresses = await resolve(host)
        except OSError:
            return None
    try:
        if not addresses or not all(_is_public(a) for a in addresses):
            return None
    except ValueError:
        return None
    return addresses[0]


async def _get(
    client: httpx.AsyncClient, url: str, accept: str, limit: int, *, cut: bool = False
) -> tuple[str, bytes] | None:
    """GET a public http(s) URL, following up to four redirects by hand so each hop is checked.
    The body must fit in `limit` bytes (with `cut`, its first `limit` bytes are used instead: a
    page's icons are in its head). None on any failure."""
    for _ in range(MAX_REDIRECTS + 1):
        parts = urlsplit(url)
        host = parts.hostname
        if parts.scheme not in ("http", "https") or not host or parts.username or parts.password:
            return None
        address = await _public_address(host)
        if address is None:
            return None
        # Connect to the address that was checked; the name goes in Host and the TLS name.
        pinned = httpx.URL(url).copy_with(host=address)
        try:
            async with client.stream(
                "GET",
                pinned,
                headers={**HEADERS, "Accept": accept, "Host": parts.netloc.split("@")[-1]},
                extensions={"sni_hostname": host},
            ) as response:
                if 300 <= response.status_code < 400:
                    where = response.headers.get("location")
                    if not where:
                        return None
                    url = urljoin(url, where)
                    continue
                if response.status_code != 200:
                    return None
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body += chunk
                    if len(body) > limit:
                        if not cut:
                            return None
                        return url, bytes(body[:limit])
                return url, bytes(body)
        except (httpx.HTTPError, UnsafeUrl, ValueError):
            return None
    return None


# ---------- checking what came back ----------


def _png(raster: bytes) -> tuple[bytes, tuple[int, int]] | None:
    """The raster as PNG bytes and its size, or None when it is not a usable logo: not an image,
    shorter than 64 px on its short side, fully transparent or one flat colour."""
    try:
        with Image.open(io.BytesIO(raster)) as opened:
            if min(opened.size) < MIN_SIDE or max(opened.size) > 8192:
                return None
            image = opened.convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        return None
    low, high = image.getchannel("A").getextrema()
    if high == 0:
        return None
    visible = image.convert("RGB") if low == 255 else image
    bands: Any = visible.getextrema()  # one (min, max) per band
    if all(lo == hi for lo, hi in bands):
        return None
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue(), image.size


def _vector(c: Candidate) -> bool:
    return c.svg is not None or (c.url or "").lower().split("?")[0].endswith(".svg")


def _is_svg(data: bytes) -> bool:
    head = data[:1024].decode("utf-8", "ignore").lower()
    return "<svg" in head and b"<script" not in data.lower()


async def fetch_logo(website: str, dest_dir: Path) -> Path | None:
    """Save the company's logo as `dest_dir/logo.png` (plus `logo.svg` when the site has one) and
    return the PNG path, or None when no usable raster was found (an SVG found on the way is still
    saved as `logo.svg`). Never raises for a bad site."""
    host = urlsplit(website if "//" in website else f"https://{website}").hostname
    scheme = urlsplit(website).scheme if "//" in website else "https"
    if scheme not in ("http", "https") or not host or "." not in host:
        return None
    home = f"https://{host}/"
    async with httpx.AsyncClient(
        timeout=TIMEOUT, follow_redirects=False, trust_env=False, verify=True
    ) as client:
        svg: bytes | None = None
        found: tuple[bytes, tuple[int, int]] | None = None
        won = ""

        async def attempt(candidate: Candidate) -> bool:
            nonlocal svg, found, won
            data = candidate.svg
            if data is None and candidate.url is not None:
                got = await _get(client, candidate.url, _IMAGE_ACCEPT, MAX_IMAGE_BYTES)
                data = got[1] if got else None
            if not data:
                return False
            if _is_svg(data):
                svg = svg or data
                return False  # kept beside the PNG; the PNG must be a raster
            found = _png(data)
            if found is not None:
                won = candidate.url or "inline svg"
            return found is not None

        try:
            async with asyncio.timeout(SEARCH_SECONDS):
                page = await _get(
                    client, home, "text/html,application/xhtml+xml", MAX_PAGE_BYTES, cut=True
                )
                tried: set[str] = set()
                base = page[0] if page else home
                candidates = (
                    pick_candidates(page[1].decode("utf-8", "ignore"), base) if page else []
                )
                origin = f"{urlsplit(base).scheme}://{urlsplit(base).netloc}"
                for c in candidates[:MAX_TRIES]:
                    if found is not None and (svg is not None or not _vector(c)):
                        continue  # a raster is chosen; only an SVG is still wanted, to keep
                    if c.url:
                        tried.add(c.url)
                    await attempt(c)
                for path in ("/apple-touch-icon.png", "/favicon.ico"):
                    if found is None and (url := urljoin(origin, path)) not in tried:
                        await attempt(Candidate(0, url=url))
        except TimeoutError:
            pass
        if found is None:  # the last resort always gets its go
            google = httpx.URL("https://www.google.com/s2/favicons").copy_with(
                params={"domain": host, "sz": "256"}
            )
            await attempt(Candidate(0, url=str(google)))
    if found is None:
        if svg is not None:  # a vector logo and no raster: keep it for a person or a renderer
            dest_dir.mkdir(parents=True, exist_ok=True)
            (dest_dir / "logo.svg").write_bytes(svg)
            _LOGGER.info("logo for %s: only an SVG, no usable PNG", host)
        return None
    _LOGGER.info("logo for %s from %s, %sx%s", host, won, *found[1])
    dest_dir.mkdir(parents=True, exist_ok=True)
    png = dest_dir / LOGO_FILENAME
    png.write_bytes(found[0])
    if svg is not None:
        (dest_dir / "logo.svg").write_bytes(svg)
    else:
        (dest_dir / "logo.svg").unlink(missing_ok=True)
    return png
