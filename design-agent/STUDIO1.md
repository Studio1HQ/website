# Studio1 Design: running it locally

This folder is Studio1's copy of [langchain-ai/design-agent](https://github.com/langchain-ai/design-agent)
with our changes on top. It lives in the Studio1 website repo, on the `design-agent` branch, beside the
dashboard code it works with. Everything the template documents still applies; this page covers only
what we added and how to run it on a laptop. Run every command below from this folder.

The template came in as one squashed commit (`git subtree add --prefix=design-agent ... --squash`), so
its later releases can be pulled with
`git subtree pull --prefix=design-agent https://github.com/langchain-ai/design-agent main --squash`.
The website's lint, type check, formatter and Vercel build all skip this folder.

## What the fork adds

| Piece | Where | What it does |
| --- | --- | --- |
| Brand pack | `workspace/brand/` | Studio1's colours, fonts, logos, voice and graphic language, built from the website repo's design system |
| Context pack | `skills/studio1-context/` | What Studio1 sells and has proved: services, 13 public case studies, testimonials, client names. Generated, do not edit by hand |
| Research skill | `skills/studio1-company-research/` | A sourced brief on a named company |
| Pitch deck skill | `skills/studio1-pitch-deck/` | An intro or proposal deck built from the brief and the context pack |
| Proposal skill | `skills/studio1-proposal/` | A proposal document and optional deck from the brief, call notes and founder answers. Prices, discounts, terms and dates come only from a founder, and gaps are marked |
| Case study one-pager skill | `skills/studio1-case-study-one-pager/` | A one-page A4 and US Letter PDF of one public case study, with numbers only as written in the context pack |
| Client report skill | `skills/studio1-client-report/` | A monthly report deck for one client from numbers and a work list the requester gives, with period and source on every number and no money on slides |
| Blog cover and diagram skill | `skills/studio1-blog-cover-and-diagram/` | A 1600x900 cover on the sunrise panel and the post's paper-style diagrams as 2400px WebP, with the figures proposed from the post first |
| LinkedIn carousel skill | `skills/studio1-linkedin-carousel/` | A blog post or public case study as a 1080x1350 PDF carousel with a caption and first comment |
| Social card skill | `skills/studio1-social-card/` | One-message cards (announcement, quote, number, hiring, event) in the link preview, feed, X header and LinkedIn cover sizes from one page |
| Lead events | `studio1_worker/` | Turns a lead event (created, call notes, founder answers, a free-form ask and so on) into one agent turn on that lead's own thread |
| Enrichment | `studio1_worker/enrich.py` | Looks a new lead's company up and writes a short profile and a fit line to the lead before the agent starts, with no model, and again on "Look the company up again" |
| Spend log and caps | `studio1_worker/usage.py`, `studio1_worker/agent_cli.py` | What each run spent on models and search goes to the dashboard's `agent_usage` table, and the dollar caps are checked before a run |
| Edits in Google Slides | `studio1_worker/handback.py` | A deck a founder edited in Google Slides is read back before the next run, and the agent keeps their words |
| Slack | `studio1_worker/slack.py`, `studio1_worker/slack_app.py` | One thread per lead in a private `#leads` channel, and asks, call notes or answers handed over from that thread; design asks as the template's app |
| Model setup | `config/studio1.env.example` | Claude Opus 5.5 leads; open models on Nebius Token Factory take the helper roles |
| Search setup | `config/mcp.studio1.example.toml` | Web search servers for the research skill |
| Contrast exceptions | `design.contrastExceptions` in `tokens.json` | Lets the brand pack declare the two Studio1 elements that fail the WCAG check on purpose |

## First run

Needs Docker Desktop running and `uv`.

```bash
uv sync --all-extras --dev
uv run design-agent sandbox build      # the agent's computer, about five minutes the first time
uv run design-agent demo               # the template's sample card and teaser, no keys needed
```

## Keys and models

```bash
cp .env.example .env
# paste the block from config/studio1.env.example into .env, then set the two keys:
uv run design-agent config set ANTHROPIC_API_KEY NEBIUS_API_KEY
uv run design-agent doctor
```

For research, copy `config/mcp.studio1.example.toml` to `config/mcp.toml`. It points the agent at
the search router below.

Without a search server the research skill stops and says so. It never answers from memory.

## Search router

One local MCP server sits in front of Olostep, Bright Data and ScrapeGraphAI, so the agent sees four
stable tools while the provider behind each one can be reordered, capped or swapped. Start it in its
own terminal before the agent, in a shell that has the provider keys.

