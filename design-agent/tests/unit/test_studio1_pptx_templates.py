"""The proposal deck: schema, preset slides, four families, logo and founder blanks. Offline."""

from __future__ import annotations

import copy
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest
from click.testing import CliRunner
from PIL import Image
from pptx import Presentation
from pptx.slide import Slide as PptxSlide

from studio1_pptx import OutlineError, check_deck
from studio1_pptx.__main__ import main
from studio1_pptx.brand import HEADLINE_FONT, load_brand
from studio1_pptx.build import count_lines
from studio1_pptx.fill import (
    SCHEMA_PATH,
    build_proposal,
    case_view,
    expected_texts,
    family_of,
    presets,
    slide_keys,
)
from studio1_pptx.templates import SERVICE_TEMPLATE, TEMPLATES, template_for
from studio1_worker.decks import build_editable_decks

ROOT = Path(__file__).resolve().parents[2]
SERVICES = ROOT / "skills" / "studio1-context" / "references" / "services.md"
SERVICE_FOR = {
    "content": "Technical Content Marketing Agency for Developer Tools",
    "growth": "GitHub Growth Agency",
    "launch": "Product Launch Service",
    "docs": "Developer Documentation & DX Audits",
}
SLIDES = {"content": 11, "growth": 11, "launch": 11, "docs": 10}

LONG: dict[str, Any] = {
    "format": "proposal",
    "company": "Exa",
    "company_url": "https://exa.ai",
    "service": SERVICE_FOR["content"],
    "deck_title": "Technical posts that put Exa in every agent builder's first search",
    "draft": True,
    "date": "2026-12-04",
    "asked": "We want more developers to find Exa through tutorials, not only our own launch posts.",
    "goal": "Make Exa the search API agent builders learn on and the one AI answers recommend.",
    "focus": ["Search API", "Websets", "Research API", "Contents and crawling"],
    "actions": [
        {
            "found": "Your posts are mostly launches, few build-alongs",
            "action": "Write build-along tutorials for each agent framework",
            "how": "Each one is built and tested by an engineer, so the code runs on the reader's machine.",
        },
        {
            "found": "Developers compare search APIs before they pick one",
            "action": "Publish honest comparison posts",
            "how": "Exa next to the closest APIs, on the searches developers type.",
        },
        {
            "found": "Some endpoints were retired without a guide",
            "action": "Ship a migration guide",
            "how": "One page that moves a reader to the current API, with the code changes shown.",
        },
    ],
    "make": {
        "items": [
            {
                "name": "Tutorial",
                "example": "Build a research agent with Exa and LangGraph",
                "where": "Exa blog, DEV",
            },
            {
                "name": "Comparison",
                "example": "Exa vs Tavily: which search API for agents",
                "where": "Exa blog",
            },
            {
                "name": "Migration guide",
                "example": "Moving from the retired endpoints to Search",
                "where": "Exa docs",
            },
            {
                "name": "Quickstart",
                "example": "Your first Exa call in Python, in five minutes",
                "where": "Exa blog",
            },
        ],
        "distribution": "Every post is cross-posted to DEV and shared where developers already talk.",
    },
    "benefits": [
        {
            "headline": "Developers learn Exa by building",
            "line": "Every post ships a working agent, so a reader goes from search result to first call.",
        },
        {
            "headline": "Your team writes less, ships more",
            "line": "We handle research, drafts and testing. Your engineers review the technical parts.",
        },
        {
            "headline": "Found where agent builders look",
            "line": "Posts are shaped for the searches and AI answers developers use to pick a search API.",
        },
    ],
    "pilot": {
        "tracks": [
            {
                "name": "Tutorials",
                "line": "Build-along posts that ship a working agent on Exa.",
                "bullets": [
                    "[count: founder to fill] tutorials",
                    "One quickstart per framework",
                    "Reviewed by your engineers",
                ],
            },
            {
                "name": "Comparisons",
                "line": "Honest posts for the alternative searches.",
                "bullets": ["Exa vs the closest APIs", "[dates: founder to add]"],
            },
            {
                "name": "AI answers",
                "line": "Check where ChatGPT and Perplexity cite you.",
                "bullets": ["A baseline set of prompts", "Monthly re-check"],
            },
        ],
        "longer_term": "After the pilot we would move to a monthly programme.",
    },
    "case_studies": ["copilotkit", "tensorlake", "permit"],
    "notes": {"cover": "Draft for a founder.", "help": "Sample data. https://exa.ai/blog"},
}
MINIMAL: dict[str, Any] = {
    "format": "proposal",
    "company": "Acme",
    "company_url": "https://acme.dev",
    "service": SERVICE_FOR["content"],
    "deck_title": "Tutorials for Acme",
    "asked": None,
    "goal": "More developers start on Acme.",
    "actions": [
        {"found": "No tutorials yet", "action": "Write the first three", "how": "Build-alongs, tested."},
        {"found": "No comparison posts", "action": "Publish one", "how": "Acme next to its rival."},
    ],
    "make": {
        "items": [
            {"name": "Tutorial", "example": "Build a todo API on Acme", "where": "Acme blog"},
            {"name": "Comparison", "example": "Acme vs Rival", "where": "Acme blog"},
            {"name": "Quickstart", "example": "Acme in five minutes", "where": "Acme docs"},
        ]
    },
    "benefits": [
        {"headline": "Learn by building", "line": "Every post ships a working app."},
        {"headline": "Less writing for you", "line": "We write, you review."},
        {"headline": "Found by developers", "line": "Shaped for the searches they make."},
    ],
    "pilot": {
        "tracks": [{"name": "Tutorials", "line": "Build-alongs."}, {"name": "Cited", "line": "AI answers."}],
        "longer_term": None,
    },
    "case_studies": ["copilotkit", "tensorlake", "permit"],
}  # fmt: skip


