---
name: studio1-social-card
description: Make a single Studio1 image with one message (announcement, quote, number, hiring or event) in the link preview, feed, X header and LinkedIn cover sizes from one page. Use for "a card for".
---

# Studio1 social card

One card carries one message. The card is a single HTML page that recomposes itself at each size
the brand lists, so a new format is one more `--size`, not another drawing.

## 1. The message and its facts

1. Say the message in one sentence a stranger could repeat. If it needs "and", it is two cards. If
   the ask is vague, use `content-brief` first (two questions at most, each with its reason).
2. Gather the facts and where each comes from. Nothing is invented:
   - A **quote** is word for word from `skills/studio1-context/references/testimonials.md` or from a
     source the person gave you, with the name and role beside it.
   - A **number** comes from the context pack (name the case study) or from the person, and is written
     as the source writes it (`35+`, `3M+`, "about 43K").
   - A **hiring** card carries only what a founder gave you: role, place, type. Never pay, a start
     date or a requirement nobody typed in this thread.
   - An **event** card carries only the date, place and link you were given.
3. Private clients stay private: if the fact names a client the context pack does not list as public,
   stop and tell a founder. Never name, show or link another agency.

## 2. Pick the kind and the sizes

Kinds, their slots and word limits are in [references/card-kinds.md](references/card-kinds.md).
Sizes, safe zones and how the page recomposes are in
[references/formats-and-resizing.md](references/formats-and-resizing.md).

| Format (`brand.toml` slug) | Size | Kinds that fit |
| --- | --- | --- |
| `link-preview` | 1200x630 | all five |
| `linkedin-portrait` | 1080x1350 | all five |
| `square` | 1080x1080 | all five |
| `x-header` | 1500x500 | announcement only: a headline and the mark |
| `linkedin-cover` | 1128x191 | announcement only: one line and the mark |

Use exactly the sizes asked for; a named channel with no size gets its primary one. For a link
preview of a blog post, the post's cover is the picture (`studio1-blog-cover-and-diagram`).

## 3. Build once, render every size

1. Project folder `/workspace/projects/<slug>/card/`. Copy `templates/card.css` and the kind's
   `templates/card-<kind>.html` there as `card.css` and `card.html`. Edit the words only; keep the
   classes and the tokens. Never type a hex or a font name.
2. The look: paper with grain and a faint grid, Studio1 Sans in two weights, a centred headline in
   Title Case, one or two orange keywords, the real logo. Orange sits on two things at most: a
   headline keyword with the pill's circle, or the selection frame with the number's plus.
3. Render all sizes in one call:

```bash
node /workspace/tools/html2png.mjs projects/<slug>/card/card.html --out projects/<slug>/renders \
  --name <slug> --size 1200x630 --size 1080x1350 --size 1080x1080 --size 1500x500 --size 1128x191 --brand-fonts
```

Files come out as `<slug>-<W>x<H>.png`. Leave out the sizes the kind does not use.

## 4. Gates, then look

1. `node /workspace/tools/brand-lint.mjs projects/<slug>/card/card.html`; exit 0. Run
   `node /workspace/tools/brand-lint.mjs --copy <words.txt>` on the card's words too.
2. `node /workspace/tools/text-fidelity.mjs --html projects/<slug>/card/card.html --expect <words.txt>`,
   where `words.txt` holds the words as written, one per line.
3. `node /workspace/tools/artifact-contract.mjs --expect projects/<slug>/renders/<slug>-1200x630.png:1200x630 ...`
   for every size.
4. `node /workspace/skills/studio1-social-card/scripts/check-safe-zones.mjs projects/<slug>/renders/*.png`:
   the X header's bottom-left, the LinkedIn cover's left 200px and the link preview's margin stay
   empty. Exit 1 names the zone; shorten the headline.
5. `node /workspace/tools/review-thumb.mjs --sheet projects/<slug>/renders/*.png`, then look
   (`visual-verify`): one message, the eye lands on the headline, nothing clipped or crowded, the
   same card at every size. Exit 2 from any gate is a tooling failure you report.

## 5. Deliver

Nothing is posted by you. Deliver every file you looked at with `upload_files`, and reply with three
lines:

- **Done:** the kind and the sizes made.
- **Waiting on a founder:** any fact you could not source, any blank you left marked.
- **Next:** where each size goes (header, post, preview) and the edit you would make on a change.

## Hard rules

- One message per card; headline Title Case, body sentence case, no emoji, exclamation marks, em or
  en dashes, or hype words.
- Real logo file at 112px wide or more (the brand minimum is 67px). No generated images or people.
- Square cards, round pill buttons. Centred compositions, not text on the left and a picture on the
  right. Facts only from what was supplied or the context pack.
