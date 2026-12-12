# Cover cards

A cover is the sunrise panel with one white card in an ink frame, tagged `<topic>.fig`. The card shows
what the post is about. It is a picture of the topic, not a poster of the title.

## Pick the card

| The post is about | Card | Tag example |
| --- | --- | --- |
| Two options, a versus, an alternative | two stacked sides with a round `vs` between them | `compare.fig` |
| A benchmark, a measurement, a review | labelled bars, one orange | `benchmarks.fig` |
| A checklist, a template, rules | rows with a check each | `launch-checklist.fig` |
| A command, a CLI, an API, code | an ink terminal card, one orange line | `terminal.fig` |
| Search, AI answers, citations | a search pill over an answer card | `answer-box.fig` |
| A process or a plan | three numbered rows | `plan.fig` |
| A number the post is built on | one big number with its label | `number.fig` |

Rules for every card:

- 680px wide or less, square corners, the white card carries `s1-card-float` (the panel's shadow).
- Text at 20px or more (the share card is the same picture at 78%). Grey bars stand in for body
  copy; they are not text.
- One orange element inside the card: the key bar, the active row or the number's plus sign. The frame
  stays ink, because the panel behind it is already orange.
- Any figure or name on the card is in the post. Use unlabeled bars or a generic label ("Model A")
  when the post gives no number. Never a real client or company logo unless the post is about that
  public client and the logo file is supplied.
- The tag is kebab-case and carries `data-brand-case="explicit"`.

## Snippets

Each snippet replaces the `.card` in `templates/cover.html` and reuses its classes; the extra rules
go in the page's `<style>`.

### Versus

```html
<div class="vs-wrap">
  <div class="card s1-card-float side"><div class="eyebrow" data-brand-case="explicit">OPTION A</div><div class="name">Hosted</div></div>
  <span class="vs">vs</span>
  <div class="card s1-card-float side"><div class="eyebrow" data-brand-case="explicit">OPTION B</div><div class="name">Self-hosted</div></div>
</div>
```

```css
.vs-wrap { display: flex; flex-direction: column; align-items: center; }
.side { width: 520px; }
.vs { width: 92px; height: 92px; margin: -18px 0; border-radius: var(--brand-radius-full); display: flex; align-items: center; justify-content: center;
  background: var(--brand-color-ink); color: var(--brand-color-paper); font-size: 30px; font-weight: var(--brand-weight-medium);
  border: 6px solid var(--brand-color-paper); position: relative; z-index: 1; }
```

### Checklist

```html
<div class="card s1-card-float">
  <div class="eyebrow" data-brand-case="explicit">BEFORE YOU LAUNCH</div>
  <ul class="checks">
    <li class="done">README says what it does</li>
    <li class="done">Quickstart runs in five minutes</li>
    <li class="hot">One example app</li>
  </ul>
</div>
```

```css
.checks { list-style: none; margin-top: 24px; display: flex; flex-direction: column; gap: 20px; }
.checks li { display: flex; align-items: center; gap: 16px; font-size: 26px; }
.checks li::before { content: ""; width: 28px; height: 28px; background: var(--brand-color-ink); flex: none; }
.checks li.hot::before { background: var(--brand-color-print); }
```

Terminal and code text is literal, so each element holding it carries `data-brand-case="explicit"` (the lint reads
all-lowercase copy as an error otherwise). Keep class names clear of `bullet`, `dot`, `tick` and
`marker`, which the lint rejects.

### Terminal

```html
<div class="card term">
  <div class="bar"><i></i><i></i><i></i><span data-brand-case="explicit">terminal</span></div>
  <div class="body"><p data-brand-case="explicit">$ npx create-app my-tool</p><p class="hot" data-brand-case="explicit">added 1 example app</p></div>
</div>
```

```css
.term { padding: 0; background: var(--brand-color-ink); color: var(--brand-color-paper); box-shadow: 0 30px 60px -30px rgba(60, 20, 0, 0.7); }
.term .bar { display: flex; align-items: center; gap: 8px; padding: 16px 20px; border-bottom: var(--brand-stroke) solid var(--brand-paper-14); font-size: 18px; color: var(--brand-paper-60); }
.term .bar i { width: 12px; height: 12px; border-radius: var(--brand-radius-full); background: var(--brand-paper-14); }
.term .bar span { margin-left: 14px; }
.term .body { padding: 30px 32px 36px; font-family: var(--brand-font-mono); letter-spacing: 0; font-size: 24px; display: flex; flex-direction: column; gap: 20px; }
.term .hot { color: var(--brand-color-print); }
```

### Search answer

```html
<div class="card s1-card-float" style="width:680px">
  <div class="eyebrow" data-brand-case="explicit">THE ANSWER</div>
  <div class="name">Answer first, in 40 to 60 words.</div>
  <div class="rows"><div class="track"><span class="fill" style="display:block;width:92%"></span></div><div class="track"><span class="fill" style="display:block;width:70%"></span></div></div>
</div>
```

Put a white pill above it (`border-radius: var(--brand-radius-full)`, a magnifier from
`templates/icons.svg`, the query text at 28px) when the post is about search; the pill is a button
shape, so the round corners are right.

## Share card

For a link preview of the post, render the same page at `--size 1200x630`. The page scales the frame
by 0.78 under 1300px wide. If the tag or cursor is clipped at that size, shrink the card, not the
type. For a share card of anything that is not a blog cover, use `studio1-social-card`.
