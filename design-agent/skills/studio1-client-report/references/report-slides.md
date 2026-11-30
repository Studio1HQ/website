# Report slide map

The PowerPoint is built from the outline, so only these layouts exist (`kind`): `cover`,
`observations`, `gap`, `plan`, `proof`, `results`, `how`, `next`, `section`, `generic`. Each puts a
fixed small label above the headline: `results` says "Results", `next` says "Next step", `section`
and `generic` say nothing, the others say things that do not fit a report ("The gap", "Proof"). So
a report uses only `cover`, `results`, `generic`, `next` and `section`. Never `proof`: that is a
sales slide with claims and sources, and a report is not selling.

| n | kind | Headline idea | Body | Stats |
| --- | --- | --- | --- | --- |
| 01 | cover | `Monthly Report: <Client>` | the period, `Prepared by Studio1` | none |
| 02 | results | a fact from the first number | one line naming the period, optional | two to four numbers |
| 03 | results | repeat as needed, up to four numbers per slide | | |
| next | generic | `Work Delivered in <Month>` | one deliverable per line, five at most | none |
| next | generic | `Notes` (optional) | wins, blockers, a client quote | none |
| last | next | `Next Month` | planned items, as given | none |

## A results number

Each item of `stats` is shown as one card.

- `number`: the value as given, nine characters at most (`2.4K` stays `2.4K`).
- `label`: the metric, 40 characters at most.
- `note`: the period, then the source as given, such as the tool and view, 60 characters at most:
  `1 to 30 November 2026, Search Console`. Always fill it, since every number needs both.
- `body` on the slide is at most one line, 120 characters, and `proof` is not used.
- A slide holds two to four numbers; a single number goes on the slide with another, or in the
  headline of the work slide.
- Slides repeat until every number is placed. Order by what the person ranked first, else as given.

## Work delivered lines

`<Title>, <type>, <date>` per line. The full public link goes in `notes`, since the PowerPoint shows
text only; in the PDF the title is a link.

## Rules

- No money on any slide or in `notes`, `purpose` or `visual`.
- No number that is not in `report/inputs.md`, and no derived number (see the skill).
- A slide for something the person did not give (next month, notes) is left out, not guessed.
- The cover may carry `Draft for review` until a founder has seen the deck.

Example: [example-report-outline.json](example-report-outline.json), made of invented placeholder
numbers marked as such. It is a shape to copy; a test checks it builds. Never reuse its values.
