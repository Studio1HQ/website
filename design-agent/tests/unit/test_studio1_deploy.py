"""The one-server packaging stays in step with the code: the image copies every Studio1 package,
the env example lists every setting by name and holds no value, and nothing opens a port."""

from __future__ import annotations

import re
import tomllib
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
DEPLOY = ROOT / "deploy" / "studio1"
DOCKERFILE = (DEPLOY / "Dockerfile").read_text(encoding="utf-8")
COMPOSE = yaml.safe_load((DEPLOY / "compose.yaml").read_text(encoding="utf-8"))
ENV_EXAMPLE = (DEPLOY / ".env.example").read_text(encoding="utf-8")
_NAME = re.compile(r"^#?\s*([A-Z][A-Z0-9_]{2,})=(.*)$")


def _env_lines(text: str) -> dict[str, str]:
    found: dict[str, str] = {}
    for line in text.splitlines():
        match = _NAME.match(line.strip())
        if match:
            found[match.group(1)] = match.group(2)
    return found


def test_the_image_copies_every_top_level_studio1_package() -> None:
    packages = sorted(
        p.name for p in ROOT.glob("studio1_*") if p.is_dir() and (p / "__init__.py").exists()
    )
    assert packages, "no studio1_* package found; the test is looking in the wrong place"
    copied = set(re.findall(r"^COPY\s+(studio1_\w+)\s+\./\1\s*$", DOCKERFILE, re.MULTILINE))
    assert set(packages) <= copied, (
        f"deploy/studio1/Dockerfile does not copy: {set(packages) - copied}"
    )


def test_the_image_installs_the_powerpoint_extra_and_runs_unprivileged() -> None:
    assert "--extra studio1" in DOCKERFILE
    assert re.search(r"^USER agent$", DOCKERFILE, re.MULTILINE)


def test_the_compose_file_runs_the_four_programs_and_opens_no_port() -> None:
    services = COMPOSE["services"]
    commands = {name: " ".join(svc.get("command", [])) for name, svc in services.items()}
    assert "studio1_worker serve" in commands["worker"]
    assert commands["slack"].endswith("studio1_worker slack")
    assert "studio1_router" in commands["router"] and "127.0.0.1" in commands["router"]
    assert all("ports" not in svc for svc in services.values())
    for name in ("router", "worker", "slack"):
        assert services[name]["restart"] == "unless-stopped"
        assert services[name]["network_mode"] == "service:net"
    # The template's own Slack service must never be started here.
    assert "design-agent slack" not in " ".join(commands.values())
    assert {"state", "out", "postgres"} <= set(COMPOSE["volumes"])


def test_the_drive_sign_in_lives_on_the_state_volume() -> None:
    mounts = COMPOSE["services"]["worker"]["volumes"]
    assert "state:/app/workspace/state" in mounts


def test_the_router_and_the_worker_share_the_state_folder() -> None:
    """The worker copies the dashboard's search settings to `<state_dir>/overrides.json` and the
    router reads them, so both mount the same volume at the same path, read the same router file
    and start in the same folder. The router still gets only the state volume."""
    services = COMPOSE["services"]
    for name in ("router", "worker"):
        assert "state:/app/workspace/state" in services[name]["volumes"], name
        assert services[name]["environment"]["STUDIO1_ROUTER_CONFIG"] == "/app/config/router.toml"
        assert "working_dir" not in services[name], name
    assert services["router"]["volumes"] == ["state:/app/workspace/state"]
    assert re.search(r"^WORKDIR /app$", DOCKERFILE, re.MULTILINE)
    assert "cp config/router.studio1.example.toml config/router.toml" in DOCKERFILE
    example = tomllib.loads((ROOT / "config" / "router.studio1.example.toml").read_text())
    # Relative to /app, the image's working folder, so inside the shared volume.
    assert example["state_dir"] == "workspace/state/router"


def test_the_env_example_has_no_values_and_covers_the_documented_settings() -> None:
    values = _env_lines(ENV_EXAMPLE)
    assert not {name: v for name, v in values.items() if v.strip()}, "no value may be written"
    wanted = set(_env_lines((ROOT / "config" / "studio1.env.example").read_text(encoding="utf-8")))
    wanted |= {
        "POSTGRES_PASSWORD",
        "DOCKER_GID",
        "SLACK_BOT_TOKEN",
        "SLACK_APP_TOKEN",
        "STUDIO1_ROUTER_AUTHORIZATION",
        "OLOSTEP_API_KEY",
        "BRIGHTDATA_API_TOKEN",
        "SGAI_API_KEY",
        "STUDIO1_SUPABASE_URL",
        "STUDIO1_SUPABASE_APIKEY",
        "STUDIO1_SUPABASE_WORKER_JWT",
        "STUDIO1_DRIVE_CLIENT_ID",
        "STUDIO1_DRIVE_CLIENT_SECRET",
    }
    assert wanted <= set(values), f"missing from .env.example: {sorted(wanted - set(values))}"


def test_every_setting_the_compose_file_reads_is_in_the_env_example() -> None:
    text = (DEPLOY / "compose.yaml").read_text(encoding="utf-8")
    used = set(re.findall(r"\$\{([A-Z][A-Z0-9_]+)", text))
    assert used <= set(_env_lines(ENV_EXAMPLE))
