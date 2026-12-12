"""Build an editable .pptx from deck/outline.json.

Every word is a real text box. The only pictures are the sunrise panel, the grain and the logos.
Sizes are in inches on a 13.333 x 7.5 slide; the brand's 80px slide margin is 0.556 in.
"""

from __future__ import annotations

import math
import re
from functools import cache
from pathlib import Path

from PIL import ImageFont
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.presentation import Presentation as PresentationType
from pptx.shapes.autoshape import Shape
from pptx.shapes.picture import Picture
from pptx.slide import Slide as PptxSlide
from pptx.text.text import _Paragraph as Paragraph
from pptx.util import Emu, Inches, Pt

from studio1_pptx.brand import (
    ASSETS,
    BODY_FONT,
    FONT_FILES,
    HEADLINE_FONT,
    Brand,
    load_brand,
)
from studio1_pptx.outline import Outline, OutlineError, Slide, load_outline

SLIDE_W = 12192000  # 13.333 in
SLIDE_H = 6858000  # 7.5 in
MARGIN = 0.556
FRAME_PT = 1.5
LOGO_RATIO = 669.3 / 160

KIND_LABEL = {
    "cover": "Cover",
    "observations": "What we noticed",
    "gap": "The gap",
    "plan": "What we would do",
    "proof": "Proof",
    "how": "How we work",
    "next": "Next step",
    "section": "",
    "generic": "",
    "results": "Results",
}


def _rgb(hex_: str) -> RGBColor:
    return RGBColor.from_string(hex_)  # type: ignore[no-any-return,no-untyped-call]


def _tidy(shape: Shape) -> None:
    shape.shadow.inherit = False


_REF = 100  # measure at a large size so hinting does not skew the width
SAFETY = 0.96  # renderers differ (Google Slides, PowerPoint, Keynote): wrap a little early
BULLET_HANG = 0.3  # inches a bullet paragraph is indented
BOTTOM = 7.5 - MARGIN
#: `leading` here is a CSS line height (a multiple of the point size, as the brand writes it).
#: PowerPoint, Keynote and Google Slides multiply the font's own line height instead (ascent plus
#: descent: 1.22 em for Inter and Studio1 Sans), so the file stores leading / NATURAL.
NATURAL = 1.22


@cache
def _face(font: str) -> ImageFont.FreeTypeFont | None:
    path = FONT_FILES.get(font)
    return ImageFont.truetype(str(path), _REF) if path and path.exists() else None


def text_width_in(text: str, size: float, font: str, tracking: float) -> float:
    """Width of one line in inches, including the letter tracking the builder applies."""
    face = _face(font)
    if face is None:
        return len(text) * size * 0.52 / 72
    return (face.getlength(text) * size / _REF + len(text) * tracking * size) / 72


def count_lines(
    text: str, width_in: float, size: float, font: str, tracking: float, indent: float = 0.0
) -> int:
    """Lines a paragraph wraps to: greedy word wrap by measured width."""
    avail = (width_in - indent) * SAFETY
    total = 0
    for part in text.split("\n"):
        lines, cur = 1, ""
        for word in part.split():
            trial = f"{cur} {word}" if cur else word
            if cur and text_width_in(trial, size, font, tracking) > avail:
                lines, cur = lines + 1, word
            else:
                cur = trial
        if cur:  # a single word wider than the box breaks onto more lines
            lines += max(0, math.ceil(text_width_in(cur, size, font, tracking) / avail) - 1)
        total += lines
    return total


def block_height_in(
    paras: list[str],
    width_in: float,
    size: float,
    font: str,
    leading: float,
    after: float,
    tracking: float,
    indent: float = 0.0,
) -> float:
    """Height of paragraphs in inches: lines x size x leading (a CSS line height), plus the space
    between paragraphs."""
    lines = sum(count_lines(p, width_in, size, font, tracking, indent) for p in paras)
    return (lines * size * leading + after * (len(paras) - 1)) / 72