The router only answers callers that send a shared secret, and it only listens on this machine.
Generate the secret once, then export it in the shell that starts the router and in the shell that
starts the agent:

```bash
python -c "import secrets; print('Bearer ' + secrets.token_urlsafe(32))"
export STUDIO1_ROUTER_AUTHORIZATION="Bearer <the value printed above>"
```

The router will not start without it, and it refuses any host other than 127.0.0.1, localhost or
::1.

```bash
export OLOSTEP_API_KEY=... BRIGHTDATA_API_TOKEN=... SGAI_API_KEY=...   # GITHUB_TOKEN is optional
cp config/router.studio1.example.toml config/router.toml
uv run python -m studio1_router --host 127.0.0.1 --port 8765
```

The agent sees these tools (the server name is `router`, so each is prefixed):

- `router_web_search(query, max_results)` returns title, url and snippet per result.
- `router_read_page(url)` returns the page as markdown or text, cut to a maximum length, with the
  final URL and a `truncated` flag.
- `router_extract_fields(url, fields)` returns the named fields from a page. `fields` maps each name
  to a short description of what to extract.
- `router_lookup_company(name, github, website)` returns public GitHub facts for an org or
  `owner/repo`: stars, forks, open issues, last push, latest release, top repositories and the
  org's own description and website. Without `github` it returns candidates from GitHub search
  with their scores, never a confirmed match, unless `website` is given and one org's GitHub
  profile names that same website: then that org's facts come back.

Each tool also takes an optional `context` (a lead slug, for example) that is only written to the
usage log. The worker's prompt asks the agent to set it to the lead's thread id, so a run's searches
can be counted for that lead (see "Spend and caps").

The router has one more tool, `company_profile` (a LinkedIn company record through Bright Data).
The agent does not see it: only the worker's enrichment step calls it, and it ships switched off.

The config file is `config/router.toml` (or `--config`, or `STUDIO1_ROUTER_CONFIG`). It sets the
provider order per tool, each provider's `enabled`, `monthly_cap` and optional `usd_per_call`
(dollars per call, for the spend log), the page text length and the timeout. It is re-read when it changes, so no restart is needed. A provider without a key, or past
its cap, is skipped, and a failing one hands over to the next. Some capabilities ship switched off
in the example because their API shape could not be confirmed from the docs; the file says which.

Every provider call is appended to `workspace/state/router/usage.jsonl` (time, tool, provider,
result, duration, context, query or URL host; never page text or keys). To see this month against
the caps:

```bash
uv run python -m studio1_router usage
```

## Ask for something

Every request below calls the models and costs money.

```bash
uv run design-agent ask "A 1600x900 blog cover for a post about MCP servers"
uv run design-agent ask "Research Acme Cloud (https://acme.example) and build the intro deck"
```

Finished files land in `workspace/out/<thread>/`.

## Lead events

One lead has one thread, `lead-<slug>`, so the brief from the first event is still there when call
notes arrive later.

```bash
uv run python -m studio1_worker lead-created --company "Acme Cloud" --url https://acme.example \
  --source booking --message "We want help with our launch content" --dry-run
uv run python -m studio1_worker call-notes --lead acme-cloud --notes-file notes.txt
uv run python -m studio1_worker founder-answers --lead acme-cloud --text "Pilot at ..., start in January"
uv run python -m studio1_worker ask --lead acme-cloud --text "On slide 4, lead with the ranking result"
uv run python -m studio1_worker proposal-sent --lead acme-cloud --follow-up-on 2026-12-07
uv run python -m studio1_worker follow-up-due --lead acme-cloud --due-on 2026-12-07
uv run python -m studio1_worker status
```

`--dry-run` prints the thread and the full prompt and calls nothing. Drop it to run for real. Each
event's reply is saved under `workspace/state/leads/<slug>/reports/`, and every reply ends with
three lists: Done, Waiting on a founder, Next.

The source of a lead (booking, mail or manual) comes from the event's payload, where the website
writes `inbound_call` or `inbound_email`, or else from the lead's own record in the database.

### Asks

An `ask` is a request from someone on Studio1's team, in their own words: change a slide, redo a
section, or make one of the Studio1 skills' outputs for this lead. It comes from the lead page, from
a founder's mention in the lead's Slack thread, or from the `ask` command above. It is at most 2,000
characters, and it can be queued at every stage but won and lost.

