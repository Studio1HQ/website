# Carousel layouts

Every page is 1080x1350 and has the same frame: logo and count on top, the visual in the middle, the
headline and one support line under it, all centred. The starting points are in `templates/`; copy
one to `carousel/slides/NN.html` beside `carousel.css` and change the words.

| Layout | File | Use it for | Orange |
| --- | --- | --- | --- |
| Cover | `slide-cover.html` | page one: a name or number and the tension, then a pill that says Swipe | one headline keyword, the pill's circle |
| Number | `slide-number.html` | one figure, with its source under it | the frame; the plus of the figure |
| Compare | `slide-compare.html` | before and after, or wrong way and right way | the frame |
| Steps | `slide-steps.html` | a short sequence where the order is the point (three rows) | the frame; its marker |
| Quote | `slide-quote.html` | a line from a named person or source, word for word | the frame |
| Code | below | a template, a command or a file the post shows | the frame |
| List | below | do and do not, three to five rows | the frame |
| Screenshot | below | a real product page, search result or post | the frame |
| Last page | `slide-cta.html` | the one ask | the keyword, the pill's circle |

Headline orange: one or two keywords inside the line (`<em>`), never a whole line, 40px and up.

## Sizes that hold on a phone

| Part | Size |
| --- | --- |
| Cover headline | 100px on 110px lines, three lines at most |
| Page headline | 80px on 88px lines, two or three lines |
| Support line | 36px, one or two lines, ink at 70% |
| Card text | 40px to 52px; a figure is 200px |
| Smallest text | 28px; the layer tag is 20px |
| Margins | 64px sides, 56px top and bottom; text stays 48px inside the edge |

Pick sizes that give whole-pixel line boxes; the lint warns on fractions. Shorten the words before
you shrink the type.

## Code

A dark card for a template or a command. Text is literal, so each element holding it carries
`data-brand-case="explicit"`. At most nine lines of 34 characters.

```html
<div class="card code">
  <p class="eyebrow" data-brand-case="explicit">definition-template.md</p>
  <pre><span data-brand-case="explicit">## What is [X]?</span>
<span class="hl" data-brand-case="explicit">[X] is [category] that [does what].</span></pre>
</div>
```

```css
.code { padding: 0; background: var(--brand-color-ink); color: var(--brand-color-paper); border-radius: var(--brand-radius-md); }
.code .eyebrow { padding: 28px 32px; color: var(--brand-paper-60); border-bottom: var(--brand-stroke) solid var(--brand-paper-14); }
.code pre { padding: 32px; font-family: var(--brand-font-mono); font-size: 32px; line-height: 48px; letter-spacing: 0; white-space: pre-wrap; }
.code .hl { color: var(--brand-color-print); }
```

Wrap it in the same frame as the other layouts. Code in an image must be valid and current: take
commands and request shapes from the post, not from memory.

## List

Rows with a check or a cross, square tiles, never bullets. Parallel items need no numbers.

```html
<div class="card list">
  <p class="row yes"><span class="box"><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"/></svg></span>What to do</p>
  <p class="row no"><span class="box"><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg></span>What to skip</p>
</div>
```

```css
.list .row { display: flex; align-items: center; gap: 24px; padding: 20px 0; font-size: 40px; line-height: 48px; }
.list .box { flex: none; width: 56px; height: 56px; display: flex; align-items: center; justify-content: center; background: var(--brand-color-ink); color: var(--brand-color-paper); }
.list .box svg { width: 32px; height: 32px; fill: currentColor; }
.list .no { color: var(--brand-ink-60); }
```

## Screenshot

A real screenshot inside the frame, full card width, with a white card around it. It comes from a
file the person supplied or a public page fetched with `fetch-asset.mjs` into
`carousel/assets/`. Crop to the part the headline is about with `image-ops` (`--crop`), at its own
scale; never redraw it and never stretch it. A screenshot of another agency's page is not used.
If the page needs a screenshot you do not have, ask for it and use a Number or Quote page meanwhile.
