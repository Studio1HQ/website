---
name: studio1-pitch-deck
description: Build an intro or proposal deck for a named company from the research brief. You decide the service and write only the client slides into deck/outline.json; Studio1's own slides are fixed presets, and the PowerPoint is built from the service's template outside the sandbox. Also kickoff and other decks. Use for "pitch deck for X", an intro deck or a proposal deck.
---

# Studio1 pitch deck

A deck for a named company shows that we looked at them and know how to help. Most of it is the
same every time: who Studio1 is, our previous work, how we work, the next step. Those slides are
written once by the founders (presets) and you never write them. You write the client part, and it
is a pitch, not a report: what they are after, where we can help, what we will write or make, how
it helps them, and the pilot. They know their product and their competitors; never teach them. A
finding appears only as a short clause that leads into what we will do ("We found …, so we'll …").
The research and the competitor detail stay in the brief, which the founders read on the
dashboard. The outline is the source of truth; every edit goes to the outline first.

## 1. Research first

Read `research/brief.md` in the project folder. If it is missing, run `studio1-company-research`
and come back when it is done; its opening section already holds the action items, what we'd
make, the benefits, the pilot and three case studies in the shapes below. Also read
`skills/studio1-context/SKILL.md` and its `references/services.md` and `references/case-studies.md`.
Facts about Studio1 come from there, never from memory.

If the brief reports a conflict with a current client, stop and tell a founder before building.

## 2. Decide

1. **The service**: one heading from `services.md`, the one that answers the ask; a second only
   when the ask needs it. It picks the template:

   | Template | Services | Pitch patterns |
   | --- | --- | --- |
   | content | Technical Content Marketing, Developer Content Distribution, AEO | `pitches/content.md` |
   | growth | GitHub Growth, Developer Relations & Growth Campaigns, Influencer Marketing, Reddit Marketing | `pitches/github-growth.md`, `devrel.md`, `community.md` |
   | launch | Product Launch Service, Developer Video and Demo Production | `pitches/launch.md` |
   | docs | Developer Documentation & DX Audits | `pitches/docs-audit.md` |

   Read the matching file in [references/pitches/](references/pitches/README.md): Studio1's own
   phrasing for action items, what we make, benefits and pilot shapes. Fill its placeholders from
   the brief; never copy a line the brief cannot back.
2. **The goal**: one line, the outcome they want, in their words where the mail gives it.
3. **The case studies**: usually none to choose. The deck maps every service to its case studies,
   best first, and shows each one's snippet for that service with a link to its page on
   studio1hq.com: InsForge shows its star growth in a GitHub pitch and its Product Hunt #1 in a
   launch pitch. The pitch file's "Case studies that fit" lists the picks and snippets. Leave
   `case_studies` out and the deck shows the first three. Name three yourself only when the brief
   gives a reason the list can't see (a client in their category, a competitor among the picks),
   and say why in `notes.previous_work`. Set `previous_work_style` to `results` for GitHub growth
   and launch pitches: the deck then shows the chart or proof card behind each snippet.

## 3. Write the outline

Write `deck/outline.json` to [the proposal schema](references/proposal-outline.schema.json), with
`"format": "proposal"`. Every limit in the schema is what fits the slide; write to it, do not hope.

