# Proposal deck

Built through the same outline as the pitch deck: `proposal/deck/outline.json`, to
[the outline schema](../../studio1-pitch-deck/references/outline.schema.json). The PowerPoint is built
from that file on the host, so only these layouts exist (`kind`): `cover`, `observations`, `gap`,
`plan`, `proof`, `how`, `next`, `section`, `generic`.

The PowerPoint puts a fixed small label above the headline from `kind`: `observations` says "What
we noticed", `gap` says "The gap", `plan` says "What we would do", `proof` says "Proof", `how` says
"How we work", `next` says "Next step", `section` and `generic` say nothing. Pick a kind whose label
is true for the slide, and use `generic` when none is.

## Slide map

| n | kind | Headline idea | Body |
| --- | --- | --- | --- |
| 01 | cover | Studio1 and the company's name; offer to mark "Draft for review" | one line, who it is for |
| 02 | generic | The goal, in their words | two or three lines from the call notes |
| 03 | plan | The pilot, in one sentence | one line per track |
| 04 to 05 | generic | One slide per track when it needs more than a line | what we produce, the count (a gap until typed) |
| 06 | generic | What happens after the pilot | short list |
| 07 | generic | Pricing | one line per track, `Track: [price: founder to fill]` until typed |
| 08 | how | How we work and report | cadence, contact, approvals |
| 09 | proof | Work like yours | up to three claims from `studio1-context`, each with its study |
| 10 | next | One ask | a date only if given |

Add or drop a slide only for a reason in the call notes. A `proof` slide holds three claims at most.
Body stays to five lines of about 70 characters; headlines to 80. Pricing lines are bullets, never a
table, on a slide.

## Rules

- The money rule in the skill holds on every slide, in `notes` and in `purpose` too. A gap marker
  stays on the slide as `[price: founder to fill]` and is listed in the reply.
- Copy is final in the outline: what it says is what ships. No em dash, en dash or exclamation mark
  (the build refuses them and names the slide).
- Delivered names: `proposal-deck.pdf` and `proposal-outline.json`. The host builds
  `proposal-deck.pptx` from it, beside the intro deck's `deck.pptx`, so both PowerPoints stay.

Example: [example-proposal-outline.json](example-proposal-outline.json). It is a shape to copy, with
every money item left as a gap, and a test checks it builds.