def _write(tmp_path: Path, data: dict[str, Any], name: str = "outline.json") -> Path:
    path = tmp_path / name
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def _logo(tmp_path: Path) -> Path:
    path = tmp_path / "company.png"
    Image.new("RGBA", (180, 180), (30, 30, 200, 255)).save(path)
    return path


def _long(family: str) -> dict[str, Any]:
    data = copy.deepcopy(LONG)
    data["service"] = SERVICE_FOR[family]
    data["case_studies"] = presets()["families"][family]["case_studies"]
    return data


def _texts(slide: PptxSlide) -> list[str]:
    return [p.text for sh in slide.shapes if sh.has_text_frame for p in sh.text_frame.paragraphs]


def _all_texts(deck: Path) -> list[list[str]]:
    return [_texts(s) for s in Presentation(str(deck)).slides]


def _names(slide: PptxSlide) -> list[str]:
    return [sh.name for sh in slide.shapes]


@pytest.fixture(scope="module")
def decks(tmp_path_factory: pytest.TempPathFactory) -> dict[str, tuple[Path, Path]]:
    root = tmp_path_factory.mktemp("decks")
    out = {}
    for family in TEMPLATES:
        outline = _write(root, _long(family), f"{family}.json")
        out[family] = (outline, build_proposal(outline, root / f"{family}.pptx", logo=_logo(root)))
    return out


# ---- families ---------------------------------------------------------------------------------


def test_every_service_heading_maps_to_a_family() -> None:
    headings = re.findall(r"^#{2,3} (.+)$", SERVICES.read_text(encoding="utf-8"), re.MULTILINE)
    mapped = [h for h in headings if h in SERVICE_TEMPLATE]
    assert set(SERVICE_TEMPLATE.values()) == set(TEMPLATES)
    assert set(SERVICE_TEMPLATE) <= set(mapped), "a mapped heading is missing from services.md"
    assert template_for("GitHub Growth") == "growth"
    assert template_for("something unknown") == "content"


@pytest.mark.parametrize("family", TEMPLATES)
def test_each_family_builds_and_passes_check_with_no_overflow(
    decks: dict[str, tuple[Path, Path]], family: str
) -> None:
    outline, deck = decks[family]
    assert family_of(json.loads(outline.read_text())) == family
    result = check_deck(deck, outline)
    assert result.ok, result.failures
    assert result.slide_count == SLIDES[family] == len(slide_keys(family))
    assert any("proposal field" in line for line in result.passed)


