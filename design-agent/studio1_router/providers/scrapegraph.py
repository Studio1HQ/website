"""ScrapeGraphAI: extract, read and search through the v2 API (key in SGAI_API_KEY).

Docs used, 2026-11-27:
  https://docs.scrapegraphai.com/api-reference/introduction.md  (v2 is current; the v1 host
    api.scrapegraphai.com/v1 and its names smartscraper, searchscraper and markdownify are
    deprecated, so this targets v2 only)
  https://docs.scrapegraphai.com/services/extract.md
  https://docs.scrapegraphai.com/services/scrape.md
  https://docs.scrapegraphai.com/services/search.md
Base https://v2-api.scrapegraphai.com, header `SGAI-APIKEY`.

extract: POST /api/extract {url, prompt, schema}; the object is in the response `json` field.
read: POST /api/scrape {url, formats: [{type: "markdown"}]}; text in results.markdown.data[].
  The docs show no final URL, so the requested URL is returned.
search: POST /api/search {query, numResults}. Checked against the live API, 2026-12-04: the
  response is {id, results: [{url, title, content, metadata}], metadata}; `content` is the page's
  text (can be long), so the snippet is cut to SNIPPET_CHARS. It may return fewer results than
  numResults. Search fetches every result page before it answers, so one slow page holds up the
  whole call: `fetchConfig` asks for the fast fetch and gives each page SEARCH_PAGE_MS (fields
  from the scrape docs, which search's docs point to; neither changes the cost). Measured
  2026-12-04 on six new queries of 8 results: default median 9.9 s, slowest 63 s; fast with
  5 s a page median 7.3 s, slowest 9.9 s, results 6 to 8.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from studio1_router.providers.base import (
    Call,
    Page,
    Provider,
    ProviderError,
    SearchHit,
    as_dict,
    parse_json,
    request,
    text_of,
)

API = "https://v2-api.scrapegraphai.com/api"
SNIPPET_CHARS = 400
#: How long search waits for one result page, in milliseconds (the API allows 1000 to 60000).
SEARCH_PAGE_MS = 5000


class ScrapeGraph(Provider):
    name = "scrapegraph"
    key_env = "SGAI_API_KEY"
    VERIFIED = {"search": True, "read": True, "extract": True}

    def _headers(self, call: Call) -> dict[str, str]:
        return {"SGAI-APIKEY": call.key, "Content-Type": "application/json"}

    async def extract(self, call: Call, url: str, fields: Mapping[str, str]) -> dict[str, Any]:
        prompt = "Extract these fields from the page, null when absent: " + "; ".join(
            f"{k}: {d}" for k, d in fields.items()
        )
        schema = {
            "type": "object",
            "properties": {
                k: {"type": ["string", "null"], "description": d} for k, d in fields.items()
            },
        }
        body = await request(
            call,
            "POST",
            f"{API}/extract",
            headers=self._headers(call),
            json_body={"url": url, "prompt": prompt, "schema": schema},
        )
        data = as_dict(as_dict(parse_json(body)).get("json"))
        return {k: data.get(k) for k in fields}

    async def read(self, call: Call, url: str) -> Page:
        body = await request(
            call,
            "POST",
            f"{API}/scrape",
            headers=self._headers(call),
            json_body={"url": url, "formats": [{"type": "markdown"}]},
        )
        results = as_dict(as_dict(parse_json(body)).get("results"))
        parts = as_dict(results.get("markdown")).get("data")
        if not isinstance(parts, list) or not parts:
            raise ProviderError("no markdown in the response")
        return Page(url, "\n\n".join(text_of(p) for p in parts))

    async def search(self, call: Call, query: str, limit: int) -> list[SearchHit]:
        body = await request(
            call,
            "POST",
            f"{API}/search",
            headers=self._headers(call),
            json_body={
                "query": query,
                "numResults": max(1, min(limit, 20)),
                "fetchConfig": {"mode": "fast", "timeout": SEARCH_PAGE_MS},
            },
        )
        rows = as_dict(parse_json(body)).get("results")
        if not isinstance(rows, list):
            raise ProviderError("unexpected response shape")
        return [
            SearchHit(
                text_of(r.get("title")),
                text_of(r.get("url")),
                " ".join(text_of(r.get("content") or r.get("snippet")).split())[:SNIPPET_CHARS],
            )
            for r in rows
            if isinstance(r, dict) and r.get("url")
        ]


PROVIDER = ScrapeGraph()