| Field | Slide | What it holds |
| --- | --- | --- |
| `company`, `company_url`, `date` | cover | name, site, today |
| `service`, `deck_title` | cover, pilot | the service heading; the goal line as the title |
| `draft` | cover | true when no founder approved the brief items (rules below) |
| `asked`, `goal`, `focus` | What you're after | their words from the mail, quoted (null when they asked nothing specific); the goal; up to four products or areas we'd cover |
| `actions` | Where we can help | 2–3 of `found` (one clause: what we found), `action` (what we'll do), `how` (one line) |
| `make` | What we'll write / make | 3–6 `items` of `name`, `example` (a title or deliverable for them), `where` (channel); optional `distribution` line |
| `benefits` | How this helps you | exactly 3 of `headline` and `line`; no digits or prices |
| `pilot` | The pilot | 2–3 `tracks` (name, line, up to 3 bullets) and an optional `longer_term` line |
| `case_studies` | Previous work | leave out to use the service map; or exactly three slugs, with the reason in `notes` |
| `previous_work_style` | Previous work | `plate` (default) or `results`: each case study's result chart or proof card where one exists |
| `visuals` | How this helps you | up to two wide strips from the element library (`channels-strip`, `process-pilot-timeline`) under the benefits |
| `pricing` | Next step | only lines a founder typed in this thread |
| `notes` | per slide key | the source of every fact on that slide |

- Slide keys for `notes`: cover, about_studio1, after, help, make, benefits, pilot, previous_work,
  how_we_work, extras, next_step. Sources go in `notes`, never on slides; no file paths or tool
  names on slides.
- A `found` clause states one measured fact from the brief, kindly and briefly ("Your last three
  launches shipped without a tutorial"). The slide prints "We found" before it; don't repeat it. Competitor counts stay in the brief unless one number
  makes the action obvious.

Then check it, and fix until it passes:

```bash
node /workspace/skills/studio1-pitch-deck/scripts/check-outline.mjs deck/outline.json
```

Exit 1 lists each field that does not fit; exit 2 is a tooling failure you report.

## 4. What the presets already say

Do not repeat these in client slides; the template adds them for the service's family:

- **About Studio1**: what we are, company numbers, a proof line for the family, a client logo wall.
- **Previous work**: three case studies, each with its snippet for the service, its picture and a
  link to its case-study page.
- **How we work** and **What you'll do**; **What you get** (content) or **Tracking and
  guidelines** (growth, launch).
- **Next step**: the next step line, a client quote, and the pricing box (a founder blank unless
  `pricing` is set).
- The company's logo is on the cover and beside Studio1's mark on every client slide; the worker
  supplies it.

## 5. Rules for the words

- Say what we will do and what they get. "We'll ship a build-along tutorial for each launch"
  beats "your launches lack tutorials" and beats "you are a leader in your space".
- Only items a founder approved from the brief go on slides. Competitor pricing, guesses and the
  "still unknown" list stay in the brief. If nobody approved items yet, ask which, with the list.
  When the run was started by an event and nobody is there to answer, build a draft anyway: set
  `draft` to true, use only facts the company's own pages or the tools back, and list every brief
  item you used under "Waiting on a founder".
- Never name, link, quote or show another agency.
- Money: never write a price, rate, discount, deal value, count of deliverables, target number or
  start date unless a founder typed it in this thread. Where the pilot needs one, write a marked
  blank (`[count: founder to fill]`, `[target: founder to fill]`) and list it. Benefits never carry
  a number.

## 6. Deliver

Deliver `deck/outline.json` and `research/brief.md` with `upload_files`. The worker builds the
PowerPoint from the template, with the company's logo, checks it and posts it with a Google
Slides link; the founders read the brief and the run's notes on the lead's Research page. There
is no PDF and no HTML to build for this deck. Reply with three lines:

- **Done:** the service and template, the slide count, the action items the deck leads with.
- **Waiting on a founder:** the draft items to approve, the blanks.
- **Next:** what you will do on a yes (edits to the outline, the proposal, a one-pager).

## Other decks (kickoff, reports, a deck someone describes)

These use the slide outline in [the outline schema](references/outline.schema.json): `company`,
`deck_title`, and one entry per slide with `n`, `kind`, `purpose`, `headline`, `body` (lines),
`proof`, `stats` (results slides only), `visual` and `notes`; `kind` picks the PowerPoint layout
(`cover`, `observations`, `gap`, `plan`, `proof`, `how`, `next`, `results`, `section`, `generic`).
Generate `deck/outline.md` from the JSON, one block per slide. Build static HTML rendered to PDF
through `stills` (read it, and `brand-design`): one page per slide in `deck/slides/NN.html` at
1920x1080, rendered with `html2png.mjs --size 1920x1080` and the set with
`html2pdf.mjs --size 20x11.25in --brand-fonts`. Gates, in order: `brand-lint.mjs` on every slide;
`text-fidelity.mjs --html` per slide against its outline lines, then on the PDF; the artifact
contract from [the example](references/deck-contract.example.json) at `--phase plan` and
`--phase final`; then look at every slide as a sheet (`visual-verify`). Deliver the PDF and the
outline; the worker builds the PowerPoint from the outline.
