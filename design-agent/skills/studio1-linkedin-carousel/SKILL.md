---
name: studio1-linkedin-carousel
description: Turn a Studio1 blog post or public case study into a LinkedIn carousel PDF of 1080x1350 pages, with a cover that earns the swipe, one idea per page and one ask. Use for "carousel for this post".
---

# Studio1 LinkedIn carousel

A carousel tells one story from its source, not a summary of it. The reader decides in the first
second whether to swipe, and on a phone, so the words are few and large. The source is the only
place a fact can come from.

## 1. Read the source and find the story

1. Input is a blog post (text or a path) or a public case study. For a case study read
   `skills/studio1-context/SKILL.md` and the case study's file under `references/case-studies/`;
   its numbers are quoted as written there, with the case study named. If the source names a client
   the context pack does not list as public, stop and tell a founder.
2. Project folder `/workspace/projects/<slug>/carousel/`. Read the source in full.
3. Write `carousel/outline.md` from [references/story-and-captions.md](references/story-and-captions.md):
   the story in one sentence, then one block per page with its layout, headline, support line, the
   visual's content and the source of every fact (the post's section, or the context file). A page
   with no source for its fact is cut.

The story is a named company or a number plus a tension the pages resolve ("one post, 74.7K views,
and where they came from"). If the source has no story, use its most surprising number or its
clearest wrong way against right way. Five to nine pages: a cover, three to seven ideas, a last page.

## 2. The pages

Layouts are in [references/layouts.md](references/layouts.md). Rules:

- **Cover:** a name or a number and the tension, in about eight words of headline, one orange
  keyword. Nothing else competes. It is the most designed page.
- **One idea per page.** Read only the headlines top to bottom: they must make the whole argument.
- **Words:** headline lines at most 24 characters, three lines at most, Title Case; one support line
  of at most 18 words in sentence case; at most 45 words on a page in all.
- **The visual is evidence:** the number, quote, comparison, steps, code or real screenshot the
  headline is about. Numbered markers only when order is the content.
- **Vary the layout** page to page; never the same one twice in a row. Centred compositions, never a
  text-left, picture-right split.
- **Orange** on one or two things per page: a headline keyword, or the selection frame with what it
  holds. The logo sits top left on every page.
- **Last page:** one ask, one pill button, and the post's address. Save, share, follow and comment
  prompts do not sit beside it.
- Facts and numbers only from the source, as it writes them ("about 43K" stays "about"). Never name,
  show or link another agency. No emoji, exclamation marks, em or en dashes, or hype words.

## 3. Build

1. Copy `templates/carousel.css` and the layouts you need from `templates/` to
   `carousel/` and `carousel/slides/NN.html` (`01.html`, `02.html`, ...). Edit the words and shapes;
   keep the classes. Never type a hex or a font name: use the `--brand-*` tokens.
2. Real assets only: a product screenshot, a post or a logo comes from a file the person gave you or
   `node /workspace/tools/fetch-asset.mjs` from a public page. Never redraw a UI or a post.
3. Render every page, assemble, and print the PDF:

```bash
node /workspace/tools/html2png.mjs projects/<slug>/carousel/slides/01.html --out projects/<slug>/carousel/renders \
  --name 01 --size 1080x1350 --brand-fonts        # once per page
node /workspace/skills/studio1-linkedin-carousel/scripts/assemble.mjs projects/<slug>/carousel
node /workspace/tools/html2pdf.mjs --html projects/<slug>/carousel/carousel.html \
  --out projects/<slug>/carousel/carousel.pdf --size 11.25x14.0625in --brand-fonts
```

Never edit `carousel.html` by hand: change the slide file and assemble again.

## 4. Gates, then look

1. `node /workspace/tools/brand-lint.mjs carousel/slides/NN.html` for every page; exit 0.
2. `node /workspace/skills/studio1-linkedin-carousel/scripts/check-slides.mjs carousel/carousel.html`:
   exit 0 means every page is under 45 words, nothing is under 28px, no headline line is too wide,
   nothing leaves the margin, and the last page has one pill. Exit 1: fix the page it names.
3. `node /workspace/tools/text-fidelity.mjs --html carousel/slides/NN.html --expect carousel/NN.txt`
   per page (`NN.txt` is the page's words from the outline, one per line), then
   `node /workspace/tools/text-fidelity.mjs carousel/carousel.pdf`.
4. `node /workspace/tools/artifact-contract.mjs --expect carousel/renders/NN-1080x1350.png:1080x1350 ...`.
5. `node /workspace/tools/review-thumb.mjs --sheet carousel/renders/*.png`, then look at the sheet
   (`visual-verify`) as someone holding a phone: does page one make you swipe, does each page say
   one thing, is the last ask clear. Exit 2 from any gate is a tooling failure you report.

## 5. The caption, then deliver

Write `carousel/caption.md` to [the caption rules](references/story-and-captions.md#the-caption): the
LinkedIn post, the document title (two to four words) and the first comment that holds the link.
Run `node /workspace/tools/brand-lint.mjs --copy carousel/caption.md`.

Nothing is posted by you. Deliver the PDF, the page PNGs, the sheet and `caption.md` with
`upload_files`, and reply with three lines:

- **Done:** the story, the page count and the layouts used.
- **Waiting on a founder:** a source gap, a screenshot you need, any fact you could not confirm.
- **Next:** upload the PDF as a LinkedIn document, paste the caption, add the first comment.
