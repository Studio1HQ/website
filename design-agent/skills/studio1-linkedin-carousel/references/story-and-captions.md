# Story, outline and caption

## Find the story

1. Look in the source for a real company, a real number, or a before and after. "One post, 74.7K
   views, 55.6K from Google" beats "Six tips for DEV posts".
2. State it in one sentence a stranger could repeat. If it needs two, make two carousels.
3. The cover is that sentence at its sharpest, with the tension left open. The pages resolve it. The
   last page asks for one thing.
4. Read the headlines alone, top to bottom. If they do not make the argument, rewrite them before any
   layout work.

## outline.md

```
Story: <one sentence>
Source: <post title or case study slug>

## 01 Cover
- layout: cover
- headline: the lines as they appear, keyword marked *like this*
- support: one sentence
- source: <section of the post or context file>

## 02 <what this page says>
- layout: number | compare | steps | quote | code | list | screenshot
- headline / support / visual content
- source: where each fact is
```

Cut a page whose fact has no source line. A claim from outside the source is not used; ask a founder
instead. Case-study numbers come from `skills/studio1-context/references/case-studies/<slug>.md` with
the client named beside each. Never merge two case studies' numbers.

## The caption

`carousel/caption.md` holds three things.

**LinkedIn post.** The story in text, so it works even if nobody swipes.

- Lines one and two are the hook, under about 200 characters, so they show before "see more": a
  specific company, number or tension.
- Then short lines, one sentence each, a blank line between beats. 90 to 160 words in all.
- The arc: the hook, what happened, the turn, the lesson in one line.
- End with a line that points at the carousel or asks one question.
- No link in the post. No hashtags, or at most two at the very end (the brand's limit is three).
- Plain words, no emoji, no exclamation marks, no em or en dashes, no hype words. Studio1 is "we";
  the reader is "you".

**Document title.** Two to four words, shown above the PDF on LinkedIn.

**First comment.** The post's address on studio1hq.com, with a short lead-in such as "Full guide:".
The link goes here because LinkedIn shows posts with outbound links to fewer people.

Run `brand-lint.mjs --copy` on the file before delivery.
