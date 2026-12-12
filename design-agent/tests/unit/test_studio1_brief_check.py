"""The brief check the research skill names: one command for the brief writer, with the pitch's
limits read from the deck's schema."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "skills" / "studio1-company-research" / "scripts" / "check-brief.mjs"
SKILL = ROOT / "skills" / "studio1-company-research"

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")

PITCH: dict[str, Any] = {
    "actions": [
        {"found": "three posts in a year [1]", "action": "Publish monthly", "how": "We draft it"},
        {"found": "one comparison page [2]", "action": "Write comparisons", "how": "We test each"},
    ],
    "make": {
        "items": [
            {"name": "Comparison post", "example": "Acme vs Other", "where": "Your blog"},
            {"name": "Tutorial", "example": "Build a bot with Acme", "where": "Your blog"},
            {"name": "Answer page", "example": "What is an agent sandbox?", "where": "Docs"},
        ]
    },
    "benefits": [
        {"headline": "Developers arrive comparing", "line": "Your pages become the reason."},
        {"headline": "A cadence you can hold", "line": "We bring the topics and the draft."},
        {"headline": "Proof that survives", "line": "Every claim is a command to run."},
    ],
    "pilot": {
        "tracks": [
            {"name": "Topics", "line": "We agree the first pieces.", "bullets": []},
            {"name": "Writing", "line": "We write and you review.", "bullets": []},
        ]
    },
}
SOURCES = (
    "1. Acme blog, 2026, https://acme.dev/blog\n2. Acme compare page, 2026, https://acme.dev/vs\n"
)


def _brief(pitch: dict[str, Any] = PITCH, sources: str = SOURCES, skip: int | None = None) -> str:
    bodies = {
        1: "Three posts in a year [1].",
        2: "They asked for blog posts.",
        4: "Acme makes sandboxes [2].",
        5: "Sandboxes for agents.",
        6: "- Other: bigger.",
        7: "- Acme: three posts [1].",
        8: "- Blog: 0 / 3.",
        9: "- No tutorials [1].",
        10: "```json\n" + json.dumps(pitch, indent=2) + "\n```",
        11: "- Their team size.",
        12: sources,
        13: "Pages opened: 5.",
    }
    parts = ["# Acme: research brief"]
    parts += [f"## {n}. Section {n}\n\n{text}" for n, text in bodies.items() if n != skip]
    return "\n\n".join(parts) + "\n"


def _run(tmp_path: Path, text: str) -> subprocess.CompletedProcess[str]:
    brief = tmp_path / "brief.md"
    brief.write_text(text, encoding="utf-8")
    return subprocess.run(
        ["node", str(SCRIPT), str(brief)], capture_output=True, text=True, check=False
    )


def test_a_brief_that_fits_passes(tmp_path: Path) -> None:
    result = _run(tmp_path, _brief())
    assert result.returncode == 0, result.stdout + result.stderr
    assert "check out" in result.stdout and "2 sources" in result.stdout


def test_a_pitch_field_over_the_decks_limit_is_named(tmp_path: Path) -> None:
    pitch = json.loads(json.dumps(PITCH))
    pitch["actions"][0]["found"] = "x" * 91
    pitch["benefits"][1]["line"] = "Rank on page 1 of Google"
    del pitch["pilot"]
    result = _run(tmp_path, _brief(pitch))
    assert result.returncode == 1
    assert "pitch.actions[0].found: 91 characters, the limit is 90" in result.stdout
    assert "pitch.benefits[1].line" in result.stdout
    assert "pitch.pilot: missing" in result.stdout


def test_sources_and_sections_are_checked(tmp_path: Path) -> None:
    sources = (
        "1. Acme blog, 2026, https://acme.dev/blog\n"
        "1. Acme again, 2026, https://acme.dev/blog\n"
        "3. A report with no link, 2025\n"
    )
    result = _run(tmp_path, _brief(sources=sources, skip=11))
    assert result.returncode == 1
    out = result.stdout
    assert "section 11 (What we still do not know): missing" in out
    assert "source 1: the number is used twice" in out
    assert "same link as source 1" in out
    assert "source 3: no full https link" in out
    assert "cited but not in Sources: [2]" in out
    assert "note: in Sources but never cited: 3" in out


def test_a_broken_pitch_block_and_a_missing_file(tmp_path: Path) -> None:
    broken = _brief().replace('"actions": [', '"actions": [,')
    result = _run(tmp_path, broken)
    assert result.returncode == 1 and "not valid JSON" in result.stdout
    missing = subprocess.run(
        ["node", str(SCRIPT), str(tmp_path / "nowhere.md")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert missing.returncode == 2


def test_the_skill_sends_helpers_to_files_that_exist() -> None:
    skill = (SKILL / "SKILL.md").read_text(encoding="utf-8")
    for path in (
        "/skills/studio1-company-research/references/helper-rules.md",
        "/skills/studio1-company-research/references/sections.md",
        "/workspace/skills/studio1-company-research/scripts/check-brief.mjs",
    ):
        assert path in skill
        assert (ROOT / path.removeprefix("/workspace").lstrip("/")).is_file()
