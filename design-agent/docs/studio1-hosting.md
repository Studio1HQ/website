# Studio1 Design: running it on a server

This page is for a founder and a technical helper. It puts the design agent on one Linux machine
so it keeps working when your laptop is shut. Nothing here is tied to one hosting company. Any
server that fits the list below will do.

Run every command from the `design-agent` folder. The files live in `deploy/studio1/`.

## What the server needs

- A Linux machine you can log in to over SSH, with Docker and Docker Compose version 2.24 or newer.
- At least 4 CPU cores and 8 GB of memory. Renders run in separate containers and need room, so
  8 cores and 16 GB is more comfortable.
- At least 60 GB of disk. The images take about 6 GB. Everything the agent makes is kept, and it
  grows with use.
- A normal internet connection. It makes outgoing calls only. You open no port and need no domain.
- Nothing else on the machine that you would mind sharing with the agent (see "The Docker
  socket" below).

## What runs

| Service | What it is |
| --- | --- |
| `postgres` | The database the agent keeps its conversations in. |
| `sandbox` | Builds the render image once, then stops. It is meant to stop. |
| `net` | An empty container that holds the shared network. It runs no code. |
| `router` | The search router. The agent asks it for web search and page reading. |
| `worker` | Reads the dashboard's queue and runs the agent for each lead event. |
| `slack` | The Studio1 Slack app. It listens for founders in the leads channel. |

The agent is not its own service. The worker and the Slack app each start it when they have work.
The three that share the network (`router`, `worker`, `slack`) reach the router on `127.0.0.1`
inside that network, so no port is opened on the server. The worker and the Slack app are separate
so you can stop one and keep the other.

Never start the template's own `slack` service next to this one. Slack gives each event to one
connection only, so the two would take turns and drop messages.

## Search settings: what the dashboard changes and what stays on the server

The founders can change three things about web search from the dashboard's agent settings, with no
change on the server and no restart:

- The order in which the search providers are tried for web search, page reading and picking
  fields out of a page. Only among the providers the server's file already lists for that job.
- A monthly limit of calls for each provider, from 0 to 100,000. 0 stops that provider.
- Switching a provider off.

The router cannot read the dashboard, so the worker copies these settings into a small file,
`router/overrides.json`, in the state volume, shortly after a change (it looks at most once a
minute). The router and the
worker both mount that volume at the same place, which is how the file gets from one to the other.
The router notices the new file by itself.

Everything else stays in the router's own file, `config/router.studio1.example.toml`, which is
built into the image as `config/router.toml`. To change it, edit that file, then rebuild as in step
7. That covers which providers each job may use at all, a provider or a job shipped switched off,
the Bright Data zone names, time limits, how much of a page is kept, and the price per call. The
provider keys stay in the env file. The dashboard can never add a provider to a job, switch on
something the file ships off, or change an address, a key, a zone or a time limit.

If the settings file is missing, broken or larger than 16 KB, the router uses its own file alone
and writes one line about it to its log.

## Steps, in order

1. **Copy the folder.** Put the whole `design-agent` folder on the server (for example with
   `git clone` of the website repo on the `design-agent` branch, then `cd design-agent`). Make sure
   `workspace/brand/` is there (it holds the Studio1 brand) and create an empty `private-fonts/`
   folder if you have no licensed fonts: `mkdir -p private-fonts`.
2. **Fill in the env file.** `cp deploy/studio1/.env.example deploy/studio1/.env`, then open the
   copy and fill in every line that does not start with `#`. Each line has a note above it. Copy
   the model lines from `config/studio1.env.example` too. Then `chmod 600 deploy/studio1/.env`.
   This file holds your keys. It stays on the server, is never in git and never in the image.
   Make the router secret and the database password as the notes say.
3. **Sign in to Google once.** The agent puts finished decks in a Google Drive folder, which needs
   a one time sign-in as the shared Google account. A server has no browser, so do this on your
   laptop with a copy of the folder and the same `STUDIO1_DRIVE_*` values in its `.env`:
   `uv run --env-file .env python -m studio1_worker.drive login`. It saves
   `workspace/state/drive/token.json`. Send that one file to the server (for example with `scp`),
   then put it in the state volume. This is the only step that needs a screen, and
   `docs/studio1-drive.md` has the Google Cloud setup behind it.

   After the first `up` in step 4 has created the volumes, run this on the server, in the folder
   that holds `token.json` (the volume name starts with `studio1-design_`):

   ```bash
   docker run --rm -u 10001 --entrypoint sh \
     -v studio1-design_state:/app/workspace/state \
     -v "$PWD/token.json:/in/token.json:ro" studio1-design:local \
     -c 'mkdir -p /app/workspace/state/drive && cp /in/token.json /app/workspace/state/drive/token.json && chmod 600 /app/workspace/state/drive/token.json'
   ```

   Then delete the copy of `token.json` from the server's home folder. Until this is done the worker
   still works, and stores decks as files only.
4. **Start.** `docker compose -f deploy/studio1/compose.yaml up -d --build`. The first build takes
   several minutes. If you were waiting for the volume, do step 3's copy now, then run
   `docker compose -f deploy/studio1/compose.yaml restart worker slack`: the two programs look
   for the Google sign-in only when they start.
5. **Check the first lines.** `docker compose -f deploy/studio1/compose.yaml ps` should show
   `router` as healthy and `worker`, `slack`, `net` and `postgres` as running. Then read each log:
   - `docker compose -f deploy/studio1/compose.yaml logs worker`: a line `editable decks: sent to
     Google Drive` means the Drive sign-in was found. `editable decks: Drive is not set up` means it
     was not (step 3). A message that starts with `Set STUDIO1_SUPABASE` means a dashboard
     setting is missing from the env file.
   - `... logs slack`: a line `slack: lead threads in channel C... , 2 founders, database set` means
     Slack and the dashboard are both wired. `lead threads are off` names the missing setting.
   - `... logs router`: it prints nothing when healthy. A message about `STUDIO1_ROUTER_AUTHORIZATION`
     means the secret is missing or too short.
6. **Stop.** `docker compose -f deploy/studio1/compose.yaml stop worker` stops only the worker (it
   waits up to two minutes for the event in hand, so stop it between events when you can). Use `stop slack` for the Slack app, or `stop` for everything. Your
   data stays. `up -d` starts them again.
7. **Update to a new version.** Get the new files (`git pull`), then run the `up -d --build` command
   again. It rebuilds the image and swaps the containers. The state, the outputs, the database and
   the Drive sign-in sit on named volumes, so they stay. Read the new log lines as in step 5.
   If `net` was rebuilt, run `... up -d --force-recreate` so the router, worker and Slack app
   rejoin its network.
8. **Back up.** Two things hold data. Back up both, and keep a copy off the server.
   - The state volume (leads, sorter log, router usage, Drive sign-in):
     `docker run --rm -u root --entrypoint tar -v studio1-design_state:/data:ro -v "$PWD":/backup studio1-design:local czf /backup/state-$(date +%F).tgz -C /data .`
   - The database: `docker compose -f deploy/studio1/compose.yaml exec -T postgres pg_dump -U design_agent design_agent > db-$(date +%F).sql`
   - The outputs volume (`studio1-design_out`) holds every finished file. It matters less, since
     decks also go to Drive, but back it up the same way as the state volume if you want it.

   To restore, put the files back into a fresh volume the same way, and load the database with
   `psql`. The backup holds the Drive sign-in, so treat it like a password.

## The Docker socket

The worker and the Slack app start the render containers by talking to the server's Docker
through its socket file (`/var/run/docker.sock`). Whoever controls that socket controls the whole
machine, because Docker runs as the machine's administrator. In plain words: if someone broke
into the worker or the Slack app, they could take over the server. The template does the same for
its own sandbox.

What keeps this reasonable here: the containers run as an ordinary user, the render containers
have no network and almost no powers, no port is open to the internet, and the only text the agent
reads from outside (mail, web pages) is treated as data. The risk is still real, so:

- Use a machine that does only this job, with nothing else of value on it. This is the plan.
- Keep keys narrow: the dashboard role is limited to the queue, the Drive scope sees only the
  folder it made, and the Slack tokens only reach the leads app.
- A safer choice that needs a small code change: run renders somewhere else. The template can send
  them to LangSmith sandboxes (`DESIGN_AGENT_SANDBOX=langsmith`), which lets you remove the socket
  lines from `compose.yaml`. That moves cost and trust to LangSmith, so decide it on purpose.
- Another safer choice is a second Docker daemon that runs without administrator rights
  (rootless Docker) used only for this stack, so a break-in reaches one ordinary user. Point
  `DOCKER_HOST` at it and mount its socket instead. It is more setup, so ask your helper.

## If it breaks

- **`docker compose` says the env file is missing or `POSTGRES_PASSWORD` is not set.** You skipped
  step 2, or the file is not at `deploy/studio1/.env`.
- **The router is `unhealthy`, or the worker will not start.** Read `logs router`. Usually the
  secret is missing, or shorter than 32 characters after `Bearer `.
- **The worker starts and keeps stopping.** Read the last lines of `logs worker`. A message about
  the dashboard means a `STUDIO1_SUPABASE_*` value is wrong or the worker token expired.
- **Research says no web search is connected.** The router is down or the secret in the env file
  was changed after the containers started. Run `up -d --force-recreate`. It also happens when
  every search provider is switched off or set to 0 calls on the dashboard.
- **A search setting changed on the dashboard does nothing.** The worker copies it, so check that
  `worker` is running, then wait a minute, or until the event in hand is done. `... logs router` shows a line that starts with
  `search settings from the dashboard` when the copied file could not be used. To see the limits
  in force this month, run
  `docker compose -f deploy/studio1/compose.yaml exec router python -m studio1_router usage`.
- **Renders fail with a permission error on the Docker socket.** `DOCKER_GID` is wrong. Set it to
  the number `stat -c %g /var/run/docker.sock` prints, then recreate the containers.
- **Slack messages are missed or answered twice.** Something else is using the same Slack app
  tokens (for example a laptop running `python -m studio1_worker slack`). Stop the other one.
- **No editable deck link.** The Drive sign-in file is missing, or Google ended it (an app left in
  testing status loses its sign-in after 7 days; see `docs/studio1-drive.md`). Sign in again and
  repeat step 3.
- **The disk is full.** `docker system df` shows what Docker uses. Old render containers and images
  can be removed with `docker system prune` (it never removes named volumes unless you add
  `--volumes`, so do not add it).

When you ask for help, send the last 50 lines of the failing service's log and nothing else. Do
not send the env file.
