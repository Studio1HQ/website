"""Draw the ready-made paper-style elements listed in presets/elements.toml.

    uv run python -m studio1_pptx.assets.elements [contact-sheet.png]

The manifest holds the data and every word on a picture; the drawers below add none. After each
picture is drawn, the strings it drew must equal the manifest's `text`, or this stops.
"""

from __future__ import annotations

import sys
import tomllib
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

from studio1_pptx.assets import paper
from studio1_pptx.assets.paper import INK, MUTED, PRINT_ORANGE, SOFT, Sheet

PRESETS_DIR = Path(__file__).resolve().parent / "presets"
MANIFEST = PRESETS_DIR / "elements.toml"
FAMILY_PRESETS = Path(__file__).resolve().parent.parent / "presets.toml"
PLATE = (1600, 900)
LIST = (1460, 1020)  # the How we work list's room: 7.3 x 5.1 in at 200 px/in
STRIP = (2444, 240)  # the deck's content width, 12.2 in at 200 px/in


def load_manifest() -> list[dict[str, Any]]:
    with MANIFEST.open("rb") as handle:
        elements: list[dict[str, Any]] = tomllib.load(handle)["elements"]
    return elements


def _fit_size(s: str, sizes: tuple[int, ...], width: int, medium: bool = True) -> int:
    return next((z for z in sizes if paper.font(z, medium).getlength(s) <= width), sizes[-1])


def _plate(spec: dict[str, Any]) -> Sheet:
    """The card every 16:9 element shares: paper, a white card, the client, a title and the tag.
    The top-left stays clear: the deck lays its category pill there."""
    sheet = Sheet(PLATE, paper.background(PLATE))
    sheet.card((60, 60, 1540, 840))
    sheet.text((1500, 112), spec["client"], 48, MUTED, "rm")
    title = spec["title"]
    sheet.text((100, 205), title, _fit_size(title, (68, 62, 56), 1400), INK, "lm")
    return sheet


def _note(sheet: Sheet, spec: dict[str, Any]) -> None:
    if spec.get("note"):
        sheet.text((100, 800), spec["note"], 44, MUTED, "lm", medium=False)