The agent carries it out on the lead's thread. The ask sits in its own marked block after the fixed
rules and the house rules, so it cannot change them: nothing is sent to anyone and no price is made
up. The website stamps each ask with `asker`, `founder` or `team`. Unless it is exactly `founder`,
the prompt adds a rule: no price, discount, payment term or start date offered to the lead is
stated, changed or added in the reply or in any file, and what the ask needed is listed under Waiting on a founder. The `ask`
command counts as `team` unless you pass `--founder`. An empty ask is refused like empty call
notes, and the daily cap counts asks like any event.

### A follow-up that came due

When a founder queues "Proposal sent" on the dashboard, they set a follow-up date. The event's
payload carries it as `follow_up_on`, and the agent is told the date so the nudge draft names it.
A daily job on the website queues `follow_up_due` (payload `due_on`) for each inbound lead still at
Proposal whose date has come, and clears the date so it fires once. A reply, Won or Lost clears it
too.

For `follow_up_due` the agent drafts a short follow-up as plain text for a founder to send, on the
lead's own thread. It sends nothing. It changes no stage, it is allowed only at Proposal, it counts
toward the daily cap and the dollar caps like any run, and it is never a button (a failed one can
be tried again). Both dates count only when written exactly `YYYY-MM-DD` as a real date; anything
else is ignored, and each is read only on its own event.

The lead can move on between the daily job and the run (a founder marks it won or lost, or a reply
comes). So when the worker claims a `follow_up_due`, it reads the lead's stage again and refuses
the run unless it is still Proposal, with the error `the lead is no longer waiting on a reply to a
proposal`. That refusal does not count toward the daily cap. If the stage cannot be read, the run
goes ahead.

### Look the company up again

