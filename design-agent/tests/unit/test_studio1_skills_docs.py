"""The proposal, case study one-pager, client report and prospect kit skills, and the draft file
rule in the context pack: format, links, examples, hard rules.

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
SKILLS = (
    "studio1-proposal",
    "studio1-case-study-one-pager",
    "studio1-client-report",
    "studio1-prospect-kit",
)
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
        # The prospect kit. Its draft-*.md files are not in this table: the worker turns them into
        # drafts on the dashboard and does not store them as files at all.
        ("one-pager.pdf", "one_pager"),
        ("one-pager-a4.pdf", "one_pager"),
        ("one-pager.md", "other"),
    ],
)
def test_delivered_names_are_filed_as_intended(name: str, kind: str) -> None:
    assert file_kind(name) == kind


def test_skills_are_not_vendored() -> None:
    lock = json.loads((ROOT / "skills-lock.json").read_text())
    assert not set(SKILLS) & set(lock.get("skills", {}))


# The draft file rule and the prospect kit ---------------------------------------------------

CONTEXT_SKILL = ROOT / "skills" / "studio1-context"
KIT = ROOT / "skills" / "studio1-prospect-kit"
FENCE = re.compile(r"^```\n(.*?)\n```", re.MULTILINE | re.DOTALL)
KIT_BLOCK = re.compile(r"^## (kit/\S+)[^\n]*\n\n```\n(.*?)\n```$", re.MULTILINE | re.DOTALL)
PRIVATE = re.compile(r"(?i)nebius|bright ?data")


def _draft(text: str) -> tuple[dict[str, str], str]:
    """A draft file read the way the contract says: header lines until the first line that is
    exactly `---`, then the message."""
    lines = text.split("\n")
    end = lines.index("---")
    header: dict[str, str] = {}
    for line in lines[:end]:
        key, colon, value = line.partition(":")
        assert colon, f"not a header line: {line!r}"
        assert key not in header, f"{key} twice"
        header[key] = value.strip()
    return header, "\n".join(lines[end + 1 :])


def _check_draft(text: str) -> tuple[dict[str, str], str]:
    header, body = _draft(text)
    assert set(header) <= {"kind", "channel", "subject"}
    assert header["kind"] in {"first_message", "follow_up", "reply"}
    assert header["channel"] in {"email", "linkedin", "x"}
    assert "\n" not in header.get("subject", "") and len(header.get("subject", "")) <= 200
    if header["channel"] != "email":
        assert header.get("subject", "") == ""
    assert 0 < len(body) <= 6000 and len(text.encode("utf-8")) <= 8 * 1024
    assert not MONEY.search(text) and "attach" not in body.lower()
    assert "—" not in text and "–" not in text and "!" not in body
    return header, body


def _example_kit() -> dict[str, str]:
    text = (KIT / "references" / "example-kit.md").read_text(encoding="utf-8")
    blocks = dict(KIT_BLOCK.findall(text))
    assert set(blocks) == {
        "kit/facts.md",
        "kit/copy.md",
        "kit/draft-first-message.md",
        "kit/draft-first-message-linkedin.md",
    }
    return blocks


def test_the_draft_file_rule_lives_in_the_context_pack_for_every_skill() -> None:
    skill = (CONTEXT_SKILL / "SKILL.md").read_text(encoding="utf-8")
    # scripts/build_studio1_context.py rewrites SKILL.md: if this fails after a rebuild, the
    # builder lost the hand-written section and must carry it.
    assert "## Messages for someone outside Studio1" in skill
    assert "`draft-<slug>.md`" in skill and "](draft-files.md)" in skill
    assert "message" in skill.split("description:", 1)[1].split("\n", 1)[0]
    rule = (CONTEXT_SKILL / "draft-files.md").read_text(encoding="utf-8")
    assert "—" not in rule and "–" not in rule
    for words in (
        "At most 5 drafts",
        "6,000 characters",
        "exactly `---`",
        "upload_files",
        "the older one still waiting is put aside",
    ):
        assert words in rule, words
    example = FENCE.search(rule.split("## Format", 1)[1])
    assert example
    header, _ = _check_draft(example.group(1))
    assert header == {
        "kind": "follow_up",
        "channel": "email",
        "subject": "Following up on the proposal",
    }


def test_the_proposal_points_its_follow_ups_and_replies_at_the_draft_rule() -> None:
    text = (ROOT / "skills" / "studio1-proposal" / "SKILL.md").read_text(encoding="utf-8")
    section = text.split("## 7. Follow-ups, nudges and replies", 1)[1]
    assert "(../studio1-context/draft-files.md)" in section
    assert "`draft-follow-up.md`, `kind: follow_up`" in section
    assert "`draft-reply.md`, `kind: reply`" in section


def test_the_prospect_kit_names_its_files_and_its_rules() -> None:
    text = (KIT / "SKILL.md").read_text(encoding="utf-8")
    for name in ("one-pager.pdf", "one-pager.md", "draft-first-message.md"):
        assert f"`{name}`" in text, name
    assert "draft-first-message-linkedin.md" in text and "Only when the request asks" in text
    assert "(../studio1-context/draft-files.md)" in text
    assert "studio1-case-study-one-pager" in text, "the page is built the one-pager's way"
    for rule in (
        "Every claim about the company has a source",
        "No other agency",
        "a name and a role",
        "**No price**",
        "**You send nothing.**",
        "Never say anything is attached",
        "founders' description of a good fit",
        "Studio1's own\n   words",
    ):
        assert rule in text, rule


def test_the_prospect_kit_example_drafts_follow_the_draft_format() -> None:
    kit = _example_kit()
    header, body = _check_draft(kit["kit/draft-first-message.md"])
    assert header["kind"] == "first_message" and header["channel"] == "email"
    assert 60 <= len(body.split()) <= 120
    assert body.startswith("Hi Maya,") and body.rstrip().endswith("[sender: founder to fill]")
    linkedin, short = _check_draft(kit["kit/draft-first-message-linkedin.md"])
    assert linkedin == {"kind": "first_message", "channel": "linkedin", "subject": ""}
    assert len(short) <= 600 and "http" not in short


def test_the_prospect_kit_example_uses_only_pack_proof_and_sourced_facts() -> None:
    kit = _example_kit()
    copy, facts = kit["kit/copy.md"], kit["kit/facts.md"]
    proof = copy.split("## Proof from our work", 1)[1].split("## Next step", 1)[0]
    lines = [ln for ln in proof.splitlines() if ln.startswith("- ")]
    assert 2 <= len(lines) <= 3
    for line in lines:
        claim, source = line[2:].split("   [")
        pack = (CONTEXT / source.split(",")[0]).read_text(encoding="utf-8")
        assert claim in pack or claim.rsplit(", ", 1)[0] in pack, claim
    noticed = copy.split("## What we noticed", 1)[1].split("## What we would do", 1)[0]
    for line in (ln for ln in noticed.splitlines() if ln.startswith("- ")):
        link = line.split("[facts.md, ")[1].rstrip("]")
        assert link.startswith("https://") and f"| {link} |" in facts, line
    todo = copy.split("## What we would do", 1)[1].split("## Proof from our work", 1)[0]
    assert 2 <= len(re.findall(r"^0[1-3] ", todo, re.MULTILINE)) <= 3
    whole = "\n".join(kit.values())
    assert not MONEY.search(whole) and not PRIVATE.search(whole)
    assert "|" not in copy, "no tables on the page"
