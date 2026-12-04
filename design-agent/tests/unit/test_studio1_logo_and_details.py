"""The logo fetch and the richer company details, offline: fake HTTP, fake router tools."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any

import httpx
import pytest
from PIL import Image

import studio1_worker.logo as logo
from studio1_router.router import AllProvidersFailed
from studio1_worker.enrich import (
    Enricher,
    Target,
    fit_of,
    github_org_of,
    homepage_part,
    news_part,
    profile_text,
)
from studio1_worker.logo import fetch_logo, pick_candidates

SITE = "https://acme.example"


def png(size: int = 128, colour: tuple[int, ...] = (200, 30, 30, 255)) -> bytes:
    image = Image.new("RGBA", (size, size), colour)
    for x in range(size // 4, size // 2):  # something drawn, so it is not one flat colour
        for y in range(size // 4, size // 2):
            image.putpixel((x, y), (255, 255, 255, 255))
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


SVG = b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="5" height="5"/></svg>'


class Web:
    """Serves a table of path -> (status, body, headers); records the URLs asked for."""

    def __init__(self, table: dict[str, tuple[int, bytes, dict[str, str]] | bytes]) -> None:
        self.table = table
        self.asked: list[str] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        key = request.headers["host"] + request.url.path
        self.asked.append(key)
        hit = self.table.get(key)
        if hit is None:
            return httpx.Response(404)
        if isinstance(hit, bytes):
            return httpx.Response(200, content=hit)
        return httpx.Response(hit[0], content=hit[1], headers=hit[2])


@pytest.fixture
def web(monkeypatch: pytest.MonkeyPatch) -> Web:
    """Every name resolves to a public address; a name starting `private` to a private one."""
    served = Web({})

    async def resolve(host: str) -> list[str]:
        return ["10.0.0.5"] if host.startswith("private") else ["93.184.216.34"]

    monkeypatch.setattr(logo, "resolve", resolve)
    real = httpx.AsyncClient

    def client(**kwargs: Any) -> httpx.AsyncClient:
        return real(transport=httpx.MockTransport(served), **kwargs)

    monkeypatch.setattr(logo.httpx, "AsyncClient", client)
    return served


PAGE = """<html><head>
<link rel="icon" href="/small.png" sizes="32x32">
<link rel="apple-touch-icon" href="/touch.png">
<link rel="icon" type="image/svg+xml" href="/mark.svg">
<link rel="icon" href="/big.png" sizes="192x192">
</head><body><header><a href="/"><img src="/brand/logo.png" alt="Acme logo"></a></header></body></html>"""


def test_icons_are_picked_in_the_dashboards_order() -> None:
    urls = [c.url for c in pick_candidates(PAGE, SITE + "/")]
    # A header logo first, then the SVG icon, a 64px+ PNG, the touch icon, the small icon.
    assert urls == [
        f"{SITE}/brand/logo.png",
        f"{SITE}/mark.svg",
        f"{SITE}/big.png",
        f"{SITE}/touch.png",
        f"{SITE}/small.png",
    ]


def test_an_inline_header_svg_named_logo_is_a_candidate_and_scripts_are_not() -> None:
    html = (
        '<header><svg class="site-logo" viewBox="0 0 1 1"><path d="M0 0"/></svg>'
        '<svg class="logo"><script>x()</script></svg></header>'
    )
    inline = [c for c in pick_candidates(html, SITE) if c.svg]
    assert len(inline) == 1 and b"xmlns" in (inline[0].svg or b"")


async def test_the_best_icon_wins_and_png_and_svg_are_written(web: Web, tmp_path: Path) -> None:
    web.table = {
        "acme.example/": (200, PAGE.encode(), {}),
        "acme.example/brand/logo.png": png(200),
        "acme.example/mark.svg": SVG,
    }
    path = await fetch_logo(SITE, tmp_path / "out")
    assert path == tmp_path / "out" / "logo.png"
    assert Image.open(path).size == (200, 200)
    assert (tmp_path / "out" / "logo.svg").read_bytes() == SVG


async def test_a_too_small_icon_is_rejected_and_the_next_is_tried(web: Web, tmp_path: Path) -> None:
    web.table = {
        "acme.example/": (200, PAGE.encode(), {}),
        "acme.example/brand/logo.png": png(32),  # too small
        "acme.example/big.png": png(192),
    }
    path = await fetch_logo(SITE, tmp_path)
    assert path is not None and Image.open(path).size == (192, 192)
    assert web.asked.index("acme.example/brand/logo.png") < web.asked.index("acme.example/big.png")


async def test_a_blank_or_transparent_image_is_rejected(web: Web, tmp_path: Path) -> None:
    flat = io.BytesIO()
    Image.new("RGBA", (128, 128), (9, 9, 9, 255)).save(flat, "PNG")
    clear = io.BytesIO()
    Image.new("RGBA", (128, 128), (0, 0, 0, 0)).save(clear, "PNG")
    web.table = {
        "acme.example/": (200, b"<html></html>", {}),
        "acme.example/apple-touch-icon.png": flat.getvalue(),
        "acme.example/favicon.ico": clear.getvalue(),
    }
    assert await fetch_logo(SITE, tmp_path) is None
    assert not (tmp_path / "logo.png").exists()


async def test_the_fallbacks_run_in_order_down_to_the_favicon_service(
    web: Web, tmp_path: Path
) -> None:
    web.table = {
        "acme.example/": (200, b"<html></html>", {}),
        "www.google.com/s2/favicons": png(128),
    }
    path = await fetch_logo(SITE, tmp_path)
    assert path is not None
    assert web.asked == [
        "acme.example/",
        "acme.example/apple-touch-icon.png",
        "acme.example/favicon.ico",
        "www.google.com/s2/favicons",
    ]


async def test_private_addresses_are_refused_before_any_request(web: Web, tmp_path: Path) -> None:
    assert await fetch_logo("https://private.example", tmp_path) is None
    assert await fetch_logo("http://localhost", tmp_path) is None
    assert await fetch_logo("https://127.0.0.1", tmp_path) is None
    # Only Google's service was ever asked (for a private host name it still gets the name only).
    assert all(not a.startswith("private.example") for a in web.asked)


async def test_a_redirect_to_a_private_host_is_refused(web: Web, tmp_path: Path) -> None:
    web.table = {
        "acme.example/": (302, b"", {"location": "https://private.internal/x"}),
    }
    assert await fetch_logo(SITE, tmp_path) is None
    assert all(not a.startswith("private.internal") for a in web.asked)


async def test_a_big_image_and_a_non_image_are_refused(web: Web, tmp_path: Path) -> None:
    web.table = {
        "acme.example/": (200, PAGE.encode(), {}),
        "acme.example/brand/logo.png": b"<html>not an image</html>",
        "acme.example/mark.svg": b"x" * (logo.MAX_IMAGE_BYTES + 1),
        "acme.example/big.png": png(100),
    }
    path = await fetch_logo(SITE, tmp_path)
    assert path is not None and Image.open(path).size == (100, 100)


# ---------- the richer details ----------

HOME = {
    "tagline": "Ship APIs faster",
    "sells": "Acme sells an API gateway. It also sells support.",
    "audience": "Platform teams",
    "products": "Gateway, Console",
    "pricing_url": "https://acme.example/pricing",
    "docs_url": "https://docs.acme.example",
    "blog_url": "https://evil.example/blog",  # not their site: dropped
    "careers_url": None,
    "github_url": "https://github.com/acme-hq",
    "x_url": "https://x.com/acme",
    "linkedin_url": "https://www.linkedin.com/company/acme/?trk=x",
    "youtube_url": "https://example.com/yt",  # wrong network: dropped
    "discord_url": "https://discord.gg/abc",
}
T = Target("Acme", SITE)


def test_homepage_fields_and_links_keep_only_what_belongs_where() -> None:
    part = homepage_part({"fields": HOME}, T)
    f = part.fields
    assert f["tagline"] == "Ship APIs faster" and f["audience"] == "Platform teams"
    assert f["what_they_do"] == "Acme sells an API gateway."
    assert [(s.label, s.url) for s in f["links"]] == [
        ("Pricing", "https://acme.example/pricing"),
        ("Docs", "https://docs.acme.example"),
        ("GitHub", "https://github.com/acme-hq"),
        ("X", "https://x.com/acme"),
        ("LinkedIn", "https://www.linkedin.com/company/acme"),
        ("Discord", "https://discord.gg/abc"),
    ]
    assert part.sources[0].url == SITE
    assert github_org_of("https://github.com/acme-hq/repo?tab=x") == "acme-hq"
    assert github_org_of("https://example.com/acme") is None


def test_news_keeps_results_that_name_the_company_with_their_links() -> None:
    hits = [
        {
            "title": "Acme raises $20M Series A",
            "snippet": "Led by Foo",
            "url": "https://n.example/1",
        },
        {"title": "Unrelated", "snippet": "nothing", "url": "https://n.example/2"},
        {"title": "Acme CTO", "snippet": "", "url": "https://www.linkedin.com/in/someone"},
    ]
    part = news_part(hits, hits[:1], T)
    assert [i.url for i in part.fields["funding_news"]] == ["https://n.example/1"]
    assert len(part.fields["launches"]) == 1


class FakeTools:
    """Replaces the router's public tool functions with canned answers."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch, *, github: Any) -> None:
        self.calls: list[tuple[str, Any]] = []
        import studio1_worker.enrich as enrich

        async def extract_fields(router: Any, url: str, fields: dict[str, str], ctx: Any = None):
            self.calls.append(("extract", url))
            return {"url": url, "fields": HOME}

        async def web_search(router: Any, query: str, n: int = 8, ctx: Any = None):
            self.calls.append(("search", query))
            return [
                {
                    "title": "Acme launches Gateway 2",
                    "snippet": "Nov 2026",
                    "url": "https://n.example/a",
                }
            ]

        async def lookup_company(
            router: Any, name: str, org: Any = None, ctx: Any = None, website: Any = None
        ):
            self.calls.append(("github", org))
            if isinstance(github, Exception):
                raise github
            return github

        monkeypatch.setattr(enrich.tools, "extract_fields", extract_fields)
        monkeypatch.setattr(enrich.tools, "web_search", web_search)
        monkeypatch.setattr(enrich.tools, "lookup_company", lookup_company)

        async def fetch(website: str, dest: Path) -> Path | None:
            dest.mkdir(parents=True, exist_ok=True)
            (dest / "logo.png").write_bytes(png())
            return dest / "logo.png"

        monkeypatch.setattr(enrich, "fetch_logo", fetch)


