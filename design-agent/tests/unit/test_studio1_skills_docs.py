"""The proposal, case study one-pager and client report skills: format, links, examples, hard rules.

Offline. The example files are shapes the agent copies, so they must build and must not carry a
price or a number that is not in the pack.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import yaml

from studio1_pptx import build_deck
from studio1_pptx.outline import MAX_PROOF, load_outline
from studio1_worker.serve import file_kind

ROOT = Path(__file__).resolve().parents[2]
SKILLS = ("studio1-proposal", "studio1-case-study-one-pager", "studio1-client-report")
NAME = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
LINK = re.compile(r"\]\(([^)#\s]+)(?:#[^)]*)?\)")
MONEY = re.compile(r"[$€£₹]|\b(?:USD|INR|EUR|invoice|retainer)\b|\bper (?:month|article)\b", re.I)
NUMBER = re.compile(r"[0-9][0-9.,]*[KkMm]?\+?%?")
CONTEXT = ROOT / "skills" / "studio1-context" / "references"
EXAMPLE_OUTLINES = {
    "studio1-proposal": ROOT / "skills/studio1-proposal/references/example-proposal-outline.json",
    "studio1-client-report": ROOT
    / "skills/studio1-client-report/references/example-report-outline.json",
}


def _files(skill: str) -> list[Path]:
    return sorted(p for p in (ROOT / "skills" / skill).rglob("*") if p.is_file())


@pytest.mark.parametrize("skill", SKILLS)
def test_frontmatter_matches_the_other_studio1_skills(skill: str) -> None:
    text = (ROOT / "skills" / skill / "SKILL.md").read_text(encoding="utf-8")
    match = re.match(r"^---\n(.*?)\n---\n", text, re.DOTALL)
    assert match
    data = yaml.safe_load(match.group(1))
    assert set(data) == {"name", "description"}
    assert data["name"] == skill and NAME.match(skill)
    assert 0 < len(data["description"]) <= 300


@pytest.mark.parametrize("skill", SKILLS)
def test_body_is_small_and_links_resolve(skill: str) -> None:
    skill_dir = ROOT / "skills" / skill
    assert len((skill_dir / "SKILL.md").read_text(encoding="utf-8")) <= 10_000
    for doc in [skill_dir / "SKILL.md", *sorted((skill_dir / "references").glob("*.md"))]:
        for target in LINK.findall(doc.read_text(encoding="utf-8")):
            if "://" not in target:
                assert (doc.parent / target).resolve().exists(), f"{doc} links to {target}"


@pytest.mark.parametrize("skill", SKILLS)
def test_house_style_in_every_file(skill: str) -> None:
    for path in _files(skill):
        text = path.read_text(encoding="utf-8")
        assert "—" not in text and "–" not in text, f"{path}: em or en dash"


@pytest.mark.parametrize("skill", SKILLS)
def test_skill_hands_over_with_the_three_lists(skill: str) -> None:
    text = (ROOT / "skills" / skill / "SKILL.md").read_text(encoding="utf-8")
    for heading in ("**Done:**", "**Waiting on a founder:**", "**Next:**"):
        assert heading in text


@pytest.mark.parametrize("skill", sorted(EXAMPLE_OUTLINES))
def test_example_outline_builds(skill: str, tmp_path: Path) -> None:
    path = EXAMPLE_OUTLINES[skill]
    outline = load_outline(path)
    assert all(len(s.proof) <= MAX_PROOF for s in outline.slides)
    deck = build_deck(path, tmp_path / "deck.pptx")
    assert deck.is_file()


def test_proposal_example_has_no_price_only_gaps() -> None:
    text = EXAMPLE_OUTLINES["studio1-proposal"].read_text(encoding="utf-8")
    assert not MONEY.search(text)
    assert "[price: founder to fill]" in text
    assert "[start date: founder to fill]" in text


def test_proposal_example_proof_numbers_are_in_the_pack() -> None:
    data = json.loads(EXAMPLE_OUTLINES["studio1-proposal"].read_text(encoding="utf-8"))
    for slide in data["slides"]:
        for item in slide.get("proof", []):
            study = item["source"].split(", ")[-1]
            pack = (CONTEXT / study).read_text(encoding="utf-8")
            claim = item["claim"].split(": ", 1)[1]
            for figure in NUMBER.findall(claim):
                assert figure in pack, f"{figure} is not in {study}"


def test_report_example_has_no_money_and_marks_itself() -> None:
    text = EXAMPLE_OUTLINES["studio1-client-report"].read_text(encoding="utf-8")
    assert not MONEY.search(text)
    assert text.count("Placeholder") >= 5
    data = json.loads(text)
    for slide in data["slides"]:
        assert slide["kind"] != "proof", "a report uses results, not proof"
        for item in slide.get("stats", []):
            assert "November 2026" in item["note"] and item["label"] and item["number"]


def test_one_pager_example_copy_uses_only_pack_text() -> None:
    copy = (ROOT / "skills/studio1-case-study-one-pager/references/example-copy.md").read_text(
        encoding="utf-8"
    )
    pack = (CONTEXT / "case-studies" / "webcrumbs.md").read_text(encoding="utf-8")
    index = (CONTEXT / "case-studies.md").read_text(encoding="utf-8")
    title = copy.splitlines()[0].removeprefix("# ").split("   [")[0]
    assert f"- Title: {title}" in index
    proof = copy.split("## The proof")[1]
    for line in proof.splitlines():
        if line.startswith("- "):
            assert line[2:].split("   [")[0].split(": ")[0] in pack
    quote = next(ln for ln in copy.splitlines() if ln.startswith("> Arindam"))
    assert quote.removeprefix("> ").split("   [")[0] in pack
    assert not MONEY.search(copy)
    assert "|" not in copy, "no tables in a case study one-pager"


@pytest.mark.parametrize(
    ("name", "kind"),
    [
        ("proposal.pdf", "proposal"),
        ("proposal.md", "proposal"),
        ("proposal-deck.pdf", "deck_pdf"),
        ("proposal-outline.json", "outline"),
        ("report-acme-2026-11-deck.pdf", "deck_pdf"),
        ("report-acme-2026-11-outline.json", "outline"),
        ("case-study-webcrumbs-letter.pdf", "other"),
        ("case-study-webcrumbs-a4.pdf", "other"),
        ("case-study-webcrumbs.md", "other"),
    ],
)
def test_delivered_names_are_filed_as_intended(name: str, kind: str) -> None:
    assert file_kind(name) == kind


def test_skills_are_not_vendored() -> None:
    lock = json.loads((ROOT / "skills-lock.json").read_text())
    assert not set(SKILLS) & set(lock.get("skills", {}))
