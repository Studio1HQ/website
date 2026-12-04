"""The MCP tools the agent sees. Providers behind them are the router's business.

Each tool is a thin wrapper over `studio1_router.tools`, the same functions the worker's
enrichment step calls in-process. `company_profile` is not offered here: only the worker uses it.
"""

from __future__ import annotations

from collections.abc import Awaitable
from typing import Any

from fastmcp import FastMCP
from fastmcp.exceptions import ToolError

from studio1_router import tools
from studio1_router.guard import RouterGuard
from studio1_router.router import AllProvidersFailed, Router
from studio1_router.safety import UnsafeUrl


async def _served[T](work: Awaitable[T]) -> T:
    try:
        return await work
    except AllProvidersFailed as exc:
        raise ToolError(str(exc)) from exc
    except UnsafeUrl as exc:
        raise ToolError(f"URL refused: {exc}") from exc
    except tools.ToolInputError as exc:
        raise ToolError(str(exc)) from exc


def build_app(mcp: FastMCP, *, authorization: str, port: int) -> RouterGuard:
    """fastmcp's HTTP app behind the guard, for every path."""
    return RouterGuard(mcp.http_app(path="/mcp"), authorization=authorization, port=port)


def build_server(router: Router) -> FastMCP:
    mcp = FastMCP("router")

    @mcp.tool
    async def web_search(
        query: str, max_results: int = 8, context: str | None = None
    ) -> list[dict[str, str]]:
        """Search the web. Returns a list of results with title, url and snippet."""
        return await _served(tools.web_search(router, query, max_results, context))

    @mcp.tool
    async def read_page(url: str, context: str | None = None) -> dict[str, Any]:
        """Read a public web page as markdown or text, trimmed to a maximum length."""
        return await _served(tools.read_page(router, url, context))

    @mcp.tool
    async def extract_fields(
        url: str, fields: dict[str, str], context: str | None = None
    ) -> dict[str, Any]:
        """Pull named fields out of a public page. fields maps each name to what to extract."""
        return await _served(tools.extract_fields(router, url, fields, context))

    @mcp.tool
    async def lookup_company(
        name: str,
        github: str | None = None,
        context: str | None = None,
        website: str | None = None,
    ) -> dict[str, Any]:
        """Public GitHub facts for a company (org or owner/repo), or candidates when none given.

        With `website` and no `github`, an org whose GitHub profile names that same website is
        taken as the company and its facts come back (`matched_by` is "website").
        """
        return await _served(tools.lookup_company(router, name, github, context, website))

    @mcp.tool
    async def content_inventory(url: str, context: str | None = None) -> dict[str, Any]:
        """How much a company publishes, counted from its sitemaps and feeds (no model reads pages).

        Give a homepage or blog URL. Returns URL counts per section, posts in the last
        30/90/365 days and per month (published or path dates), separate lastmod-based counts,
        the 30 latest posts and a type tally by title. Counts are null when no sitemap or feed
        exists: then read the blog index with read_page.
        """
        return await _served(tools.content_inventory(router, url, context))

    @mcp.tool
    async def distribution(
        url: str, name: str | None = None, context: str | None = None
    ) -> dict[str, Any]:
        """Where a company publishes and distributes, counted from public endpoints (no model).

        Give the homepage and the company name. Per channel (blog, engineering blog, cookbook,
        changelog, docs, newsletter, DEV, Hashnode, Medium, Substack, beehiiv, YouTube, GitHub,
        Hacker News, Reddit, Product Hunt, X, LinkedIn, Discord): found, url, how_found,
        last_90, last_365, latest (up to 5) and a note. X, LinkedIn and Discord are "linked, not
        counted". A count is null when it cannot be read; never estimate it. Takes up to 30 s.
        """
        return await _served(tools.distribution(router, url, name, context))

    @mcp.tool
    async def similar_companies(
        url: str, limit: int = 10, context: str | None = None
    ) -> dict[str, Any]:
        """Competitor candidates for a company homepage (Exa find-similar, else web search).

        Always candidates: you decide who really competes. Review sites, directories, social
        networks, news and code hosts are dropped and listed under `dropped`.
        """
        return await _served(tools.similar_companies(router, url, limit, context))

    return mcp