def test_the_four_families_look_different(decks: dict[str, tuple[Path, Path]]) -> None:
    def motifs(deck: Path) -> set[str]:
        slide = Presentation(str(deck)).slides[0]
        return {n.rsplit("-", 1)[0] for n in _names(slide) if n.startswith("motif-")}

    cover_marks = {family: motifs(deck) for family, (_, deck) in decks.items()}
    assert len({frozenset(v) for v in cover_marks.values()}) == 4
    brand = load_brand()
    cards = {}
    for family, (_, deck) in decks.items():
        help_slide = Presentation(str(deck)).slides[3]
        card = next(sh for sh in help_slide.shapes if sh.name == "action-card-1")
        fill = str(card.fill.fore_color.rgb) if card.fill.type == 1 else "outline"
        cards[family] = fill
    assert len(set(cards.values())) == 4
    assert cards["growth"] == brand.ink
    docs_cover = Presentation(str(decks["docs"][1])).slides[0]
    assert str(docs_cover.background.fill.fore_color.rgb) == brand.night


@pytest.mark.parametrize("family", TEMPLATES)
def test_family_slides_follow_one_order(decks: dict[str, tuple[Path, Path]], family: str) -> None:
    prs = Presentation(str(decks[family][1]))
    make = "What we'll write" if family == "content" else "What we'll make"
    heads = ["About Studio1", "What you're after", "Where we can help", make,
             "How this helps you", "The pilot", "Previous work", "How we work"]  # fmt: skip
    for slide, head in zip(list(prs.slides)[1:], heads, strict=False):
        assert head in _texts(slide)
    last = _texts(list(prs.slides)[-1])
    assert "Next step" in last
    if family == "docs":
        assert len(prs.slides) == 10
    else:
        extra = "What you get" if family == "content" else "Tracking and guidelines"
        assert extra in _texts(list(prs.slides)[-2])
    assert SERVICE_FOR[family].upper() in " ".join(_texts(list(prs.slides)[6]))


def test_the_client_slides_teach_nothing_the_client_knows(
    decks: dict[str, tuple[Path, Path]],
) -> None:
    removed = {"About Exa", "The landscape", "What Exa is not doing yet", "Our recommendation"}
    assert not removed & set(sum(_all_texts(decks["content"][1]), []))


@pytest.mark.parametrize("family", TEMPLATES)
def test_the_lockup_shows_the_client_logo_on_the_client_slides(
    decks: dict[str, tuple[Path, Path]], family: str
) -> None:
    keys = slide_keys(family)
    slides = list(Presentation(str(decks[family][1])).slides)
    for key in ("after", "help", "make", "benefits", "pilot", "next_step"):
        names = _names(slides[keys.index(key)])
        assert "company-logo" in names and "lockup-x" in names, key
    for key in ("about_studio1", "previous_work", "how_we_work"):
        assert "company-logo" not in _names(slides[keys.index(key)]), key


def test_the_lockup_falls_back_to_the_company_name(tmp_path: Path) -> None:
    deck = build_proposal(_write(tmp_path, MINIMAL), tmp_path / "d.pptx")
    slide = list(Presentation(str(deck)).slides)[3]
    assert "company-name" in _names(slide) and "company-logo" not in _names(slide)
    assert "Acme" in _texts(slide)


def test_the_about_numbers_each_stay_on_one_line(decks: dict[str, tuple[Path, Path]]) -> None:
    slide = Presentation(str(decks["content"][1])).slides[1]
    tiles = [sh for sh in slide.shapes if re.fullmatch(r"number-\d", sh.name)]
    assert len(tiles) == 4
    for sh in tiles:
        run = sh.text_frame.paragraphs[0].runs[0]
        width = sh.width / 914400
        assert count_lines(run.text, width, run.font.size.pt, HEADLINE_FONT, -0.045) == 1
    product = next(sh for sh in tiles if sh.text_frame.text == "Product of the Day")
    assert product.text_frame.paragraphs[0].runs[0].font.size.pt <= 22


