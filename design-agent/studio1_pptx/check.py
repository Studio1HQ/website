"""Reopen a .pptx and report whether it is still on brand. Reads the file only, never edits it."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pptx import Presentation
from pptx.dml.fill import FillFormat
from pptx.enum.dml import MSO_COLOR_TYPE, MSO_FILL
from pptx.shapes.autoshape import Shape
from pptx.slide import Slide as PptxSlide
from pptx.util import Emu, Pt

from studio1_pptx.brand import FONTS, load_brand
from studio1_pptx.build import NATURAL, SLIDE_H, SLIDE_W, block_height_in, same_text
from studio1_pptx.fill import expected_texts, family_of, is_proposal, load_proposal, slide_keys
from studio1_pptx.outline import Outline, banned_char_in, load_outline


@dataclass
class CheckResult:
    slide_count: int = 0
    passed: list[str] = field(default_factory=list)
    failures: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.failures

    def report(self) -> list[str]:
        lines = [f"ok    {line}" for line in self.passed]
        lines += [f"FAIL  {line}" for line in self.failures]
        lines.append("deck is on brand" if self.ok else f"{len(self.failures)} problem(s)")
        return lines


def _solid_hex(fill: FillFormat) -> str | None:
    if fill.type == MSO_FILL.SOLID and fill.fore_color.type == MSO_COLOR_TYPE.RGB:
        return str(fill.fore_color.rgb).upper()
    return None


def _shapes(slide: PptxSlide) -> list[Any]:
    return list(slide.shapes)


# Slide text is client-facing: no file paths or internal source names. Notes may hold sources.
INTERNAL_REF = re.compile(r"\b[\w.-]+\.md\b|\breferences/|studio1-context", re.IGNORECASE)
EDGE_SLACK = 0.02  # inches


def _box_problem(shape: Any, where: str) -> str | None:
    """Why a wrapping text box overflows its box or the slide, or None."""
    frame = shape.text_frame
    if not frame.word_wrap:
        return None
    to_in = Emu(1).inches
    left, top = shape.left * to_in, shape.top * to_in
    width, height = shape.width * to_in, shape.height * to_in
    if left + width > SLIDE_W * to_in + EDGE_SLACK or top + height > SLIDE_H * to_in + EDGE_SLACK:
        return f"{where} {shape.name}: box runs past the slide edge"
    inner_w = width - (frame.margin_left + frame.margin_right) * to_in
    inner_h = height - (frame.margin_top + frame.margin_bottom) * to_in
    used = 0.0
    paras = [p for p in frame.paragraphs if p.runs]
    for i, para in enumerate(paras):
        run = para.runs[0]
        size = run.font.size.pt if run.font.size else 18.0
        spc = int(run._r.get_or_add_rPr().get("spc", "0"))
        marl = para._p.pPr.get("marL") if para._p.pPr is not None else None
        after = para.space_after.pt if para.space_after is not None else 0.0
        used += block_height_in(
            ["".join(r.text for r in para.runs)],
            inner_w,
            size,
            run.font.name or "Inter",
            (para.line_spacing if isinstance(para.line_spacing, float) else 1.0) * NATURAL,
            0.0,
            spc / 100 / size,
            int(marl) * to_in if marl else 0.0,
        )
        used += after / 72 if i < len(paras) - 1 else 0.0
    if used > inner_h + EDGE_SLACK:
        return f"{where} {shape.name}: text needs {used:.2f} in, box is {inner_h:.2f} in"
    return None


def check_deck(deck_path: Path | str, outline_path: Path | str | None = None) -> CheckResult:
    brand = load_brand()
    prs = Presentation(str(deck_path))
    res = CheckResult(slide_count=len(prs.slides))
    res.passed.append(f"{res.slide_count} slides")

    if (prs.slide_width, prs.slide_height) == (SLIDE_W, SLIDE_H):
        res.passed.append("16:9 (13.333 x 7.5 in)")
    else:
        res.failures.append(f"slide size is {prs.slide_width} x {prs.slide_height} EMU, not 16:9")

    fonts: set[str] = set()
    colors: dict[str, str] = {}  # hex -> first place seen
    banned: list[str] = []
    frames_bad: list[str] = []
    style_bad: list[str] = []
    slide_texts: list[list[str]] = []
    overflow: list[str] = []
    internal: list[str] = []

    for i, slide in enumerate(prs.slides, start=1):
        where = f"slide {i:02d}"
        texts: list[str] = []
        frames = 0
        if not slide.follow_master_background:
            hex_ = _solid_hex(slide.background.fill)
            if hex_:
                colors.setdefault(hex_, f"{where} background")
        for shape in _shapes(slide):
            if isinstance(shape, Shape):
                fill_hex = _solid_hex(shape.fill)
                line_hex = _solid_hex(shape.line.fill)
                if fill_hex:
                    colors.setdefault(fill_hex, f"{where} {shape.name} fill")
                if line_hex:
                    colors.setdefault(line_hex, f"{where} {shape.name} line")
                if (
                    shape.fill.type == MSO_FILL.BACKGROUND
                    and line_hex == brand.print_
                    and shape.line.width == Pt(1.5)
                ):
                    frames += 1
            if not getattr(shape, "has_text_frame", False):
                continue
            problem = _box_problem(shape, where)
            if problem:
                overflow.append(problem)
            for para in shape.text_frame.paragraphs:
                texts.append("".join(r.text for r in para.runs))
                for run in para.runs:
                    if run.font.name is None or run.font.name not in FONTS:
                        fonts.add(run.font.name or "(none set)")
                    if run.font.bold or run.font.italic:
                        style_bad.append(f"{where} {shape.name}: bold or italic text")
                    if run.font.color.type == MSO_COLOR_TYPE.RGB:
                        colors.setdefault(
                            str(run.font.color.rgb).upper(), f"{where} {shape.name} text"
                        )
        slide_texts.append(texts)
        if frames > 1:
            frames_bad.append(f"{where} has {frames} selection frames, the limit is one")
        internal += [f"{where}: {m.group(0)!r}" for t in texts if (m := INTERNAL_REF.search(t))]
        notes = slide.notes_slide.notes_text_frame.text if slide.has_notes_slide else ""
        for text in [*texts, notes]:
            hit = banned_char_in(text)
            if hit:
                banned.append(f"{where}: {hit[0]} ({hit[1]!r}) in {text[:40]!r}")

    _report(
        res, not fonts, f"only {' and '.join(sorted(FONTS))} used", f"other fonts: {sorted(fonts)}"
    )
    off = {h: w for h, w in colors.items() if h not in brand.allowed}
    detail = "; ".join(f"#{h} at {w}" for h, w in off.items())
    _report(res, not off, "only brand colours on text and shapes", f"off-brand colours: {detail}")
    _report(res, not banned, "no banned characters", "; ".join(banned))
    _report(res, not frames_bad, "at most one selection frame per slide", "; ".join(frames_bad))
    _report(res, not overflow, "all text fits its box and the slide", "; ".join(overflow))
    _report(
        res,
        not internal,
        "no file paths on slides",
        "internal reference on slide: " + "; ".join(internal),
    )
    _report(res, not style_bad, "no bold or italic text", "; ".join(style_bad))

    if outline_path is not None:
        if _is_proposal_file(Path(outline_path)):
            _check_proposal(res, load_proposal(outline_path), slide_texts)
        else:
            _check_outline(res, load_outline(Path(outline_path)), slide_texts)
    return res


def _is_proposal_file(path: Path) -> bool:
    try:
        return is_proposal(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return False


def _check_proposal(res: CheckResult, data: dict[str, Any], slide_texts: list[list[str]]) -> None:
    """The proposal's client words and the family's preset slides are on the slides they belong to."""
    keys = slide_keys(family_of(data))
    if len(keys) != res.slide_count:
        res.failures.append(
            f"a {family_of(data)} proposal has {len(keys)} slides, the deck has {res.slide_count}"
        )
        return
    missing = []
    for key, text in expected_texts(data):
        texts = slide_texts[keys.index(key)]
        if text not in texts:
            missing.append(f"slide {keys.index(key) + 1} ({key}): {text[:50]!r}")
    _report(
        res,
        not missing,
        "every proposal field and preset slide is present as text",
        "; ".join(missing),
    )


def _check_outline(res: CheckResult, outline: Outline, slide_texts: list[list[str]]) -> None:
    if len(outline.slides) != res.slide_count:
        res.failures.append(
            f"outline has {len(outline.slides)} slides, the deck has {res.slide_count}"
        )
    missing = [
        f"slide {s.n}: {s.headline!r}"
        for s, texts in zip(outline.slides, slide_texts, strict=False)
        if s.headline not in texts
        and not (s.kind == "cover" and same_text(s.headline, outline.deck_title))
    ]
    _report(res, not missing, "every outline headline is present as text", "; ".join(missing))


def _report(res: CheckResult, passed: bool, ok_text: str, fail_text: str) -> None:
    (res.passed if passed else res.failures).append(ok_text if passed else fail_text)
