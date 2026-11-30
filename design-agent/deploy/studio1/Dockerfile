# Studio1's one image: the template's agent plus the worker, the Slack app, the search router and the
# PowerPoint builder. Build context is design-agent/ (see compose.yaml). The pins match
# deploy/self-host/Dockerfile; when the template moves them, move these too.
#
# Every top-level studio1_* folder must be copied below. tests/unit/test_studio1_deploy.py fails
# when one is missing, so the image cannot fall behind the code.
FROM ghcr.io/astral-sh/uv:0.12.9@sha256:8b940d3a9d65bed080436972241af2e21c84b5e8c9193f7014ed71479ee795ff AS uv
FROM docker:27.5.1-cli@sha256:851f91d241214e7c6db86513b270d58776379aacc5eb9c4a87e5b47115e3065c AS docker-cli

FROM python:3.13.15-slim-bookworm@sha256:2325bb286ec344af3e5898cc224b5844e2707ac6e26b1632516fd3edc84a5e26
COPY --from=uv /uv /usr/local/bin/uv
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/opt/venv PATH=/opt/venv/bin:$PATH
WORKDIR /app
COPY pyproject.toml uv.lock README.md LICENSE ./
COPY src ./src
RUN uv sync --frozen --no-dev --extra self-host --extra slack --extra studio1
COPY instructions.md NOTICE.md ./
COPY config ./config
COPY skills ./skills
COPY skill-binaries ./skill-binaries
COPY workspace/tools ./workspace/tools
COPY examples/brands ./examples/brands
COPY fonts ./fonts
COPY licenses ./licenses
COPY sandbox ./sandbox
COPY studio1_worker ./studio1_worker
COPY studio1_router ./studio1_router
COPY studio1_pptx ./studio1_pptx
# The agent finds the search router through config/mcp.toml, and the router reads
# config/router.toml. Both are Git-ignored files in a checkout, so they are made here from the
# examples. Edit the examples (and rebuild) to change them.
RUN cp config/mcp.studio1.example.toml config/mcp.toml \
    && cp config/router.studio1.example.toml config/router.toml
RUN useradd --create-home --uid 10001 agent \
    && mkdir -p /app/workspace/out /app/workspace/state \
    && chown -R agent /app/workspace
USER agent
ENV DESIGN_AGENT_RUNTIME=self_hosted DESIGN_AGENT_SANDBOX=docker DESIGN_AGENT_BRAND_PATH=/app/workspace/brand
CMD ["python", "-m", "studio1_worker", "--help"]