def _from_to(spec: dict[str, Any]) -> Sheet:
    sheet = _plate(spec)
    base, top = 720, 450
    start, end = spec["start"], spec["end"]
    tall = base - top
    h0 = max(round(tall * start["value"] / end["value"]), 6)
    cols = ((380, 300, h0, start, SOFT), (900, 300, tall, end, PRINT_ORANGE))
    for cx, w, h, side, color in cols:
        sheet.rect((cx - w // 2, base - h, cx + w // 2, base), fill=color, radius=6)
        sheet.text((cx, base - h - 22), side["label"], 72, INK, "md")
        sheet.text((cx, base + 56), side["caption"], 46, MUTED, "mm", medium=False)
    sheet.line([(380 + 150, base - h0), (900 - 150, base - h0)], MUTED, 3, dash=14)
    sheet.line([(100, base), (1500, base)], paper.HAIR, 3)
    sheet.frame((900 - 190, top - 112, 900 + 190, base + 12), spec.get("multiple"))
    sheet.cursor((900 + 150, base - 90), 72)
    return sheet


def _line(spec: dict[str, Any]) -> Sheet:
    sheet = _plate(spec)
    pts = spec["points"]
    x0, x1, base, top = 300, 1180, 720, 400
    vmax = max(p["value"] for p in pts)
    span = pts[-1]["day"]
    xy = [(x0 + (x1 - x0) * p["day"] / span, base - (base - top) * p["value"] / vmax) for p in pts]
    sheet.line([(100, base), (1500, base)], paper.HAIR, 3)
    sheet.line(xy, PRINT_ORANGE, 8)
    for (x, y), p in zip(xy, pts, strict=True):
        sheet.ellipse(
            (x - 16, y - 16, x + 16, y + 16), fill=PAPER_WHITE, outline=PRINT_ORANGE, width=7
        )
        sheet.line([(x, y + 22), (x, base)], paper.HAIR, 3, dash=10)
        sheet.text((x, y - 34), p["label"], 64, INK, "md")
        sheet.text((x, base + 56), p["when"], 46, MUTED, "mm", medium=False)
    fx, fy = xy[-1]
    sheet.frame((fx - 120, fy - 120, fx + 110, fy + 40))
    sheet.cursor((fx + 60, fy + 20), 72)
    return sheet


PAPER_WHITE = "#ffffff"


def _hbars(spec: dict[str, Any]) -> Sheet:
    sheet = _plate(spec)
    rows = spec["rows"]
    row_h = min(190, 440 // len(rows))
    top, gap = 330 + (440 - row_h * len(rows)) // 2, 0
    x0, wmax = 640, 660
    vmax = max(r["value"] for r in rows)
    for i, r in enumerate(rows):
        y = top + i * (row_h + gap)
        mid = y + row_h // 2
        sheet.text((100, mid), r["label"], 48, INK, "lm", medium=False)
        w = max(round(wmax * r["value"] / vmax), 10)
        color = SOFT if i == 0 else PRINT_ORANGE
        sheet.rect((x0, mid - 36, x0 + w, mid + 36), fill=color, radius=6)
        sheet.text((x0 + w + 24, mid), r["text"], 60, INK, "lm")
    last = top + (len(rows) - 1) * row_h + row_h // 2
    if spec.get("multiple"):
        fx = x0 + round(wmax * rows[-1]["value"] / vmax) + 230
        sheet.frame((x0 - 20, last - 62, fx, last + 62), spec["multiple"])
        sheet.cursor((fx - 30, last + 40), 72)
    return sheet


def _columns(spec: dict[str, Any]) -> Sheet:
    sheet = _plate(spec)
    cols = spec["columns"]
    base, top = 730, 380
    vmax = max(c["value"] for c in cols)
    slot = 1400 // len(cols)
    for i, c in enumerate(cols):
        cx = 100 + slot * i + slot // 2
        h = max(round((base - top) * c["value"] / vmax), 6)
        sheet.rect(
            (cx - 70, base - h, cx + 70, base), fill=PRINT_ORANGE if i == 0 else SOFT, radius=6
        )
        sheet.text((cx, base - h - 18), c["label"], 56, INK, "md")
        sheet.text((cx, base + 46), c["when"], 44, MUTED, "mm", medium=False)
    sheet.line([(100, base), (1500, base)], paper.HAIR, 3)
    return sheet


def _search_bar(sheet: Sheet, query: str, y: int) -> None:
    sheet.rect((100, y, 1500, y + 96), fill="#ffffff", radius=48, outline=paper.HAIR, width=3)
    sheet.ellipse((140, y + 28, 174, y + 62), outline=INK, width=5)
    sheet.line([(168, y + 56), (186, y + 74)], INK, 5)
    sheet.text((216, y + 50), query, 56, INK, "lm")


def _proof(spec: dict[str, Any]) -> Sheet:
    sheet = _plate(spec)
    rows = spec["rows"]
    top = 300
    if spec.get("query"):
        _search_bar(sheet, spec["query"], 300)
        top = 440
    room = 750 - top
    row_h = min(220, room // len(rows))
    if not spec.get("query"):
        top += (room - row_h * len(rows)) // 2
    for i, r in enumerate(rows):
        y = top + i * row_h
        mid = y + row_h // 2
        if i:
            sheet.line([(100, y), (1500, y)], paper.HAIR, 2)
        face = paper.font(54)
        bw = max(round(face.getlength(r["badge"])) + 56, 130)
        sheet.rect((100, mid - 42, 100 + bw, mid + 42), fill=PRINT_ORANGE, radius=10)
        sheet.text((100 + bw / 2, mid + 1), r["badge"], 54, "#ffffff", "mm")
        tx = 100 + bw + 40
        pill = r.get("pill")
        pw = round(paper.font(40, False).getlength(pill)) + 48 if pill else 0
        avail = 1500 - tx - (pw + 30 if pill else 0)
        size = _fit_size(r["main"], (58, 52, 46, 42, 38), avail)
        sheet.text((tx, mid), r["main"], size, INK, "lm")
        if pill:
            sheet.rect(
                (1500 - pw, mid - 32, 1500, mid + 32), outline=PRINT_ORANGE, radius=32, width=3
            )
            sheet.text((1500 - pw / 2, mid + 1), pill, 40, PRINT_ORANGE, "mm", medium=False)
    _note(sheet, spec)
    return sheet


def _channels(spec: dict[str, Any], texts: list[str]) -> Sheet:
    sheet = Sheet(STRIP)
    names = spec["marks"]
    slot = STRIP[0] // len(names)
    tile, top = 124, 20
    for i, (name, label) in enumerate(zip(names, texts, strict=True)):
        cx = slot * i + slot // 2
        sheet.card((cx - tile // 2, top, cx + tile // 2, top + tile), radius=16)
        sheet.picture(paper.mark(name, 70), (cx - 35, top + (tile - 70) // 2))
        sheet.text((cx, top + tile + 50), label, 36, MUTED, "mm", medium=False)
    return sheet


def _timeline(spec: dict[str, Any]) -> Sheet:
    sheet = Sheet(STRIP)
    phases = spec["phases"]
    slot = STRIP[0] // len(phases)
    y = 78
    sheet.line([(slot // 2, y), (STRIP[0] - slot // 2, y)], paper.HAIR, 4)
    for i, name in enumerate(phases):
        cx = slot * i + slot // 2
        sheet.step((cx, y), i + 1, 88)
        sheet.text((cx, y + 98), name, 44, INK, "mm")
    return sheet


def _process(steps: list[dict[str, str]]) -> Sheet:
    """A numbered route: one paper card per step, an orange marker for each on a dotted rail."""
    sheet = Sheet(LIST)
    n = len(steps)
    gap = 24
    card_h = (LIST[1] - 24 - gap * (n - 1)) // n
    x0, x1, pad = 190, LIST[0] - 20, 36
    width = x1 - x0 - 2 * pad
    sizes = [(44, 34), (42, 33), (40, 31), (38, 30), (36, 29)]

    def need(a: int, b: int) -> int:
        worst = 0
        for st in steps:
            lines = len(paper.wrap(st["line"], b, width))
            worst = max(worst, a + 10 + round(lines * b * 1.28))
        return worst + 2 * 28

    a, b = next((s for s in sizes if need(*s) <= card_h), sizes[-1])
    centers = []
    for i, st in enumerate(steps):
        y = 8 + i * (card_h + gap)
        centers.append(y + card_h / 2)
        sheet.card((x0, y, x1, y + card_h), radius=14)
        lines = paper.wrap(st["line"], b, width)
        total = a + 10 + round(len(lines) * b * 1.28)
        ty = y + (card_h - total) / 2
        sheet.text((x0 + pad, ty), st["name"], a, INK, "la")
        sheet.note(st["line"])
        for j, ln in enumerate(lines):
            sheet.text(
                (x0 + pad, ty + a + 10 + j * b * 1.28),
                ln,
                b,
                MUTED,
                "la",
                medium=False,
                record=False,
            )
    sheet.line([(80, centers[0]), (80, centers[-1])], PRINT_ORANGE, 3, dash=10)
    for i, c in enumerate(centers):
        sheet.step((80, c), i + 1, 84)
    return sheet


def draw(element: dict[str, Any]) -> Image.Image:
    spec, kind = element["spec"], element["kind"]
    if kind == "chart":
        sheet = {"from_to": _from_to, "line": _line, "hbars": _hbars, "columns": _columns}[
            element["chart"]
        ](spec)
    elif kind == "proof":
        sheet = _proof(spec)
    elif kind == "channels":
        sheet = _channels(spec, element["text"])
    elif spec.get("phases"):
        sheet = _timeline(spec)
    else:
        with FAMILY_PRESETS.open("rb") as handle:
            steps = tomllib.load(handle)["families"][spec["family"]]["how_we_work"]
        sheet = _process(steps)
    if set(sheet.drawn) != set(element["text"]):
        extra = set(sheet.drawn) ^ set(element["text"])
        raise SystemExit(f"{element['id']}: drawn text differs from the manifest: {sorted(extra)}")
    image = sheet.finish()
    return image if kind in ("channels", "process") else image.convert("RGB")


def contact_sheet(images: list[tuple[str, Image.Image]]) -> Image.Image:
    cell_w, cell_h, cols = 760, 470, 4
    rows = -(-len(images) // cols)
    out = Image.new("RGB", (cols * cell_w + 40, rows * cell_h + 40), "#e8e2d8")
    draw_ = ImageDraw.Draw(out)
    for i, (name, img) in enumerate(images):
        x, y = 40 + (i % cols) * cell_w - 20, 40 + (i // cols) * cell_h - 20
        thumb = img.convert("RGBA")
        thumb.thumbnail((cell_w - 40, cell_h - 90))
        bg = Image.new("RGBA", thumb.size, "#f4efe7")
        bg.alpha_composite(thumb)
        out.paste(bg.convert("RGB"), (x, y))
        draw_.text((x, y + thumb.height + 8), name, font=paper.font(22), fill=INK)
    return out


def main(sheet_path: str | None) -> None:
    drawn: list[tuple[str, Image.Image]] = []
    for element in load_manifest():
        image = draw(element)
        target = PRESETS_DIR / element["file"]
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, optimize=True)
        drawn.append((element["id"], image))
    print(f"{len(drawn)} elements in {PRESETS_DIR / 'elements'}")
    if sheet_path:
        Path(sheet_path).parent.mkdir(parents=True, exist_ok=True)
        contact_sheet(drawn).save(sheet_path)
        print(f"contact sheet {sheet_path}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
