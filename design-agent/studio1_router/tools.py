"""The router's tools as plain functions, shared by the MCP server and in-process callers.

The worker's enrichment step calls these directly instead of going through MCP, so the provider
order, the monthly caps and the usage log apply to it exactly as they do to the agent. There is no
other way into a provider.
"""

from __future__ import annotations

import re
import time
from typing import Any

from studio1_router import distribution as distribution_tool
from studio1_router import inventory
from studio1_router.config import HARD_MAX_CHARS
from studio1_router.providers.base import Call, Provider
from studio1_router.router import AllProvidersFailed, Router
from studio1_router.safety import ensure_public_url, host_of

MAX_FIELDS = 30
MAX_QUERY = 500
#: A LinkedIn company page; the slug is the company's id on LinkedIn, never a person's.
LINKEDIN_COMPANY = re.compile(
    r"https?://(?:[a-z]{2,3}\.)?linkedin\.com/company/([A-Za-z0-9][A-Za-z0-9_-]{0,99})/?"
    r"(?:[?#][^\s]*)?",
    re.IGNORECASE,
)


class ToolInputError(ValueError):
    """The caller's input was refused. The message is safe to show."""


def linkedin_company_url(url: str) -> str | None:
    """The page in one canonical form, or None when it is not a LinkedIn company page."""
    match = LINKEDIN_COMPANY.fullmatch(url.strip())
    return f"https://www.linkedin.com/company/{match.group(1).lower()}" if match else None


def clean_fields(fields: dict[str, str]) -> dict[str, str]:
    if not fields or len(fields) > MAX_FIELDS:
        raise ToolInputError(f"fields needs between 1 and {MAX_FIELDS} entries")
    return {str(k)[:64]: str(v)[:300] for k, v in fields.items()}


async def web_search(
    router: Router, query: str, max_results: int = 8, context: str | None = None
) -> list[dict[str, str]]:
    query = query.strip()[:MAX_QUERY]
    if not query:
        raise ToolInputError("query is empty")
    limit = max(1, min(max_results, 25))

    async def invoke(provider: Provider, call: Call) -> list[dict[str, str]]:
        return [h.as_dict() for h in (await provider.search(call, query, limit))[:limit]]

    _, hits = await router.dispatch("web_search", query, context, invoke)
    return list(hits)


async def read_page(router: Router, url: str, context: str | None = None) -> dict[str, Any]:
    """Raises UnsafeUrl for an address the router will not pass on."""
    url = await ensure_public_url(url)
    limit = router.config.max_chars

    async def invoke(provider: Provider, call: Call) -> dict[str, Any]:
        page = await provider.read(call, url)
        final = await ensure_public_url(page.url)
        text = page.text
        return {"url": final, "content": text[:limit], "truncated": len(text) > limit}

    provider_name, result = await router.dispatch("read_page", host_of(url), context, invoke)
    return {**result, "provider": provider_name, "max_chars": min(limit, HARD_MAX_CHARS)}


async def extract_fields(
    router: Router, url: str, fields: dict[str, str], context: str | None = None
) -> dict[str, Any]:
    url = await ensure_public_url(url)
    wanted = clean_fields(fields)

    async def invoke(provider: Provider, call: Call) -> dict[str, Any]:
        return await provider.extract(call, url, wanted)

    provider_name, values = await router.dispatch("extract_fields", host_of(url), context, invoke)
    return {"url": url, "fields": values, "provider": provider_name}


async def lookup_company(
    router: Router,
    name: str,
    github: str | None = None,
    context: str | None = None,
    website: str | None = None,
) -> dict[str, Any]:
    name = name.strip()[:200]
    if not name and not github:
        raise ToolInputError("name is empty")
    site = (website or "").strip()[:300] or None

    async def invoke(provider: Provider, call: Call) -> dict[str, Any]:
        return await provider.lookup(call, name, github, site)

    _, result = await router.dispatch("lookup_company", github or name, context, invoke)
    return dict(result)


async def company_profile(router: Router, url: str, context: str | None = None) -> dict[str, Any]:
    """A company's LinkedIn record. Only a LinkedIn company page is accepted."""
    page = linkedin_company_url(url)
    if page is None:
        raise ToolInputError("url must be a LinkedIn company page")

    async def invoke(provider: Provider, call: Call) -> dict[str, Any]:
        return await provider.company(call, page)

    subject = page.removeprefix("https://www.")
    _, record = await router.dispatch("company_profile", subject, context, invoke)
    return {**dict(record), "page": page}


