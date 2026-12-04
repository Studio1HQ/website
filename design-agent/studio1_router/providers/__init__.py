"""Provider adapters, one module each. `ALL` is the registry the router reads."""

from __future__ import annotations

from studio1_router.providers import brightdata, exa, github, olostep, scrapegraph
from studio1_router.providers.base import Provider

ALL: dict[str, Provider] = {
    p.name: p
    for p in (
        exa.PROVIDER,
        scrapegraph.PROVIDER,
        brightdata.PROVIDER,
        olostep.PROVIDER,
        github.PROVIDER,
    )
}
