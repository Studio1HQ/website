"""The ready-made paper elements stay true: files exist, every number drawn is sourced in the
Studio1 context pack, no money appears, and the deck uses them as the outline asks. Offline."""

from __future__ import annotations

import copy
import json
import re
import tomllib
from pathlib import Path
from typing import Any

import pytest
from PIL import Image
from pptx import Presentation

from studio1_pptx import OutlineError
from studio1_pptx.assets import elements as drawing
from studio1_pptx.fill import build_proposal, validate_proposal
from tests.unit.test_studio1_pptx_templates import MINIMAL, _write

ROOT = Path(__file__).resolve().parents[2]
PICTURES = ROOT / "studio1_pptx" / "assets" / "presets"
CONTEXT = ROOT / "skills" / "studio1-context" / "references"
SCHEMA = ROOT / "skills" / "studio1-pitch-deck" / "references" / "proposal-outline.schema.json"
NUMBER = re.compile(r"\d[\d,.]*\d[KM]?\+?|\d[KM]?\+?")
KINDS = {"chart", "proof", "process", "channels"}
SLOTS = {"plate": (1600, 900), "list": drawing.LIST, "strip": drawing.STRIP}
ELEMENTS = tomllib.loads((PICTURES / "elements.toml").read_text(encoding="utf-8"))["elements"]
IDS = [e["id"] for e in ELEMENTS]
PRESETS = tomllib.loads((ROOT / "studio1_pptx" / "presets.toml").read_text(encoding="utf-8"))
SERVICES = set(
    re.findall(r"^## (.+)$", (CONTEXT / "services.md").read_text(encoding="utf-8"), re.MULTILINE)
)
WORDS = re.compile(r"\s+")


def _squash(text: str) -> str:
    return WORDS.sub(" ", text.replace("**", "").replace("~", "about ")).casefold()


def test_ids_are_unique_and_the_schema_lists_exactly_them() -> None:
    assert len(IDS) == len(set(IDS))
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    assert schema["properties"]["visuals"]["items"]["enum"] == IDS


@pytest.mark.parametrize("element", ELEMENTS, ids=IDS)
def test_every_element_is_complete_and_its_file_has_the_slot_size(element: dict[str, Any]) -> None:
    assert element["kind"] in KINDS and element["slot"] in SLOTS
    assert element["alt"] and element["text"]
    assert set(element["families"]) <= {"content", "growth", "launch", "docs"}
    assert set(element["services"]) <= SERVICES, element["services"]
    if element["case_study"] if "case_study" in element else False:
        assert element["case_study"] in PRESETS["case_studies"]
    path = PICTURES / element["file"]
    assert path.is_file()
    with Image.open(path) as img:
        assert img.size == SLOTS[element["slot"]]


@pytest.mark.parametrize("element", ELEMENTS, ids=IDS)
def test_every_number_drawn_has_a_source_in_the_context_pack(element: dict[str, Any]) -> None:
    quotes = []
    for source in element["sources"]:
        name, quote = source.split(": ", 1)
        body = _squash((CONTEXT / name).read_text(encoding="utf-8"))
        assert _squash(quote) in body, f"{source!r} is not in {name}"
        quotes.append(_squash(quote))
    cited = " ".join(quotes)
    for text in element["text"]:
        if element["kind"] == "process" and re.fullmatch(r"0\d", text):
            continue  # step markers
        if element["kind"] == "process" and not element["sources"]:
            continue  # words of presets.toml, checked below and by the presets test
        for number in NUMBER.findall(text):
            assert number.casefold() in cited, f"{number!r} in {text!r} has no source"
    if element["kind"] in ("chart", "proof"):
        assert element["sources"]


@pytest.mark.parametrize("element", ELEMENTS, ids=IDS)
def test_no_money_appears(element: dict[str, Any]) -> None:
    drawn = " ".join([*element["text"], element["alt"]])
    assert not re.search(r"[$₹€£]|\bUSD\b|\bINR\b|per month|/month", drawn)


