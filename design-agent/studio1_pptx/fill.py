"""The proposal deck: about ten slides, most of them fixed presets.

The agent writes only the client slides, as a `"format": "proposal"` outline validated against
skills/studio1-pitch-deck/references/proposal-outline.schema.json. Studio1's own slides come from
studio1_pptx/presets.toml for the deck's family. One layout path draws every family; a family is a
`Style` (cover art, motif, card treatment), not a copy of the code.
"""

from __future__ import annotations

import copy
import datetime as dt
import json
import re
import tomllib
from collections.abc import Sequence
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import jsonschema
from lxml import etree
from PIL import Image, UnidentifiedImageError
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.presentation import Presentation as PresentationType
from pptx.slide import Slide as PptxSlide
from pptx.text.text import _Run
from pptx.util import Emu, Inches, Pt

from studio1_pptx.assets.elements import load_manifest
from studio1_pptx.brand import ASSETS, BODY_FONT, HEADLINE_FONT, Brand, load_brand
from studio1_pptx.build import (
    BULLET_HANG,
    MARGIN,
    SLIDE_H,
    SLIDE_W,
    _blank,
    _describe,
    _full_picture,
    _logo,
    _paper_slide,
    _rect,
    _rgb,
    _selection_frame,
    _text,
    block_height_in,
    count_lines,
    text_width_in,
)
from studio1_pptx.outline import OutlineError, banned_char_in
from studio1_pptx.templates import template_for

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "skills" / "studio1-pitch-deck" / "references" / "proposal-outline.schema.json"
PRESETS_PATH = Path(__file__).resolve().parent / "presets.toml"
PRESET_PICTURES = ASSETS / "presets"

W = SLIDE_W / 914400
M = MARGIN
CW = W - 2 * M
BOT = 6.9
HAIRLINE, DEEP = "DDD5C8", "3A352F"  # neutral-300 and neutral-800
BLANK = re.compile(r"\[[^\[\]]*\]")
TITLE_SIZES = (36.0, 32.0, 28.0, 24.0)


# ---------------------------------------------------------------------------------------------
# Families: parameters, not code


@dataclass(frozen=True)
class Style:
    motif: str  # rules | bars | rings | grid: the mark on the cover and beside every eyebrow
    cover: str  # sunrise | night
    card: tuple[float, float, float, float]  # cover card (x, y, w, h)
    motif_box: tuple[float, float, float, float]  # where the large motif sits on the cover
    fill: str | None  # card fill; None draws an outline
    ink: str  # text on a card
    muted: str  # secondary text on a card
    accent: str  # small accent text on a card (blanks, labels)
    track: str  # bar track on a card


def _styles(brand: Brand) -> dict[str, Style]:
    return {
        "content": Style(
            "rules",
            "sunrise",
            (0.9, 1.5, 8.2, 4.5),
            (9.6, 1.5, 2.9, 4.5),
            brand.white,
            brand.ink,
            brand.muted,
            brand.print_700,
            HAIRLINE,
        ),  # fmt: skip
        "growth": Style(
            "bars",
            "sunrise",
            (4.3, 1.5, 8.2, 4.5),
            (0.85, 1.5, 3.0, 4.5),
            brand.ink,
            brand.paper,
            brand.muted_dark,
            brand.print_,
            DEEP,
        ),  # fmt: skip
        "launch": Style(
            "rings",
            "sunrise",
            (0.9, 1.5, 8.2, 4.5),
            (9.2, 1.95, 3.6, 3.6),
            None,
            brand.ink,
            brand.muted,
            brand.print_700,
            HAIRLINE,
        ),  # fmt: skip
        "docs": Style(
            "grid",
            "night",
            (0.9, 0.9, 7.4, 5.7),
            (9.0, 0.9, 3.4, 5.7),
            HAIRLINE,
            brand.ink,
            DEEP,
            brand.print_700,
            brand.white,
        ),  # fmt: skip
    }


@cache
def presets() -> dict[str, Any]:
    with PRESETS_PATH.open("rb") as handle:
        return tomllib.load(handle)


# ---------------------------------------------------------------------------------------------
# The outline: schema, copy rules, and the words a checker should find on the slides


@cache
def elements() -> dict[str, dict[str, Any]]:
    """The ready-made pictures by id (studio1_pptx/assets/presets/elements.toml)."""
    return {e["id"]: e for e in load_manifest()}


def _result_picture(slug: str) -> dict[str, Any] | None:
    """The first result chart or proof card for a case study, in manifest order."""
    return next(
        (e for e in elements().values() if e.get("case_study") == slug and e["slot"] == "plate"),
        None,
    )


CASE_STUDY_URL = "https://www.studio1hq.com/case-studies/"
LINK_TEXT = "Read the case study"
LINK_H = 0.4  # room at the foot of a Previous work card for the link


def service_entry(service: str) -> dict[str, Any] | None:
    """The service map entry (presets.toml `[services]`) for a heading, matched like a template:
    the full heading first, then a shortened one such as "Technical Content Marketing"."""
    key = " ".join(service.split()).casefold()
    entries: dict[str, dict[str, Any]] = presets()["services"]
    for heading, entry in entries.items():
        if heading.casefold() == key:
            return entry
    for heading, entry in entries.items():
        if key and (heading.casefold().startswith(key) or key.startswith(heading.casefold())):
            return entry
    return None


def case_view(slug: str, service: str, *, results: bool = False) -> dict[str, Any]:
    """What one Previous work card shows: the case study's snippet for the service's angle, or its
    default metric when it lacks that angle, the link (public case studies only) and, in results
    style, the picture that shows the snippet."""
    case = presets()["case_studies"][slug]
    entry = service_entry(service)
    shown = (case.get("angles") or {}).get(entry["angle"] if entry else "")
    snippet = shown or case["metric"] | {"line": case["line"]}
    value, label = (snippet["value"], snippet["label"])
    picture = None
    if results:
        # An angle names its picture or has none; only a card without an angle takes the default.
        picture = (
            elements()[shown["element"]] if shown and shown.get("element")
            else None if shown else _result_picture(slug)
        )  # fmt: skip
    return {
        "slug": slug, "name": case["name"], "category": case["category"], "line": snippet["line"],
        "value": value, "label": label, "picture": picture,
        "url": f"{CASE_STUDY_URL}{slug}" if case.get("public") else None,
    }  # fmt: skip


@cache
def _schema() -> dict[str, Any]:
    schema: dict[str, Any] = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    return schema


def is_proposal(data: object) -> bool:
    return isinstance(data, dict) and data.get("format") == "proposal"


def _where(path: Sequence[object]) -> str:
    out = ""
    for part in path:
        out += f"[{part}]" if isinstance(part, int) else f".{part}" if out else str(part)
    return out or "outline"


def _problem(error: jsonschema.ValidationError) -> str:
    path = list(error.absolute_path)
    validator, rule, value = error.validator, error.validator_value, error.instance
    if validator == "required":
        missing = next(k for k in rule if k not in value)
        return f"{_where([*path, missing])}: missing, it is required"
    if validator == "additionalProperties":
        extra = sorted(set(value) - set(error.schema.get("properties", {})))
        return f"{_where([*path, extra[0]])}: not a field of the proposal outline"
    if validator == "maxLength":
        return f"{_where(path)}: at most {rule} characters fit, got {len(value)}. Shorten it."
    if validator == "maxItems":
        return f"{_where(path)}: at most {rule} items fit, got {len(value)}."
    if validator == "minItems":
        return f"{_where(path)}: needs at least {rule} items, got {len(value)}."
    if validator == "pattern":
        if str(rule).startswith("^https"):
            return f"{_where(path)}: must be a full link starting with http:// or https://."
        return f"{_where(path)}: no digits or currency signs here. Say the benefit, promise no numbers."
    if validator == "uniqueItems":
        return f"{_where(path)}: lists the same item twice."
    if validator == "type":
        return f"{_where(path)}: must be {rule}, got {type(value).__name__}."
    if validator == "enum":
        return f"{_where(path)}: {value!r} is not one of {', '.join(map(str, rule))}."
    return f"{_where(path)}: {error.message}"