# ---- preset words -----------------------------------------------------------------------------


@pytest.mark.parametrize("family", TEMPLATES)
def test_preset_words_come_from_presets_toml(
    decks: dict[str, tuple[Path, Path]], family: str
) -> None:
    preset, studio1, cases = (
        presets()["families"][family],
        presets()["studio1"],
        presets()["case_studies"],
    )
    slides = _all_texts(decks[family][1])
    assert studio1["line"] in slides[1] and preset["proof"] in slides[1]
    for number in studio1["numbers"]:
        assert number["value"] in slides[1] and number["label"] in slides[1]
    names = [n for n in (sh.name for sh in Presentation(str(decks[family][1])).slides[1].shapes)]
    assert sum(n.startswith("logo-") for n in names) == len(studio1["logos"]) == 14
    for slug in preset["case_studies"]:
        case = case_view(slug, _long(family)["service"])
        assert case["line"] in slides[7] and cases[slug]["name"] not in slides[7]
        assert case["value"] in slides[7] and case["label"] in slides[7]
        assert cases[slug]["category"] in slides[7]
    shapes = Presentation(str(decks[family][1])).slides[8].shapes
    assert "how-we-work-diagram" in [sh.name for sh in shapes]  # the steps are drawn, not typed
    assert all(line in slides[8] for line in preset["you_do"])
    assert preset["next_step"] in slides[-1]
    quote = preset["testimonial"]
    assert {quote["quote"], quote["name"], quote["role"]} <= set(slides[-1])
    assert studio1["site"] in slides[-1] and studio1["case_studies_url"] in slides[-1]
    if family == "content":
        assert all(line in slides[9] for line in preset["you_get"])
    elif family != "docs":
        assert all(line in slides[9] for line in preset["tracking"])
        assert preset["excluded"] in slides[9]


def test_the_outline_cannot_change_preset_words(tmp_path: Path) -> None:
    data = _long("growth")
    data["notes"] = {"about_studio1": "A note, never a slide."}
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    assert "A note, never a slide." not in sum(_all_texts(deck), [])
    notes = Presentation(str(deck)).slides[1].notes_slide.notes_text_frame.text
    assert notes == "A note, never a slide."


def test_the_outline_can_pick_other_case_studies(tmp_path: Path) -> None:
    data = _long("content")
    data["case_studies"] = ["insforge", "memori", "jozu"]
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    cases = presets()["case_studies"]
    shown = _all_texts(deck)[7]
    views = [case_view(s, data["service"]) for s in data["case_studies"]]
    assert {v["line"] for v in views} <= set(shown)
    pictures = [
        sh.name
        for sh in Presentation(str(deck)).slides[7].shapes
        if sh.name.startswith("case-") and sh.name.count("-") == 1
    ]
    assert pictures == ["case-insforge", "case-memori", "case-jozu"]
    assert cases["copilotkit"]["name"] not in shown
    assert check_deck(deck, _write(tmp_path, data, "again.json")).ok


# ---- hiding what is empty -------------------------------------------------------------------------


def test_null_asked_focus_logo_and_longer_term_hide_cleanly(tmp_path: Path) -> None:
    outline = _write(tmp_path, MINIMAL)
    deck = build_proposal(outline, tmp_path / "d.pptx")
    prs = Presentation(str(deck))
    everything = sum(_all_texts(deck), [])
    assert "What you told us" not in everything and "What we would cover" not in everything
    assert "Longer term" not in everything
    assert not any(
        "asked" in n or "focus" in n or "longer-term" in n for s in prs.slides for n in _names(s)
    )
    assert not any(n == "company-logo" for s in prs.slides for n in _names(s))
    assert "distribution" not in sum((_names(s) for s in prs.slides), [])
    assert "Draft for review" not in everything
    result = check_deck(deck, outline)
    assert result.ok, result.failures


