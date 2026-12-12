"""The four deck families and which Studio1 service uses which.

The headings are the ones in skills/studio1-context/references/services.md. A family is a style
and a set of preset words (studio1_pptx/presets.toml), drawn by studio1_pptx.fill.
"""

from __future__ import annotations

DEFAULT_TEMPLATE = "content"
TEMPLATES = ("content", "launch", "growth", "docs")

SERVICE_TEMPLATE: dict[str, str] = {
    "Technical Content Marketing Agency for Developer Tools": "content",
    "Developer Content Distribution": "content",
    "AEO Agency": "content",
    "Product Launch Service": "launch",
    "Developer Video and Demo Production": "launch",
    "GitHub Growth Agency": "growth",
    "Developer Relations & Growth Campaigns": "growth",
    "Influencer Marketing Agency": "growth",
    "Reddit Marketing Agency": "growth",
    "Developer Documentation & DX Audits": "docs",
}


def template_for(service: str) -> str:
    """The template for a service heading. Matches the full heading, then a shortened one such as
    "Technical Content Marketing"; anything else gets the default."""
    key = " ".join(service.split()).casefold()
    for heading, template in SERVICE_TEMPLATE.items():
        if heading.casefold() == key:
            return template
    for heading, template in SERVICE_TEMPLATE.items():
        if key and (heading.casefold().startswith(key) or key.startswith(heading.casefold())):
            return template
    return DEFAULT_TEMPLATE
