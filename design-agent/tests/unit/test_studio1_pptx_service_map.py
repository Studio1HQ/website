"""The service map in studio1_pptx/presets.toml: every Studio1 service lists real, public case
studies, each snippet has a source in the context pack, and the deck shows the snippet for the
outline's service, with a link to the public case study."""

from __future__ import annotations

import copy
import re
import tomllib
from pathlib import Path
from typing import Any

import pytest
from pptx import Presentation

from studio1_pptx import check_deck
from studio1_pptx.fill import (
    LINK_TEXT,
    build_proposal,
    case_view,
    elements,
    presets,
    service_entry,
    validate_proposal,
)
from tests.unit.test_studio1_pptx_templates import LONG, _all_texts, _write

ROOT = Path(__file__).resolve().parents[2]
CONTEXT = ROOT / "skills" / "studio1-context" / "references"
# The agent lives inside the website repository; its case-study pages are one level up.
WEBSITE = ROOT.parent
ANGLES = {
    "content", "aeo", "distribution", "github_growth", "devrel", "community", "launch", "video",
    "docs", "influencer",
}  # fmt: skip
SERVICES = re.findall(r"^## (.+)$", (CONTEXT / "services.md").read_text(encoding="utf-8"), re.M)
MAP = presets()["services"]
CASES = presets()["case_studies"]
ANGLE_ROWS = [(s, a) for s, c in CASES.items() for a in c.get("angles", {})]


def _draft_on_website(slug: str) -> bool | None:
    page = WEBSITE / "content" / "case-studies" / "en" / f"{slug}.mdx"
    if not page.is_file():
        return None
    head = page.read_text(encoding="utf-8").split("---")[1]
    return re.search(r"^draft:\s*true\s*$", head, re.M) is not None


def test_every_service_has_a_ranked_entry_with_a_known_angle() -> None:
    assert len(SERVICES) == 11
    assert set(MAP) == set(SERVICES)
    for service, entry in MAP.items():
        assert entry["angle"] in ANGLES | {"default"}, service
        assert entry["case_studies"], service
        assert len(set(entry["case_studies"])) == len(entry["case_studies"]), service


def test_every_listed_case_study_exists_and_is_public() -> None:
    for service, entry in MAP.items():
        for slug in entry["case_studies"]:
            assert slug in CASES and CASES[slug]["public"] is True, f"{service}: {slug}"
    for slug in CASES:
        draft = _draft_on_website(slug)
        if draft is not None:  # only where the website checkout is present
            assert CASES[slug]["public"] is (not draft), slug


def test_listed_case_studies_show_the_services_angle_or_say_so() -> None:
    """A ranked slug without the service's angle falls back to its default metric, so only
    "default" services may list slugs lacking the angle."""
    for service, entry in MAP.items():
        if entry["angle"] == "default":
            continue
        for slug in entry["case_studies"]:
            assert entry["angle"] in CASES[slug].get("angles", {}), f"{service}: {slug}"


@pytest.mark.parametrize(("slug", "angle"), ANGLE_ROWS)
def test_every_angle_is_sourced_and_its_element_belongs_to_the_case_study(
    slug: str, angle: str
) -> None:
    shown = CASES[slug]["angles"][angle]
    assert angle in ANGLES and shown["value"] and shown["label"] and shown["line"]
    assert len(shown["label"]) <= 80 and len(shown["line"]) <= 130
    source = (CONTEXT / "case-studies" / f"{slug}.md").read_text(encoding="utf-8").casefold()
    assert shown["value"].casefold() in source, f"{slug}.{angle}: value has no source"
    if "element" in shown:
        element = elements()[shown["element"]]
        assert element["case_study"] == slug and element["slot"] == "plate"


# ---- the deck -------------------------------------------------------------------------------------


def _outline(service: str, **extra: Any) -> dict[str, Any]:
    data = copy.deepcopy(LONG)
    data.pop("case_studies", None)
    return data | {"service": service} | extra


def _previous_work(deck: Path) -> list[str]:
    return _all_texts(deck)[7]


def _links(deck: Path) -> list[str]:
    slide = Presentation(str(deck)).slides[7]
    return [
        r.hyperlink.address
        for sh in slide.shapes
        if sh.has_text_frame
        for p in sh.text_frame.paragraphs
        for r in p.runs
        if r.hyperlink.address
    ]


@pytest.mark.parametrize("service", [s for s in MAP if s != "Influencer Marketing Agency"])
def test_a_deck_without_case_studies_uses_the_maps_first_three(
    tmp_path: Path, service: str
) -> None:
    data = _outline(service)
    validate_proposal(data)
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    texts = _previous_work(deck)
    first_three = MAP[service]["case_studies"][:3]
    for slug in first_three:
        view = case_view(slug, service)
        assert view["value"] in texts and view["label"] in texts and view["line"] in texts
    assert _links(deck) == [f"https://www.studio1hq.com/case-studies/{s}" for s in first_three]
    assert texts.count(LINK_TEXT) == len(first_three)
    assert check_deck(deck, _write(tmp_path, data, "again.json")).ok


def test_the_snippet_follows_the_service_not_the_case_study(tmp_path: Path) -> None:
    growth = case_view("insforge", "GitHub Growth Agency")
    launch = case_view("insforge", "Product Launch Service")
    assert (growth["value"], launch["value"]) == ("10x", "#1")
    assert "#1 on Product Hunt" in launch["label"] or "Product Hunt" in launch["label"]
    # A shortened heading finds the same entry.
    assert (
        service_entry("Technical Content Marketing")
        is MAP["Technical Content Marketing Agency for Developer Tools"]
    )
    data = _outline("Product Launch Service", case_studies=["insforge", "memori", "jozu"])
    texts = _previous_work(build_proposal(_write(tmp_path, data), tmp_path / "d.pptx"))
    assert launch["value"] in texts and launch["label"] in texts
    assert growth["label"] not in texts