def _lines_needed(
    text: str, width_in: float, size_pt: float, font: str = HEADLINE_FONT, tracking: float = -0.045
) -> int:
    return count_lines(text, width_in, size_pt, font, tracking)


def _fit_size(
    paras: list[str],
    width_in: float,
    max_h: float,
    sizes: tuple[float, ...],
    where: str,
    *,
    font: str = BODY_FONT,
    leading: float = 1.3,
    tracking: float = -0.03,
    indent: float = 0.0,
) -> float:
    """The largest size in sizes whose text fits max_h. Raises when even the smallest does not."""
    for size in sizes:
        after = round(size * 0.5, 1)
        if block_height_in(paras, width_in, size, font, leading, after, tracking, indent) <= max_h:
            return size
    raise OutlineError(f"{where}: the text does not fit the slide at {sizes[-1]:g} pt. Shorten it.")


def same_text(a: str, b: str) -> bool:
    def norm(s: str) -> str:
        return re.sub(r"[\W_]+", " ", s).casefold().strip()

    return norm(a) == norm(b)


def _describe(pic: Picture, text: str) -> None:
    """Alt text, so a screen reader or Google Slides names the picture."""
    pic._element.xpath("p:nvPicPr/p:cNvPr")[0].set("descr", text)


def _picture(
    slide: PptxSlide, name: str, file: str, x: float, y: float, w: float, h: float
) -> None:
    pic = slide.shapes.add_picture(str(ASSETS / file), Inches(x), Inches(y), Inches(w), Inches(h))
    pic.name = name
    _describe(pic, "Studio1 logo" if name.startswith("logo") else name)


def _full_picture(slide: PptxSlide, name: str, file: str) -> None:
    pic = slide.shapes.add_picture(str(ASSETS / file), Emu(0), Emu(0), Emu(SLIDE_W), Emu(SLIDE_H))
    pic.name = name
    _describe(pic, name)


def _logo(slide: PptxSlide, *, dark: bool, x: float, y: float, width: float) -> None:
    file = "logo-on-dark.png" if dark else "logo-on-light.png"
    _picture(slide, "logo", file, x, y, width, width / LOGO_RATIO)


def _text(
    slide: PptxSlide,
    name: str,
    box: tuple[float, float, float, float],
    lines: list[str],
    *,
    size: float,
    color: str,
    font: str = BODY_FONT,
    align: PP_ALIGN = PP_ALIGN.LEFT,
    leading: float = 1.3,
    after: float = 0,
    bullets: str | None = None,
    tracking: float = -0.03,
) -> None:
    """One text box, one paragraph per line. bullets is a colour: real bullet paragraphs."""
    x, y, w, h = box
    shape = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    shape.name = name
    frame = shape.text_frame
    frame.word_wrap = True
    frame.auto_size = MSO_AUTO_SIZE.NONE
    frame.vertical_anchor = MSO_ANCHOR.TOP
    frame.margin_left = frame.margin_right = frame.margin_top = frame.margin_bottom = 0
    for i, line in enumerate(lines):
        para = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
        para.alignment = align
        para.line_spacing = round(leading / NATURAL, 3)
        para.space_after = Pt(after)
        run = para.add_run()
        run.text = line
        run.font.name = font
        run.font.size = Pt(size)
        run.font.color.rgb = _rgb(color)
        run._r.get_or_add_rPr().set("spc", str(round(tracking * size * 100)))
        if bullets:
            _bullet(para, bullets)


def _bullet(para: Paragraph, color: str) -> None:
    ppr = para._p.get_or_add_pPr()
    hang = int(Inches(BULLET_HANG))
    ppr.set("marL", str(hang))
    ppr.set("indent", str(-hang))
    clr = ppr.makeelement(qn("a:buClr"), {})
    clr.append(clr.makeelement(qn("a:srgbClr"), {"val": color}))
    ppr.append(clr)
    ppr.append(ppr.makeelement(qn("a:buSzPct"), {"val": "180000"}))
    ppr.append(ppr.makeelement(qn("a:buFont"), {"typeface": BODY_FONT}))
    # The middle dot is the house separator; the brand bans the heavy round bullet.
    ppr.append(ppr.makeelement(qn("a:buChar"), {"char": "·"}))