def _strings(value: object, path: tuple[object, ...] = ()) -> list[tuple[str, str]]:
    if isinstance(value, str):
        return [(_where(path), value)]
    if isinstance(value, dict):
        return [s for k, v in value.items() for s in _strings(v, (*path, k))]
    if isinstance(value, list):
        return [s for i, v in enumerate(value) for s in _strings(v, (*path, i))]
    return []


def load_proposal(path: Path | str) -> dict[str, Any]:
    """The outline, validated. Raises OutlineError naming the field that breaks the schema or a
    brand copy rule; nothing is repaired."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except OSError as exc:
        raise OutlineError(f"cannot read {path}: {exc.strerror}") from exc
    except json.JSONDecodeError as exc:
        raise OutlineError(f"{path} is not valid JSON: {exc}") from exc
    return validate_proposal(data)


def validate_proposal(data: object) -> dict[str, Any]:
    if not isinstance(data, dict) or data.get("format") != "proposal":
        raise OutlineError('format: must be "proposal"')
    errors = sorted(
        jsonschema.Draft202012Validator(_schema()).iter_errors(data),
        key=lambda e: [str(p) for p in e.absolute_path],
    )
    if errors:
        raise OutlineError(_problem(errors[0]))
    for i, element_id in enumerate(data.get("visuals") or []):
        if elements()[element_id]["slot"] != "strip":
            raise OutlineError(
                f"visuals[{i}]: {element_id} is not a wide strip; "
                f"use one of {', '.join(k for k, e in elements().items() if e['slot'] == 'strip')}"
            )
    for where, text in _strings(data):
        hit = banned_char_in(text)
        if hit:
            raise OutlineError(
                f"{where}: contains {hit[0]} ({hit[1]!r}). The brand copy rules ban it; "
                "fix the outline, the build does not edit your words."
            )
    return data


def family_of(data: dict[str, Any]) -> str:
    return template_for(data["service"])


def slide_keys(family: str) -> list[str]:
    keys = ["cover", "about_studio1", "after", "help", "make", "benefits", "pilot"]
    keys += ["previous_work", "how_we_work"]
    if family != "docs":
        keys.append("extras")
    return [*keys, "next_step"]


#: Slides that carry the "Studio1 x client" lockup where the Studio1 mark sits on the others.
LOCKUP = frozenset({"after", "help", "make", "benefits", "pilot", "next_step"})


def _case_slugs(data: dict[str, Any]) -> list[str]:
    """The outline's case studies, else the service map's first three, topped up from the
    family's suggestions when the map has fewer than three."""
    named: list[str] | None = data.get("case_studies")
    if named:
        return named
    entry = service_entry(data["service"])
    slugs = [s for s in (entry or {}).get("case_studies", []) if presets()["case_studies"][s].get("public")]  # fmt: skip
    for slug in presets()["families"][family_of(data)]["case_studies"]:
        if slug not in slugs:
            slugs.append(slug)
    return slugs[:3]


def _pricing(data: dict[str, Any]) -> list[str]:
    return list(data.get("pricing") or ["Pricing: [price: founder to fill]"])


def _headlines(family: str) -> list[tuple[str, str]]:
    """The headline on each preset-framed slide, by slide key."""
    out = [
        ("about_studio1", "About Studio1"),
        ("after", "What you're after"),
        ("help", "Where we can help"),
        ("make", "What we'll write" if family == "content" else "What we'll make"),
        ("benefits", "How this helps you"),
        ("pilot", "The pilot"),
        ("previous_work", "Previous work"),
        ("how_we_work", "How we work"),
    ]
    if family != "docs":
        out.append(("extras", "What you get" if family == "content" else "Tracking and guidelines"))
    return [*out, ("next_step", "Next step")]


def expected_texts(data: dict[str, Any]) -> list[tuple[str, str]]:
    """What a built deck must show as text, by slide key: the client's words and the presets'."""
    family = family_of(data)
    preset, studio1 = presets()["families"][family], presets()["studio1"]
    out = [("cover", data["deck_title"]), ("about_studio1", studio1["line"])]
    out += [("about_studio1", preset["proof"]), ("after", data["goal"])]
    out += [("after", data["asked"])] if data.get("asked") else []
    out += [("after", f) for f in data.get("focus") or []]
    for a in data["actions"]:
        out += [("help", a["found"]), ("help", a["action"]), ("help", a["how"])]
    for it in data["make"]["items"]:
        out += [("make", it["name"]), ("make", it["example"]), ("make", it["where"])]
    out += [("make", data["make"]["distribution"])] if data["make"].get("distribution") else []
    out += [("benefits", x) for it in data["benefits"] for x in (it["headline"], it["line"])]
    out += [("pilot", t["name"]) for t in data["pilot"]["tracks"]]
    results = data.get("previous_work_style") == "results"
    for slug in _case_slugs(data):
        case = case_view(slug, data["service"], results=results)
        # A result picture carries its own title, so its card has no category tag over it.
        out += [("previous_work", case["category"])] if not case["picture"] else []
        out += [("previous_work", case["line"])]
        out += [("previous_work", case["value"]), ("previous_work", case["label"])]
        out += [("previous_work", LINK_TEXT)] if case["url"] else []
    out += [("next_step", preset["next_step"])]
    return out + _headlines(family)


# ---------------------------------------------------------------------------------------------
# Drawing helpers


def _fit(
    paras: list[str],
    width: float,
    max_h: float,
    sizes: Sequence[float],
    *,
    font: str = BODY_FONT,
    leading: float = 1.3,
    after_ratio: float = 0.5,
    tracking: float | None = None,
    indent: float = 0.0,
) -> float | None:
    """The largest size whose text fits max_h, or None."""
    tr = tracking if tracking is not None else (-0.045 if font == HEADLINE_FONT else -0.03)
    for size in sizes:
        after = round(size * after_ratio, 1)
        if block_height_in(paras, width, size, font, leading, after, tr, indent) <= max_h:
            return size
    return None


def _smallest(sizes: list[float | None]) -> float | None:
    """The size every item fits at: the smallest of the per-item fits, None if one did not fit."""
    return None if None in sizes else min(s for s in sizes if s is not None)


def _pick(options: Sequence[tuple[float, ...]], fits: Any, where: str) -> tuple[float, ...]:
    """The first (largest) size set for which fits(*sizes) holds; the slide is refused if none."""
    for sizes in options:
        if fits(*sizes):
            return sizes
    raise OutlineError(f"{where}: the text does not fit its box. Shorten it.")


def _need(size: float | None, where: str) -> float:
    if size is None:
        raise OutlineError(f"{where}: the text does not fit its box. Shorten it.")
    return size


def _stack(top: float, bottom: float, heights: list[float], lo: float, hi: float) -> list[float]:
    """Top edges for blocks stacked in [top, bottom]: even gaps within lo..hi, centred."""
    n = len(heights)
    free = bottom - top - sum(heights)
    gap = 0.0 if n < 2 else min(hi, max(lo, free / (n - 1)))
    used = sum(heights) + gap * (n - 1)
    y = top + max(0.0, (bottom - top - used) / 2)
    ys = []
    for h in heights:
        ys.append(y)
        y += h + gap
    return ys