def test_how_we_work_diagrams_say_what_presets_toml_says() -> None:
    for family, preset in PRESETS["families"].items():
        element = next(e for e in ELEMENTS if e["id"] == f"process-how-we-work-{family}")
        steps = preset["how_we_work"]
        words = [w for i, s in enumerate(steps, 1) for w in (f"{i:02d}", s["name"], s["line"])]
        assert element["text"] == words


def test_every_element_draws_exactly_the_words_in_its_manifest_text() -> None:
    for element in ELEMENTS:
        assert drawing.draw(element).size == SLOTS[element["slot"]]  # exits if the words differ


# ---- the deck ---------------------------------------------------------------------------------------


def _outline(**extra: Any) -> dict[str, Any]:
    data = copy.deepcopy(MINIMAL)
    data["case_studies"] = ["corsair", "ittybit", "tensorlake"]
    return data | extra


def _pictures(deck: Path, index: int) -> list[str]:
    shapes = Presentation(str(deck)).slides[index].shapes
    return [sh.name for sh in shapes if sh.shape_type == 13 and sh.name.startswith("case-")]


def test_unknown_or_wrong_visuals_are_refused_naming_the_field() -> None:
    with pytest.raises(OutlineError, match=r"visuals\[0\]"):
        validate_proposal(_outline(visuals=["nope"]))
    with pytest.raises(OutlineError, match=r"visuals\[0\].*not a wide strip"):
        validate_proposal(_outline(visuals=["chart-corsair-stars"]))
    with pytest.raises(OutlineError, match="previous_work_style"):
        validate_proposal(_outline(previous_work_style="fancy"))
    with pytest.raises(OutlineError, match="visuals"):
        validate_proposal(_outline(visuals=["channels-strip", "process-pilot-timeline", "x"]))


def test_previous_work_defaults_to_plates_and_results_swaps_in_the_chart(tmp_path: Path) -> None:
    plain = build_proposal(_write(tmp_path, _outline()), tmp_path / "a.pptx")
    results = build_proposal(
        _write(tmp_path, _outline(previous_work_style="results"), "b.json"), tmp_path / "b.pptx"
    )
    assert _pictures(plain, 7)[:3] == ["case-corsair", "case-ittybit", "case-tensorlake"]
    deck = Presentation(str(results))
    pics = {sh.name: sh for sh in deck.slides[7].shapes if sh.shape_type == 13}
    alt = lambda name: pics[name]._element.nvPicPr.cNvPr.get("descr", "")  # noqa: E731
    assert "Corsair GitHub stars" in alt("case-corsair")  # chart in place of the plate
    assert "Tensorlake" in alt("case-tensorlake")  # proof card
    assert "cover plate" in alt("case-ittybit")  # no result to show: the plate stays


def test_the_family_diagram_replaces_the_text_list(tmp_path: Path) -> None:
    deck = build_proposal(_write(tmp_path, _outline()), tmp_path / "a.pptx")
    assert "how-we-work-diagram" in [sh.name for sh in Presentation(str(deck)).slides[8].shapes]
    text = " ".join(
        p.text
        for sh in Presentation(str(deck)).slides[8].shapes
        if sh.has_text_frame
        for p in sh.text_frame.paragraphs
    )
    assert "Topic planning" not in text


def test_visuals_sit_under_the_benefit_cards(tmp_path: Path) -> None:
    deck = build_proposal(
        _write(tmp_path, _outline(visuals=["channels-strip"])), tmp_path / "a.pptx"
    )
    slide = Presentation(str(deck)).slides[5]
    shapes = {sh.name: sh for sh in slide.shapes}
    card, strip = shapes["benefit-card-1"], shapes["visual-channels-strip"]
    assert card.top + card.height <= strip.top
    assert strip.top + strip.height <= 6.9 * 914400 + 1


def test_visuals_with_no_room_are_refused(tmp_path: Path) -> None:
    data = _outline(visuals=["channels-strip", "process-pilot-timeline"])
    data["benefits"] = [{"headline": "H" * 48, "line": "word " * 23} for _ in range(3)]
    with pytest.raises(OutlineError, match="visuals"):
        build_proposal(_write(tmp_path, data), tmp_path / "a.pptx")
