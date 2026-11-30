# Report slide map

The PowerPoint is built from the outline, so only these layouts exist (`kind`): `cover`,
`observations`, `gap`, `plan`, `proof`, `how`, `next`, `section`, `generic`. Each puts a fixed small
label above the headline: `proof` says "Proof", `next` says "Next step", `section` and `generic`
say nothing, the others say things that do not fit a report ("The gap"). So a report uses only
`cover`, `proof`, `generic`, `next` and `section`.

| n | kind | Headline idea | Body | Proof |
| --- | --- | --- | --- | --- |
| 01 | cover | `Monthly Report: <Client>` | the period, `Prepared by Studio1` | none |
| 02 | proof | a fact from the first number | one line naming the period | up to three numbers |
| 03 | proof | repeat as needed, three numbers per slide | | |
| next | generic | `Work Delivered in <Month>` | one deliverable per line, five at most | none |
| next | generic | `Notes` (optional) | wins, blockers, a client quote | none |
| last | next | `Next Month` | planned items, as given | none |

## A results card

- `claim`: the metric, the period and the value, in one line: `<metric>, <first day to last day>:
  <value as given>`.
- `source`: the source as given, such as the tool and view.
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
