---
name: studio1-blog-cover-and-diagram
description: Make a Studio1 blog post's cover (1600x900, sunrise panel) and its diagrams (paper style, 2400px WebP) from the post's text, proposing the figures first. Use for "cover" or "diagrams for this post".
---

# Studio1 blog cover and diagrams

A blog post gets one cover and the few diagrams its argument needs. Both are HTML pages rendered in
the browser, built from the starting points in `templates/`. The post is the source: every number and
name on a figure is in the post, and the pictures show what the post says rather than decorate it.

## 1. Read the post, then propose

1. Input is the post's text, or a path (`/workspace/attachments/`, or a fetched file). Read all of it.
   Project folder `/workspace/projects/<slug>/` (the post's slug); write the ask into `BRIEF.md`.
2. Read `references/diagram-kinds.md`, then write `diagrams/PLAN.md`: one row per figure with the H2
   it sits under, the one claim it makes, the kind, and where each fact on it comes from in the post.
   A figure is worth drawing when the text describes a sequence, a comparison, a structure or a
   before and after that is slow to read as prose. Aim for two to four; fewer is fine. Skip a point
   the text already makes in one sentence. A real screenshot (a product UI, a search result, a post
   on X) is never redrawn: name it in the plan as a screenshot the person has to supply.
3. If a person is in the thread, post the plan as a short list and carry on with the cover while they
   answer. If nobody is, build it and say that the plan was yours.

## 2. The cover

1. Pick what the card shows from the post's topic, not its title: a comparison, bars, a checklist, a
   terminal, a search answer (`references/cover-cards.md`). There is no title text on a cover; the
   page already shows it.
2. Copy `templates/cover.html` to `cover/cover.html` and replace the card. The sunrise panel comes
   from `/workspace/brand/sunrise-panel.css`; never paint your own background and never use flat
   orange. The frame, tag (`<topic>.fig`, kebab-case) and cursor are ink on the cover.
3. Render and check:

```bash
node /workspace/tools/html2png.mjs projects/<slug>/cover/cover.html --out projects/<slug>/renders \
  --name cover --size 1600x900 --brand-fonts
node /workspace/skills/studio1-blog-cover-and-diagram/scripts/check-cover.mjs projects/<slug>/renders/cover-1600x900.png
```

Deliver the file as `cover.png`. The same page at `--size 1200x630` is the share card (the frame
shrinks, nothing is redrawn). Numbers on a cover come from the post; bars with no figures are fine.

## 3. The diagrams

Each diagram is a page in the paper style: grain over paper, a faint grid, an index bar ("01" and the
figure's name), a 40px headline that states the point, one subline, white cards with ink icon tiles,
and exactly one orange thing: a selection frame with a layer tag and an ink cursor on the card the
post is about.

- Start from `templates/diagram-cards.html` (a row of cards joined by arrows) or
  `templates/diagram-steps.html` (a vertical rail). Icons come from `templates/icons.svg`; paste
  only the symbols you use.
- Numbered markers (`01`, `02`) only when the order is the content. A set of parallel items gets
  none. Orange goes on the frame, or on the one marker inside it, never on every marker.
- The canvas is 1200 CSS px wide and the text floor is 18px at that width (the blog shows the image
  about 700px wide). Keep cards inside x 60 to 1140 so the frame handles are not clipped.
- Every figure carries a short source line when it states a claim; its words come from the post.
- Draw connectors as one path each, with the one shared arrowhead in `<defs>`; `brand-lint` checks it.

```bash
node /workspace/tools/html2png.mjs projects/<slug>/diagrams/<name>.html --out projects/<slug>/renders \
  --name <name> --size 1200x<h> --scale 2 --format webp --quality 85 --brand-fonts
```

`<h>` is the `--h` set in the page. The output is `<name>-1200x<h>.webp`, 2400 wide; deliver it as
`<name>.webp`. Write `diagrams/captions.md`: for each figure a title caption and alt text under 150
characters that says what the figure shows.

## 4. Gates, then look

1. `node /workspace/tools/brand-lint.mjs <page.html>` for the cover and every diagram; exit 0.
2. `node /workspace/tools/text-fidelity.mjs --html <page.html> --expect <name>.txt`, where
   `<name>.txt` holds the headline, subline and card text as written in the plan, one per line.
3. `node /workspace/tools/artifact-contract.mjs --expect <file>:<W>x<H> ...` for every render
   (`2400x<2h>` for diagrams, `1600x900` for the cover). Exit 2 is a tooling failure you report.
4. Look at all of them on one sheet (`node /workspace/tools/review-thumb.mjs --sheet projects/<slug>/renders/*`, then
   `look`, `visual-verify`): the figure says the post's point, one orange thing, nothing clipped,
   equal card heights, no empty band under the content. Fix what is off.

## 5. Deliver

Nothing is committed or published by you. Deliver the cover, the WebP diagrams and `captions.md` with
`upload_files`, and reply with three lines:

- **Done:** what was built (cover, N diagrams) and the plan changes you made.
- **Waiting on a founder:** screenshots the post needs, any figure left out for lack of a source.
- **Next:** where the files go, `public/blog/uploads/<slug>/cover.png` and the WebPs beside it, with
  the captions and alt text for the post.

## Hard rules

- Sunrise panel on every cover, never flat orange. No title text on a cover.
- Paper, grain, frame, layer tag and cursor on every diagram; one orange thing; 18px text floor.
- Facts only from the post. Never name, show or link another agency, and never client work the context pack
  does not list as public (`workspace/brand/voice.md` names the exceptions). No generated images; a real UI is a real screenshot.