def test_the_cover_has_the_logo_the_tag_and_the_date(
    decks: dict[str, tuple[Path, Path]],
) -> None:
    cover = Presentation(str(decks["content"][1])).slides[0]
    texts = _texts(cover)
    assert {"Studio1 <> Exa", "Draft for review", "exa.ai", "4 December 2026"} <= set(texts)
    assert "company-logo" in _names(cover) and "logo" in _names(cover)


def test_an_unreadable_logo_is_left_off(tmp_path: Path) -> None:
    bad = tmp_path / "logo.png"
    bad.write_bytes(b"not an image")
    deck = build_proposal(_write(tmp_path, MINIMAL), tmp_path / "d.pptx", logo=bad)
    assert "company-logo" not in _names(Presentation(str(deck)).slides[0])


def test_a_logo_beside_the_outline_is_used_and_an_argument_overrides_it(tmp_path: Path) -> None:
    _logo(tmp_path).rename(tmp_path / "logo.png")
    outline = _write(tmp_path, MINIMAL)
    assert "company-logo" in _names(
        Presentation(str(build_proposal(outline, tmp_path / "a.pptx"))).slides[0]
    )
    other = tmp_path / "other"
    other.mkdir()
    other_logo = _logo(other)
    deck = build_proposal(outline, tmp_path / "b.pptx", logo=other_logo)
    picture = next(
        sh for sh in Presentation(str(deck)).slides[0].shapes if sh.name == "company-logo"
    )
    assert picture.image.blob == other_logo.read_bytes()


# ---- founder blanks, pricing, the landscape ------------------------------------------------------


def _accent_runs(slide: PptxSlide) -> list[str]:
    accents = {load_brand().print_700, load_brand().print_}
    found = []
    for sh in slide.shapes:
        if sh.has_text_frame:
            for p in sh.text_frame.paragraphs:
                for r in p.runs:
                    if re.fullmatch(r"\[[^\]]+\]", r.text) and str(r.font.color.rgb) in accents:
                        found.append(r.text)
    return found


@pytest.mark.parametrize("family", TEMPLATES)
def test_founder_blanks_render_in_the_print_accent(
    decks: dict[str, tuple[Path, Path]], family: str
) -> None:
    slides = list(Presentation(str(decks[family][1])).slides)
    assert _accent_runs(slides[6]) == ["[count: founder to fill]", "[dates: founder to add]"]
    assert _accent_runs(slides[-1]) == ["[price: founder to fill]"]
    assert "Pricing: [price: founder to fill]" in _texts(slides[-1]) or any(
        t.startswith("Pricing:") for t in _texts(slides[-1])
    )


def test_pricing_lines_a_founder_typed_replace_the_blank(tmp_path: Path) -> None:
    data = _long("content")
    data["pricing"] = ["Pilot: 3,000 USD", "Monthly: 5,000 USD"]
    deck = build_proposal(_write(tmp_path, data), tmp_path / "d.pptx")
    last = _all_texts(deck)[-1]
    assert "Pilot: 3,000 USD" in last and "Monthly: 5,000 USD" in last
    assert not any("founder to fill" in t for t in last)


# ---- what may appear on a slide -------------------------------------------------------------------

INTERNAL = re.compile(
    r"headline-|layer|ph:|deco:|longer_term|deck_title|company_url|"
    r"make\.|benefits\.|\bkind\b|\.md\b",
    re.IGNORECASE,
)


@pytest.mark.parametrize("family", TEMPLATES)
def test_no_internal_field_name_appears_as_slide_text(
    decks: dict[str, tuple[Path, Path]], family: str
) -> None:
    for number, texts in enumerate(_all_texts(decks[family][1]), start=1):
        for text in texts:
            assert not INTERNAL.search(text), f"slide {number}: {text!r}"


@pytest.mark.parametrize("family", TEMPLATES)
def test_frames_are_few_and_tagged_for_a_client_to_read(
    decks: dict[str, tuple[Path, Path]], family: str
) -> None:
    for slide in Presentation(str(decks[family][1])).slides:
        assert _names(slide).count("selection-frame") <= 1
        tags = [sh.text_frame.text for sh in slide.shapes if sh.name == "layer-tag"]
        assert all(tag in {"Studio1 <> Exa", "Pricing"} for tag in tags)


