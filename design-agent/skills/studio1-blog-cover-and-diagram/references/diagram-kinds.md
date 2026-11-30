# Diagram kinds

Pick the kind from what the post says, then check the figure against the list at the end. Every
kind is the same paper page: grain, faint grid, index bar, 40px headline, subline, white cards,
one orange selection frame with a layer tag and an ink cursor, source line.

## Which kind

| The post describes | Kind | Start from |
| --- | --- | --- |
| Stages that feed each other (a funnel, a pipeline) | cards in a row, arrows between | `templates/diagram-cards.html` |
| A plan, a timeline, steps in order | rail with numbered markers | `templates/diagram-steps.html` |
| Two options and how they differ | two columns of white cards, same rows on both sides | cards row, two cards, no arrow |
| A structure, parts of one thing | one large white card with labelled parts inside | cards row, one wide card |
| Before and after | two cards with an arrow, the "after" framed | cards row, two cards |
| One number and its context | a stat card: 40px Medium number, orange plus, three small stats | cards row, one card |
| A real chart of numbers in the post | build it with `data-viz` (it proves the values), then place the PNG in a white card of the page | cards row, one card with an `<img>` |

Not a diagram: a screenshot of a product, a search result or a post. Ask for it.

## Numbers and orange

- `01`, `02` markers only when the order is the point. Parallel items (three benefits, four
  channels) get icon tiles and no numbers.
- Orange is the selection frame, with its tag and the cursor in ink, on the card the post is about.
  In a rail the one framed step may also have the orange marker. Every other marker is ink.
- Small orange text on paper uses `--brand-color-print-700`; plain orange text is for 40px and up
  (and on Night). Stats are written 35+ with the plus in orange.

## Measures

| Part | Value |
| --- | --- |
| Canvas | 1200 CSS px wide, height set by `--h`, exported at `--scale 2` as WebP |
| Margins | 80px sides, 64px top, source line 44px from the bottom |
| Index bar | `01`, a short rule, the figure's name, 20px Medium |
| Headline | 40px Medium, tracking -0.045em, line height 1.1, one line when it can be |
| Subline | 22px, ink at 70%, one sentence that says how to read it |
| Cards | white, radius 6px, 32px padding, hairline ring plus the card shadow |
| Icon tile | 48px ink square, 28px paper glyph from `templates/icons.svg` |
| Text | card title 26px Medium, body 20px, eyebrow 18px; nothing below 18px |
| Connector | one `<path>` per link, `stroke-width: calc(var(--brand-stroke) * 2)`, one shared `<marker>` |
| Frame | 1.5px orange, 8px outside the card, 10px handles with paper fill |
| Layer tag | 18px Medium white on orange, kebab-case, bottom-right of the frame |

Fractional line heights make the lint warn: set `line-height` in whole pixels.

## Writing the figure

- The headline says the point ("Creators can work every stage of the funnel"), not the topic
  ("Funnel"). The index bar carries the topic.
- Cards of one row hold the same number of text lines, so the row stays level. Shorten the words
  before you resize the type.
- Source line: where the claim comes from, in the post's words ("Ahrefs, 2026"), then the caveat
  after a middle dot (`·`). No source line on a figure that only restates the post's own steps.
- Title case on headlines, sentence case on body text, no em or en dashes, no exclamation marks.

## Check before you render

1. One claim per figure; the plan row says which.
2. Every number, name and label is in the post.
3. The orange frame sits on the card the paragraph is about.
4. Nothing below 18px, nothing outside x 60 to 1140, no empty band over 96px under the content.
5. A second reader could say what the figure shows without the paragraph.