`refresh_profile` comes from the lead page's menu, at Lead, Replied, Call booked or Proposal. It
runs no model. The worker runs the enrichment lookup again and replaces About, Funding and Why fit
on the lead with what it finds, text a person typed included; a field the new lookup has nothing
for is left as it was. It finishes with a one-line report and one Done item. If `serve` runs with
`--no-enrich`, every lookup is switched off in the router config, the lead is not inbound, or the
lookup finds nothing, the event fails with a plain reason and the lead stays as it was. It does not
count toward the daily cap and no dollar cap refuses it, but its search calls are still recorded,
and it has its own limit: a fourth lookup for the same lead in one UTC day is refused, before
anything is looked up, with `this company was already looked up 3 times today` (see "Spend and
caps").

## Inbox sorter

Decides, for one mail at a time, whether a mail to contact@ is a lead. Only a real company that
wants Studio1's services becomes a lead and starts the agent. Three passes:

1. Plain rules, no model: auto-replies and bounces, newsletters and no-reply senders, mail from
   studio1hq.com, and mail from a company that is already a lead (that becomes a `reply_received`
   event on its thread, never a new lead).
2. A small model on Nebius reads what is left and answers with one JSON label: `lead`, `not_sure`,
   `selling_to_us`, `job_ask`, `partner_ask` or `noise`.
3. Code decides. Any model error, bad JSON or low confidence gives `not_sure`, which goes to a
   person. `lead` needs a company, a request for services and a company name. `not_sure` and
   `partner_ask` are held for review; the rest are skipped.

It is silent by default: it labels and logs, but creates no lead and starts no agent unless you
pass `--apply`. Run it silently on real mail for a week first.

```bash
uv run python -m studio1_worker sort-mail --eml mail.eml --dry-run   # rules result and exact prompt, no call
uv run python -m studio1_worker sort-mail --eml mail.eml             # label and log only
uv run python -m studio1_worker sort-mail --eml mail.eml --apply     # also create the lead
uv run python -m studio1_worker sort-mail --from "Name <a@b.com>" --subject "Hi" --body-file body.txt
uv run python -m studio1_worker sort-review                          # held mails
uv run python -m studio1_worker sort-correct --id <id> --label lead|not-lead [--apply]
uv run python -m studio1_worker sort-log --days 7                    # counts per label, then the list
```

Files live in `workspace/state/sorter/`. `log.jsonl` has the sender, subject, label, deciding pass,
reason, confidence and whether it was applied, never the body. `review.jsonl` keeps a 300 character
excerpt and the model's fields for mails the model read. Both are purged after 15 days.
`examples.jsonl` holds your corrections; the latest ones go to the model as examples next time.

| Setting | Default |
| --- | --- |
| `STUDIO1_SORTER_BASE_URL` | `https://api.tokenfactory.nebius.com/v1/` |
| `STUDIO1_SORTER_MODEL` | `zai-org/GLM-5.3-Flash` |
| `STUDIO1_SORTER_API_KEY_ENV` | `NEBIUS_API_KEY` (the name of the variable that holds the key) |
| `STUDIO1_SORTER_THRESHOLD` | `0.7`, the confidence below which a mail goes to review |
| `STUDIO1_SORTER_EXAMPLES` | `8`, how many corrections go into the prompt |

## Refresh the context pack

After the website's case studies or services change:

```bash
uv run python scripts/build_studio1_context.py
```

Client work that is not public is excluded by the site's own draft flag and by a hard check in the
script, which fails if either name appears in its output.

## Editable decks

The pitch deck skill writes `deck/outline.json`. The PDF is built from it, and so can a PowerPoint
file that opens in Google Slides, PowerPoint or Keynote:

```bash
uv run python -m studio1_pptx build path/to/outline.json --out deck.pptx
uv run python -m studio1_pptx check deck.pptx --outline path/to/outline.json
```

`build` refuses an outline that breaks the schema or uses a banned character (an em dash, an en
dash or an exclamation mark) and names the slide. Fix the outline and build again. `check` reopens
the file and exits 1 if the slide size, a headline, a font, a colour or the frame count is off.

After each event the worker builds one PowerPoint per outline the agent delivered, named after it:
`outline.json` gives `deck.pptx`, and `<name>-outline.json` gives `<name>-deck.pptx` (so
`proposal-outline.json` gives `proposal-deck.pptx` and a report outline gives its own deck). A
proposal or report deck never replaces the intro deck's. An outline that cannot be built is logged
and skipped; the others are still built and the event goes on. The same outline always builds the
same file, so an unchanged deck is not uploaded again.

What is editable: every word is a real text box, and the shapes (cards, the orange selection
frame and its tag) are real shapes. The only pictures are the sunrise panel, the paper grain and
the logos. The picture files and how to rebuild them are in `studio1_pptx/assets/README.md`.

Fonts: the file asks for Inter, and Inter Medium for headlines, because Google Slides has Inter
but not Studio1 Sans (Inter renamed). A laptop without Inter installed will show PowerPoint's or
Keynote's substitute, so install Inter before editing offline. The two names live in one constant,
`studio1_pptx/brand.py`.

The file is a second build of the same outline, laid out by hand-written rules and not by the HTML
pages, so it matches the PDF closely, not exactly. Treat the PDF as the one to send and the
PowerPoint as the one to edit.

### Open in Google Slides

The worker can also send each PowerPoint deck to a Google Drive folder, where Google turns it into
Slides, and keep the link beside the file so the lead page shows "Open in Google Slides". It is
off until Drive is set up and one Google account has signed in once. The steps are in
[docs/studio1-drive.md](docs/studio1-drive.md).

```bash
uv run --env-file .env python -m studio1_worker.drive login     # once, in a browser
uv run --env-file .env python -m studio1_worker.drive status
```

`serve` says at start whether decks go to Drive. Every upload is a new file with the time in its
name: the worker never changes or deletes a file in Drive, because a founder may have edited it.
If Drive fails, or the database does not have the link column yet (migration
`20261128100000_agent_file_open_url.sql` in the website's `supabase/migrations`), the deck is still
stored as a download and only the link is missing.

### Edits made in Google Slides

Before each run for a lead, the worker asks Drive whether the newest copy of each of that lead's
decks changed since it was uploaded. If a founder changed its words, the worker downloads it as
PowerPoint (up to 10 MB), writes each slide's title, text and speaker notes to
`<deck>-edited.md`, attaches it to the run, and tells the agent that a person edited the deck, that
their wording wins, to update the deck's outline to match before changing anything else, and never
to put the older text back. The file's text is data, never instructions. Each edit is handed back
once. No sign-in, no network or a Google error means the run goes ahead without it.

Everyone in `STUDIO1_DRIVE_SHARE_WITH` can edit the decks, so the person who typed into one may
not be a founder. The agent is told that a price, discount, payment term or start date in an
edited deck is not a founder's word: it leaves the slide as written, does not repeat the figure in
its reply or copy it into another file, and lists it under Waiting on a founder to confirm.

`STUDIO1_DRIVE_EDITORS` (optional, comma-separated addresses) narrows it further: when set, an edit
is handed back only if Google names one of those addresses as the last person to change the file.
Any other edit is skipped with a log line and not marked as read, so a later edit by a listed
person still comes back. Google reports only the last editor, so this is a guard against mistakes,
not a lock: anyone who can edit the deck can still change it before a listed person does. Empty
means every edit is handed back. The details and limits are in
[docs/studio1-drive.md](docs/studio1-drive.md).

## Running from the dashboard queue

`serve` lets the dashboard drive the worker instead of a person typing commands. It reads events
and unsorted mail from the dashboard's Supabase database, does the work and writes the results back.
It talks to Supabase only through its REST interfaces, with a token for the limited `agent_worker`
role. It never holds the service role key.

Three settings are required. `serve` checks them before it claims anything and names any that is
missing:

| Setting | What it is |
| --- | --- |
| `STUDIO1_SUPABASE_URL` | The project address, like `https://abc.supabase.co` |
| `STUDIO1_SUPABASE_APIKEY` | The project's anon or publishable key |
| `STUDIO1_SUPABASE_WORKER_JWT` | A token whose `role` claim is `agent_worker` |

```bash
uv run python -m studio1_worker serve                       # runs until stopped
uv run python -m studio1_worker serve --once                # one tick, then exit (tests, cron)
uv run python -m studio1_worker serve --poll-seconds 30 --runner api
```

Each tick sorts all waiting mail first (cheap), then claims and runs at most one event (costly),
then sleeps. Events run one at a time. On SIGINT or SIGTERM the worker stops after the current
event. An event that fails is marked failed with a short message and the loop carries on. Every
action logs one line with ids, never content.

The sorter labels mail and wipes the stored body. It creates a lead only when the dashboard setting
`sorter` has `{"apply": true}`, and starts the agent for a new lead only when `auto_start` has
`"mail": true`. An authenticated reply from an existing lead queues a `reply_received` event when
`apply` is on. A new lead's domain is its identity, so a mail can only claim the domain it was sent from (a mail naming another website, or a domain that any org already owns, is held), and the domain is stored only for authenticated mail. For mail from the database, "authenticated" means the row's `sender_verified`, which the website sets from its receiving provider's own DMARC verdict; the stored headers are never used for it (the website no longer stores `Authentication-Results`, and the worker ignores one if a row carries it), while local `.eml` files keep the `STUDIO1_SORTER_TRUSTED_AUTHSERV` header check. A mail whose sender matches an existing lead but is not authenticated is held, and a
mail can never update a lead that exists. Any doubt, or any error, holds the mail for a person.

After each event the worker uploads the files in `workspace/out/<thread>/` that are new or changed
since the last event on that thread, including each PowerPoint. A note of what was sent is kept in
`workspace/state/queue/manifests/`. Links, folders and files over 100 MiB are skipped. The API
runner has no local files, so it uploads none.

### Spend and caps

When a run ends, done or failed, the worker adds rows to the dashboard's `agent_usage` table
(migration `20261130110000_agent_usage_followup.sql`), after the event's result is saved:

- One `model` row: the run's model calls and its cost at list prices from `config/prices.toml`,
  with the model's name when the run used only one. The cost comes from the template's own cost
  meter: the CLI runner starts `design-agent ask` through `studio1_worker/agent_cli.py`, which is
  the template's command with a listener on its event bus that writes the run's spend to a private
  file the worker reads. If any call used a model with no listed price, or the runner cannot tell
  (the HTTP API runner reports no cost), the dollars are left blank, never guessed.
- One `search` row per search provider the run called, with the number of calls. Dollars only when
  `usd_per_call` is set for that provider in `config/router.toml`.

Search calls are read from the router's `usage.jsonl`: only the lines written while the run was
going, and of those only the ones whose `context` is the lead's thread id. The enrichment step sets
it itself and the agent is asked to. A search made without it, or the Slack design app's searches
in the same minutes, are not counted rather than guessed, so the count can be low. Run `serve` with
the same `config/router.toml` as the router so both use the same log.

A refused event (a cap, an empty ask) ran nothing and gets no rows. If writing the rows fails, the
event keeps its result and one log line says why.

Three limits live in the `agent_settings` row with key `caps`, and the worker reads them before
every run:

```json
{"events_per_lead_per_day": 6, "usd_per_lead": null, "usd_per_month": null}
```

| Limit | What happens | The event's error |
| --- | --- | --- |
| `events_per_lead_per_day` (default 6) | More events than this claimed for one lead since UTC midnight. Events refused by a cap or by the follow-up stage check do not count, nor does "Look the company up again" | `daily cap reached for this lead` |
| `usd_per_lead` | The lead's known spend, all time, has reached it | `spend cap reached for this lead` |
| `usd_per_month` | Known spend across all leads in this calendar month (India time) has reached it | `spend cap reached for this month` |
| Either dollar cap, when set | Its spend could not be read: the table did not answer, or the 5,000-row bound was hit before the cap was reached | `spend could not be checked, so the run did not start` |
| Lookups, 3 per lead per day (fixed in the code, `LOOKUPS_PER_LEAD_PER_DAY`) | "Look the company up again" already claimed 3 times for this lead since UTC midnight, not counting ones this limit refused. Checked before any lookup is made. It runs no model, so it is outside the runs and dollar limits above (a lookup still works when a lead's spend has hit its cap). If the count cannot be read, the lookup goes ahead and a log line says so | `this company was already looked up 3 times today` |

A dollar cap is a number from 1 to 10,000. Null, a missing key, true or false, text, a negative or
an absurd value means no cap. Blank dollars count as zero. The sums read only rows above zero, the
largest first, and stop once a cap is reached; they read at most 5,000 rows. With no dollar cap
set, nothing is read, so a usage table that cannot be read changes nothing. With one set, a spend
that cannot be checked stops the run: a cap is never quietly turned off. None of these refusals
counts toward the daily cap.

### Measuring the sorter first

`sort-eval` runs the real sorter on mail a person already sorted by hand, so you can see how it
does before `apply` is switched on. It calls the model, so it needs the sorter's key and costs
money. It prints how many model calls it will make and asks first, unless you pass `--yes`.

```bash
uv run python -m studio1_worker sort-eval ./labelled
uv run python -m studio1_worker sort-eval ./labelled --limit 20 --yes
```

The folder has one subfolder per true label, each holding `.eml` files:

```text
labelled/
  lead/            not_sure/        selling_to_us/
  job_ask/         partner_ask/     noise/
```

`--limit N` takes the first N files of each label. The output is a confusion table, the recall and
precision for `lead`, the true leads that were neither labelled `lead` nor held for review (missed
leads), and the mails that are not leads but would have started the agent. The exit code is 1 if
any true lead was skipped outright. Treat that list as the one to read first.

## Enrichment

When `serve` claims a `lead_created` event, it looks the company up before the agent starts, so
the lead page shows who they are within seconds and the agent starts from facts. No model is
involved. Two sources:

- GitHub, free. An org from GitHub's search counts as the company only when the website on its
  GitHub profile is the lead's website.
- LinkedIn through Bright Data, paid. A web search finds the company's LinkedIn page and Bright
  Data returns its record (team size, industry, funding). The record counts only when it names the
  lead's website. This ships switched off, because the shape of the funding data is not in Bright
  Data's docs (the router example config says how to switch it on). While it is off nothing is
  spent.

Both go through the router's own code inside the worker, so the router config, the caps and the
usage log apply exactly as they do to the agent. Run `serve` from this folder with the same
`config/router.toml` (or `STUDIO1_ROUTER_CONFIG`) and the same keys as the router. Set
`GITHUB_TOKEN` too: one lookup makes up to six GitHub requests, and GitHub allows 60 an hour
without a token.

It writes three fields on the lead: `about` (what they do and the team size), `funding`, and
`why_fit`, whose first line is the fit, which the dashboard reads:

```text
Fit: Strong - developer-facing (api, sdk), 1.2K GitHub stars, active on GitHub 2026-11-01, 11-50 employees
```

The fit comes from three plain rules (`fit_of` in `studio1_worker/enrich.py`):

| Fit | When |
| --- | --- |
| Strong | Developer-facing (its own words name APIs, SDKs, a CLI, open source and the like, or a repository has 100 or more stars) with a live product (a push or a release in the last year, or a team of 11 or more) |
| Good | Developer-facing, with no sign of a live product |
| Weak | It says what it does, and nothing in it is developer-facing |
| Unclear | Too little public data, or the lookups failed |

Stage and team size are shown as reasons and never lower the fit: Studio1 works with DevTools
companies at every stage.

Only an empty field is filled. Text a person typed is never overwritten, even when they type it
while the lookup runs (the `refresh_profile` event is the one exception: see "Look the company up
again"). A lead whose `about` and `why_fit` are both filled is not looked up again,
and what is there goes to the agent instead. An event whose payload has `"refresh_profile": true`
overwrites the three fields. `interest` and `conflict` are never touched. A lookup that failed and
found nothing writes nothing.

Everything fetched is cleaned to plain text (no HTML, no control characters, capped lengths, email
addresses and phone numbers removed) and reaches the agent inside the same outside-text block as
the lead's own message. No person is looked up: a search result that is a person's page is
skipped.

It never stops an event. Both lookups share a 60 second limit, any error or timeout leaves one
log line with ids, and the event goes on without a profile. It queues no event, so it never counts
against the daily cap. `serve --no-enrich` switches it off.

To try it by hand (it prints the profile, the fit line and the fields, and saves nothing):

```bash
uv run python -m studio1_worker enrich --company "Acme Cloud" --url https://acme.example --dry-run
uv run python -m studio1_worker enrich --company "Acme Cloud" --url https://acme.example --github acme
```

`--dry-run` prints which providers would be tried and calls nothing. `--linkedin <company page>`
skips the search for the LinkedIn page.

## Slack

One Slack app, Studio1 Design, made from `config/slack-manifest.studio1.yaml`. The setup steps,
written for a founder, are in [docs/studio1-slack.md](docs/studio1-slack.md).

- `serve` posts each lead's progress to its own thread in a private `#leads` channel: once the
  company, how it reached us and a link to the lead page, then after every event its name (such as
  "Follow-up was due" or "Looked the company up again") and the three lists, or the short failure
  reason. Never the report, and amounts in the lists are hidden.
  It is off until `SLACK_BOT_TOKEN` and `STUDIO1_SLACK_LEADS_CHANNEL` are set, and it stays off
  for a public or shared channel. Slack trouble never fails or holds up an event.
- `python -m studio1_worker slack` runs the template's Slack app (design asks wherever the bot is
  mentioned) with one addition: in a lead's thread, a founder listed in `STUDIO1_SLACK_FOUNDERS`
  can mention the bot with `notes:` or `answers:` to queue call notes or founder answers, or with
  any other text to queue an ask (as a founder's), under the same stage rule as the dashboard.
  Nothing else can be queued from Slack: a follow-up and a fresh look-up come from the website. The
  agent run happens in the worker, and its result posts back to the thread; the Slack app itself
  never starts a run in `#leads`. Run it instead of `design-agent slack`, never beside it.

```bash
uv run --env-file .env python -m studio1_worker slack
```

## House rules

The founders keep a list of one-line house rules on the dashboard (the `agent_settings` row
`house_rules`, `{"rules": [...]}`). The worker reads it at the start of every event, so a change
reaches the next event, and puts the rules in the prompt after its own fixed rules, as Studio1's
house rules written by the founders. They sit outside every outside-text block: they are
instructions to follow, not lead material. Where one conflicts with a fixed rule (no prices
without founder answers, send nothing, the three closing lists), the fixed rule wins.

The worker does not trust the row. Anything but a list of strings gives no rules, an entry that is
not a string is dropped, control characters and line breaks go, each rule is cut to 300
characters, and only the first 30 count, the same limits the dashboard sets. An empty list adds
nothing to the prompt. The hand-run commands read the rules too when the three
`STUDIO1_SUPABASE_*` settings are set, and `--dry-run` says how many it read.

## Checks

```bash
make check                                             # lint, types, offline tests
uv run pytest -q -m render tests/render/test_gates_render.py   # gates inside the sandbox image
```

## Not built yet

Hosting: see [docs/studio1-hosting.md](docs/studio1-hosting.md).

Bright Data's LinkedIn company record is built but switched off until one real record has been
checked with a key, and Crunchbase is not used (its funding data is not documented either).

Built, but only tested against stand-ins, with no real model run, real keys, real Google sign-in,
real Slack workspace or the live database yet: the queue reader, the enrichment's writes, the Drive
upload, the Slack posts and hand-over, free-form asks, one PowerPoint per outline, the six
newer skills (proposal, case study one-pager, client report, blog cover and diagram, LinkedIn
carousel, social card), the spend log and the dollar caps, the follow-up and look-up events, and
handing an edited deck back from Google Slides. The dashboard's Inbound section, asks included, is built in the website
code on this same branch.