def _accent_blanks(shape: Any, color: str) -> None:
    """Founder blanks such as [price: founder to fill] take the print accent so they are seen."""
    for para in shape.text_frame.paragraphs:
        if len(para.runs) != 1 or not BLANK.search(para.runs[0].text):
            continue
        first = para.runs[0]._r
        for part in re.split(f"({BLANK.pattern})", para.runs[0].text):
            if not part:
                continue
            clone = copy.deepcopy(first)
            first.addprevious(clone)
            run = _Run(clone, para)
            run.text = part
            if BLANK.fullmatch(part):
                run.font.color.rgb = _rgb(color)
        first.getparent().remove(first)


def _put(
    slide: PptxSlide,
    name: str,
    x: float,
    y: float,
    w: float,
    lines: list[str],
    size: float,
    color: str,
    *,
    font: str = BODY_FONT,
    leading: float = 1.3,
    after: float = 0.0,
    bullets: str | None = None,
    align: PP_ALIGN = PP_ALIGN.LEFT,
    accent: str | None = None,
    anchor_bottom: bool = False,
    min_h: float = 0.0,
) -> float:
    """One text box sized to its text; returns its height."""
    tr = -0.045 if font == HEADLINE_FONT else -0.03
    h = block_height_in(lines, w, size, font, leading, after, tr, BULLET_HANG if bullets else 0)
    h = max(h + 0.04, min_h)
    _text(
        slide, name, (x, y, w, h), lines, size=size, color=color, font=font, align=align,
        leading=leading, after=after, bullets=bullets, tracking=tr,
    )  # fmt: skip
    shape: Any = slide.shapes[-1]
    if anchor_bottom:
        shape.text_frame.vertical_anchor = MSO_ANCHOR.BOTTOM
    if accent:
        _accent_blanks(shape, accent)
    return h


def _h(lines: list[str], w: float, size: float, font: str = BODY_FONT, leading: float = 1.3,
       after: float = 0.0, bullets: bool = False) -> float:  # fmt: skip
    tr = -0.045 if font == HEADLINE_FONT else -0.03
    return (
        block_height_in(lines, w, size, font, leading, after, tr, BULLET_HANG if bullets else 0)
        + 0.04
    )


def _label(slide: PptxSlide, x: float, y: float, w: float, text: str, color: str) -> float:
    return _put(slide, "label", x, y, w, [text.upper()], 11, color, font=HEADLINE_FONT, leading=1.2)


def _pill(slide: PptxSlide, name: str, box: tuple[float, float, float, float], fill: str,
          line: str | None = None) -> None:  # fmt: skip
    shape = _rect(slide, name, box, fill=fill, line=line)
    geometry = shape._element.spPr.prstGeom
    if geometry is not None:  # a rectangle from _rect always has one
        geometry.set("prst", "roundRect")
    shape.adjustments[0] = 0.5


def _picture(slide: PptxSlide, name: str, path: Path, box: tuple[float, float, float, float],
             alt: str, *, crop: bool = False) -> None:  # fmt: skip
    x, y, w, h = box
    pic = slide.shapes.add_picture(str(path), Inches(x), Inches(y), Inches(w), Inches(h))
    if crop:  # cover the box: trim the sides or the top and bottom, never stretch
        with Image.open(path) as img:
            ratio = img.width / img.height
        if ratio > w / h:
            trim = (1 - (w / h) / ratio) / 2
            pic.crop_left = pic.crop_right = trim
        else:
            trim = (1 - ratio / (w / h)) / 2
            pic.crop_top = pic.crop_bottom = trim
    pic.name = name
    _describe(pic, alt)


def _host(url: str) -> str:
    host = urlsplit(url).netloc.removeprefix("www.")
    return host or url


def _date(value: str | None) -> str:
    if not value:
        return ""
    try:
        day = dt.date.fromisoformat(value)
    except ValueError:
        return value
    return f"{day.day} {day:%B %Y}"


# ---------------------------------------------------------------------------------------------
# Motifs


def _motif(slide: PptxSlide, kind: str, box: tuple[float, float, float, float], color: str,
           accent: str, *, small: bool = False) -> None:  # fmt: skip
    x, y, w, h = box
    if kind == "rules":
        widths = (1.0, 0.7, 0.88, 0.5, 0.94, 0.62)[: 3 if small else 6]
        step = h / len(widths)
        for i, share in enumerate(widths):
            thick = 0.02 if small else 0.045
            _rect(slide, f"motif-rule-{i + 1}", (x, y + i * step, w * share, thick), fill=color)
    elif kind == "bars":
        heights = (0.25, 0.4, 0.55, 0.7, 0.85, 1.0)[: 4 if small else 6]
        slot = w / len(heights)
        for i, share in enumerate(heights):
            bar = (x + i * slot, y + h * (1 - share), slot * 0.68, h * share)
            _rect(slide, f"motif-bar-{i + 1}", bar, fill=accent if i == len(heights) - 1 else color)
    elif kind == "rings":
        size = min(w, h)
        for i, share in enumerate((0.3, 0.55, 0.8, 1.0)[: 3 if small else 4]):
            d = size * share
            ring = slide.shapes.add_shape(
                MSO_SHAPE.OVAL, Inches(x + (w - d) / 2), Inches(y + (h - d) / 2), Inches(d), Inches(d)
            )  # fmt: skip
            ring.name = f"motif-ring-{i + 1}"
            ring.shadow.inherit = False
            ring.fill.background()
            ring.line.color.rgb = _rgb(color)
            ring.line.width = Pt(1.0 if small else 2.0)
    elif kind == "grid":
        cols, rows = (4, 3) if small else (8, 12)
        dot = 0.05 if small else 0.07
        for r in range(rows):
            for c in range(cols):
                hot = (c + r) % 5 == 0 and not small
                _rect(
                    slide,
                    f"motif-dot-{r * cols + c + 1}",
                    (x + c * (w - dot) / (cols - 1), y + r * (h - dot) / (rows - 1), dot, dot),
                    fill=accent if hot else color,
                )  # fmt: skip


# ---------------------------------------------------------------------------------------------
# The deck


