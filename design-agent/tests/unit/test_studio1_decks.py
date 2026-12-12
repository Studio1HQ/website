"""One editable PowerPoint per delivered outline, named after it, so a proposal or a report deck
never replaces the intro deck's; and the worker uploads each one once."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from studio1_worker.decks import build_editable_decks, deck_name_for
from tests.unit.test_studio1_queue import (
    EVENT,
    ORG,
    FakeRunner,
    FakeSupabase,
    event_row,
    outline,
    worker_for,
)

SLIDES = "https://docs.google.com/presentation/d/{}/edit"


def titled(title: str) -> bytes:
    data = json.loads(outline())
    data["deck_title"] = title
    data["slides"][0]["headline"] = title
    return json.dumps(data).encode()


@pytest.mark.parametrize(
    ("given", "deck"),
    [
        ("outline.json", "deck.pptx"),
        ("proposal-outline.json", "proposal-deck.pptx"),
        ("report-acme-2026-11-outline.json", "report-acme-2026-11-deck.pptx"),
        ("acme-outline.json", "acme-deck.pptx"),
        ("my outline.json", None),
        (".hidden-outline.json", None),
        ("outline.json.bak", None),
    ],
)
def test_each_outline_names_its_deck(given: str, deck: str | None) -> None:
    assert deck_name_for(given) == deck


def test_every_outline_gets_its_own_deck_and_a_bad_one_stops_none(tmp_path: Path) -> None:
    (tmp_path / "outline.json").write_bytes(titled("How Acme Cloud Reaches Developers"))
    (tmp_path / "proposal-outline.json").write_bytes(titled("The Proposal for Acme Cloud"))
    (tmp_path / "report-acme-2026-11-outline.json").write_bytes(titled("November at Acme Cloud"))
    (tmp_path / "broken-outline.json").write_text("{ not json")
    (tmp_path / "binary-outline.json").write_bytes(b"\xff\xfe\x00 not text")
    decks, problems = build_editable_decks(tmp_path)
    assert [d.name for d in decks] == [
        "deck.pptx",
        "proposal-deck.pptx",
        "report-acme-2026-11-deck.pptx",
    ]
    assert all(d.stat().st_size > 1000 for d in decks)
    assert decks[0].read_bytes() != decks[1].read_bytes()
    assert sorted(p.split(":")[0] for p in problems) == [
        "binary-outline.json",
        "broken-outline.json",
    ]
    assert not [p for p in tmp_path.iterdir() if p.name.startswith(".deck-")]


def test_the_worker_uploads_each_deck_once_with_its_own_title(tmp_path: Path) -> None:
    fake = FakeSupabase()
    runner = FakeRunner(
        tmp_path / "out",
        {
            "outline.json": titled("How Acme Cloud Reaches Developers"),
            "proposal-outline.json": titled("The Proposal for Acme Cloud"),
        },
    )
    asked: list[tuple[str, str]] = []

    def to_drive(path: Path, title: str) -> str:
        asked.append((path.name, title))
        return SLIDES.format(path.stem.replace("-", "_") + "_0000000")

    worker = worker_for(fake, tmp_path, runner=runner, runner_name="cli")
    worker.deck_link = to_drive
    fake.events = [event_row()]
    worker.run_next_event()
    base = f"{ORG}/{EVENT}/"
    assert sorted(fake.uploads) == [
        base + name
        for name in (
            "deck.pptx",
            "outline.json",
            "proposal-deck.pptx",
            "proposal-outline.json",
            "run-notes.md",
        )
    ]
    assert asked == [
        ("deck.pptx", "Acme Cloud deck"),
        ("proposal-deck.pptx", "Acme Cloud proposal-deck"),
    ]
    links = {r["name"]: r.get("open_url") for r in fake.calls("POST", "rest/v1/agent_files")}
    assert links["deck.pptx"] == SLIDES.format("deck_0000000")
    assert links["proposal-deck.pptx"] == SLIDES.format("proposal_deck_0000000")

    # Nothing changed: the rebuilt decks are the same bytes, so only the run's notes go up.
    fake.uploads.clear()
    asked.clear()
    runner.files = {}
    worker.run_next_event()
    assert fake.uploads == [base + "run-notes.md"] and asked == []

    # The proposal changes: only it and its deck go up, and only that deck goes to Drive.
    runner.files = {"proposal-outline.json": titled("The Second Proposal for Acme Cloud")}
    fake.uploads.clear()
    worker.run_next_event()
    assert sorted(fake.uploads) == [
        base + "proposal-deck.pptx",
        base + "proposal-outline.json",
        base + "run-notes.md",
    ]
    assert [name for name, _ in asked] == ["proposal-deck.pptx"]