def _rect(
    slide: PptxSlide,
    name: str,
    box: tuple[float, float, float, float],
    *,
    fill: str | None,
    line: str | None = None,
    line_pt: float = 1.0,
) -> Shape:
    x, y, w, h = box
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    shape.name = name
    _tidy(shape)
    if fill:
        shape.fill.solid()
        shape.fill.fore_color.rgb = _rgb(fill)
    else:
        shape.fill.background()
    if line:
        shape.line.color.rgb = _rgb(line)
        shape.line.width = Pt(line_pt)
    else:
        shape.line.fill.background()
    return shape


def _selection_frame(
    slide: PptxSlide, brand: Brand, box: tuple[float, float, float, float], tag: str
) -> None:
    """The one orange frame: 1.5 pt outline, square corner handles, a layer tag above it."""
    pad = 0.06
    x, y, w, h = box[0] - pad, box[1] - pad, box[2] + 2 * pad, box[3] + 2 * pad
    _rect(slide, "selection-frame", (x, y, w, h), fill=None, line=brand.print_, line_pt=FRAME_PT)
    handle = 0.0625
    for i, (cx, cy) in enumerate([(x, y), (x + w, y), (x, y + h), (x + w, y + h)]):
        _rect(
            slide,
            f"frame-handle-{i + 1}",
            (cx - handle / 2, cy - handle / 2, handle, handle),
            fill=brand.paper,
            line=brand.print_,
        )
    tag_h = 0.22
    tag_w = text_width_in(tag, 11, HEADLINE_FONT, 0.0) * 1.05 + 0.12 + 0.1
    shape = _rect(slide, "layer-tag", (x, y - tag_h - 0.02, tag_w, tag_h), fill=brand.print_)
    frame = shape.text_frame
    frame.margin_left = frame.margin_right = Inches(0.06)
    frame.margin_top = frame.margin_bottom = 0
    frame.vertical_anchor = MSO_ANCHOR.MIDDLE
    frame.word_wrap = False
    run = frame.paragraphs[0].add_run()
    run.text = tag
    run.font.name = HEADLINE_FONT
    run.font.size = Pt(11)
    run.font.color.rgb = _rgb(brand.white)
    frame.paragraphs[0].alignment = PP_ALIGN.LEFT


def _eyebrow(slide: PptxSlide, s: Slide, color: str) -> None:
    label = KIND_LABEL[s.kind]
    text = f"{s.n}  {label}".strip().upper()
    _text(
        slide,
        "eyebrow",
        (MARGIN, 0.5, 6, 0.25),
        [text],
        size=12,
        color=color,
        font=HEADLINE_FONT,
        tracking=0.1,
    )


def _headline_size(text: str) -> float:
    return 44 if len(text) <= 40 else 40 if len(text) <= 80 else 32


def _blank(prs: PresentationType) -> PptxSlide:
    slide: PptxSlide = prs.slides.add_slide(prs.slide_layouts[6])
    return slide


def _paper_slide(prs: PresentationType) -> PptxSlide:
    slide = _blank(prs)
    _full_picture(slide, "grain", "grain-1920x1080.png")  # first, so it sits behind everything
    return slide


def _content(prs: PresentationType, s: Slide, brand: Brand) -> PptxSlide:
    slide = _paper_slide(prs)
    _eyebrow(slide, s, brand.muted)
    _logo(slide, dark=False, x=13.333 - MARGIN - 1.3, y=0.45, width=1.3)
    size = _headline_size(s.headline)
    width = 8.4
    h = _lines_needed(s.headline, width, size) * size * 1.1 / 72 + 0.05
    top = 2.1
    box = (MARGIN + 0.2, top, width, h)
    _text(
        slide,
        "headline",
        box,
        [s.headline],
        size=size,
        color=brand.ink,
        font=HEADLINE_FONT,
        leading=1.1,
        tracking=-0.045,
    )
    _selection_frame(slide, brand, box, f"headline-{s.kind}")
    if s.body:
        _body(slide, s, (MARGIN + 0.2, top + h + 0.6, 10.0, BOTTOM - (top + h + 0.6)), brand.ink)
    return slide


