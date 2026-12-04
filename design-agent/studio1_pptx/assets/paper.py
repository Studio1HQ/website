"""The paper style of the website's case-study cover art, as small drawing functions.

Warm paper with an orange glow and light grain, rounded tiles with a soft drop shadow, the Studio1
mark, and a label in the brand font. Pictures for decks are built from these (see
make_preset_assets.py); every function takes and returns Pillow images.
"""

from __future__ import annotations

import re
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

from studio1_pptx.brand import FONT_FILES, HEADLINE_FONT

SCALE = 4  # shapes are drawn at 4x and shrunk, for smooth edges
INK = "#141414"

#: The Studio1 mark (the website's components/ui/svgs/logo.tsx): the two "1"s, then the tile.
MARK_ONES = (
    "M32 0V141H51.0523C52.4308 137.344 54.7446 133.689 57.9938 130.033C61.1446 126.508 64.6892 "
    "123.44 68.6277 120.829C72.5662 118.349 76.3569 116.782 80 116.129V86.7544C75.4708 87.9292 "
    "71.3846 89.6919 67.7415 92.0415C64 94.5225 60.7508 97.46 57.9938 100.854C56.5345 102.72 "
    "55.2545 104.659 54.1539 106.671V0Z "
    "M124 160V18H104.948C103.569 21.6816 101.255 25.3628 98.0062 29.0444C94.8554 32.5942 "
    "91.3108 35.6841 87.3723 38.314C83.4338 40.812 79.6431 42.3896 76 43.0474V72.6304C80.5292 "
    "71.4473 84.6154 69.6724 88.2585 67.3057C92 64.8076 95.2492 61.8491 98.0062 58.4307C99.4655 "
    "56.5513 100.745 54.5986 101.846 52.5723V160Z"
)
PRINT_ORANGE = "#f97316"


def _flatten(path: str, scale: float) -> list[list[tuple[float, float]]]:
    """Polygons for an absolute M/V/H/C/Z path, curves cut into 16 steps."""
    polygons: list[list[tuple[float, float]]] = []
    tokens = re.findall(r"[MVHCZ]|-?\d+\.?\d*", path)
    i, x, y = 0, 0.0, 0.0
    poly: list[tuple[float, float]] = []

    def num() -> float:
        nonlocal i
        i += 1
        return float(tokens[i - 1])

    while i < len(tokens):
        cmd = tokens[i]
        i += 1
        if cmd == "M":
            x, y = num(), num()
            poly = [(x * scale, y * scale)]
        elif cmd == "V":
            y = num()
            poly.append((x * scale, y * scale))
        elif cmd == "H":
            x = num()
            poly.append((x * scale, y * scale))
        elif cmd == "C":
            p1, p2, p3 = (num(), num()), (num(), num()), (num(), num())
            for k in range(1, 17):
                t = k / 16
                u = 1 - t
                bx = u**3 * x + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0]
                by = u**3 * y + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]
                poly.append((bx * scale, by * scale))
            x, y = p3
        else:  # Z
            polygons.append(poly)
    return polygons


def studio1_mark(size: int) -> Image.Image:
    """The Studio1 mark: an orange rounded tile with two white "1"s."""
    big = size * SCALE
    unit = big / 160
    mark = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(mark)
    draw.rounded_rectangle((0, 0, big - 1, big - 1), radius=35 * unit, fill=PRINT_ORANGE)
    for polygon in _flatten(MARK_ONES, unit):
        draw.polygon(polygon, fill="#ffffff")
    return mark.resize((size, size), Image.Resampling.LANCZOS)


