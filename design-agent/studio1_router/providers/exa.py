"""Exa: search and read through the REST API (key in EXA_API_KEY, header `x-api-key`).

Docs used, 2026-12-04:
  https://docs.exa.ai/reference/search        POST https://api.exa.ai/search
  https://docs.exa.ai/reference/get-contents  POST https://api.exa.ai/contents

search: body {query, numResults 1-100, contents: {highlights: {maxCharacters}}}; response
  results[] of {title, url, publishedDate?, highlights: [str]}. The snippet is the highlights
  joined, cut to SNIPPET_CHARS; the published date, when given, is put in front of it.
read: body {urls: [url], text: {maxCharacters}}; response results[].text, plus statuses[] of
  {id, status: success|error, error: {tag, httpStatusCode}}. The docs give no final URL for a
  redirect, so the requested URL is returned.
similar: https://docs.exa.ai/reference/find-similar-links  POST https://api.exa.ai/findSimilar
  (marked deprecated in Exa's deprecations page and OpenAPI spec of 2026-12-04, still served; the
  spec at https://exa.ai/docs/exa-spec.yaml is the source for the body). Body {url, numResults
  1-100, excludeSourceDomain, contents: {highlights: {maxCharacters}}}; the response is the same
  results[] shape as search. Exa asks new integrations to use /search with a description instead;
  switch when /findSimilar is removed.
"""

from __future__ import annotations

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

API = "https://api.exa.ai"
SNIPPET_CHARS = 400
#: Exa cuts the page text itself; the router's own max_chars cuts it again.
READ_CHARS = 200_000


class Exa(Provider):
    name = "exa"
    key_env = "EXA_API_KEY"
    VERIFIED = {"search": True, "read": True, "similar": True}

    def _headers(self, call: Call) -> dict[str, str]:
        return {"x-api-key": call.key, "Content-Type": "application/json"}

    async def search(self, call: Call, query: str, limit: int) -> list[SearchHit]:
        body = await request(
            call,
            "POST",
            f"{API}/search",
            headers=self._headers(call),
            json_body={
                "query": query,
                "numResults": max(1, min(limit, 100)),
                "contents": {"highlights": {"maxCharacters": SNIPPET_CHARS}},
            },
        )
        return self._hits(body)

    async def similar(self, call: Call, url: str, limit: int) -> list[SearchHit]:
        body = await request(
            call,
            "POST",
            f"{API}/findSimilar",
            headers=self._headers(call),
            json_body={
                "url": url,
                "numResults": max(1, min(limit, 100)),
                "excludeSourceDomain": True,
                "contents": {"highlights": {"maxCharacters": SNIPPET_CHARS}},
            },
        )
        return self._hits(body)

    @staticmethod
    def _hits(body: bytes) -> list[SearchHit]:
        rows = as_dict(parse_json(body)).get("results")
        if not isinstance(rows, list):
            raise ProviderError("unexpected response shape")
        hits = []
        for row in rows:
            if not isinstance(row, dict) or not row.get("url"):
                continue
            marks = row.get("highlights")
            snippet = " ".join(text_of(m) for m in marks) if isinstance(marks, list) else ""
            snippet = " ".join(snippet.split())[:SNIPPET_CHARS]
            date = text_of(row.get("publishedDate"))[:10]
            if date:
                snippet = f"({date}) {snippet}".strip()
            hits.append(SearchHit(text_of(row.get("title")), text_of(row["url"]), snippet))
        return hits

    async def read(self, call: Call, url: str) -> Page:
        body = await request(
            call,
            "POST",
            f"{API}/contents",
            headers=self._headers(call),
            json_body={"urls": [url], "text": {"maxCharacters": READ_CHARS}},
        )
        data = as_dict(parse_json(body))
        rows = data.get("results")
        text = text_of(rows[0].get("text")) if isinstance(rows, list) and rows else ""
        if text:
            return Page(url, text)
        statuses = data.get("statuses")
        error = (
            as_dict(statuses[0]).get("error") if isinstance(statuses, list) and statuses else None
        )
        tag = text_of(as_dict(error).get("tag")) if isinstance(error, dict) else ""
        raise ProviderError(f"no text in the response{f' ({tag})' if tag else ''}")


PROVIDER = Exa()
