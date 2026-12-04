# Formats, safe zones and resizing

Sizes are the `[[formats]]` in `/workspace/brand/brand.toml`. The page recomposes by aspect ratio
(`templates/card.css`), so each size is its own layout, rendered fresh by `html2png.mjs`.

| Format | Size | Aspect range in the CSS | Layout |
| --- | --- | --- | --- |
| `linkedin-portrait` | 1080x1350 | under 0.9 | logo top, hero centred, pill at the bottom; headline 100px on 110px lines |
| `square` | 1080x1080 | 0.9 to 1.1 | the same stack, headline 90px on 99px lines |
| `link-preview` | 1200x630 | 1.1 to 2.5 | text inside the centre 1000x500; headline 72px on 80px lines; body hidden |
| `x-header` | 1500x500 | 2.5 to 4 | headline 60px on 66px lines and the mark; the bottom-left 400x170 stays empty |
| `linkedin-cover` | 1128x191 | over 4 | one line at 40px on 44px, the mark at the right; the left 200px of the bottom half stays empty |

`landscape` (1200x675) falls in the link-preview range and uses its layout.

## Safe zones

| Format | Must stay empty |
| --- | --- |
| X header | bottom-left 400x170 (the profile photo) |
| LinkedIn cover | the left 200px of the bottom half; text centred |
| Link preview | everything outside the centre 1000x500 |

`scripts/check-safe-zones.mjs` measures these on the renders. A headline that is too long for the
banner is shortened, never shrunk below 40px.

## Resizing one design across formats

1. The design is the HTML page. A new size is a new `--size` in the same `html2png` call; nothing is
   cropped, scaled or re-drawn.
2. If the new size is outside the ranges above, add one media query to `card.css` for its aspect
   ratio, setting the custom properties (`--hl`, `--pad`, `--logo` and so on). Do not copy the page.
3. A banner shows a headline and the mark. When a kind has no `.headline` (quote, number), it is not a
   banner kind: make an announcement card for the banner instead.
4. Only a raster with no page behind it (a supplied PNG) is resized with `image-ops`: `--resize
   WxH:cover` when the aspect ratio is close and no text sits near the edge, `--extend` onto paper
   when it is not. Text inside a raster is never cropped; if it would be, rebuild the card in HTML.
5. Look at every size. A layout that is right at 1080x1350 can crowd at 1200x630: shorten the words
   before touching the type.

## Type floors

| Format | Smallest text |
| --- | --- |
| Posts (1080 wide) | 28px; the layer tag 20px |
| Link preview | 24px; the layer tag 20px |
| Banners | the headline only, 40px and up |

Orange text only at 40px and up on paper; small orange text uses `--brand-color-print-700`.
