"""The editable PowerPoint export: build, check, and refusals. Offline."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import pytest
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.slide import Slide as PptxSlide

from studio1_pptx import OutlineError, build_deck, check_deck
from studio1_pptx.brand import BODY_FONT, FONTS, HEADLINE_FONT
from studio1_pptx.build import SLIDE_H, SLIDE_W
from studio1_pptx.outline import KINDS

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "skills" / "studio1-pitch-deck" / "references" / "outline.schema.json"

OUTLINE: dict[str, Any] = {
    "company": "Acme Cloud",
    "deck_title": "How Acme Cloud Reaches Developers",
    "date": "27 November 2026",
    "slides": [
        {"n": "01", "kind": "cover", "headline": "An intro from Studio1", "body": ["For the DevRel team"]},
        {"n": "02", "kind": "observations", "purpose": "Show we looked",
         "headline": "Your Last Three Launches Had No Tutorial",
         "body": ["The v2 post has no code sample", "The quickstart takes eleven steps"]},
        {"n": "03", "kind": "gap", "headline": "Rivals Ship A Tutorial On Launch Day", "body": ["Two of three do"]},
        {"n": "04", "kind": "plan", "headline": "Three Moves", "body": ["A tutorial per release"]},
        {"n": "05", "kind": "proof", "purpose": "Closest work", "headline": "Work Like Yours",
         "notes": "Do not round.",
         "proof": [{"claim": "OpenLore: 1.2M views", "source": "case-studies.md, OpenLore"},
                   {"claim": "Tensorlake: AI citations", "source": "case-studies.md, Tensorlake"}]},
        {"n": "06", "kind": "how", "headline": "How We Work", "body": ["A weekly call"]},
        {"n": "07", "kind": "section", "headline": "Let Us Talk", "body": ["One call"]},
        {"n": "08", "kind": "next", "headline": "Book A Call", "body": ["Pick a time"]},
        {"n": "09", "kind": "generic", "headline": "Appendix"},
        {"n": "10", "kind": "results", "headline": "What the Numbers Showed",
         "body": ["Read in November"],
         "stats": [{"number": "12.7K", "label": "GitHub stars", "note": "1 to 30 November"},
                   {"number": "1.2M", "label": "Launch views"}]},
    ],
}  # fmt: skip


def _write(tmp_path: Path, data: dict[str, Any], name: str = "outline.json") -> Path:
    path = tmp_path / name
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


@pytest.fixture
def built(tmp_path: Path) -> tuple[Path, Path]:
    outline = _write(tmp_path, OUTLINE)
    return outline, build_deck(outline, tmp_path / "deck.pptx")


def _texts(slide: PptxSlide) -> list[str]:
    return [p.text for sh in slide.shapes if sh.has_text_frame for p in sh.text_frame.paragraphs]


def test_build_reopens_with_one_slide_per_outline_slide(built: tuple[Path, Path]) -> None:
    _, deck = built
    prs = Presentation(str(deck))
    assert len(prs.slides) == len(OUTLINE["slides"])


def test_every_headline_and_body_line_is_a_text_frame(built: tuple[Path, Path]) -> None:
    _, deck = built
    prs = Presentation(str(deck))
    for spec, slide in zip(OUTLINE["slides"], prs.slides, strict=True):
        texts = _texts(slide)
        assert spec["headline"] in texts
        for line in spec.get("body", []):
            assert line in texts
    cover = _texts(prs.slides[0])
    assert OUTLINE["company"] in cover and OUTLINE["deck_title"] in cover


def test_proof_cards_hold_the_claim_and_no_source(built: tuple[Path, Path]) -> None:
    _, deck = built
    texts = _texts(Presentation(str(deck)).slides[4])
    for item in OUTLINE["slides"][4]["proof"]:
        assert item["claim"] in texts
        assert item["source"] not in texts


def test_speaker_notes_hold_purpose_notes_and_sources(built: tuple[Path, Path]) -> None:
    _, deck = built
    notes = Presentation(str(deck)).slides[4].notes_slide.notes_text_frame.text
    assert notes.index("Closest work") < notes.index("Do not round.") < notes.index("OpenLore")
    assert "case-studies.md, Tensorlake" in notes


def test_pictures_are_only_the_brand_assets(built: tuple[Path, Path]) -> None:
    _, deck = built
    for slide in Presentation(str(deck)).slides:
        names = {sh.name for sh in slide.shapes if sh.shape_type == 13}
        assert names <= {"grain", "sunrise", "logo"}


def test_content_slides_have_one_frame_and_grain_first(built: tuple[Path, Path]) -> None:
    _, deck = built
    slide = Presentation(str(deck)).slides[1]
    assert list(slide.shapes)[0].name == "grain"
    assert [sh.name for sh in slide.shapes].count("selection-frame") == 1


def test_check_passes_on_a_built_deck(built: tuple[Path, Path]) -> None:
    outline, deck = built
    result = check_deck(deck, outline)
    assert result.ok, result.failures
    assert result.slide_count == 10


def test_only_the_two_font_names_are_used(built: tuple[Path, Path]) -> None:
    _, deck = built
    used = {
        r.font.name
        for slide in Presentation(str(deck)).slides
        for sh in slide.shapes
        if sh.has_text_frame
        for p in sh.text_frame.paragraphs
        for r in p.runs
    }
    assert used == {BODY_FONT, HEADLINE_FONT} == set(FONTS)


@pytest.mark.parametrize("char", ["—", "–", "!"])
def test_banned_character_is_refused_with_the_slide_number(tmp_path: Path, char: str) -> None:
    data = copy.deepcopy(OUTLINE)
    data["slides"][2]["body"] = [f"Two of three do{char} really"]
    with pytest.raises(OutlineError, match=r"slide 03 body"):
        build_deck(_write(tmp_path, data), tmp_path / "deck.pptx")
    assert not (tmp_path / "deck.pptx").exists()


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda d: d["slides"][1].pop("headline"), "slide 02: missing required field 'headline'"),
        (lambda d: d["slides"][1].update(kind="poster"), "'kind' must be one of"),
        (lambda d: d["slides"][1].update(n="2"), "'n' must be two digits"),
        (lambda d: d["slides"][1].update(body="one line"), "'body' must be a list of strings"),
        (lambda d: d["slides"][1].update(colour="red"), "unknown field 'colour'"),
        (lambda d: d["slides"][4].update(proof=[{"claim": "x"}] * 4), "at most 3"),
        (lambda d: d["slides"][9].pop("stats"), "needs 'stats'"),
        (lambda d: d["slides"][9].update(stats=[]), "needs 'stats'"),
        (lambda d: d["slides"][9].update(stats=[{"number": "1", "label": "a"}]), "2 to 4 items"),
        (lambda d: d["slides"][9].update(stats=[{"number": "1", "label": "a"}] * 5), "2 to 4"),
        (lambda d: d["slides"][9]["stats"][0].update(number="1234567890"), "at most 9"),
        (lambda d: d["slides"][9]["stats"][0].update(label="x" * 41), "at most 40"),
        (lambda d: d["slides"][9]["stats"][0].update(note="x" * 61), "at most 60"),
        (lambda d: d["slides"][9]["stats"][0].pop("label"), "missing required field 'label'"),
        (lambda d: d["slides"][9]["stats"][0].update(extra="x"), "unknown field 'extra'"),
        (lambda d: d["slides"][9].update(body=["a", "b"]), "one line"),
        (lambda d: d["slides"][9].update(proof=[{"claim": "a", "source": "b"}]), "not 'proof'"),
        (lambda d: d["slides"][1].update(stats=[{"number": "1", "label": "a"}] * 2), "results"),
        (lambda d: d["slides"][4]["proof"][0].pop("source"), "missing required field 'source'"),
        (lambda d: d.pop("company"), "outline: missing required field 'company'"),
        (lambda d: d.update(slides=[]), "non-empty list"),
    ],
)
def test_schema_breaks_are_refused_clearly(tmp_path: Path, mutate: Any, message: str) -> None:
    data = copy.deepcopy(OUTLINE)
    mutate(data)
    with pytest.raises(OutlineError, match=message):
        build_deck(_write(tmp_path, data), tmp_path / "deck.pptx")


def test_invalid_json_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "outline.json"
    path.write_text("{nope", encoding="utf-8")
    with pytest.raises(OutlineError, match="not valid JSON"):
        build_deck(path, tmp_path / "deck.pptx")


def test_check_fails_on_an_off_brand_colour(built: tuple[Path, Path], tmp_path: Path) -> None:
    _, deck = built
    prs = Presentation(str(deck))
    run = next(
        r
        for sh in prs.slides[1].shapes
        if sh.has_text_frame
        for p in sh.text_frame.paragraphs
        for r in p.runs
    )
    run.font.color.rgb = RGBColor(0x00, 0x66, 0xFF)
    bad = tmp_path / "bad.pptx"
    prs.save(str(bad))
    result = check_deck(bad)
    assert not result.ok
    assert any("0066FF" in f for f in result.failures)


def test_check_fails_when_a_headline_is_missing(built: tuple[Path, Path], tmp_path: Path) -> None:
    outline, deck = built
    data = copy.deepcopy(OUTLINE)
    data["slides"][3]["headline"] = "A Different Headline"
    result = check_deck(deck, _write(tmp_path, data, "other.json"))
    assert not result.ok and any("A Different Headline" in f for f in result.failures)
    assert outline.exists()


def test_check_fails_on_a_second_selection_frame(built: tuple[Path, Path], tmp_path: Path) -> None:
    _, deck = built
    prs = Presentation(str(deck))
    slide = prs.slides[1]
    frame = next(sh for sh in slide.shapes if sh.name == "selection-frame")
    slide.shapes._spTree.append(copy.deepcopy(frame._element))
    bad = tmp_path / "two-frames.pptx"
    prs.save(str(bad))
    assert any("selection frames" in f for f in check_deck(bad).failures)


def test_schema_file_agrees_with_the_code() -> None:
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    slide = schema["properties"]["slides"]["items"]
    assert tuple(slide["properties"]["kind"]["enum"]) == KINDS
    assert set(slide["required"]) == {"n", "kind", "headline"}
    assert OUTLINE["slides"][0].keys() <= slide["properties"].keys()


def _boxes(slide: PptxSlide) -> list[tuple[str, int, int, int, int]]:
    return [
        (sh.name, sh.left, sh.top, sh.left + sh.width, sh.top + sh.height)
        for sh in slide.shapes
        if sh.has_text_frame and sh.shape_type == MSO_SHAPE_TYPE.TEXT_BOX
    ]


@pytest.mark.parametrize("count", [2, 3, 4])
def test_results_layout_has_no_overlap_at_the_longest_text(tmp_path: Path, count: int) -> None:
    longest = {
        "number": "9" * 9,
        "label": "Lorem ipsum dolor sit amet, sed do",
        "note": ("nn " * 20).strip(),
    }
    data = {
        "company": "Acme",
        "deck_title": "Report",
        "slides": [
            {
                "n": "01",
                "kind": "results",
                "headline": ("Heading " * 10).strip(),
                "body": [("body " * 24).strip()],
                "stats": [longest] * count,
            }
        ],
    }
    deck = build_deck(_write(tmp_path, data), tmp_path / "deck.pptx")
    slide = Presentation(str(deck)).slides[0]
    boxes = _boxes(slide)
    names = {b[0] for b in boxes}
    assert {f"result-number-{i}" for i in range(1, count + 1)} <= names
    assert "result-card-1" in {sh.name for sh in slide.shapes}
    assert any(b[0] == "eyebrow" for b in boxes)
    for name, x0, y0, x1, y1 in boxes:
        assert 0 <= x0 < x1 <= SLIDE_W and 0 <= y0 < y1 <= SLIDE_H, name
    for i, a in enumerate(boxes):
        for b in boxes[i + 1 :]:
            apart = a[3] <= b[1] or b[3] <= a[1] or a[4] <= b[2] or b[4] <= a[2]
            assert apart, f"{a[0]} overlaps {b[0]}"
    cards = [sh for sh in slide.shapes if sh.name.startswith("result-card")]
    for card in cards:
        for name, x0, y0, x1, y1 in boxes:
            if name.startswith("result-") and name.endswith(str(cards.index(card) + 1)):
                assert card.left <= x0 and x1 <= card.left + card.width, name
                assert card.top <= y0 and y1 <= card.top + card.height, name


def test_results_eyebrow_says_results(built: tuple[Path, Path]) -> None:
    _, deck = built
    slide = Presentation(str(deck)).slides[9]
    eyebrow = next(sh for sh in slide.shapes if sh.name == "eyebrow")
    assert getattr(eyebrow, "text_frame").text == "10  RESULTS"  # noqa: B009


def test_results_slide_with_no_room_for_the_numbers_is_refused(tmp_path: Path) -> None:
    """A headline long enough to push the cards off the slide is an error, never a negative box."""
    outline = {
        "company": "Example Co",
        "deck_title": "Report",
        "date": "2026-11-30",
        "slides": [
            {
                "n": "01",
                "kind": "results",
                "headline": " ".join(["Results"] * 60),
                "body": ["One line under the headline"],
                "stats": [
                    {"number": "12.7K", "label": "Stars gained", "note": "November 2026"},
                    {"number": "1.2M", "label": "Post views", "note": "November 2026"},
                ],
            }
        ],
    }
    path = tmp_path / "outline.json"
    path.write_text(json.dumps(outline), encoding="utf-8")
    with pytest.raises(OutlineError):
        build_deck(path, tmp_path / "deck.pptx")


def _one(kind: str, **fields: Any) -> dict[str, Any]:
    slide = {"n": "01", "kind": kind, "headline": "A Headline"} | fields
    return {"company": "Acme", "deck_title": "How Acme Reaches Devs", "slides": [slide]}


def _shape(deck: Path, name: str) -> Any:
    return next(sh for sh in Presentation(str(deck)).slides[0].shapes if sh.name == name)


def test_cover_skips_a_subtitle_that_repeats_the_title(tmp_path: Path) -> None:
    data = _one("cover", headline="how  Acme reaches devs")
    deck = build_deck(_write(tmp_path, data), tmp_path / "deck.pptx")
    names = [sh.name for sh in Presentation(str(deck)).slides[0].shapes]
    assert "headline" not in names and "deck-title" in names
    assert check_deck(deck, _write(tmp_path, data)).ok


def test_body_steps_down_for_long_bullets_and_fits(tmp_path: Path) -> None:
    long = "A fairly long bullet that wraps onto a second line and then a third line of copy " * 2
    big = build_deck(_write(tmp_path, _one("plan", body=["Short"])), tmp_path / "a.pptx")
    small = build_deck(_write(tmp_path, _one("plan", body=[long] * 3)), tmp_path / "b.pptx")
    size = lambda d: _shape(d, "body").text_frame.paragraphs[0].runs[0].font.size.pt  # noqa: E731
    assert size(big) == 20 and size(small) < 20
    box = _shape(small, "body")
    assert box.top + box.height <= SLIDE_H and box.width > 8 * 914400
    assert check_deck(small).ok


def test_proof_card_has_no_source_text_and_claim_fits(tmp_path: Path) -> None:
    claim = "CopilotKit: a long claim about views and citations that wraps over many lines"
    data = _one("proof", proof=[{"claim": claim, "source": "references/case-studies/x.md"}] * 3)
    deck = build_deck(_write(tmp_path, data), tmp_path / "deck.pptx")
    slide = Presentation(str(deck)).slides[0]
    assert not any(".md" in t for t in _texts(slide))
    assert not any(sh.name.startswith("proof-source") for sh in slide.shapes)
    assert check_deck(deck).ok


def test_layer_tag_is_wide_enough_for_its_text(tmp_path: Path) -> None:
    from studio1_pptx.build import text_width_in

    deck = build_deck(_write(tmp_path, _one("how")), tmp_path / "deck.pptx")
    tag = _shape(deck, "layer-tag")
    assert tag.width / 914400 > text_width_in("headline-how", 11, HEADLINE_FONT, 0.0) + 0.12


def test_check_flags_an_overflowing_box_and_a_path_on_a_slide(
    built: tuple[Path, Path], tmp_path: Path
) -> None:
    _, deck = built
    prs = Presentation(str(deck))
    body = next(sh for sh in prs.slides[1].shapes if sh.name == "body")
    body.height = 914400 // 4
    path_box = next(sh for sh in prs.slides[2].shapes if sh.name == "body")
    path_box.text_frame.paragraphs[0].runs[0].text = "see references/case-studies/x.md"
    bad = tmp_path / "bad.pptx"
    prs.save(str(bad))
    failures = check_deck(bad).failures
    assert any("slide 02 body" in f and "box is" in f for f in failures)
    assert any("internal reference" in f and "references/" in f for f in failures)