async def content_inventory(router: Router, url: str, context: str | None = None) -> dict[str, Any]:
    """How much a company publishes, counted in code from its sitemaps and feeds (see
    `studio1_router.inventory`). Plain HTTP to public addresses only; no provider, no key."""
    url = await ensure_public_url(url)
    started = time.monotonic()
    error: str | None = None
    try:
        return await inventory.inventory(url, transport=router._transport)
    except Exception as exc:
        error = type(exc).__name__
        raise
    finally:
        router.usage.record(
            tool="content_inventory",
            provider="http",
            error=error,
            duration_ms=int((time.monotonic() - started) * 1000),
            context=context,
            subject=host_of(url),
            now=router._clock(),
        )


async def distribution(
    router: Router, url: str, name: str | None = None, context: str | None = None
) -> dict[str, Any]:
    """Where a company publishes and distributes, counted in code from public endpoints (see
    `studio1_router.distribution`). Plain HTTP to public addresses; Reddit and Product Hunt fall
    back to the router's own web search. Every outbound call is one usage-log line."""
    url = await ensure_public_url(url)
    clean = (name or "").strip()[:100] or None

    def record(subject: str, error: str | None, duration_ms: int) -> None:
        router.usage.record(
            tool="distribution",
            provider="http",
            error=error,
            duration_ms=duration_ms,
            context=context,
            subject=subject,
            now=router._clock(),
        )

    async def search(query: str) -> list[dict[str, str]]:
        return await web_search(router, query, 8, context)

    return await distribution_tool.distribution(
        url,
        clean,
        transport=router._transport,
        now=router._clock(),
        env=router._env,
        search=search,
        log=record,
    )


#: Hosts that are never a competitor: review sites, directories, social, news, blogging, code.
NON_COMPANY_HOSTS = {
    "g2.com": "review site",
    "capterra.com": "review site",
    "trustpilot.com": "review site",
    "gartner.com": "review site",
    "producthunt.com": "directory",
    "crunchbase.com": "directory",
    "alternativeto.net": "directory",
    "linkedin.com": "social network",
    "x.com": "social network",
    "twitter.com": "social network",
    "facebook.com": "social network",
    "instagram.com": "social network",
    "youtube.com": "social network",
    "reddit.com": "social network",
    "medium.com": "blogging platform",
    "substack.com": "blogging platform",
    "dev.to": "blogging platform",
    "hashnode.com": "blogging platform",
    "github.com": "code host",
    "wikipedia.org": "encyclopedia",
    "techcrunch.com": "news",
    "forbes.com": "news",
    "venturebeat.com": "news",
    "news.ycombinator.com": "news",
}


def _registered(host: str) -> str:
    return host.lower().removeprefix("www.")


def _non_company(host: str) -> str | None:
    for listed, reason in NON_COMPANY_HOSTS.items():
        if host == listed or host.endswith("." + listed):
            return reason
    return None


def _company_name(host: str) -> str:
    labels = host.split(".")
    return labels[-2] if len(labels) >= 2 else host


async def similar_companies(
    router: Router, url: str, limit: int = 10, context: str | None = None
) -> dict[str, Any]:
    """Competitor candidates for a homepage: Exa find-similar, else web search. Candidates only."""
    url = await ensure_public_url(url)
    limit = max(1, min(limit, 25))
    source_host = _registered(host_of(url))
    note: str | None = None
    source = "exa find-similar"
    hits: list[dict[str, str]]

    async def invoke(provider: Provider, call: Call) -> list[dict[str, str]]:
        found = await provider.similar(call, url, limit * 2 + 5)
        return [h.as_dict() for h in found]

    try:
        _, hits = await router.dispatch("similar_companies", source_host, context, invoke)
    except AllProvidersFailed as exc:
        source = "web search"
        note = (
            f"These are search hits, not vetted companies (find-similar was not available: {exc})."
        )
        hits = await web_search(
            router, f"{_company_name(source_host)} alternatives", limit * 2 + 5, context
        )
    candidates: list[dict[str, str]] = []
    dropped: list[dict[str, str]] = []
    seen: set[str] = set()
    for hit in hits:
        host = _registered(host_of(hit["url"]))
        if not host or host in seen:
            continue
        seen.add(host)
        if host == source_host:
            dropped.append({"host": host, "reason": "the source company"})
        elif (why := _non_company(host)) is not None:
            dropped.append({"host": host, "reason": why})
        elif len(candidates) < limit:
            candidates.append(
                {
                    "title": hit["title"],
                    "url": hit["url"],
                    "host": host,
                    "snippet": hit["snippet"],
                }
            )
    return {
        "candidates": candidates,
        "dropped": dropped,
        "source": source,
        "note": note,
    }
