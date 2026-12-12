"""Which model each declared helper runs on (`subagents.py`)."""

from __future__ import annotations

from typing import Any

from design_agent.config import Settings
from design_agent.subagents import build_subagents


def settings(**values: object) -> Settings:
    return Settings(_env_file=None, **{"anthropic_api_key": "sk-ant", **values})  # type: ignore[arg-type]


def roster(s: Settings) -> dict[str, Any]:
    def build(settings_: Settings, role: str, *, effort: str | None = None, **_: Any) -> str:
        return f"{role}@{effort}"

    return {
        helper["name"]: helper.get("model")
        for helper in build_subagents(s, middleware=lambda _role: [], build_model=build)
    }


def test_general_purpose_runs_on_the_leads_model_when_no_helper_model_is_set() -> None:
    models = roster(settings())
    assert models["general-purpose"] is None, "no model: Deep Agents gives it the lead's"
    assert models["xhigh"] == "helper@xhigh"


def test_a_helper_model_takes_general_purpose_off_the_leads_model() -> None:
    models = roster(settings(helper_model="openai:deepseek-ai/DeepSeek-V4.1-Flash-1017"))
    assert models["general-purpose"] == "helper@high"
    capped = roster(settings(helper_model="openai:x/y", helper_effort_cap="low"))
    assert capped["general-purpose"] == "helper@low"