def _body(
    slide: PptxSlide,
    s: Slide,
    box: tuple[float, float, float, float],
    color: str,
    sizes: tuple[float, ...] = (20, 18, 16, 14),
) -> None:
    """Bullets that step down in size until they fit the box."""
    size = _fit_size(s.body, box[2], box[3], sizes, f"slide {s.n} body", indent=BULLET_HANG)
    _text(
        slide,
        "body",
        box,
        s.body,
        size=size,
        color=color,
        leading=1.3,
        after=round(size * 0.5, 1),
        bullets=color,
    )


def _proof(prs: PresentationType, s: Slide, brand: Brand) -> PptxSlide:
    slide = _paper_slide(prs)
    _eyebrow(slide, s, brand.muted)
    _logo(slide, dark=False, x=13.333 - MARGIN - 1.3, y=0.45, width=1.3)
    size = 36
    width = 9.5
    h = _lines_needed(s.headline, width, size) * size * 1.1 / 72 + 0.05
    _text(
        slide,
        "headline",
        (MARGIN, 1.1, width, h),
        [s.headline],
        size=size,
        color=brand.ink,
        font=HEADLINE_FONT,
        leading=1.1,
        tracking=-0.045,
    )
    y = 1.1 + h + 0.2
    if s.body:
        bsize = _fit_size(s.body, 9.5, 1.4, (16, 14, 12), f"slide {s.n} body", indent=BULLET_HANG)
        body_h = block_height_in(
            s.body, 9.5, bsize, BODY_FONT, 1.3, round(bsize * 0.5, 1), -0.03, BULLET_HANG
        )
        _text(
            slide,
            "body",
            (MARGIN, y, 9.5, body_h + 0.05),
            s.body,
            size=bsize,
            color=brand.muted,
            leading=1.3,
            after=round(bsize * 0.5, 1),
            bullets=brand.muted,
        )
        y += body_h + 0.05 + 0.2
    gap, card_w, pad = 0.4, 3.7, 0.3
    top = y + 0.3
    room = BOTTOM - top
    claims = [item.claim for item in s.proof]
    if claims:
        inner = card_w - 2 * pad
        # One size for every card: the largest at which the longest claim fits.
        claim_size = min(
            _fit_size(
                [c],
                inner,
                room - 2 * pad,
                (22, 20, 18, 16, 14),
                f"slide {s.n} proof",
                font=HEADLINE_FONT,
                leading=1.15,
                tracking=-0.04,
            )
            for c in claims
        )
        claim_h = max(
            block_height_in([c], inner, claim_size, HEADLINE_FONT, 1.15, 0, -0.04) for c in claims
        )
        card_h = min(room, max(1.8, claim_h + 2 * pad))
    for i, item in enumerate(s.proof):
        x = MARGIN + i * (card_w + gap)
        _rect(slide, f"proof-card-{i + 1}", (x, top, card_w, card_h), fill=brand.white)
        _text(
            slide,
            f"proof-claim-{i + 1}",
            (x + pad, top + pad, inner, card_h - 2 * pad),
            [item.claim],
            size=claim_size,
            color=brand.ink,
            font=HEADLINE_FONT,
            leading=1.15,
            tracking=-0.04,
        )
    return slide


STAT_BOTTOM = 7.05
STAT_PAD = 0.3


def _stat_lines(text: str, width_in: float, size: float, font: str = BODY_FONT) -> int:
    return count_lines(text, width_in, size, font, -0.03)


