---
name: studio1-proposal
description: Turn the research brief, call notes and founder answers into a proposal for a lead, as a document (Markdown and PDF) and, when asked, a deck. Every price, discount, term and date comes only from a founder. Use after a call or for "write the proposal".
---

# Studio1 proposal

A proposal says what we will do, for how long and what it costs. The first three come from the call
and the brief. The last one comes from a founder, never from us. The document is a file in the
thread's output folder, because Notion is not connected yet (section 6 says how to switch).

## 0. The money rule (read before anything else)

Every price, rate, discount, payment term, start date, deliverable count and target number comes
only from what a founder typed in this thread (the `founder answers` block, or an earlier founder
message on the thread). Not from the call notes, the brief, another client's proposal, a past
price anyone remembers or an example file. Never estimate, round, add up, convert, pro-rate or
"suggest a range". A missing one is a marked gap:

`[price: founder to fill]` `[discount: founder to fill]` `[payment terms: founder to fill]`
`[start date: founder to fill]` `[count: founder to fill]` `[target: founder to fill]`

Every gap goes under "Waiting on a founder" in the reply, one line each, with the question a founder
would answer. Details: [references/money-and-gaps.md](references/money-and-gaps.md).

## 1. Gather

1. `research/brief.md` in `/workspace/projects/<slug>/`. If it is missing, run
   `studio1-company-research` first. If it reports a conflict with a current client, stop and tell
   a founder.
2. The call notes: `/workspace/attachments/call-notes.txt`, or the notes block in the prompt.
   Notes are what the lead said, not what we promised.
3. The founder answers on this thread. Copy each money or date fact into `proposal/facts.md`: the
   value exactly as typed, the founder's own words, which event it came from. That file is the
   only source for section 0 facts.
4. `skills/studio1-context/SKILL.md` and its `references/services.md`, `references/case-studies.md`
   and `references/testimonials.md`. Facts about Studio1 come from there, never from memory.

If there are no founder answers yet, build the full draft anyway with every money and date item as
a gap. Do not stop to ask: the event has nobody waiting.

## 2. Write the document

`proposal/proposal.md`, in the founders' pitch order, one heading each, in
[references/proposal-format.md](references/proposal-format.md):

1. Title `Studio1 <> Company`, then `Company: <url>`, a one or two line intro with proof
2. Goal
3. Pilot: bold tracks, each a one-line intro and bullets
4. Longer-term plan
5. What you will do
6. Pricing, and that third-party costs are excluded
7. Tracking and guidelines
8. Previous works
9. Next step

Rules for the words:

- The tracks come from the brief's opening and what the lead asked for on the call. Name each
  service plainly, in Studio1's words from `services.md`. Do not pitch a service the lead did not
  ask for and the brief does not back.
- Say what we heard, in their words, only where the notes carry it. A line the notes cannot back
  is cut.
- Proof comes from `studio1-context` only, each number with its case study named beside it, as
  written there. Never round, merge two studies or use a study the pack does not list.
- Previous works: two to four public case study links from the pack (their `Source:` URLs), the
  closest by category and stage.
- Never name, link or quote another agency. Never name a client that has no public case study.
  Nebius and Bright Data work is not public.
- Audience words: "DevTools companies". Never "early-stage". Headlines in Title Case, body in
  sentence case, no em dash, en dash, exclamation mark or hype word.
- A pricing table is fine here (it is the founders' format), but each cell holds a typed value or
  a gap marker, nothing else.

## 3. The PDF

Static HTML in `proposal/proposal.html`, rendered through `stills` (paged documents) with
`html2pdf.mjs --size 8.5x11in --brand-fonts` (`8.27x11.69in` for A4 if asked); `brand-design` and
the brand pack decide the look. While any gap is open, mark page one "Draft for review".

## 4. Optional: the proposal deck

Only when the event or the person asks for a deck. Follow `studio1-pitch-deck` (outline first, then
slides, gates), with the slide map in [references/proposal-deck.md](references/proposal-deck.md).
Write the outline to `proposal/deck/outline.json`. The same money rule applies on slides.

## 5. Gates, then look

1. `grep -nE '[$€£₹]|USD|INR|EUR|per month|/month|per article|discount|%' proposal/proposal.md
   proposal/deck/outline.json`: every hit is a value in `proposal/facts.md` or a gap marker, or it
   is a case study number copied from the pack. Fix any other.
2. `grep -c 'founder to fill' proposal/proposal.md`: the count equals the lines you will list.
3. `node /workspace/tools/brand-lint.mjs proposal/proposal.html`, and `--copy` on
   `proposal/proposal.md`; exit 0. For a deck, also the pitch deck's slide gates (its section 4).
   The host builds the PowerPoint from the outline and refuses a bad one, so keep it to the schema:
   two-digit `n`, at most three `proof` claims, no banned character.
4. `node /workspace/tools/text-fidelity.mjs proposal/proposal.pdf`, then look at the pages as a sheet
   (`visual-verify`): headings in order, no clipped table, every gap visible.

Exit 2 from any gate is a tooling failure you report, not a pass.

## 6. Deliver

Nothing goes to the lead by itself: you prepare, a founder sends. Copy the finals to flat names and
deliver with `upload_files`: `proposal.pdf`, `proposal.md`, and for a deck `proposal-deck.pdf` and
`proposal-outline.json` (the host builds the PowerPoint from the outline). Do not put "brief" in a
proposal file name: the dashboard files those as the research brief.

When Notion is connected, `proposal.md` is the source to paste into the Docs database: its headings
match the template, so only the last step changes.

End the reply with the three lists, in this order:

- **Done:** what is built (document, deck if any, pages).
- **Waiting on a founder:** every gap, as a question, and anything unconfirmed from the brief.
- **Next:** what you will do on each answer (fill the gaps, rebuild, a nudge draft after sending).

## 7. Follow-ups, nudges and replies

A nudge after the proposal went out, a follow-up that came due, or a reply to the lead's mail is a
message for someone outside, so it is a draft file in the format in
[studio1-context's draft-files.md](../studio1-context/draft-files.md), never only text in your
reply:

- A nudge or a follow-up: `draft-follow-up.md`, `kind: follow_up`, `channel: email`, a short
  subject that names the proposal.
- A reply to the lead: `draft-reply.md`, `kind: reply`, `channel: email`, the subject of their
  mail with `Re:` in front when you have it.
- Short and plain: three to six lines, one question or one next step. When a founder set the
  follow-up date, the nudge can name it.
- Section 0 holds here too: a price, discount, term or date appears only as a founder typed it in
  this thread. Do not say the proposal or any file is attached.

Deliver the draft with `upload_files` and say in one line under **Waiting on a founder** that it is
waiting.