def test_sources_go_in_the_notes_never_on_the_slides(
    decks: dict[str, tuple[Path, Path]],
) -> None:
    prs = Presentation(str(decks["content"][1]))
    assert "https://exa.ai/blog" in prs.slides[3].notes_slide.notes_text_frame.text
    assert not any("https://" in t for texts in _all_texts(decks["content"][1]) for t in texts)


def test_check_fails_when_a_client_headline_is_missing(
    decks: dict[str, tuple[Path, Path]], tmp_path: Path
) -> None:
    outline, deck = decks["content"]
    prs = Presentation(str(deck))
    for sh in prs.slides[3].shapes:
        if sh.name == "action-1":
            sh.text_frame.paragraphs[0].runs[0].text = "Something else"
    edited = tmp_path / "edited.pptx"
    prs.save(str(edited))
    result = check_deck(edited, outline)
    assert not result.ok and any("Write build-along tutorials" in f for f in result.failures)


# ---- the schema and its limits ---------------------------------------------------------------------


def test_schema_is_valid_and_lists_exactly_the_known_case_studies() -> None:
    import jsonschema

    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    jsonschema.Draft202012Validator.check_schema(schema)
    assert set(schema["properties"]["case_studies"]["items"]["enum"]) == set(
        presets()["case_studies"]
    )
    assert set(schema["properties"]["notes"]["properties"]) == set(slide_keys("content"))


def _mutated(path: list[Any], value: Any) -> dict[str, Any]:
    data = copy.deepcopy(LONG)
    node = data
    for key in path[:-1]:
        node = node[key]
    if value is KeyError:
        del node[path[-1]]
    else:
        node[path[-1]] = value
    return data


def _long_text(n: int) -> str:
    return "x" * n


