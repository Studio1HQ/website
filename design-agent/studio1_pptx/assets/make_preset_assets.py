"""Make the preset pictures: client logos in one ink colour, and one cover plate per case study.

Reads the Studio1 website checkout (its public/ folder) and writes studio1_pptx/assets/presets/.
Run it again when the website's logos or case-study pictures change:

    uv run python -m studio1_pptx.assets.make_preset_assets <website checkout>

Logos come out as the brand's ink on transparency, cropped and 160 px tall, because a logo wall in
brand colours fights the deck (and light logos made for a dark site vanish on paper). Case-study
plates are 1600x900 JPEGs.
"""

from __future__ import annotations

import sys
import tomllib
from pathlib import Path

from PIL import Image, ImageChops, ImageOps

from studio1_pptx.assets import paper
from studio1_pptx.brand import load_brand

OUT = Path(__file__).resolve().parent / "presets"
PRESETS = Path(__file__).resolve().parent.parent / "presets.toml"

#: Case-study slug -> the client's square icon under the website's public/ folder
#: (the website's components/case-studies/client-logos.ts).
CASE_ICONS = {
    "insforge": "assets/logos/insforge.webp",
    "memori": "assets/logos/memori.webp",
    "corsair": "case-studies/corsair/corsair-logo.webp",
    "openlore": "case-studies/openlore/openlore-logo.webp",
    "copilotkit": "assets/logos/copilotkit-mark.webp",
    "tensorlake": "case-studies/tensorlake/tensorlake-logo.webp",
    "permit": "assets/logos/permit.webp",
    "entelligence-ai": "assets/logos/enteligence.webp",
    "webcrumbs": "assets/logos/webcrumbs.webp",
    "litellm": "assets/logos/litellm.webp",
    "jozu": "assets/logos/jozu.webp",
    "scrapegraph": "assets/logos/scrapegraph.webp",
    "ittybit": "assets/logos/ittybit.webp",
}

#: Logo name (presets.toml [studio1].logos) -> file under public/assets/logos/.
LOGOS = {
    "insforge": "insforge-full.webp",
    "copilotkit": "Copilotkit-full.webp",
    "memori": "memori-logo-light.webp",
    "litellm": "litellm-full.webp",
    "permit": "Permit-full.webp",
    "jozu": "Jozu-full.webp",
    "entelligence": "entelligence-full.webp",
    "stream": "Stream-full.webp",
    "maxim-ai": "maxim-full.webp",
    "velt": "Velt-full.webp",
    "coderabbit": "Coderabbit-full.webp",
    "latitude": "Latitude-full.webp",
    "ittybit": "Ittybit-full.webp",
    "motia": "motia-full.webp",
}

LOGO_HEIGHT = 160
PLATE = (1600, 900)
TILE = 300


def _mask(image: Image.Image) -> Image.Image:
    """Where the logo is: its alpha when it has one, else its distance from the corner colour."""
    rgba = image.convert("RGBA")
    alpha = rgba.getchannel("A")
    lo, _ = alpha.getextrema()
    if isinstance(lo, int) and lo < 250:
        return alpha
    rgb = rgba.convert("RGB")
    corner = rgb.getpixel((0, 0))
    plain = Image.new("RGB", rgb.size, corner)
    diff = ImageChops.difference(rgb, plain).convert("L")
    return ImageOps.autocontrast(diff)


def ink_logo(src: Path, dst: Path, ink_hex: str) -> None:
    mask = _mask(Image.open(src))
    box = mask.point(lambda v: 255 if v > 24 else 0).getbbox()
    if box is None:
        raise SystemExit(f"{src}: nothing to keep")
    mask = mask.crop(box)
    ink = tuple(int(ink_hex[i : i + 2], 16) for i in (0, 2, 4))
    out = Image.new("RGBA", mask.size, (*ink, 0))
    out.putalpha(mask)
    width = round(mask.width * LOGO_HEIGHT / mask.height)
    out.resize((width, LOGO_HEIGHT), Image.Resampling.LANCZOS).save(dst, optimize=True)


def cover_plate(client: str, icon: Path, dst: Path) -> None:
    """One 16:9 plate in the look of the website's CaseStudyCoverArt: paper, the Studio1 mark and
    the client's icon on two shadowed tiles, and "Studio1 x <client>" beneath."""
    w, h = PLATE
    canvas = paper.background(PLATE)
    gap = 80
    left = (w - 2 * TILE - gap) // 2
    top = 190
    tiles = [(left, paper.studio1_mark(TILE)), (left + TILE + gap, paper.client_tile(icon, TILE))]
    canvas = paper.with_tiles(canvas, tiles, top)
    paper.label(canvas, f"Studio1 x {client}", (w // 2, top + TILE + 110), 72)
    canvas.convert("RGB").save(dst, quality=82, optimize=True, progressive=True)


def main(site: str) -> None:
    public = Path(site) / "public"
    if not public.is_dir():
        raise SystemExit(f"{public} is not the website's public folder")
    (OUT / "logos").mkdir(parents=True, exist_ok=True)
    (OUT / "case-studies").mkdir(parents=True, exist_ok=True)
    ink = load_brand().ink
    for name, file in LOGOS.items():
        ink_logo(public / "assets" / "logos" / file, OUT / "logos" / f"{name}.png", ink)
    with PRESETS.open("rb") as handle:
        cases = tomllib.load(handle)["case_studies"]
    for slug, file in CASE_ICONS.items():
        cover_plate(cases[slug]["name"], public / file, OUT / "case-studies" / f"{slug}.jpg")
    print(f"{len(LOGOS)} logos and {len(CASE_ICONS)} case-study plates in {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
