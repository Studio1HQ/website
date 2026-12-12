"""One turn of the agent, shared by the hand-run commands and the queue."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path

from studio1_worker.decks import build_editable_decks
from studio1_worker.logo import LOGO_FILENAME
from studio1_worker.runners import REPO_ROOT, Runner, TurnResult

OUT_ROOT = REPO_ROOT / "workspace" / "out"


@dataclass
class TurnOutcome:
    result: TurnResult
    decks: list[Path] = field(default_factory=list)
    deck_problems: list[str] = field(default_factory=list)


def run_turn(
    runner: Runner,
    thread: str,
    prompt: str,
    attachments: Sequence[Path] = (),
    *,
    build_deck: bool,
    out_root: Path = OUT_ROOT,
) -> TurnOutcome:
    """Run the turn, then build a PowerPoint from each delivered outline (`decks.py`).

    Only the CLI runner has the files on this machine, so only it asks for the decks.
    """
    result = runner.run(thread, prompt, attachments)
    if not build_deck:
        return TurnOutcome(result)
    logo = next((path for path in attachments if path.name == LOGO_FILENAME), None)
    decks, problems = build_editable_decks(out_root / thread, logo)
    result.files = sorted({*result.files, *(deck.name for deck in decks)})
    return TurnOutcome(result, decks, problems)