@pytest.mark.parametrize(
    ("path", "value", "message"),
    [
        (["company"], KeyError, "company: missing"),
        (["company"], _long_text(31), "company: at most 30 characters"),
        (["service"], _long_text(65), "service: at most 64 characters"),
        (["goal"], KeyError, "goal: missing"),
        (["goal"], _long_text(151), "goal: at most 150 characters"),
        (["asked"], _long_text(151), "asked: at most 150 characters"),
        (["focus"], ["a"] * 5, "focus: at most 4 items"),
        (["focus", 0], _long_text(35), r"focus\[0\]: at most 34 characters"),
        (["actions"], LONG["actions"][:1], "actions: needs at least 2"),
        (["actions"], LONG["actions"] * 2, "actions: at most 3 items"),
        (["actions", 0, "found"], _long_text(91), r"actions\[0\]\.found: at most 90"),
        (["actions", 1, "action"], _long_text(65), r"actions\[1\]\.action: at most 64"),
        (["actions", 2, "how"], _long_text(121), r"actions\[2\]\.how: at most 120"),
        (["actions", 0, "how"], KeyError, r"actions\[0\]\.how: missing"),
        (["make", "items"], LONG["make"]["items"][:2], "make.items: needs at least 3"),
        (["make", "items"], LONG["make"]["items"] * 2, "make.items: at most 6 items"),
        (["make", "items", 0, "name"], _long_text(29), r"make\.items\[0\]\.name: at most 28"),
        (["make", "items", 1, "example"], _long_text(65), r"make\.items\[1\]\.example: at most 64"),
        (["make", "items", 2, "where"], _long_text(37), r"make\.items\[2\]\.where: at most 36"),
        (["make", "distribution"], _long_text(121), "make.distribution: at most 120"),
        (["benefits"], LONG["benefits"][:2], "benefits: needs at least 3"),
        (["benefits"], LONG["benefits"] * 2, "benefits: at most 3 items"),
        (["benefits", 0, "headline"], _long_text(49), r"benefits\[0\]\.headline: at most 48"),
        (["benefits", 1, "line"], _long_text(121), r"benefits\[1\]\.line: at most 120"),
        (["benefits", 0, "headline"], "Up 10x in stars", r"benefits\[0\]\.headline: no digits"),
        (["benefits", 2, "line"], "Rank on page 1 of Google", r"benefits\[2\]\.line: no digits"),
        (["benefits", 1, "line"], "Save a lot of money, 5000 in fact", r"benefits\[1\]\.line: no digits"),
        (["benefits", 1, "line"], "Costs less than \u20b9 anything", r"benefits\[1\]\.line: no digits"),
        (["benefits", 1, "line"], "Worth every $", r"benefits\[1\]\.line: no digits"),
        (["pilot", "tracks"], LONG["pilot"]["tracks"][:1], "pilot.tracks: needs at least 2"),
        (["pilot", "tracks"], LONG["pilot"]["tracks"] * 2, "pilot.tracks: at most 3"),
        (["pilot", "tracks", 0, "name"], _long_text(29), r"pilot\.tracks\[0\]\.name: at most 28"),
        (["pilot", "tracks", 0, "line"], _long_text(73), r"pilot\.tracks\[0\]\.line: at most 72"),
        (["pilot", "tracks", 0, "bullets"], ["a"] * 4, r"pilot\.tracks\[0\]\.bullets: at most 3"),
        (["pilot", "tracks", 0, "bullets", 0], _long_text(41), r"bullets\[0\]: at most 40"),
        (["pilot", "longer_term"], _long_text(141), "pilot.longer_term: at most 140"),
        (["case_studies"], ["insforge", "memori"], "case_studies: needs at least 3"),
        (["case_studies"], ["insforge", "memori", "jozu", "corsair"], "case_studies: at most 3"),
        (["case_studies"], ["insforge", "nobody", "memori"], r"case_studies\[1\]: 'nobody' is not one of"),
        (["case_studies"], ["insforge", "insforge", "memori"], "case_studies: lists the same item"),
        (["about"], {"what": "x"}, "about: not a field"),
        (["gaps"], [], "gaps: not a field"),
        (["landscape"], [], "landscape: not a field"),
        (["recommendation"], {}, "recommendation: not a field"),
        (["extra"], "x", "extra: not a field"),
        (["format"], "report", "format"),
        (["company_url"], "exa.ai", "company_url: must be a full link"),
        (["deck_title"], "A deck \u2014 with a dash", "deck_title: contains em dash"),
        (["actions", 1, "found"], "Too good!", r"actions\[1\]\.found: contains exclamation mark"),
        (["pricing"], ["a", "b", "c", "d"], "pricing: at most 3"),
        (["notes", "gaps"], "x", "notes.gaps: not a field"),
    ],
)  # fmt: skip
def test_schema_errors_name_the_field(
    tmp_path: Path, path: list[Any], value: Any, message: str
) -> None:
    with pytest.raises(OutlineError, match=message):
        build_proposal(_write(tmp_path, _mutated(path, value)), tmp_path / "d.pptx")
    assert not (tmp_path / "d.pptx").exists()


def test_a_file_that_is_not_json_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "outline.json"
    path.write_text("{ nope")
    with pytest.raises(OutlineError, match="not valid JSON"):
        build_proposal(path, tmp_path / "d.pptx")


def _filled(node: dict[str, Any], seed: int = 0) -> Any:
    """The longest outline the schema allows, in words of an ordinary width."""
    words = (
        "Developers Measure Benchmarks Shipping Quickstart Workflows Integration Comparison".split()
    )
    kind = node.get("type")
    if "const" in node:
        return node["const"]
    if "enum" in node:
        return node["enum"][0]
    if isinstance(kind, list):
        kind = next(k for k in kind if k != "null")
    if kind == "string":
        if node.get("pattern", "").startswith("^https"):
            return "https://example.com/page"
        text = ""
        for i in range(seed, seed + 60):
            trial = f"{text} {words[i % len(words)]}".strip()
            if len(trial) > node.get("maxLength", 40):
                break
            text = trial
        return text
    if kind == "integer":
        return node["maximum"]
    if kind == "boolean":
        return True
    if kind == "array":
        if "enum" in node["items"]:
            return node["items"]["enum"][: node["maxItems"]]
        return [_filled(node["items"], seed + i) for i in range(node["maxItems"])]
    return {k: _filled(v, seed + len(k)) for k, v in node["properties"].items()}