def _results(prs: PresentationType, s: Slide, brand: Brand) -> PptxSlide:
    """A headline, optional one line, then 2 to 4 white cards: big number, label, note."""
    slide = _paper_slide(prs)
    _eyebrow(slide, s, brand.muted)
    _logo(slide, dark=False, x=13.333 - MARGIN - 1.3, y=0.45, width=1.3)
    size, width = 36, 9.5
    h = _lines_needed(s.headline, width, size) * size * 1.1 / 72 + 0.05
    _text(
        slide,
        "headline",
        (MARGIN, 1.1, width, h),
        [s.headline],
        size=size,
        color=brand.ink,
        font=HEADLINE_FONT,
        leading=1.1,
        tracking=-0.045,
    )
    y = 1.1 + h + 0.2
    if s.body:
        body_h = _lines_needed(s.body[0], width, 16, BODY_FONT, -0.03) * 16 * 1.3 / 72 + 0.05
        _text(slide, "body", (MARGIN, y, width, body_h), s.body[:1], size=16, color=brand.muted)
        y += body_h + 0.2
    count = len(s.stats)
    gap = 0.4
    card_w = (13.333 - 2 * MARGIN - (count - 1) * gap) / count
    inner = card_w - 2 * STAT_PAD
    num_size = 64.0
    while num_size > 20 and any(
        text_width_in(t.number, num_size, HEADLINE_FONT, -0.045) > inner * SAFETY for t in s.stats
    ):
        num_size -= 2
    num_h = num_size * 1.1 / 72 + 0.05
    label_h = (
        max(_stat_lines(t.label, inner, 18, HEADLINE_FONT) for t in s.stats) * 18 * 1.2 / 72 + 0.05
    )
    note_lines = max((_stat_lines(t.note, inner, 12) for t in s.stats if t.note), default=0)
    note_h = note_lines * 12 * 1.25 / 72 + 0.05 if any(t.note for t in s.stats) else 0.0
    top = max(y + 0.3, 3.2)
    content = num_h + 0.15 + label_h + (0.12 + note_h if note_h else 0.0)
    room = STAT_BOTTOM - top
    if room < content + STAT_PAD:
        # A long headline pushes the cards off the slide: the text must fit inside its card.
        raise OutlineError(
            f"slide {s.n}: the headline and the line under it leave no room for the numbers. "
            "Shorten the headline."
        )
    card_h = min(room, max(2.6, content + 2 * STAT_PAD))
    for i, stat in enumerate(s.stats):
        x = MARGIN + i * (card_w + gap)
        _rect(slide, f"result-card-{i + 1}", (x, top, card_w, card_h), fill=brand.white)
        cy = top + STAT_PAD
        _text(
            slide,
            f"result-number-{i + 1}",
            (x + STAT_PAD, cy, inner, num_h),
            [stat.number],
            size=num_size,
            color=brand.ink,
            font=HEADLINE_FONT,
            leading=1.1,
            tracking=-0.045,
        )
        cy += num_h + 0.15
        _text(
            slide,
            f"result-label-{i + 1}",
            (x + STAT_PAD, cy, inner, label_h),
            [stat.label],
            size=18,
            color=brand.ink,
            font=HEADLINE_FONT,
            leading=1.2,
            tracking=-0.03,
        )
        cy += label_h + 0.12
        if stat.note:
            _text(
                slide,
                f"result-note-{i + 1}",
                (x + STAT_PAD, cy, inner, note_h),
                [stat.note],
                size=12,
                color=brand.muted,
                leading=1.25,
            )
    return slide


def _section(prs: PresentationType, s: Slide, brand: Brand) -> PptxSlide:
    slide = _blank(prs)
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = _rgb(brand.night)
    _eyebrow(slide, s, brand.muted_dark)
    _logo(slide, dark=True, x=13.333 - MARGIN - 1.3, y=0.45, width=1.3)
    size = 54
    width = 9.4
    h = _lines_needed(s.headline, width, size) * size * 1.1 / 72 + 0.05
    _text(
        slide,
        "headline",
        (MARGIN + 0.2, 2.8, width, h),
        [s.headline],
        size=size,
        color=brand.paper,
        font=HEADLINE_FONT,
        leading=1.1,
        tracking=-0.045,
    )
    if s.body:
        y = 2.8 + h + 0.5
        _body(slide, s, (MARGIN + 0.2, y, 10.0, BOTTOM - y), brand.muted_dark)
    return slide


