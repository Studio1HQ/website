# Card kinds

Five kinds, each a file in `templates/`. All share `card.css` and the same top bar (the logo) and
centred hero. Edit the words; keep the structure.

| Kind | File | The message | Slots |
| --- | --- | --- | --- |
| Announcement | `card-announcement.html` | something new, who it is for | eyebrow, headline, one body sentence, pill |
| Quote | `card-quote.html` | what a named person said | quote in a white card, name and role |
| Number | `card-number.html` | one figure and what it counts | big number, label, source line |
| Hiring | `card-hiring.html` | a role is open | eyebrow, role title, one body line, pill |
| Event | `card-event.html` | when and where | eyebrow, date, event name, one body line, pill |

## Words

| Slot | Limit | Notes |
| --- | --- | --- |
| Headline | 3 lines of 22 characters on the post sizes; 2 lines of 32 on the link preview; 34 characters on the X header; 34 on the LinkedIn cover | Title Case, one or two orange keywords (`<em>`), never a whole line, no full stop |
| Eyebrow | 3 words | authored in capitals, `data-brand-case="explicit"` |
| Body | 1 sentence, 18 words | sentence case; hidden on the link preview |
| Quote | 140 characters | word for word; cut with an ellipsis only where the source allows it |
| Number | 7 characters | a plus sign goes in `<span class="plus">`; the label says what it counts and over what period |
| Pill label | 2 or 3 words | the action, e.g. Read the post, See the role, Register |

## What each kind needs from the source

- **Announcement:** the thing, in the person's words, and the link it points to. A pill only when
  there is a real place to go.
- **Quote:** the testimonial, the speaker's name, role and company. If the quote comes from
  `testimonials.md`, copy it exactly and say which one in the reply.
- **Number:** the figure as the source writes it, its period, and the source line ("Per the Studio1
  website", or the case study name). Never two case studies' numbers on one card.
- **Hiring:** the role title and only the details a founder gave. The careers page is the call to
  action. Say "Waiting on a founder" in the reply for anything left blank.
- **Event:** the date, place or "online", and the registration link as given. Never infer a date.

## Orange and devices

- Quote and number cards carry the selection frame, its layer tag (kebab-case, named for the card,
  e.g. `quote-card`) and an ink cursor. The number's plus is the second orange thing.
- Announcement, hiring and event cards carry no frame: the orange is the headline keyword and the
  circle in the pill.
- The paper grain and grid are on every card. Two or three "design file" devices at most.

## Not on a card

A second message, a URL that nobody supplied, a hashtag, an emoji, a stock photo, a generated
person, another company's logo that is not a public Studio1 client's supplied file, a price or a
deal value (unless a founder typed it in this thread).
