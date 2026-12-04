"""The Studio1 design kit skills: blog cover and diagram, LinkedIn carousel, social card. Offline.

Checks the skill format, that every file a skill names exists, that the sizes it states match the
brand pack, that the house voice holds, and that every HTML starting point (and every HTML snippet
in the references) passes the repo's own brand lint. Rendering is checked by hand in the sandbox.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import tomllib
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
SKILLS = (
    "studio1-blog-cover-and-diagram",
    "studio1-linkedin-carousel",
    "studio1-social-card",
)
NODE = shutil.which("node")
BRAND = ROOT / "workspace" / "brand"
TOOLS = ROOT / "workspace" / "tools"

FRONTMATTER = re.compile(r"^---\n(.*?)\n---\n", re.DOTALL)
LINK = re.compile(r"\]\(([^)#\s]+)(?:#[^)]*)?\)")
FENCE = re.compile(r"```.*?```", re.DOTALL)
SIZE = re.compile(r"\b(\d{3,4})x(\d{3,4})\b")
HEX = re.compile(r"#[0-9a-fA-F]{6}\b")
FONT_SIZE = re.compile(r"font-size:\s*(\d+)px")
#: Colours the starting points may spell out: ink and white inside SVG attributes, the connector grey.
ALLOWED_HEX = {"#141414", "#ffffff", "#8f877b"}


def _skill(name: str) -> Path:
    return ROOT / "skills" / name


def _files(name: str, pattern: str) -> list[Path]:
    return sorted(_skill(name).glob(pattern))


def _text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _all_text_files() -> list[Path]:
    return sorted(p for name in SKILLS for p in _skill(name).rglob("*") if p.is_file())


MARKDOWN = [p for p in _all_text_files() if p.suffix == ".md"]
HTML = [p for p in _all_text_files() if p.suffix == ".html"]
SCRIPTS = [p for p in _all_text_files() if p.suffix == ".mjs"]


def _id(path: Path) -> str:
    return str(path.relative_to(ROOT / "skills"))


def _brand_formats() -> dict[str, tuple[int, int]]:
    data = tomllib.loads(_text(BRAND / "brand.toml"))
    return {f["slug"]: (f["width"], f["height"]) for f in data["formats"]}


# --- format ------------------------------------------------------------------------------------


@pytest.mark.parametrize("skill", SKILLS)
def test_frontmatter_matches_the_existing_studio1_skills(skill: str) -> None:
    match = FRONTMATTER.match(_text(_skill(skill) / "SKILL.md"))
    assert match
    data = yaml.safe_load(match.group(1))
    assert set(data) == {"name", "description"}
    assert data["name"] == skill
    description = data["description"]
    assert "\n" not in description.strip()
    assert 60 <= len(description) <= 200, f"{len(description)} chars, resident in every prompt"


@pytest.mark.parametrize("skill", SKILLS)
def test_skill_body_is_about_the_size_of_the_existing_two(skill: str) -> None:
    lines = _text(_skill(skill) / "SKILL.md").splitlines()
    assert len(lines) <= 130, f"{skill}/SKILL.md is {len(lines)} lines: move detail to references/"
    assert len(lines) >= 60


@pytest.mark.parametrize("doc", MARKDOWN, ids=_id)
def test_every_relative_link_resolves(doc: Path) -> None:
    for target in LINK.findall(FENCE.sub("", _text(doc))):
        if "://" in target:
            continue
        assert (doc.parent / target).resolve().exists(), f"{_id(doc)} links to missing {target}"


@pytest.mark.parametrize("skill", SKILLS)
def test_every_file_a_skill_names_exists(skill: str) -> None:
    body = _text(_skill(skill) / "SKILL.md")
    for rel in set(re.findall(r"`((?:templates|references|scripts)/[\w./-]*\w\.\w+)`", body)):
        assert (_skill(skill) / rel).is_file(), f"{skill} names missing {rel}"
    for rel in set(re.findall(r"\]\(((?:templates|references|scripts)/[\w./-]+)", body)):
        assert (_skill(skill) / rel).is_file(), f"{skill} links missing {rel}"
    for gate in set(re.findall(r"/workspace/tools/([\w-]+\.mjs)", body)):
        assert (TOOLS / gate).is_file(), f"{skill} names a gate that does not exist: {gate}"
    for owner, script in set(re.findall(r"/workspace/skills/([\w-]+)/scripts/([\w-]+\.mjs)", body)):
        assert (ROOT / "skills" / owner / "scripts" / script).is_file(), f"{owner}/{script}"
    # Every starting point and script the skill ships is named by it, so none is dead weight.
    for pattern in ("templates/*.html", "scripts/*.mjs"):
        for path in _files(skill, pattern):
            text = body + "".join(_text(p) for p in _files(skill, "references/*.md"))
            assert path.name in text, f"{skill} ships {path.name} but never names it"


@pytest.mark.parametrize("skill", SKILLS)
def test_named_skills_and_tools_exist(skill: str) -> None:
    body = _text(_skill(skill) / "SKILL.md")
    for other in set(
        re.findall(r"`(studio1-[a-z0-9-]+|content-brief|visual-verify|image-ops)`", body)
    ):
        assert (ROOT / "skills" / other / "SKILL.md").is_file(), (
            f"{skill} names missing skill {other}"
        )
    for module in set(re.findall(r"skills/(studio1-[a-z-]+)/", body)):
        assert (ROOT / "skills" / module).is_dir()


@pytest.mark.parametrize("path", _all_text_files(), ids=_id)
def test_house_voice(path: Path) -> None:
    text = _text(path)
    assert "—" not in text and "–" not in text, "no em or en dashes"
    prose = FENCE.sub("", text) if path.suffix == ".md" else ""
    assert "!" not in prose, "no exclamation marks in the prose"
    for name in ("Nebius", "Bright Data", "Infrasity"):
        assert name not in text, f"{name} must not appear in a skill"


def test_skill_files_are_text() -> None:
    for path in _all_text_files():
        path.read_text(encoding="utf-8")


# --- sizes against the brand pack --------------------------------------------------------------


def test_sizes_the_skills_state_are_the_brand_packs() -> None:
    formats = _brand_formats()
    assert formats["blog-cover"] == (1600, 900)
    assert formats["linkedin-portrait"] == (1080, 1350)
    cover = _text(_skill(SKILLS[0]) / "SKILL.md")
    assert "1600x900" in cover and "2400" in cover and "1200" in cover
    carousel = _text(_skill(SKILLS[1]) / "SKILL.md")
    assert "1080x1350" in carousel
    card = _text(_skill(SKILLS[2]) / "SKILL.md")
    table = re.findall(r"\| `([a-z-]+)` \| (\d+)x(\d+) \|", card)
    assert {slug for slug, *_ in table} == {
        "link-preview",
        "linkedin-portrait",
        "square",
        "x-header",
        "linkedin-cover",
    }
    for slug, width, height in table:
        assert formats[slug] == (int(width), int(height)), slug


def test_every_size_in_the_social_references_is_a_brand_format() -> None:
    known = {f"{w}x{h}" for w, h in _brand_formats().values()}
    for path in _files(SKILLS[2], "references/*.md") + [_skill(SKILLS[2]) / "SKILL.md"]:
        for width, height in SIZE.findall(_text(path)):
            assert f"{width}x{height}" in known | {"1000x500", "400x170"}, (
                f"{_id(path)}: {width}x{height}"
            )


def test_carousel_page_is_the_portrait_format_in_inches() -> None:
    assert (1080 / 96, 1350 / 96) == (11.25, 14.0625)
    assert "11.25x14.0625in" in _text(_skill(SKILLS[1]) / "SKILL.md")
    assert "1080px 1350px" in _text(_skill(SKILLS[1]) / "templates" / "carousel.css")


# --- the starting points -----------------------------------------------------------------------


@pytest.mark.parametrize("path", HTML + [_skill(SKILLS[1]) / "templates" / "carousel.css"], ids=_id)
def test_starting_points_spell_no_brand_colour(path: Path) -> None:
    found = {h.lower() for h in HEX.findall(_text(path))}
    assert found <= ALLOWED_HEX, f"{_id(path)} hard-codes {sorted(found - ALLOWED_HEX)}"


def test_cover_uses_the_sunrise_panel_never_flat_orange() -> None:
    cover = _text(_skill(SKILLS[0]) / "templates" / "cover.html")
    assert "sunrise-panel.css" in cover and "s1-sunrise" in cover
    assert not re.search(r"\.s1-sunrise\s*\{[^}]*background", cover), (
        "the panel comes from sunrise-panel.css"
    )


def test_diagram_text_floor_is_18px() -> None:
    for name in ("diagram-cards.html", "diagram-steps.html"):
        sizes = [int(s) for s in FONT_SIZE.findall(_text(_skill(SKILLS[0]) / "templates" / name))]
        assert sizes and min(sizes) >= 18, name


def test_carousel_text_floor_is_28px_except_the_layer_tag() -> None:
    css = _text(_skill(SKILLS[1]) / "templates" / "carousel.css")
    for rule in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
        selector, body = rule
        for size in FONT_SIZE.findall(body):
            floor = 20 if "layer-tag" in selector else 28
            assert int(size) >= floor, f"{selector.strip()}: {size}px"
    for path in _files(SKILLS[1], "templates/*.html"):
        for size in FONT_SIZE.findall(_text(path)):
            assert int(size) >= 28, f"{path.name}: {size}px"


def test_card_text_floor_is_24px_except_the_layer_tag() -> None:
    css = _text(_skill(SKILLS[2]) / "templates" / "card.css")
    for line in css.splitlines():
        if "layer-tag" in line:
            continue
        for size in re.findall(
            r"(?:font-size|--eyebrow|--body|--pill-font|--quote|--when):\s*(\d+)px", line
        ):
            assert int(size) >= 24, line.strip()


def test_social_templates_cover_the_five_kinds() -> None:
    names = {p.stem for p in _files(SKILLS[2], "templates/card-*.html")}
    assert names == {"card-announcement", "card-quote", "card-number", "card-hiring", "card-event"}


def test_diagrams_have_one_shared_arrowhead_and_a_frame() -> None:
    cards = _text(_skill(SKILLS[0]) / "templates" / "diagram-cards.html")
    assert cards.count("<marker") == 1 and "layer-tag" in cards and "cursor" in cards
    steps = _text(_skill(SKILLS[0]) / "templates" / "diagram-steps.html")
    assert "<marker" not in steps and "layer-tag" in steps


def test_icon_sprite_symbols_are_unique() -> None:
    sprite = _text(_skill(SKILLS[0]) / "templates" / "icons.svg")
    ids = re.findall(r'<symbol id="([^"]+)"', sprite)
    assert len(ids) == len(set(ids)) >= 10


# --- the brand lint ------------------------------------------------------------------------------


def _lint(
    tmp: Path, name: str, html: str, extra_css: dict[str, str] | None = None
) -> dict[str, object]:
    """Lint one page in a throwaway workspace laid out like the sandbox's."""
    assert NODE is not None
    if not (tmp / "brand").exists():
        shutil.copytree(BRAND, tmp / "brand")
    page_dir = tmp / "projects" / "t"
    page_dir.mkdir(parents=True, exist_ok=True)
    for css_name, css in (extra_css or {}).items():
        (page_dir / css_name).write_text(css.replace("/workspace/brand/", "../../brand/"))
    (page_dir / name).write_text(html.replace("/workspace/brand/", "../../brand/"))
    proc = subprocess.run(
        [
            NODE,
            str(TOOLS / "brand-lint.mjs"),
            "--root",
            str(tmp),
            "--tokens",
            str(tmp / "brand" / "tokens.json"),
            "--json",
            f"projects/t/{name}",
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert proc.returncode in (0, 1), proc.stderr
    report = json.loads(proc.stdout)
    errors = [f for f in report["findings"] if f["severity"] == "ERROR"]
    assert not errors, errors
    return report


@pytest.mark.skipif(NODE is None, reason="node is not installed")
@pytest.mark.parametrize("path", HTML, ids=_id)
def test_starting_points_pass_the_brand_lint(path: Path, tmp_path: Path) -> None:
    shared = {p.name: _text(p) for p in path.parent.glob("*.css")}
    _lint(tmp_path, path.name, _text(path), shared)


def _snippets(doc: Path) -> list[tuple[str, str, str]]:
    return re.findall(r"### (.+?)\n\n```html\n(.*?)```\n\n```css\n(.*?)```", _text(doc), re.DOTALL)


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_cover_card_snippets_pass_the_brand_lint(tmp_path: Path) -> None:
    template = _text(_skill(SKILLS[0]) / "templates" / "cover.html")
    snippets = _snippets(_skill(SKILLS[0]) / "references" / "cover-cards.md")
    assert len(snippets) >= 3
    for index, (_, html, css) in enumerate(snippets):
        page = template.replace("</style>", css + "</style>")
        start, end = page.index("<!-- Replace this card"), page.index('<svg class="cursor"')
        _lint(tmp_path / str(index), "cover.html", page[:start] + html + "\n" + page[end:])


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_carousel_layout_snippets_pass_the_brand_lint(tmp_path: Path) -> None:
    folder = _skill(SKILLS[1]) / "templates"
    template = _text(folder / "slide-quote.html")
    css_file = {"carousel.css": _text(folder / "carousel.css")}
    pattern = r"## (\w+)\n.*?```html\n(.*?)```\n\n```css\n(.*?)```"
    snippets = re.findall(
        pattern, _text(_skill(SKILLS[1]) / "references" / "layouts.md"), re.DOTALL
    )
    assert len(snippets) >= 2
    for index, (_, html, css) in enumerate(snippets):
        page = template.replace("</style>", css + "</style>")
        start = page.index('<div class="card">')
        end = page.index("</div>", page.index('class="qt"')) + len("</div>")
        _lint(tmp_path / str(index), "slide.html", page[:start] + html + page[end:], css_file)


# --- scripts -------------------------------------------------------------------------------------


@pytest.mark.skipif(NODE is None, reason="node is not installed")
@pytest.mark.parametrize("script", SCRIPTS, ids=_id)
def test_scripts_parse(script: Path) -> None:
    assert NODE is not None
    proc = subprocess.run(
        [NODE, "--check", str(script)], capture_output=True, text=True, check=False
    )
    assert proc.returncode == 0, proc.stderr


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_assemble_joins_slides_and_renumbers(tmp_path: Path) -> None:
    assert NODE is not None
    templates = _skill(SKILLS[1]) / "templates"
    slides = tmp_path / "projects" / "c" / "carousel" / "slides"
    slides.mkdir(parents=True)
    order = ["cover", "number", "compare", "steps", "quote", "cta"]
    for index, kind in enumerate(order, start=1):
        shutil.copy(templates / f"slide-{kind}.html", slides / f"{index:02d}.html")
    script = _skill(SKILLS[1]) / "scripts" / "assemble.mjs"
    env = {"DESIGN_AGENT_WORKSPACE": str(tmp_path), "PATH": shutil.which("node") or ""}
    proc = subprocess.run(
        [NODE, str(script), "projects/c/carousel"],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    assembled = _text(tmp_path / "projects" / "c" / "carousel" / "carousel.html")
    assert assembled.count('<section class="slide') == len(order)
    assert "<b>04</b> / 06" in assembled and "<b>06</b> / 06" in assembled
    assert assembled.count("<style>") == 1, "slide styles are merged into one block"
    assert "break-after" not in assembled, "page breaks live in carousel.css, not in the page"


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_assemble_without_slides_is_a_tooling_failure(tmp_path: Path) -> None:
    assert NODE is not None
    script = _skill(SKILLS[1]) / "scripts" / "assemble.mjs"
    env = {"DESIGN_AGENT_WORKSPACE": str(tmp_path), "PATH": shutil.which("node") or ""}
    proc = subprocess.run(
        [NODE, str(script), "projects/none"], capture_output=True, text=True, env=env, check=False
    )
    assert proc.returncode == 2
