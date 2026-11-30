---
name: studio1-case-study-one-pager
description: Make a one-page PDF (A4 and US Letter) of one public Studio1 case study, covering the client problem, what we did and the proof, to send a prospect in the same space. Public studies and pack numbers only. Use for "one-pager" or "case study PDF".
---

# Studio1 case study one-pager

A prospect in the same space reads one page and sees work like theirs: the problem, what we did
and the proof. Everything on the page comes from one file in `studio1-context`. Nothing is added
from memory.

## 1. Pick the case study

1. Read `skills/studio1-context/SKILL.md` and `references/case-studies.md` (the index of public
   case studies).
2. The case study is the one the person named. If they named a prospect instead, take the closest
   study by category and stage (the research brief's section 7, if there is one, already names it),
   and say in one line why. If two are equally close, build the stronger proof and offer the other.
3. A client not in the index is not public. Nebius and Bright Data are never public. Say so in one
   line and ask for another example. Do not write a page from memory or from the web.
4. Open `references/case-studies/<slug>.md` and `references/testimonials.md`.

## 2. Write the copy first

Write `onepager/copy.md` before any HTML, to
[the page format](references/one-pager-format.md): title, one line under it, three blocks and an
optional quote, each line followed by the file and heading it came from. It is the source of
truth: the HTML is built from it, and every edit goes to it first.

| Block | Holds | From |
| --- | --- | --- |
| Problem | the client's situation and the goal, two to three short sentences | `Challenge`, `Goals` |
| What Studio1 did | three to five bullets, plain nouns | `What Studio1 delivered`, `Services` |
| Proof | up to three numbers, each with what it measures | `Headline numbers` |
| Quote (optional) | one sentence of a client quote | `Client quotes`, `testimonials.md` |

Rules for the words:

- Numbers are copied as written in the pack, with their qualifier ("up from about 300", "checked
  November 2026"). Never round, convert, add, merge two studies' numbers or write a ratio the pack
  does not state. Lead with the strongest proof (rankings, stars, launch placement), not with a
  small view count.
- Evidence links go on the page as plain text only when the pack gives one next to the number.
  The case study's own page is the `Source:` line at the top of its file.
- A study with no headline numbers (Jozu is one) tells its outcomes as bullets and leads with the
  quote. Never invent a figure to fill the proof block.
- The title is the study's title from the index, word for word. A founder's own wording for a
  different title wins; the rules are in [references/title-rules.md](references/title-rules.md).
- A quote is a whole sentence of the client's words, never edited. If it has an exclamation mark
  or a dash, take another sentence or another quote (the brand bans both).
- No tables, anywhere: figures sit in a row of large numbers with a label under each. Bullets for
  lists.
- Never name, link or show another agency. Never mention another client. Say "DevTools
  companies" for the audience, never "early-stage". No hype words.
- Name the prospect only if the person supplied the name, as a small "Prepared for" line.

## 3. Build the page

Static HTML in `onepager/page.html`, rendered through `stills` (paged documents) with
`brand-design` for the look. One idea: the proof. Paper ground, the brand's selection frame on the
main figure, one accent. Not a text-left, visual-right split: let the title run across the top and
the figures take the middle. Real assets only: the Studio1 logo from `/workspace/brand/logos/`; no
client logo, screenshot or photo unless a file is supplied.

Safe for both sizes: the page ground fills the whole sheet and a 7.0 by 9.8 inch content box, 0.6 in
from the top and centred, holds everything. Letter is 8.5 by 11 and A4 is 8.27 by 11.69, so nothing
sits outside that box and neither page runs to a second sheet.

## 4. Render, gates, look

```bash
node /workspace/tools/html2pdf.mjs --html onepager/page.html --out onepager/letter.pdf --size 8.5x11in --brand-fonts
node /workspace/tools/html2pdf.mjs --html onepager/page.html --out onepager/a4.pdf --size 8.27x11.69in --brand-fonts
node /workspace/tools/html2png.mjs onepager/page.html --out onepager/renders --name page --size 816x1056 --size 794x1123 --brand-fonts
```

Then, in order:

1. `node /workspace/tools/brand-lint.mjs onepager/page.html`, and `--copy onepager/copy.md`; exit 0.
2. Every figure in the page is in the case study file:
   `grep -F "<figure as written>" skills/studio1-context/references/case-studies/<slug>.md` for
   each one, and the quote against `testimonials.md` or the study file. Any miss is removed.
3. `node /workspace/tools/text-fidelity.mjs --html onepager/page.html --expect onepager/copy.txt`
   (the words of `copy.md`, one line each, without the source notes), then
   `text-fidelity.mjs` on both PDFs.
4. One page each: `python3 -c "import re,sys;print(len(re.findall(rb'/Type /Page[^s]',open(sys.argv[1],'rb').read())))" onepager/letter.pdf`
   prints 1, and so does the same for `a4.pdf`.
5. Look at both previews as a sheet (`visual-verify`): the proof is the first thing read, nothing is
   clipped or crowded at either size, no empty half.

Exit 2 from any gate is a tooling failure you report, not a pass.

## 5. Deliver

Nothing goes to the prospect by itself: you prepare, a person sends. Copy to flat names and deliver
with `upload_files`: `case-study-<slug>-letter.pdf`, `case-study-<slug>-a4.pdf` and
`case-study-<slug>.md` (the copy with its sources). Inside a lead's thread, end the reply with:

- **Done:** which study, why it fits, the two PDFs.
- **Waiting on a founder:** a title or quote swap, a prospect name, anything the pack lacks.
- **Next:** what you will do on a yes (another study, a different size).