def client_tile(icon: Path, size: int) -> Image.Image:
    """The client's square icon, covering a tile with the website's 6px-on-96px corner."""
    with Image.open(icon) as src:
        rgba = src.convert("RGBA")
    lo, _ = rgba.getchannel("A").getextrema()
    if isinstance(lo, int) and lo < 250:  # a bare transparent icon sits on a white tile, inset
        image = Image.new("RGBA", (size, size), "#ffffff")
        inner = round(size * 0.68)
        fitted = ImageOps.contain(rgba, (inner, inner), Image.Resampling.LANCZOS)
        image.alpha_composite(fitted, ((size - fitted.width) // 2, (size - fitted.height) // 2))
    else:
        image = ImageOps.fit(rgba, (size, size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (size * SCALE, size * SCALE), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size * SCALE - 1, size * SCALE - 1), radius=size * SCALE * 6 / 96, fill=255
    )
    image.putalpha(
        ImageChops.multiply(
            image.getchannel("A"), mask.resize((size, size), Image.Resampling.LANCZOS)
        )
    )
    return image


def _vertical(top: str, bottom: str, size: tuple[int, int]) -> Image.Image:
    gradient = Image.linear_gradient("L").resize(size)
    return Image.composite(Image.new("RGB", size, bottom), Image.new("RGB", size, top), gradient)


def _radial(
    size: tuple[int, int], center: tuple[float, float], radius: float, stops: tuple[float, float]
) -> Image.Image:
    """A mask that is stops[0] at the centre and stops[1] at `radius` pixels (and beyond)."""
    disc = Image.radial_gradient("L")  # 0 at the centre, 255 at the edge of the 256 px square
    side = round(radius * 2)
    disc = disc.resize((side, side), Image.Resampling.BILINEAR)
    lo, hi = (round(s * 255) for s in stops)
    disc = disc.point(lambda v: lo + (hi - lo) * v // 255)
    mask = Image.new("L", size, hi)
    mask.paste(disc, (round(center[0] - side / 2), round(center[1] - side / 2)))
    return mask


def grain(size: tuple[int, int]) -> Image.Image:
    noise = Image.effect_noise(size, 60).point(lambda v: 255 - v // 6)
    return Image.merge("RGB", (noise, noise, noise))


def background(size: tuple[int, int]) -> Image.Image:
    """Paper: a cream gradient, a soft orange glow above the middle, a vignette and light grain."""
    w, h = size
    plate = _vertical("#f4efe7", "#fbf8f3", size)
    glow = _radial(size, (w * 0.5, h * 0.38), w * 0.49, (0.16, 0.0))
    plate = Image.composite(Image.new("RGB", size, (249, 115, 22)), plate, glow)
    vignette = _radial(size, (w * 0.5, h * 0.45), w * 0.6, (0.0, 0.7))
    plate = Image.composite(Image.new("RGB", size, "#fbf8f3"), plate, vignette)
    return ImageChops.blend(plate, ImageChops.multiply(plate, grain(size)), 0.6).convert("RGBA")


def with_tiles(canvas: Image.Image, tiles: list[tuple[int, Image.Image]], top: int) -> Image.Image:
    """Tiles side by side at x positions on one row, each over a soft drop shadow."""
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    for x, tile in tiles:
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        layer.paste((20, 20, 20, 56), (x, top + 31), tile.getchannel("A"))
        shadow = Image.alpha_composite(shadow, layer.filter(ImageFilter.GaussianBlur(22)))
    out = Image.alpha_composite(canvas, shadow)
    for x, tile in tiles:
        out.alpha_composite(tile, (x, top))
    return out


def label(canvas: Image.Image, text: str, center: tuple[int, int], size: int) -> None:
    """Text in the brand's medium weight, ink on paper, centred on `center`."""
    font = ImageFont.truetype(str(FONT_FILES[HEADLINE_FONT]), size)
    ImageDraw.Draw(canvas).text(center, text, font=font, fill=INK, anchor="mm")


# ---------------------------------------------------------------------------------------------
# Elements: cards, frames and markers drawn on a Sheet (see elements.py)

PAPER = "#f4efe7"
MUTED = "#5c5750"  # the brand's neutral-700, ink at about 62%
HAIR = "#ddd5c8"  # neutral-300, the deck's hairline
SOFT = "#e6dfd3"  # a quiet fill for the "before" side of a comparison
WHITE = "#ffffff"


def font(size: int, medium: bool = True) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_FILES[HEADLINE_FONT if medium else "Inter"]), size)


def wrap(text: str, size: int, width: int, medium: bool = False) -> list[str]:
    """Greedy word wrap of `text` into lines no wider than `width` pixels."""
    face = font(size, medium)
    lines: list[str] = []
    line = ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if line and face.getlength(trial) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    return [*lines, line] if line else lines


class Sheet:
    """A picture built in layers: base, soft shadows, smooth shapes, pictures, then text.

    Shapes are drawn at SHAPE_SCALE times the size and shrunk, so curves stay smooth. Every string
    drawn is recorded in `drawn`, which elements.py compares with the manifest's `text`.
    """

    SHAPE_SCALE = 3

    def __init__(self, size: tuple[int, int], base: Image.Image | None = None) -> None:
        self.size = size
        self.base = base if base is not None else Image.new("RGBA", size, (0, 0, 0, 0))
        s = self.SHAPE_SCALE
        self._shapes = Image.new("RGBA", (size[0] * s, size[1] * s), (0, 0, 0, 0))
        self._draw = ImageDraw.Draw(self._shapes, "RGBA")
        self._shadows: list[tuple[tuple[int, int, int, int], float, int]] = []
        self._pictures: list[tuple[Image.Image, tuple[int, int]]] = []
        self._texts: list[tuple[tuple[float, float], str, int, str, str, bool]] = []
        self.drawn: list[str] = []

    # ---- shapes (1x coordinates) ----
    def _s(self, box: tuple[float, ...]) -> list[float]:
        return [v * self.SHAPE_SCALE for v in box]

    def rect(
        self,
        box: tuple[float, float, float, float],
        fill: str | None = None,
        radius: float = 0,
        outline: str | None = None,
        width: float = 0,
    ) -> None:
        self._draw.rounded_rectangle(
            self._s(box),
            radius=radius * self.SHAPE_SCALE,
            fill=fill,
            outline=outline,
            width=round(width * self.SHAPE_SCALE),
        )

    def ellipse(
        self,
        box: tuple[float, float, float, float],
        fill: str | None = None,
        outline: str | None = None,
        width: float = 0,
    ) -> None:
        self._draw.ellipse(
            self._s(box), fill=fill, outline=outline, width=round(width * self.SHAPE_SCALE)
        )

    def line(
        self, points: list[tuple[float, float]], fill: str, width: float, dash: int = 0
    ) -> None:
        s = self.SHAPE_SCALE
        if not dash:
            self._draw.line([(x * s, y * s) for x, y in points], fill=fill, width=round(width * s))
            return
        (x0, y0), (x1, y1) = points[0], points[-1]
        length = max(abs(x1 - x0), abs(y1 - y0))
        steps = int(length // (dash * 2))
        for i in range(steps + 1):
            a, b = i * dash * 2 / length, (i * dash * 2 + dash) / length
            seg = [(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) for t in (a, min(b, 1.0))]
            self._draw.line([(x * s, y * s) for x, y in seg], fill=fill, width=round(width * s))

    def polygon(self, points: list[tuple[float, float]], fill: str) -> None:
        self._draw.polygon([(x * self.SHAPE_SCALE, y * self.SHAPE_SCALE) for x, y in points], fill)

    def card(self, box: tuple[int, int, int, int], radius: int = 14, fill: str = WHITE) -> None:
        """A white card on a soft drop shadow, like the website's paper cards."""
        self._shadows.append((box, radius, 56))
        self.rect(box, fill=fill, radius=radius, outline=HAIR, width=2)

    def picture(self, image: Image.Image, xy: tuple[int, int]) -> None:
        self._pictures.append((image, xy))

    def text(
        self,
        xy: tuple[float, float],
        s: str,
        size: int,
        fill: str = INK,
        anchor: str = "la",
        medium: bool = True,
        record: bool = True,
    ) -> None:
        """Draw `s`. A wrapped paragraph passes record=False per line and calls note() once."""
        self._texts.append((xy, s, size, fill, anchor, medium))
        if record:
            self.drawn.append(s)

    def note(self, whole: str) -> None:
        self.drawn.append(whole)

    # ---- the motifs of the website's paper style ----
    def tag(self, xy: tuple[int, int], s: str, size: int = 44, anchor: str = "ls") -> None:
        """A small orange layer tag (white text), as on the selection frames."""
        face = font(size)
        w = round(face.getlength(s)) + 28
        h = round(size * 1.3)
        x, y = xy
        if anchor == "rs":
            x -= w
        self.rect((x, y - h, x + w, y), fill=PRINT_ORANGE, radius=4)
        self.text((x + w / 2, y - h / 2 + 1), s, size, WHITE, "mm")

    def frame(self, box: tuple[int, int, int, int], tag: str | None = None) -> None:
        """A design-tool selection frame: orange hairline, corner handles, optional layer tag."""
        x0, y0, x1, y1 = box
        self.rect(box, outline=PRINT_ORANGE, width=3)
        for hx, hy in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
            self.rect((hx - 9, hy - 9, hx + 9, hy + 9), fill=PAPER, outline=PRINT_ORANGE, width=3)
        if tag:
            self.tag((x0 - 1, y0 - 12), tag)

    def cursor(self, xy: tuple[float, float], size: int = 64, color: str = INK) -> None:
        """The solid pointer from the website (Studio1 working on the file)."""
        k = size / 24
        pts = [(3.5, 2.5), (21, 10.2), (13.4, 12.5), (10.1, 20.3)]
        self.polygon([(xy[0] + (px - 3.5) * k, xy[1] + (py - 2.5) * k) for px, py in pts], color)

    def step(self, center: tuple[float, float], n: int, size: int = 88) -> None:
        """A numbered marker: orange disc with the step number in white."""
        cx, cy = center
        r = size / 2
        self.ellipse((cx - r, cy - r, cx + r, cy + r), fill=PRINT_ORANGE)
        self.text((cx, cy + 1), f"{n:02d}", round(size * 0.42), WHITE, "mm")

    # ---- output ----
    def finish(self) -> Image.Image:
        out = self.base.convert("RGBA")
        if self._shadows:
            layer = Image.new("RGBA", self.size, (0, 0, 0, 0))
            for (x0, y0, x1, y1), radius, alpha in self._shadows:
                one = Image.new("RGBA", self.size, (0, 0, 0, 0))
                ImageDraw.Draw(one).rounded_rectangle(
                    (x0, y0 + 14, x1, y1 + 14), radius=radius, fill=(20, 20, 20, alpha)
                )
                layer = Image.alpha_composite(layer, one.filter(ImageFilter.GaussianBlur(16)))
            out = Image.alpha_composite(out, layer)
        out = Image.alpha_composite(out, self._shapes.resize(self.size, Image.Resampling.LANCZOS))
        for image, xy in self._pictures:
            out.alpha_composite(image, xy)
        draw = ImageDraw.Draw(out)
        for xy, s, size, fill, anchor, medium in self._texts:
            draw.text(xy, s, font=font(size, medium), fill=fill, anchor=anchor)
        return out


# ---- channel marks: simple monochrome drawings on a 100-unit grid ----

MARKS = ("devto", "reddit", "x", "linkedin", "youtube", "hackernews", "producthunt", "github",
         "discord", "newsletter")  # fmt: skip


def mark(name: str, size: int, color: str = INK) -> Image.Image:
    """A channel mark in one ink colour, on transparency. Drawn here, not copied from any brand kit."""
    big = size * SCALE
    k = big / 100
    mask = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(mask)

    def box(x0: float, y0: float, x1: float, y1: float) -> list[float]:
        return [x0 * k, y0 * k, x1 * k, y1 * k]

    def pts(*xy: float) -> list[tuple[float, float]]:
        return [(xy[i] * k, xy[i + 1] * k) for i in range(0, len(xy), 2)]

    def knock_text(s: str, cy: float, px: float) -> None:
        d.text((50 * k, cy * k), s, font=font(round(px * k)), fill=0, anchor="mm")

    if name == "devto":
        d.rounded_rectangle(box(6, 14, 94, 86), radius=14 * k, fill=255)
        knock_text("DEV", 51, 30)
    elif name == "reddit":
        d.ellipse(box(14, 38, 86, 90), fill=255)
        d.ellipse(box(6, 38, 24, 56), fill=255)
        d.ellipse(box(76, 38, 94, 56), fill=255)
        d.ellipse(box(30, 55, 42, 67), fill=0)
        d.ellipse(box(58, 55, 70, 67), fill=0)
        d.arc(box(34, 60, 66, 82), 20, 160, fill=0, width=round(4 * k))
        d.line(pts(52, 40, 60, 14), fill=255, width=round(5 * k))
        d.ellipse(box(58, 6, 76, 24), fill=255)
    elif name == "x":
        d.polygon(pts(8, 8, 32, 8, 92, 92, 68, 92), fill=255)
        d.line(pts(88, 8, 12, 92), fill=255, width=round(8 * k))
        d.polygon(pts(36, 14, 30, 14, 76, 86, 82, 86), fill=0)
    elif name == "linkedin":
        d.rounded_rectangle(box(8, 8, 92, 92), radius=14 * k, fill=255)
        knock_text("in", 54, 56)
    elif name == "youtube":
        d.rounded_rectangle(box(4, 20, 96, 80), radius=20 * k, fill=255)
        d.polygon(pts(41, 35, 41, 65, 67, 50), fill=0)
    elif name == "hackernews":
        d.rounded_rectangle(box(8, 8, 92, 92), radius=10 * k, fill=255)
        knock_text("Y", 54, 58)
    elif name == "producthunt":
        d.ellipse(box(6, 6, 94, 94), fill=255)
        knock_text("P", 52, 58)
    elif name == "github":
        d.ellipse(box(10, 16, 90, 94), fill=255)
        d.polygon(pts(16, 14, 38, 24, 22, 40), fill=255)
        d.polygon(pts(84, 14, 62, 24, 78, 40), fill=255)
        d.ellipse(box(30, 38, 70, 74), fill=0)
        d.ellipse(box(36, 44, 46, 56), fill=255)
        d.ellipse(box(54, 44, 64, 56), fill=255)
        d.arc(box(14, 62, 46, 100), 190, 330, fill=0, width=round(5 * k))
    elif name == "discord":
        d.rounded_rectangle(box(8, 22, 92, 80), radius=26 * k, fill=255)
        d.polygon(pts(16, 30, 30, 12, 44, 26), fill=255)
        d.polygon(pts(84, 30, 70, 12, 56, 26), fill=255)
        d.ellipse(box(26, 40, 44, 62), fill=0)
        d.ellipse(box(56, 40, 74, 62), fill=0)
        d.arc(box(34, 50, 66, 76), 25, 155, fill=0, width=round(4 * k))
    elif name == "newsletter":
        d.rounded_rectangle(box(6, 20, 94, 80), radius=8 * k, fill=255)
        d.line(pts(6, 26, 50, 56, 94, 26), fill=0, width=round(6 * k))
    else:
        raise KeyError(name)
    ink = tuple(int(color.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))
    out = Image.new("RGBA", (big, big), (*ink, 0))
    out.putalpha(mask)
    return out.resize((size, size), Image.Resampling.LANCZOS)