class _Deck:
    def __init__(self, data: dict[str, Any], logo: Path | None) -> None:
        self.data = data
        self.brand = load_brand()
        self.family = family_of(data)
        self.style = _styles(self.brand)[self.family]
        self.preset = presets()["families"][self.family]
        self.studio1 = presets()["studio1"]
        self.company: str = data["company"]
        self.logo = self._usable(logo)
        self.prs: PresentationType = Presentation()
        self.prs.slide_width = Emu(SLIDE_W)
        self.prs.slide_height = Emu(SLIDE_H)
        self.keys = slide_keys(self.family)
        self.notes: dict[str, str] = dict(data.get("notes") or {})

    @staticmethod
    def _usable(logo: Path | None) -> Path | None:
        if logo is None or not logo.is_file():
            return None
        try:
            with Image.open(logo) as img:
                img.verify()
        except (OSError, UnidentifiedImageError):
            return None
        return logo

    # ---- shared pieces -------------------------------------------------------------------

    def _card(self, slide: PptxSlide, name: str, box: tuple[float, float, float, float]) -> None:
        s = self.style
        _rect(slide, name, box, fill=s.fill, line=None if s.fill else self.brand.ink, line_pt=1.0)

    def _lockup(self, slide: PptxSlide) -> None:
        """ "Studio1 x client", right-aligned where the Studio1 mark sits on the other slides."""
        b = self.brand
        right, y = W - M, 0.4
        if self.logo:
            with Image.open(self.logo) as img:
                ratio = img.width / img.height
            lw, lh = (1.2, 1.2 / ratio) if ratio >= 1.2 / 0.42 else (0.42 * ratio, 0.42)
            chip = (lw + 0.2, lh + 0.16)
            cx = right - chip[0]
            _rect(slide, "company-logo-chip", (cx, y + (0.5 - chip[1]) / 2, *chip), fill=b.white)
            self._fit_logo(slide, self.logo, (cx + 0.1, y + (0.5 - lh) / 2, lw, lh))
            right = cx
        else:
            size = next((z for z in (14, 12, 11) if text_width_in(self.company, z, HEADLINE_FONT, -0.045) <= 2.3), 11)  # fmt: skip
            w = text_width_in(self.company, size, HEADLINE_FONT, -0.045) + 0.1
            _put(slide, "company-name", right - w, y + 0.12, w, [self.company], size, b.ink, font=HEADLINE_FONT, leading=1.2)  # fmt: skip
            right -= w
        _put(slide, "lockup-x", right - 0.4, y + 0.1, 0.25, ["×"], 16, b.muted, leading=1.2)
        _logo(slide, dark=False, x=right - 0.4 - 0.1 - 1.1, y=y + 0.05, width=1.1)

    def _page(self, key: str, headline: str) -> tuple[PptxSlide, float]:
        """A paper slide with grain, the numbered eyebrow, the family motif, the logo and the
        headline. Returns the slide and the top of the room under the headline."""
        b = self.brand
        slide = _paper_slide(self.prs)
        n = self.keys.index(key) + 1
        label = {
            "about_studio1": "About Studio1", "after": "Your goal", "help": "How we help",
            "make": "Deliverables", "benefits": "Benefits", "pilot": self.data["service"],
            "previous_work": "Previous work", "how_we_work": "How we work",
            "extras": "What you get" if self.family == "content" else "Tracking",
            "next_step": "Next step",
        }[key]  # fmt: skip
        _motif(slide, self.style.motif, (M, 0.5, 0.3, 0.22), b.ink, b.print_, small=True)
        text = f"{n:02d}  {label}".upper()
        eyebrow = next((z for z in (12, 11, 10) if text_width_in(text, z, HEADLINE_FONT, 0.0) < 7.2), 10)  # fmt: skip
        _put(slide, "eyebrow", M + 0.45, 0.5, 7.4, [text], eyebrow, b.muted, font=HEADLINE_FONT, leading=1.2)  # fmt: skip
        if key in LOCKUP:
            self._lockup(slide)
        else:
            _logo(slide, dark=False, x=W - M - 1.3, y=0.45, width=1.3)
        width = 10.8
        size = next((s for s in TITLE_SIZES if count_lines(headline, width, s, HEADLINE_FONT, -0.045) == 1), TITLE_SIZES[-1])  # fmt: skip
        h = _put(slide, "headline", M, 0.95, width, [headline], size, b.ink, font=HEADLINE_FONT, leading=1.1)  # fmt: skip
        return slide, max(1.8, 0.95 + h + 0.25)

    def _finish(self, slide: PptxSlide, key: str, extra: str = "") -> None:
        text = "\n\n".join(p for p in (self.notes.get(key, ""), extra) if p)
        frame = slide.notes_slide.notes_text_frame if text else None
        if frame is not None:
            frame.text = text

    # ---- 1 cover -------------------------------------------------------------------------

    def cover(self) -> None:
        b, s, d = self.brand, self.style, self.data
        dark = s.cover == "night"
        if dark:
            slide = _blank(self.prs)
            slide.background.fill.solid()
            slide.background.fill.fore_color.rgb = _rgb(b.night)
        else:
            slide = _blank(self.prs)
            _full_picture(slide, "sunrise", "sunrise-1920x1080.png")
        accent_art = b.paper if dark else b.white
        _motif(slide, s.motif, s.motif_box, DEEP if dark else accent_art, b.print_)
        cx, cy, cw, ch = s.card
        ink, muted = (b.paper, b.muted_dark) if dark else (b.ink, b.muted)
        if not dark:
            _rect(slide, "cover-card", (cx, cy, cw, ch), fill=b.white)
        pad = 0.5
        inner = cw - 2 * pad - (1.0 if self.logo else 0.0)
        x = cx + pad
        _put(slide, "cover-line", x, cy + pad, inner, [f"Studio1 <> {self.company}"], 14, muted,
             font=HEADLINE_FONT, leading=1.2)  # fmt: skip
        y = cy + pad + 0.45
        if d.get("draft"):
            tag = "Draft for review"
            tw = text_width_in(tag, 11, HEADLINE_FONT, 0.0) * 1.05 + 0.3
            box = _rect(slide, "draft-tag", (x, y, tw, 0.28), fill=b.print_)
            frame = box.text_frame
            frame.margin_left = frame.margin_right = Inches(0.12)
            frame.margin_top = frame.margin_bottom = 0
            frame.vertical_anchor = MSO_ANCHOR.MIDDLE
            frame.word_wrap = False
            run = frame.paragraphs[0].add_run()
            run.text = tag
            run.font.name = HEADLINE_FONT
            run.font.size = Pt(11)
            run.font.color.rgb = _rgb(b.ink)
            y += 0.5
        if self.logo:
            chip = 0.8
            _rect(
                slide,
                "company-logo-chip",
                (cx + cw - pad - chip, cy + pad, chip, chip),
                fill=b.white,
            )
            self._fit_logo(slide, self.logo, (cx + cw - pad - chip + 0.1, cy + pad + 0.1, chip - 0.2, chip - 0.2))  # fmt: skip
        bottom = cy + ch - pad - 0.3
        site_y = bottom - 0.5
        inner_w = cw - 2 * pad
        title = d["deck_title"]
        size = _need(_fit([title], inner_w, site_y - 0.2 - y, (40, 36, 32, 28, 24), font=HEADLINE_FONT, leading=1.1), "deck_title")  # fmt: skip
        _put(
            slide, "deck-title", x, y, inner_w, [title], size, ink, font=HEADLINE_FONT, leading=1.1
        )
        _put(slide, "company-site", x, site_y, inner_w, [_host(d["company_url"])], 14, muted)
        _logo(slide, dark=dark, x=x, y=bottom, width=1.25)
        when = _date(d.get("date"))
        if when:
            _put(slide, "date", x + inner_w - 3, bottom + 0.08, 3, [when], 12, muted, align=PP_ALIGN.RIGHT)  # fmt: skip
        if dark:  # a short accent rule gives the night cover its anchor
            _rect(slide, "cover-rule", (x, cy + pad - 0.22, 0.9, 0.05), fill=b.print_)
        self._finish(slide, "cover")

    @staticmethod
    def _fit_logo(slide: PptxSlide, path: Path, box: tuple[float, float, float, float]) -> None:
        x, y, w, h = box
        with Image.open(path) as img:
            ratio = img.width / img.height
        lw, lh = (w, w / ratio) if ratio >= w / h else (h * ratio, h)
        _picture(slide, "company-logo", path, (x + (w - lw) / 2, y + (h - lh) / 2, lw, lh), "Company logo")  # fmt: skip

    # ---- 2 About Studio1 -------------------------------------------------------------------

    def about_studio1(self) -> None:
        b, st = self.brand, self.studio1
        slide, top = self._page("about_studio1", "About Studio1")
        line, proof = st["line"], self.preset["proof"]
        width = 10.4
        a_size = _need(_fit([line], width, 1.0, (28, 26, 24), font=HEADLINE_FONT, leading=1.15), "studio1.line")  # fmt: skip
        b_size = _need(_fit([proof], width, 0.7, (16, 15, 14)), "proof")
        a_h = _h([line], width, a_size, HEADLINE_FONT, 1.15)
        b_h = _h([proof], width, b_size)
        nums = st["numbers"]
        tile_w = (CW - 3 * 0.25) / 4
        sizes = [
            _need(
                next(
                    (
                        z
                        for z in (32, 28, 24, 22, 20, 18, 16)
                        if count_lines(n["value"], tile_w - 0.4, z, HEADLINE_FONT, -0.045) == 1
                    ),
                    None,
                ),
                "numbers",
            )  # fmt: skip
            for n in nums
        ]
        val_h = 32 * 1.05 / 72 + 0.04  # every value stays on one line, bottoms aligned
        tile_h = 0.2 + val_h + 0.05 + 2 * 12 * 1.3 / 72 + 0.04 + 0.2
        logos = st["logos"]
        cell_w, row_h = CW / 7, 0.58
        rows = -(-len(logos) // 7)
        wall_h = rows * row_h
        ys = _stack(top, BOT, [a_h + 0.12 + b_h, tile_h, wall_h], 0.2, 0.45)
        _put(slide, "studio1-line", M, ys[0], width, [line], a_size, b.ink, font=HEADLINE_FONT, leading=1.15)  # fmt: skip
        _put(slide, "studio1-proof", M, ys[0] + a_h + 0.12, width, [proof], b_size, b.muted)
        for i, n in enumerate(nums):
            val_size = sizes[i]
            x = M + i * (tile_w + 0.25)
            self._card(slide, f"number-tile-{i + 1}", (x, ys[1], tile_w, tile_h))
            _put(slide, f"number-{i + 1}", x + 0.2, ys[1] + 0.2, tile_w - 0.4, [n["value"]], val_size,
                 b.print_ if self.style.fill == b.ink else self.style.ink, font=HEADLINE_FONT,
                 leading=1.05, anchor_bottom=True, min_h=val_h)  # fmt: skip
            _put(slide, f"number-label-{i + 1}", x + 0.2, ys[1] + 0.2 + val_h + 0.05, tile_w - 0.4,
                 [n["label"]], 12, self.style.muted)  # fmt: skip
        _rect(slide, "wall-rule", (M, ys[2] - 0.08, CW, 0.012), fill=HAIRLINE)
        for i, name in enumerate(logos):
            path = PRESET_PICTURES / "logos" / f"{name}.png"
            col, row = i % 7, i // 7
            self._fit_logo_named(slide, name, path, (M + col * cell_w + 0.2, ys[2] + row * row_h + 0.08, cell_w - 0.4, row_h - 0.16))  # fmt: skip
        self._finish(slide, "about_studio1")

    @staticmethod
    def _fit_logo_named(slide: PptxSlide, name: str, path: Path, box: tuple[float, float, float, float]) -> None:  # fmt: skip
        x, y, w, h = box
        with Image.open(path) as img:
            ratio = img.width / img.height
        lw, lh = (w, w / ratio) if ratio >= w / h else (h * ratio, h)
        _picture(slide, f"logo-{name}", path, (x + (w - lw) / 2, y + (h - lh) / 2, lw, lh), f"{name} logo")  # fmt: skip

    # ---- 3 What you're after -------------------------------------------------------------------

    def after(self) -> None:
        b, s, d = self.brand, self.style, self.data
        slide, top = self._page("after", "What you're after")
        asked: str | None = d.get("asked")
        focus: list[str] = d.get("focus") or []
        goal: str = d["goal"]
        width = CW - 0.9
        rows = self._chips(focus, CW) if focus else []
        extra = (0.35 + len(rows) * 0.48) if focus else 0.0

        def blocks_for(q: float, g: float) -> list[float]:
            out = [0.5 + _h([asked], width - 0.5, q) + 0.2] if asked else []
            out.append(0.7 + _h([goal], width, g, HEADLINE_FONT, 1.12))
            return [*out, extra] if focus else out

        q_size, g_size = _pick(
            [(q, g) for g in (34, 30, 28, 26, 24, 22) for q in (22, 20, 18, 16)],
            lambda q, g: sum(blocks_for(q, g)) + 0.25 * len(blocks_for(q, g)) <= BOT - top,
            "after",
        )
        blocks = blocks_for(q_size, g_size)
        g_h = _h([goal], width, g_size, HEADLINE_FONT, 1.12)
        ys = _stack(top, BOT, blocks, 0.25, 0.55)
        i = 0
        if asked:
            by, bh = ys[0], blocks[0]
            self._card(slide, "asked-card", (M, by, CW, bh))
            _rect(slide, "asked-bar", (M, by, 0.07, bh), fill=b.print_)
            _label(slide, M + 0.4, by + 0.2, 4, "What you told us", s.accent)
            _put(slide, "asked", M + 0.4, by + 0.5, width - 0.5, [asked], q_size, s.ink)
            i = 1
        gy = ys[i]
        _label(slide, M, gy, 4, "The goal", b.muted)
        _put(slide, "goal", M + 0.2, gy + 0.7, width, [goal], g_size, b.ink, font=HEADLINE_FONT, leading=1.12)  # fmt: skip
        _selection_frame(slide, b, (M + 0.2, gy + 0.7, width, g_h), f"Studio1 <> {self.company}")
        if focus:
            fy = ys[i + 1]
            _label(slide, M, fy, 5, "What we would cover", b.muted)
            for r, row in enumerate(rows):
                x = M
                for text in row:
                    w = text_width_in(text, 14, BODY_FONT, -0.03) * 1.05 + 0.5
                    _pill(
                        slide, "focus-chip", (x, fy + 0.35 + r * 0.48, w, 0.38), b.white, HAIRLINE
                    )
                    _put(slide, f"focus-{text}", x + 0.25, fy + 0.35 + r * 0.48 + 0.07, w - 0.5, [text], 14, b.ink)  # fmt: skip
                    x += w + 0.15
        self._finish(slide, "after")

    @staticmethod
    def _chips(items: list[str], width: float) -> list[list[str]]:
        """Chip texts packed into rows no wider than `width`."""
        rows: list[list[str]] = [[]]
        used = 0.0
        for text in items:
            w = text_width_in(text, 14, BODY_FONT, -0.03) * 1.05 + 0.5 + 0.15
            if rows[-1] and used + w > width:
                rows.append([])
                used = 0.0
            rows[-1].append(text)
            used += w
        return rows

    # ---- 4 Where we can help ---------------------------------------------------------------------

    def help(self) -> None:
        b, s = self.brand, self.style
        actions: list[dict[str, str]] = self.data["actions"]
        slide, top = self._page("help", "Where we can help")
        gap = 0.2
        card_h = min(1.75, (BOT - top - gap * (len(actions) - 1)) / len(actions))
        label_w = 1.05
        text_x, text_w = M + 1.0, CW - 1.0 - 0.4
        found_w = text_w - label_w

        def need(fs: float, hs: float, ws: float, a: dict[str, str]) -> float:
            return (
                _h([a["found"]], found_w, fs)
                + 0.1
                + _h([a["action"]], text_w, hs, HEADLINE_FONT, 1.12)
                + 0.06
                + _h([a["how"]], text_w, ws)
            )

        fs, hs, ws = _pick(
            [(f, h, w) for h in (24, 22, 20, 18) for f in (15, 14, 13) for w in (16, 15, 14, 13)],
            lambda f, h, w: all(need(f, h, w, a) <= card_h - 0.3 for a in actions),
            "actions",
        )
        ys = _stack(top, BOT, [card_h] * len(actions), gap, gap)
        for i, a in enumerate(actions):
            y = ys[i]
            self._card(slide, f"action-card-{i + 1}", (M, y, CW, card_h))
            _put(slide, f"action-number-{i + 1}", M + 0.3, y + (card_h - 0.45) / 2, 0.7, [f"{i + 1:02d}"], 26, b.print_ if s.fill in (b.ink, b.white) else s.accent, font=HEADLINE_FONT, leading=1.1)  # fmt: skip
            y0 = y + (card_h - need(fs, hs, ws, a)) / 2
            _label(slide, text_x, y0 + 0.02, label_w, "We found", s.accent)
            fh = _put(slide, f"action-found-{i + 1}", text_x + label_w, y0, found_w, [a["found"]], fs, s.muted)  # fmt: skip
            y0 += fh + 0.1
            y0 += _put(slide, f"action-{i + 1}", text_x, y0, text_w, [a["action"]], hs, s.ink, font=HEADLINE_FONT, leading=1.12) + 0.06  # fmt: skip
            _put(slide, f"action-how-{i + 1}", text_x, y0, text_w, [a["how"]], ws, s.muted)
        self._finish(slide, "help")

    # ---- 5 What we'll write / make ------------------------------------------------------------------

    def make(self) -> None:
        b, s = self.brand, self.style
        make = self.data["make"]
        items: list[dict[str, str]] = make["items"]
        dist: str | None = make.get("distribution")
        slide, top = self._page("make", self._make_headline())
        d_h = 0.0
        if dist:
            d_size = _need(_fit([dist], CW - 3.0, 0.8, (16, 15, 14)), "make.distribution")
            d_h = max(0.7, _h([dist], CW - 3.0, d_size) + 0.3)
        bottom = BOT - (d_h + 0.3 if dist else 0.0)
        cols = [(0.0, 2.7), (2.9, 6.4), (9.5, CW - 9.5)]
        for (dx, dw), text in zip(cols, ["Piece", "An example for you", "Where"], strict=True):
            _label(slide, M + dx, top, dw, text, b.muted)
        first = top + 0.38
        row_h = min(0.95, (bottom - first) / len(items))
        ns, es, ws = _pick(
            [
                (n, e, w)
                for n in (18, 17, 16, 15, 14)
                for e in (16, 15, 14, 13, 12)
                for w in (14, 13, 12)
            ],
            lambda n, e, w: all(
                max(
                    _h([it["name"]], cols[0][1], n, HEADLINE_FONT, 1.12),
                    _h([it["example"]], cols[1][1], e),
                    _h([it["where"]], cols[2][1], w),
                )
                <= row_h - 0.1
                for it in items
            ),
            "make.items",
        )
        for i, it in enumerate(items):
            y = first + i * row_h
            _rect(slide, f"row-rule-{i + 1}", (M, y, CW, 0.012), fill=HAIRLINE)
            ty = y + 0.1
            _put(slide, f"item-name-{i + 1}", M + cols[0][0], ty, cols[0][1], [it["name"]], ns, b.ink, font=HEADLINE_FONT, leading=1.12)  # fmt: skip
            _put(slide, f"item-example-{i + 1}", M + cols[1][0], ty, cols[1][1], [it["example"]], es, b.ink)  # fmt: skip
            _put(slide, f"item-where-{i + 1}", M + cols[2][0], ty, cols[2][1], [it["where"]], ws, b.muted)  # fmt: skip
        if dist:
            y = BOT - d_h
            self._card(slide, "distribution-card", (M, y, CW, d_h))
            _label(slide, M + 0.3, y + d_h / 2 - 0.1, 2.3, "Distribution", s.accent)
            _put(slide, "distribution", M + 2.6, y + 0.15, CW - 3.0, [dist], d_size, s.ink)
        self._finish(slide, "make")

    def _make_headline(self) -> str:
        return "What we'll write" if self.family == "content" else "What we'll make"

    # ---- 6 How this helps you ------------------------------------------------------------------------

    def benefits(self) -> None:
        b, s = self.brand, self.style
        items: list[dict[str, str]] = self.data["benefits"]
        slide, top = self._page("benefits", "How this helps you")
        gap = 0.3
        cw = (CW - 2 * gap) / 3
        inner = cw - 0.7
        strips = [elements()[i] for i in self.data.get("visuals") or []]
        sizes = []
        for e in strips:
            with Image.open(PRESET_PICTURES / e["file"]) as img:
                sizes.append(CW * img.height / img.width)
        strips_h = sum(h + 0.25 for h in sizes)
        ch = BOT - top - strips_h
        try:
            hs, ls = _pick(
                [
                    (h, w)
                    for h in (30, 28, 26, 24, 22, 20, 18)
                    for w in (20, 19, 18, 17, 16, 15, 14)
                ],
                lambda h, w: all(
                    0.6
                    + _h([it["headline"]], inner, h, HEADLINE_FONT, 1.12)
                    + 0.2
                    + _h([it["line"]], inner, w)
                    <= ch - 0.5
                    for it in items
                ),  # fmt: skip
                "benefits",
            )
        except OutlineError:
            if strips:
                raise OutlineError("visuals: the benefit cards leave no room for them. Remove them or shorten the benefits.") from None  # fmt: skip
            raise
        y = top
        for i, it in enumerate(items):
            x = M + i * (cw + gap)
            self._card(slide, f"benefit-card-{i + 1}", (x, y, cw, ch))
            _rect(slide, f"benefit-bar-{i + 1}", (x + 0.35, y + 0.35, 0.5, 0.05), fill=b.print_)
            _put(slide, f"benefit-number-{i + 1}", x + 0.35, y + 0.5, 1, [f"{i + 1:02d}"], 14, s.accent, font=HEADLINE_FONT, leading=1.2)  # fmt: skip
            hh = _put(slide, f"benefit-headline-{i + 1}", x + 0.35, y + 0.95, inner, [it["headline"]], hs, s.ink, font=HEADLINE_FONT, leading=1.12)  # fmt: skip
            _put(slide, f"benefit-line-{i + 1}", x + 0.35, y + 0.95 + hh + 0.2, inner, [it["line"]], ls, s.muted)  # fmt: skip
        sy = top + ch + 0.25
        for e, h in zip(strips, sizes, strict=True):
            _picture(slide, f"visual-{e['id']}", PRESET_PICTURES / e["file"], (M, sy, CW, h), e["alt"])  # fmt: skip
            sy += h + 0.25
        self._finish(slide, "benefits")

    # ---- 7 The pilot --------------------------------------------------------------------------

    def pilot(self) -> None:
        b, s, pilot = self.brand, self.style, self.data["pilot"]
        slide, top = self._page("pilot", "The pilot")
        tracks: list[dict[str, Any]] = pilot["tracks"]
        longer = pilot.get("longer_term")
        strip_h = 0.0
        if longer:
            l_size = _need(_fit([longer], CW - 2.6, 0.8, (16, 15, 14)), "pilot.longer_term")
            strip_h = max(0.7, _h([longer], CW - 2.6, l_size) + 0.3)
        bottom = BOT - (strip_h + 0.25 if longer else 0.0)
        n, gap = len(tracks), 0.3
        cw = (CW - gap * (n - 1)) / n
        pad = 0.3
        inner = cw - 2 * pad
        ch = bottom - top
        ns, ls, bs = _pick(
            [(a, b, c) for a in (28, 26, 24, 22, 20, 18) for b, c in ((19, 17), (18, 16), (17, 15), (16, 14), (15, 13))],
            lambda a, b, c: all(self._track_h(t, inner, a, b, c) <= ch - 2 * pad for t in tracks),
            "pilot.tracks",
        )  # fmt: skip
        # Cards are as tall as their fullest column, and cards plus strip sit centred in the room.
        card_h = min(ch, max(self._track_h(t, inner, ns, ls, bs) for t in tracks) + 2 * pad + 0.15)
        group = [card_h, strip_h] if longer else [card_h]
        ys = _stack(top, BOT, group, 0.25, 0.25)
        top, bottom = ys[0], ys[0] + card_h
        for i, t in enumerate(tracks):
            x = M + i * (cw + gap)
            self._card(slide, f"track-card-{i + 1}", (x, top, cw, card_h))
            _rect(slide, f"track-bar-{i + 1}", (x + pad, top + pad, 0.5, 0.05), fill=b.print_)
            y = top + pad + 0.3
            y += _put(slide, f"track-name-{i + 1}", x + pad, y, inner, [t["name"]], ns, s.ink, font=HEADLINE_FONT, leading=1.12) + 0.1  # fmt: skip
            y += _put(slide, f"track-line-{i + 1}", x + pad, y, inner, [t["line"]], ls, s.muted, accent=s.accent) + 0.18  # fmt: skip
            if t.get("bullets"):
                _rect(slide, f"track-rule-{i + 1}", (x + pad, y - 0.06, inner, 0.012), fill=s.track)
                _put(slide, f"track-bullets-{i + 1}", x + pad, y + 0.08, inner, t["bullets"], bs, s.ink,
                     after=round(bs * 0.45, 1), bullets=s.accent, accent=s.accent)  # fmt: skip
        if longer:
            y = ys[1]
            self._card(slide, "longer-term-card", (M, y, CW, strip_h))
            _label(slide, M + 0.3, y + strip_h / 2 - 0.1, 2.0, "Longer term", s.accent)
            _put(slide, "longer-term", M + 2.3, y + 0.15, CW - 2.6, [longer], l_size, s.ink, accent=s.accent)  # fmt: skip
        self._finish(slide, "pilot")

    @staticmethod
    def _track_h(t: dict[str, Any], w: float, ns: float, ls: float, bs: float) -> float:
        h = 0.3 + _h([t["name"]], w, ns, HEADLINE_FONT, 1.12) + 0.1 + _h([t["line"]], w, ls) + 0.18
        bullets = t.get("bullets") or []
        if bullets:
            h += 0.08 + _h(bullets, w, bs, after=round(bs * 0.45, 1), bullets=True)
        return h

    # ---- 8 Previous work (preset) --------------------------------------------------------------

    def previous_work(self) -> None:
        b, s = self.brand, self.style
        slide, top = self._page("previous_work", "Previous work")
        results = self.data.get("previous_work_style") == "results"
        cases = [
            case_view(slug, self.data["service"], results=results)
            for slug in _case_slugs(self.data)
        ]
        gap = 0.25
        cw = (CW - gap * 2) / 3
        inner = cw - 0.5
        ch = BOT - top
        img_h = cw * 9 / 16

        def text_h(vs: float, ls: float, ts: float) -> float:
            return max(
                0.25 + _h([c["value"]], inner, vs, HEADLINE_FONT, 1.05)
                + _h([c["label"]], inner, ls) + 0.1
                + _h([c["line"]], inner, ts) + 0.2 + LINK_H
                for c in cases
            )  # fmt: skip

        vs, ls, ts = _pick(
            [(v, lab, t) for v in (40, 36, 32) for lab in (14, 13, 12.5) for t in (15, 14, 13, 12.5, 12)],
            lambda v, lab, t: img_h + text_h(v, lab, t) <= ch,
            "previous work",
        )  # fmt: skip
        for i, c in enumerate(cases):
            x = M + i * (cw + gap)
            self._card(slide, f"case-card-{i + 1}", (x, top, cw, ch))
            image = PRESET_PICTURES / "case-studies" / f"{c['slug']}.jpg"
            alt = f"{c['name']} cover plate"
            result = c["picture"]
            if result:
                image, alt = PRESET_PICTURES / result["file"], result["alt"]
            _picture(slide, f"case-{c['slug']}", image, (x, top, cw, img_h), alt)
            # A result picture has its own title and client name in the corners: a tag over it
            # would cover them.
            if not result:
                tw = text_width_in(c["category"], 10, BODY_FONT, -0.03) * 1.05 + 0.24
                _pill(slide, f"case-tag-{i + 1}", (x + 0.12, top + 0.12, tw, 0.26), b.white)
                _put(slide, f"case-category-{i + 1}", x + 0.24, top + 0.165, tw - 0.24, [c["category"]], 10, b.ink)  # fmt: skip
            y = top + img_h + 0.25
            y += _put(slide, f"case-metric-{i + 1}", x + 0.25, y, inner, [c["value"]], vs, b.print_700 if s.fill != b.ink else b.print_, font=HEADLINE_FONT, leading=1.05)  # fmt: skip
            y += _put(slide, f"case-metric-label-{i + 1}", x + 0.25, y, inner, [c["label"]], ls, s.muted) + 0.1  # fmt: skip
            _put(slide, f"case-line-{i + 1}", x + 0.25, y, inner, [c["line"]], ts, s.muted)
            if c["url"]:
                _put(slide, f"case-link-{i + 1}", x + 0.25, top + ch - LINK_H, inner, [LINK_TEXT], 12, s.muted)  # fmt: skip
                shape: Any = slide.shapes[-1]
                shape.text_frame.paragraphs[0].runs[0].hyperlink.address = c["url"]
        self._finish(slide, "previous_work")

    # ---- 9 How we work (preset) ----------------------------------------------------------------

    def how_we_work(self) -> None:
        b, s = self.brand, self.style
        slide, top = self._page("how_we_work", "How we work")
        steps: list[dict[str, str]] = self.preset["how_we_work"]
        left_w = 7.3
        diagram = elements().get(f"process-how-we-work-{self.family}")
        row_h = (BOT - top) / len(steps)
        tx, tw = M + 0.8, left_w - 0.8
        ns, ls = (
            (0, 0)
            if diagram
            else _pick(
                [(a, b) for a in (20, 18, 17, 16) for b in (15, 14, 13, 12.5)],
                lambda a, b: all(
                    _h([st["name"]], tw, a, HEADLINE_FONT, 1.12) + 0.06 + _h([st["line"]], tw, b)
                    <= row_h - 0.12
                    for st in steps
                ),  # fmt: skip
                "how we work",
            )
        )
        if diagram:
            with Image.open(PRESET_PICTURES / diagram["file"]) as img:
                ratio = img.width / img.height
            pw, ph = min(left_w, (BOT - top) * ratio), min(BOT - top, left_w / ratio)
            _picture(slide, "how-we-work-diagram", PRESET_PICTURES / diagram["file"], (M, top, pw, ph), diagram["alt"])  # fmt: skip
            steps = []
        for i, st in enumerate(steps):
            y = top + i * row_h
            hh = _h([st["name"]], tw, ns, HEADLINE_FONT, 1.12)
            lh = _h([st["line"]], tw, ls)
            y0 = y + (row_h - hh - 0.06 - lh) / 2
            _rect(slide, f"step-rule-{i + 1}", (M, y, left_w, 0.012), fill=HAIRLINE)
            _put(slide, f"step-number-{i + 1}", M, y0 - 0.02, 0.7, [f"{i + 1:02d}"], 26, b.print_, font=HEADLINE_FONT, leading=1.1)  # fmt: skip
            _put(slide, f"step-name-{i + 1}", tx, y0, tw, [st["name"]], ns, b.ink, font=HEADLINE_FONT, leading=1.12)  # fmt: skip
            _put(slide, f"step-line-{i + 1}", tx, y0 + hh + 0.06, tw, [st["line"]], ls, b.muted)
        rx, rw = M + left_w + 0.5, CW - left_w - 0.5
        ch = BOT - top
        self._card(slide, "you-do-card", (rx, top, rw, ch))
        _label(slide, rx + 0.3, top + 0.3, rw - 0.6, "What you'll do", s.accent)
        items: list[str] = self.preset["you_do"]
        # Google Slides sets text wider than python-pptx measures: fit a narrower, shorter box.
        size = _need(_fit(items, (rw - 0.6) * 0.88, (ch - 1.0) * 0.82, (15, 14, 13, 12), after_ratio=0.6, indent=BULLET_HANG), "you_do")  # fmt: skip
        _put(slide, "you-do", rx + 0.3, top + 0.75, rw - 0.6, items, size, s.ink, after=round(size * 0.6, 1), bullets=s.accent)  # fmt: skip
        self._finish(slide, "how_we_work")

    # ---- 10 What you get / Tracking (preset) ----------------------------------------------------

    def extras(self) -> None:
        b, s = self.brand, self.style
        content = self.family == "content"
        slide, top = self._page("extras", "What you get" if content else "Tracking and guidelines")
        items: list[str] = self.preset["you_get" if content else "tracking"]
        note = None if content else self.preset.get("excluded")
        bottom = BOT
        if note:
            n_h = 0.5 + _h([note], CW - 0.8, 14)
            bottom = BOT - n_h - 0.3
            ny = BOT - n_h
            self._card(slide, "excluded-card", (M, ny, CW, n_h))
            _label(slide, M + 0.4, ny + 0.2, 4, "Not included", s.accent)
            _put(slide, "excluded", M + 0.4, ny + 0.48, CW - 0.8, [note], 14, s.muted)
        row_h = (bottom - top) / len(items)
        width = CW - 0.9
        size = _need(
            _smallest(
                [_fit([x], width, row_h - 0.24, (22, 20, 18, 17, 16), after_ratio=0) for x in items]
            ),
            "extras",
        )
        for i, text in enumerate(items):
            y = top + i * row_h
            h = _h([text], width, size)
            _rect(slide, f"row-rule-{i + 1}", (M, y, CW, 0.012), fill=HAIRLINE)
            _rect(
                slide,
                f"row-mark-{i + 1}",
                (M + 0.05, y + row_h / 2 - 0.07, 0.14, 0.14),
                fill=b.print_,
            )
            _put(slide, f"row-{i + 1}", M + 0.6, y + (row_h - h) / 2, width, [text], size, b.ink)
        self._finish(slide, "extras")

    # ---- last: next step ------------------------------------------------------------------------

    def next_step(self) -> None:
        b, s, st = self.brand, self.style, self.studio1
        slide, top = self._page("next_step", "Next step")
        left_w = 7.2
        text: str = self.preset["next_step"]
        quote = self.preset["testimonial"]
        q_w = left_w - 0.8
        q_size = _need(_fit([quote["quote"]], q_w, 1.6, (20, 18, 16)), "testimonial")
        q_min = 0.6 + _h([quote["quote"]], q_w, q_size) + 0.15 + 0.6
        n_size = _need(_fit([text], left_w, BOT - top - q_min - 0.4, (28, 26, 24, 22, 20), font=HEADLINE_FONT, leading=1.15), "next_step")  # fmt: skip
        n_h = _h([text], left_w, n_size, HEADLINE_FONT, 1.15)
        qy = top + n_h + 0.4
        _put(
            slide,
            "next-step",
            M,
            top,
            left_w,
            [text],
            n_size,
            b.ink,
            font=HEADLINE_FONT,
            leading=1.15,
        )
        q_h = BOT - qy
        self._card(slide, "testimonial-card", (M, qy, left_w, q_h))
        _rect(slide, "testimonial-bar", (M, qy, 0.07, q_h), fill=b.print_)
        qt = qy + (q_h - (_h([quote["quote"]], q_w, q_size) + 0.15 + 0.6)) / 2
        _put(slide, "testimonial", M + 0.4, qt, q_w, [quote["quote"]], q_size, s.ink)
        ay = qt + _h([quote["quote"]], q_w, q_size) + 0.15
        _put(slide, "testimonial-name", M + 0.4, ay, q_w, [quote["name"]], 14, s.ink, font=HEADLINE_FONT, leading=1.2)  # fmt: skip
        _put(slide, "testimonial-role", M + 0.4, ay + 0.3, q_w, [quote["role"]], 13, s.muted)
        rx, rw = M + left_w + 0.5, CW - left_w - 0.5
        pricing = _pricing(self.data)
        p_size = _need(_fit(pricing, rw - 0.6, 2.2, (20, 18, 16, 14), font=HEADLINE_FONT, leading=1.2, after_ratio=0.5), "pricing")  # fmt: skip
        p_text = _h(pricing, rw - 0.6, p_size, HEADLINE_FONT, 1.2, round(p_size * 0.5, 1))
        p_h = max(2.0, p_text + 0.8)
        py = top + 0.4
        self._card(slide, "pricing-card", (rx, py, rw, p_h))
        _put(slide, "pricing", rx + 0.3, py + (p_h - p_text) / 2, rw - 0.6, pricing, p_size, s.ink, font=HEADLINE_FONT,
             leading=1.2, after=round(p_size * 0.5, 1), accent=s.accent)  # fmt: skip
        _selection_frame(slide, b, (rx, py, rw, p_h), "Pricing")
        ly = py + p_h + 0.4
        lh = BOT - ly
        self._card(slide, "links-card", (rx, ly, rw, lh))
        links = [st["site"], st["case_studies_url"]]
        l_size = _need(_fit(links, rw - 0.6, lh - 0.7, (16, 15, 14), after_ratio=0.4), "links")
        block = 0.4 + _h(links, rw - 0.6, l_size, after=round(l_size * 0.4, 1))
        ty = ly + (lh - block) / 2
        _label(slide, rx + 0.3, ty, rw - 0.6, "See our work", s.accent)
        _put(
            slide,
            "links",
            rx + 0.3,
            ty + 0.4,
            rw - 0.6,
            links,
            l_size,
            s.ink,
            after=round(l_size * 0.4, 1),
        )
        self._finish(slide, "next_step")

    # ---- run ------------------------------------------------------------------------------------

    def build(self) -> PresentationType:
        for key in self.keys:
            getattr(self, key)()
        self.prs.core_properties.title = self.data["deck_title"]
        self.prs.core_properties.author = "Studio1"
        _link_colour(self.prs, self.brand.print_)
        return self.prs


def _link_colour(prs: PresentationType, colour: str) -> None:
    """Google Slides draws a link in the theme's link colour, not its run's, and the base theme's
    is Office blue, unreadable on a dark card: make both link colours the brand's."""
    ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
    theme: Any = prs.slide_master.part.part_related_by(RT.THEME)
    root = etree.fromstring(theme.blob)
    for tag in ("hlink", "folHlink"):
        for node in root.iterfind(f".//a:clrScheme/a:{tag}/a:srgbClr", ns):
            node.set("val", colour)
    theme._blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)


def build_proposal(
    outline_path: Path | str, out_path: Path | str, *, logo: Path | None = None
) -> Path:
    """Build the proposal deck. `logo` overrides the `logo.png` beside the outline, if any.
    Raises OutlineError, naming the field, when the outline breaks the schema or a copy rule."""
    outline = Path(outline_path)
    data = load_proposal(outline)
    sibling = outline.parent / "logo.png"
    prs = _Deck(data, logo or (sibling if sibling.is_file() else None)).build()
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(out))
    return out
