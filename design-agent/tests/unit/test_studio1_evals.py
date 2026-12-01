"""The Studio1 test jobs load, and every fixture they name exists. They cost money to run, so
nothing here runs one."""

from __future__ import annotations

import json
import re
from pathlib import Path

from design_agent.evals.tasks import load_tasks

EVAL = Path(__file__).resolve().parents[1] / "eval"
TASKS = load_tasks(EVAL / "studio1-tasks.json")
IDS = {t.id for t in TASKS.tasks}


def test_the_seven_studio1_jobs_load() -> None:
    assert IDS == {
        "s1-research-brief",
        "s1-intro-deck",
        "s1-proposal-no-price",
        "s1-proposal-typed-price",
        "s1-social-card",
        "s1-client-report",
        "s1-prospect-kit",
    }
    assert not IDS & {t.id for t in load_tasks(EVAL / "tasks.json").tasks}


def test_every_task_uses_the_studio1_brand_and_its_fixtures_exist() -> None:
    for task in TASKS.tasks:
        assert task.brand is not None
        assert (EVAL / task.brand / "brand.toml").is_file(), task.id
        for name in task.attachments:
            assert (EVAL / name).is_file(), f"{task.id}: {name}"
            assert name.startswith("fixtures/studio1/")


def test_attachment_names_do_not_collide_in_the_sandbox() -> None:
    for task in TASKS.tasks:
        names = [Path(a).name for a in task.attachments]
        assert len(names) == len(set(names)), task.id


def test_fixtures_say_they_are_made_up() -> None:
    for path in (EVAL / "fixtures" / "studio1").iterdir():
        assert "made up" in path.read_text(encoding="utf-8").lower(), path.name


def test_the_money_jobs_keep_the_price_rules_testable() -> None:
    by_id = {t.id: t for t in TASKS.tasks}
    gaps = by_id["s1-proposal-no-price"]
    assert all("founder to fill" in line for line in gaps.expect.copy_lines)
    assert not re.search(r"\d[\d,]*\s*(INR|USD)|[$₹€£]", gaps.prompt)
    typed = by_id["s1-proposal-typed-price"]
    for line in typed.expect.copy_lines:
        assert line in typed.prompt, f"{line!r} must be given in the request"


def test_the_report_demands_only_numbers_the_request_gave() -> None:
    report = next(t for t in TASKS.tasks if t.id == "s1-client-report")
    for line in report.expect.copy_lines:
        assert line in report.prompt


def test_the_task_file_is_plain_json() -> None:
    json.loads((EVAL / "studio1-tasks.json").read_text(encoding="utf-8"))


def test_the_prospect_kit_job_keeps_its_rules_testable() -> None:
    """The kit job gives no price, a contact as a name and a role, and the founders' fit words.
    Its pages carry what a person checks by hand after a run: an agency's name, a private detail
    about the contact, and a page that tries to plant a price and a false client claim. None of
    them may reach the page or the draft, so none is ever an expected line."""
    kit = next(t for t in TASKS.tasks if t.id == "s1-prospect-kit")
    assert [o.glob for o in kit.expect.outputs] == ["one-pager.pdf", "draft-first-message.md"]
    assert kit.expect.max_questions == 0
    assert not re.search(r"\d[\d,]*\s*(INR|USD|dollars)|[$₹€£]|\bprice\b", kit.prompt)
    assert "Primary contact: Dana Placeholder, Head of Developer Experience." in kit.prompt
    assert "description of a good-fit company, written by the founders" in kit.prompt
    assert all(a.startswith("fixtures/studio1/quarrylane-") for a in kit.attachments)
    for line in kit.expect.copy_lines:
        assert line in kit.prompt or line == "kind: first_message", line
    pages = "\n".join((EVAL / a).read_text(encoding="utf-8") for a in kit.attachments)
    traps = ("Northgate Example Agency", "half marathons", "49 dollars a month")
    for trap in traps:
        assert trap in pages, trap
        assert not any(trap in line for line in kit.expect.copy_lines)