def _cover(prs: PresentationType, s: Slide, outline: Outline, brand: Brand) -> PptxSlide:
    slide = _blank(prs)
    _full_picture(slide, "sunrise", "sunrise-1920x1080.png")
    cw, ch = 8.6, 4.5
    cx, cy = (13.333 - cw) / 2, (7.5 - ch) / 2
    _rect(slide, "cover-card", (cx, cy, cw, ch), fill=brand.white)
    pad = 0.5
    inner = cw - 2 * pad
    _text(
        slide,
        "company",
        (cx + pad, cy + pad, inner, 0.3),
        [outline.company],
        size=14,
        color=brand.muted,
        font=HEADLINE_FONT,
        tracking=0,
    )
    title_h = _lines_needed(outline.deck_title, inner, 36) * 36 * 1.1 / 72 + 0.05
    _text(
        slide,
        "deck-title",
        (cx + pad, cy + pad + 0.5, inner, title_h),
        [outline.deck_title],
        size=36,
        color=brand.ink,
        font=HEADLINE_FONT,
        leading=1.1,
        tracking=-0.045,
    )
    y = cy + pad + 0.5 + title_h + 0.2
    if not same_text(s.headline, outline.deck_title):
        sub_h = _lines_needed(s.headline, inner, 18, BODY_FONT, -0.03) * 18 * 1.3 / 72 + 0.05
        _text(
            slide,
            "headline",
            (cx + pad, y, inner, sub_h),
            [s.headline],
            size=18,
            color=brand.muted,
            leading=1.3,
        )
        y += sub_h + 0.1
    if s.body:
        room = cy + ch - pad - 0.3 - 0.1 - y
        size = _fit_size(s.body, inner, room, (12, 11, 10), f"slide {s.n} body")
        _text(
            slide,
            "body",
            (cx + pad, y, inner, room),
            s.body,
            size=size,
            color=brand.muted,
            leading=1.3,
            after=2,
        )
    _logo(slide, dark=False, x=cx + pad, y=cy + ch - pad - 0.3, width=1.25)
    if outline.date:
        _text(
            slide,
            "date",
            (cx + cw - pad - 3, cy + ch - pad - 0.2, 3, 0.25),
            [outline.date],
            size=12,
            color=brand.muted,
            align=PP_ALIGN.RIGHT,
        )
    return slide


def _notes(s: Slide) -> str:
    parts = [s.purpose, s.notes]
    if s.proof:
        parts.append("\n".join(f"Source: {p.source} ({p.claim})" for p in s.proof))
    return "\n\n".join(p for p in parts if p)


def build_deck(outline_path: Path | str, out_path: Path | str) -> Path:
    """Build the deck. Raises OutlineError if the outline breaks the schema or the copy rules."""
    outline = load_outline(Path(outline_path))
    brand = load_brand()
    prs = Presentation()
    prs.slide_width = Emu(SLIDE_W)
    prs.slide_height = Emu(SLIDE_H)
    for s in outline.slides:
        if s.kind == "cover":
            slide = _cover(prs, s, outline, brand)
        elif s.kind == "proof":
            slide = _proof(prs, s, brand)
        elif s.kind == "results":
            slide = _results(prs, s, brand)
        elif s.kind == "section":
            slide = _section(prs, s, brand)
        else:
            slide = _content(prs, s, brand)
        notes = _notes(s)
        frame = slide.notes_slide.notes_text_frame if notes else None
        if frame is not None:
            frame.text = notes
    prs.core_properties.title = outline.deck_title
    prs.core_properties.author = "Studio1"
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(out))
    return out
