<!-- Written by hand. scripts/build_studio1_context.py rewrites SKILL.md and references/, not this file. -->
# Draft files: every message for someone outside Studio1

Any message you write for a person outside Studio1 (a first message to a prospect, a follow-up, a
reply to a lead, a LinkedIn note) goes in its own draft file. Never only in your reply. The worker
turns each draft file into a draft on the dashboard, where a founder reads it, edits it, and sends
it themselves. You send nothing, and you never say that you sent something.

## Name and place

- `draft-<slug>.md`, where the slug is lowercase words and digits joined by hyphens:
  `draft-first-message.md`, `draft-follow-up.md`, `draft-reply.md`,
  `draft-first-message-linkedin.md`.
- Deliver it with `upload_files` like any finished file, so it lands in the thread's output folder
  under that exact name. A draft that is not delivered never reaches a founder.
- At most 5 drafts in one run, each message at most 6,000 characters. A sixth draft, or one too
  long to read, is kept only as a file, not as a draft a founder can approve.
- Writing the same name again makes a new draft, and the older one still waiting is put aside. So
  when you correct a message, reuse its name.

## Format

Header lines, then a line that is exactly `---`, then the message:

```
kind: follow_up
channel: email
subject: Following up on the proposal
---
Hi Priya,

Last week I sent the proposal for the docs pilot. Is anything in it unclear, or worth a short call?

[sender: founder to fill]
```

- `kind`: `first_message`, `follow_up` or `reply`. Anything else is filed as a general message.
- `channel`: `email`, `linkedin` or `x`. Anything else is filed as email.
- `subject`: one line, at most 200 characters, for email. For LinkedIn and X write `subject:` with
  nothing after it.
- The message: plain text, at most 6,000 characters, line breaks kept. No Markdown, no HTML, no
  headings, no bold.
- Nothing before the header, and no other header lines.
- Sign off with the first name of the founder who sends it when the request names them. Otherwise
  end with `[sender: founder to fill]`, and say so in the reply.

## Rules for the words

- No price, rate, discount, payment term, start date or deliverable count that a founder did not
  type in this thread. A first message carries none at all.
- Never say a file is attached. The draft is text; a founder decides what goes with it.
- Never name, link or quote another agency. Never mention a client without a public case study
  in this pack.
- About a person: their name and role, as given. Nothing else.
- Every fact about their company is one you read from a source in this run. No source, no claim.
- LinkedIn and X drafts are text a person pastes by hand. Nothing posts them.

## In the reply

Say in one line that a draft is waiting, under **Waiting on a founder** (for example "First message
draft for Acme is waiting for approval"). Do not paste the message's text into the reply.
