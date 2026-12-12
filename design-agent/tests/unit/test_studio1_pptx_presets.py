"""The fixed deck slides stay true: every number and quote in studio1_pptx/presets.toml is in the
Studio1 context pack (or a founder line it names), every picture exists, and no price appears."""

from __future__ import annotations

import re
import tomllib
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
PRESETS = ROOT / "studio1_pptx" / "presets.toml"
PICTURES = ROOT / "studio1_pptx" / "assets" / "presets"
CONTEXT = ROOT / "skills" / "studio1-context" / "references"
FAMILY_KEYS = {
    "title",
    "proof",
    "case_studies",
    "you_do",
    "how_we_work",
    "next_step",
    "testimonial",
}
NUMBER = re.compile(r"\d[\d,.]*\d[KM]?\+?|\d[KM]?\+?")


def _presets() -> dict[str, Any]:
    return tomllib.loads(PRESETS.read_text(encoding="utf-8"))


def _strings(value: object) -> list[str]:
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        return [s for v in value.values() for s in _strings(v)]
    if isinstance(value, list):
        return [s for v in value for s in _strings(v)]
    return []


def _context_text() -> str:
    files = [CONTEXT / "case-studies.md", CONTEXT / "clients.md", CONTEXT / "testimonials.md"]
    files += sorted((CONTEXT / "case-studies").glob("*.md"))
    return "\n".join(f.read_text(encoding="utf-8") for f in files)


def test_every_family_has_its_slides_and_known_case_studies() -> None:
    presets = _presets()
    index = (CONTEXT / "case-studies.md").read_text(encoding="utf-8")
    for slug in presets["case_studies"]:
        assert f"({slug})" in index, f"{slug} is not a case study in case-studies.md"
    for name, family in presets["families"].items():
        assert FAMILY_KEYS <= family.keys(), f"{name} lacks {FAMILY_KEYS - family.keys()}"
        assert set(family["case_studies"]) <= presets["case_studies"].keys(), name


def test_every_picture_exists() -> None:
    presets = _presets()
    for name in presets["studio1"]["logos"]:
        assert (PICTURES / "logos" / f"{name}.png").is_file(), name
    for slug in presets["case_studies"]:
        assert (PICTURES / "case-studies" / f"{slug}.jpg").is_file(), slug


@pytest.mark.parametrize("text", _strings(_presets()))
def test_every_number_is_in_the_context_pack_or_a_founder_line(text: str) -> None:
    context = _context_text()
    founder = " ".join(_presets()["founder_numbers"]["lines"])
    for number in NUMBER.findall(text):
        assert number in context or number in founder, f"{number!r} in {text!r} has no source"


def test_every_case_study_has_a_sourced_metric_and_a_category() -> None:
    context = _context_text().casefold()
    for slug, case in _presets()["case_studies"].items():
        assert case["metric"]["value"] and case["metric"]["label"] and case["category"], slug
        assert case["metric"]["value"].casefold() in context, f"{slug}: metric value has no source"
        assert len(case["category"]) <= 44, slug
        assert len(case["metric"]["label"]) <= 70, slug
    for family in _presets()["families"].values():
        assert len(family["case_studies"]) == 3


def test_testimonials_are_word_for_word() -> None:
    quotes = (CONTEXT / "testimonials.md").read_text(encoding="utf-8")
    for name, family in _presets()["families"].items():
        testimonial = family["testimonial"]
        assert testimonial["quote"] in quotes, name
        assert f"## {testimonial['name']}, {testimonial['role']}" in quotes, name


def test_no_price_or_money_appears() -> None:
    text = PRESETS.read_text(encoding="utf-8")
    assert not re.search(r"[$₹€£]|\bUSD\b|\bINR\b|per month|/month", text)