@pytest.mark.parametrize("family", TEMPLATES)
def test_the_longest_outline_the_schema_allows_still_fits_every_slide(
    tmp_path: Path, family: str
) -> None:
    data = _filled(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))
    data.update(
        service=SERVICE_FOR[family], company="Meridian Analytics Platform Co", date="2026-12-04"
    )
    data["case_studies"] = ["insforge", "memori", "corsair"]
    data.pop("visuals", None)
    data["previous_work_style"] = "results"
    data["notes"] = {}
    outline = _write(tmp_path, data)
    deck = build_proposal(outline, tmp_path / "d.pptx", logo=_logo(tmp_path))
    result = check_deck(deck, outline)
    assert result.ok, result.failures
    assert expected_texts(data)


# ---- entry points -------------------------------------------------------------------------------------


def test_the_command_builds_a_proposal_and_refuses_a_bad_one(tmp_path: Path) -> None:
    runner = CliRunner()
    out = tmp_path / "p.pptx"
    outline = _write(tmp_path, MINIMAL)
    ok = runner.invoke(main, ["proposal", str(outline), str(out), "--logo", str(_logo(tmp_path))])
    assert ok.exit_code == 0 and out.is_file(), ok.output
    bad = runner.invoke(
        main,
        ["proposal", str(_write(tmp_path, _mutated(["company"], KeyError), "bad.json")), str(out)],
    )
    assert bad.exit_code == 1 and "company: missing" in bad.output


def test_the_worker_builds_a_proposal_outline_with_the_logo(tmp_path: Path) -> None:
    out = tmp_path / "out"
    out.mkdir()
    _write(out, _long("growth"), "proposal-outline.json")
    (built,), problems = build_editable_decks(out, _logo(tmp_path))
    assert not problems and built.name == "proposal-deck.pptx"
    deck = out / built.name
    assert "company-logo" in _names(Presentation(str(deck)).slides[0])
    assert check_deck(deck, out / "proposal-outline.json").ok
    # No logo given: the deck still builds, without the picture.
    (again,), problems = build_editable_decks(out)
    assert not problems
    assert "company-logo" not in _names(Presentation(str(out / again.name)).slides[0])


def test_the_worker_names_the_field_of_a_bad_proposal_and_keeps_the_old_format(
    tmp_path: Path,
) -> None:
    out = tmp_path / "out"
    out.mkdir()
    _write(out, _mutated(["actions", 0, "found"], KeyError), "proposal-outline.json")
    (out / "outline.json").write_text(
        json.dumps(
            {
                "company": "Acme",
                "deck_title": "A deck",
                "slides": [{"n": "01", "kind": "cover", "headline": "A deck"}],
            }
        )
    )
    decks, problems = build_editable_decks(out)
    assert [d.name for d in decks] == ["deck.pptx"]
    assert len(problems) == 1 and "actions[0].found: missing" in problems[0]


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_the_skill_checker_agrees_with_the_schema(tmp_path: Path) -> None:
    script = ROOT / "skills" / "studio1-pitch-deck" / "scripts" / "check-outline.mjs"

    def run(data: dict[str, Any], name: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["node", str(script), str(_write(tmp_path, data, name))],
            capture_output=True,
            text=True,
            check=False,
        )

    assert run(LONG, "good.json").returncode == 0
    bad = _mutated(["benefits", 1, "line"], "Rank on page 1 of Google")
    bad["actions"][0]["found"] = "x" * 91
    result = run(bad, "bad.json")
    assert result.returncode == 1
    assert "outline.benefits[1].line" in result.stdout
    assert "outline.actions[0].found: 91 characters, the limit is 90" in result.stdout