def test_a_case_study_without_the_angle_shows_its_default_metric() -> None:
    view = case_view("jozu", "GitHub Growth Agency")
    assert (view["value"], view["label"]) == (
        CASES["jozu"]["metric"]["value"],
        CASES["jozu"]["metric"]["label"],
    )
    assert view["line"] == CASES["jozu"]["line"]


def test_results_style_shows_the_angles_element_and_only_that(tmp_path: Path) -> None:
    growth = case_view("insforge", "GitHub Growth Agency", results=True)
    launch = case_view("insforge", "Product Launch Service", results=True)
    aeo = case_view("insforge", "AEO Agency", results=True)
    assert growth["picture"]["id"] == "chart-insforge-stars"
    assert launch["picture"]["id"] == "proof-insforge-launch"
    assert aeo["picture"]["id"] == "proof-insforge-ai-search"
    # An angle without a picture shows the cover plate, never an unrelated chart.
    assert case_view("insforge", "Developer Video and Demo Production", results=True)["picture"] is None  # fmt: skip
    # A case study without the angle falls back to its default result picture.
    assert case_view("openlore", "Product Launch Service", results=True)["picture"]["case_study"] == "openlore"  # fmt: skip
    data = _outline("GitHub Growth Agency", previous_work_style="results")
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    names = [sh.name for sh in Presentation(str(deck)).slides[7].shapes]
    assert "case-insforge" in names and check_deck(deck, _write(tmp_path, data, "b.json")).ok


def test_a_thin_service_is_topped_up_from_the_family_not_padded(tmp_path: Path) -> None:
    data = _outline("Influencer Marketing Agency")
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    links = _links(deck)
    assert links[0].endswith("/memori") and len(links) == 3
    assert case_view("memori", "Influencer Marketing Agency")["value"] == "Creator partnerships"


def test_the_outline_may_still_name_its_own_case_studies(tmp_path: Path) -> None:
    data = _outline("GitHub Growth Agency", case_studies=["corsair", "ittybit", "jozu"])
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    assert [u.rsplit("/", 1)[1] for u in _links(deck)] == ["corsair", "ittybit", "jozu"]


def test_a_draft_case_study_gets_no_link(monkeypatch: pytest.MonkeyPatch) -> None:
    flagged = copy.deepcopy(presets())
    flagged["case_studies"]["jozu"]["public"] = False
    monkeypatch.setattr("studio1_pptx.fill.presets", lambda: flagged)
    assert case_view("jozu", "Developer Relations & Growth Campaigns")["url"] is None


def test_the_schema_no_longer_requires_case_studies() -> None:
    data = _outline("GitHub Growth Agency")
    assert "case_studies" not in validate_proposal(data)


def test_presets_toml_parses_with_every_case_study_flagged() -> None:
    raw = tomllib.loads((ROOT / "studio1_pptx" / "presets.toml").read_text(encoding="utf-8"))
    assert all("public" in c for c in raw["case_studies"].values())


PITCHES = ROOT / "skills" / "studio1-pitch-deck" / "references" / "pitches"
PITCH_SERVICE = {
    "content.md": "Technical Content Marketing Agency for Developer Tools",
    "github-growth.md": "GitHub Growth Agency",
    "devrel.md": "Developer Relations & Growth Campaigns",
    "docs-audit.md": "Developer Documentation & DX Audits",
    "launch.md": "Product Launch Service",
}


def _fit_rows(name: str) -> list[tuple[str, str]]:
    text = (PITCHES / name).read_text(encoding="utf-8")
    section = text.split("## Case studies that fit", 1)[1].split("\n## ", 1)[0]
    return re.findall(r"^- `([a-z0-9-]+)`: (.+)$", section, re.M)


@pytest.mark.parametrize(("name", "service"), PITCH_SERVICE.items())
def test_pitch_files_list_the_maps_picks_with_their_snippets(name: str, service: str) -> None:
    # The sandbox reads the pitch file, not presets.toml, so the two must agree.
    rows = _fit_rows(name)
    assert [slug for slug, _ in rows] == MAP[service]["case_studies"]
    angle = MAP[service]["angle"]
    for slug, line in rows:
        snippet = CASES[slug]["angles"][angle]
        assert snippet["value"] in line and snippet["label"] in line, (name, slug)


def test_community_pitch_lists_case_studies_with_that_angle() -> None:
    for slug, line in _fit_rows("community.md"):
        angles = CASES[slug]["angles"]
        snippet = angles.get("community") or angles["distribution"]
        assert snippet["value"] in line, slug


def test_case_study_links_are_drawn_in_the_brand_colour(tmp_path: Path) -> None:
    # Slides ignores a link run's own colour and uses the theme's, which was Office blue.
    from studio1_pptx.brand import load_brand

    outline = _outline("GitHub Growth Agency")
    deck = tmp_path / "deck.pptx"
    build_proposal(_write(tmp_path, outline), deck)
    theme = Presentation(str(deck)).slide_master.part.part_related_by(
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme"
    )
    xml = theme.blob.decode()
    orange = load_brand().print_
    assert f'<a:hlink><a:srgbClr val="{orange}"/>' in xml
    assert f'<a:folHlink><a:srgbClr val="{orange}"/>' in xml