class AllOn:
    def available(self, tool: str) -> bool:
        return tool != "company_profile"


def lookup(tmp_path: Path, **kw: Any) -> Any:
    return Enricher(AllOn()).run(T, context="t", logo_dir=tmp_path / "logo")  # type: ignore[arg-type]


def test_a_profile_has_the_new_fields_with_their_sources_and_the_logo(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    tools = FakeTools(
        monkeypatch,
        github={
            "kind": "facts",
            "github": "acme-hq",
            "org": {"description": "Gateway maker"},
            "headline_repository": {"name": "acme-hq/core", "stars": 500},
        },
    )
    profile = lookup(tmp_path)
    assert ("github", "acme-hq") in tools.calls  # the org the homepage links to
    assert profile.tagline == "Ship APIs faster" and profile.logo.endswith("logo/logo.png")
    assert (tmp_path / "logo" / "logo.png").is_file()
    assert profile.launches and profile.launches[0].url == "https://n.example/a"
    assert sum(1 for kind, _ in tools.calls if kind == "search") == 2
    text = profile_text(profile, fit_of(profile, __import__("datetime").date(2026, 12, 4)))
    for line in (
        "Tagline: Ship APIs faster",
        "Who it is for: Platform teams",
        "Main products: Gateway, Console",
        "Pricing https://acme.example/pricing",
        "Launch or news: Acme launches Gateway 2 - Nov 2026 (https://n.example/a)",
        "Logo: attached as logo.png",
        "Source: GitHub (linked from the company's website), https://github.com/acme-hq",
        "Source: Homepage, https://acme.example",
    ):
        assert line in text, line


def test_a_github_403_is_skipped_and_does_not_fail_the_profile(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    FakeTools(
        monkeypatch,
        github=AllProvidersFailed("lookup_company could not be served. github: failed, HTTP 403"),
    )
    profile = lookup(tmp_path)
    assert not profile.failed and "GitHub: rate limited, skipped" in profile.notes
    assert profile.tagline  # the rest is kept


async def test_an_svg_with_no_usable_raster_is_kept_but_no_png_is_returned(
    web: Web, tmp_path: Path
) -> None:
    web.table = {"acme.example/": (200, PAGE.encode(), {}), "acme.example/mark.svg": SVG}
    assert await fetch_logo(SITE, tmp_path) is None
    assert (tmp_path / "logo.svg").read_bytes() == SVG and not (tmp_path / "logo.png").exists()
