"""Editable PowerPoint export for Studio1 pitch decks."""

from studio1_pptx.build import build_deck
from studio1_pptx.check import CheckResult, check_deck
from studio1_pptx.fill import build_proposal, is_proposal
from studio1_pptx.outline import OutlineError

__all__ = [
    "CheckResult",
    "OutlineError",
    "build_deck",
    "build_proposal",
    "check_deck",
    "is_proposal",
]
