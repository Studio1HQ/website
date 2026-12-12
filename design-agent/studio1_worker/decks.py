"""The editable PowerPoints, built on the host from the outlines the agent delivered.

One PowerPoint per outline, named after it: `outline.json` gives `deck.pptx`, and
`<name>-outline.json` gives `<name>-deck.pptx` (`proposal-outline.json` gives
`proposal-deck.pptx`), so a proposal or a report deck never replaces the intro deck's.
"""

from __future__ import annotations

import contextlib
import json
import os
import re
import tempfile
import zipfile
from collections.abc import Callable
from pathlib import Path

OUTLINE_SUFFIX = "outline.json"
DECK_SUFFIX = "deck.pptx"
MAX_OUTLINE_BYTES = 1024 * 1024
# A name the worker's upload takes (its own check is the same or looser).
_SAFE_NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}")


_FIXED_ZIP_TIME = (2020, 1, 1, 0, 0, 0)


def _freeze_zip_times(path: Path) -> None:
    """Rewrite the .pptx with one fixed timestamp on every entry.

    python-pptx stamps each zip entry with the current second, so the same outline built a
    second apart gave different bytes. The upload manifest compares hashes, so every event
    re-uploaded an unchanged deck. With fixed stamps the same outline is the same file.
    """
    with zipfile.ZipFile(path) as source:
        entries = [
            (info.filename, info.compress_type, source.read(info)) for info in source.infolist()
        ]
    with zipfile.ZipFile(path, "w") as target:
        for name, compress_type, data in entries:
            info = zipfile.ZipInfo(name, _FIXED_ZIP_TIME)
            info.compress_type = compress_type
            info.external_attr = 0o600 << 16
            target.writestr(info, data)


def _delivered_outlines(root: Path) -> list[Path]:
    """Regular files directly inside `root`. The agent wrote this folder, so a link or a name
    that resolves elsewhere could point the build at (or away from) a file it does not own."""
    found = []
    for candidate in root.glob(f"*{OUTLINE_SUFFIX}"):
        if candidate.is_symlink() or not candidate.is_file():
            continue
        if candidate.resolve().parent != root:
            continue
        found.append(candidate)
    return sorted(found)


def deck_name_for(outline_name: str) -> str | None:
    """The PowerPoint's name for an outline: `outline.json` swapped for `deck.pptx` at the end.
    None for a name that does not end so, or that the upload would not take."""
    if not outline_name.endswith(OUTLINE_SUFFIX):
        return None
    name = outline_name[: -len(OUTLINE_SUFFIX)] + DECK_SUFFIX
    return name if _SAFE_NAME.fullmatch(name) else None


def _is_proposal(outline: Path, is_proposal: Callable[[object], bool]) -> bool:
    """Whether the file says `"format": "proposal"`. A file that is not JSON is left to
    `build_deck`, which refuses it with its own message."""
    try:
        return is_proposal(json.loads(outline.read_text(encoding="utf-8")))
    except ValueError:
        return False


def build_editable_decks(out_dir: Path, logo: Path | None = None) -> tuple[list[Path], list[str]]:
    """Build one PowerPoint beside each delivered outline (module doc).

    A `"format": "proposal"` outline is built by `build_proposal`, with `logo` (the lead's logo
    the worker saved) on the cover when there is one.

    Returns the decks built and, per outline that gave none, the reason. A deck that cannot be
    built never fails the event and never stops the others: its PDF is still there.
    """
    if out_dir.is_symlink():
        return [], [f"{out_dir.name} is a symbolic link, so no deck was built there"]
    if not out_dir.is_dir():
        return [], []
    root = out_dir.resolve()
    outlines = _delivered_outlines(root)
    if not outlines:
        return [], []
    try:
        from studio1_pptx import OutlineError, build_deck, build_proposal, is_proposal
    except ImportError:
        return [], ["python-pptx is not installed; run `uv sync --extra studio1`"]
    decks: list[Path] = []
    problems: list[str] = []
    for outline in outlines:
        name = deck_name_for(outline.name)
        if name is None:
            problems.append(f"{outline.name}: not a name a deck can be built for")
            continue
        if outline.stat().st_size > MAX_OUTLINE_BYTES:
            problems.append(f"{outline.name} is larger than {MAX_OUTLINE_BYTES // 1024} KiB")
            continue
        deck = root / name
        # Exclusive creation of a fresh file, then an atomic swap: a link planted at the deck's
        # name is replaced, never written through.
        handle, temp_name = tempfile.mkstemp(prefix=".deck-", suffix=".pptx", dir=root)
        os.close(handle)
        temp = Path(temp_name)
        try:
            if _is_proposal(outline, is_proposal):
                build_proposal(outline, temp, logo=logo)
            else:
                build_deck(outline, temp)
            _freeze_zip_times(temp)
            if deck.is_symlink() or (deck.exists() and not deck.is_file()):
                deck.unlink()
            os.replace(temp, deck)
            decks.append(out_dir / name)
        except OutlineError as error:
            problems.append(f"{outline.name}: {error}")
        except (OSError, zipfile.BadZipFile) as error:
            problems.append(
                f"{outline.name}: the deck could not be written ({type(error).__name__})"
            )
        except Exception as error:  # noqa: BLE001 - a bad outline (not UTF-8, say) never fails the event
            problems.append(f"{outline.name}: the deck could not be built ({type(error).__name__})")
        finally:
            with contextlib.suppress(FileNotFoundError):
                temp.unlink()
    return decks, problems
