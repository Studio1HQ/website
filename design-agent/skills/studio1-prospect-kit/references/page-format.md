# Prospect page copy format

`kit/copy.md` holds every word on the page. Each line carries its source in brackets, which never
goes on the page. `kit/facts.md` holds what we read about the company, one fact a line.

## facts.md

```
- <one plain fact about the company> | <link> | read <YYYY-MM-DD>
```

Only facts about the company: its product, docs, blog, repository, releases, launches, funding as
the company or the press reported it, and roles it is hiring for (the role title only). Never a
fact about a person. A fact without a link is not written here, and so cannot reach the page.

## copy.md

```
# What We Would Do for <Company>   [title]

Prepared for <Company> by Studio1 · <Month YYYY>   [prepared line]

## What we noticed
- <a fact, in plain words>   [facts.md, <link>]
- <a fact>   [facts.md, <link>]

## What we would do
01 <Short Title in Title Case>
<one or two lines: what we would make, and which noticed fact it answers>   [services.md, <service heading>]
02 <Short Title>
<one or two lines>   [services.md, <service heading>]

## Proof from our work
- <number as written>: <what it measures>, <Client if the words above do not name it>   [case-studies/<slug>.md, Headline numbers]
- <number as written>: <what it measures>   [case-studies/<slug>.md, Headline numbers]

## Next step
<one sentence: a short call to go through this page>   [request]

studio1hq.com   [Studio1 site]
```

## Limits

- Title one line, at most 50 characters. It names the company as the request or its own site
  writes it.
- What we noticed: two to four lines, one sentence each. Their source link is printed small under
  the block as plain text.
- What we would do: two or three items. Each answers a line in What we noticed. No counts, dates,
  targets or prices.
- Proof: two or three numbers in all, from one or two public case studies, copied as written with
  their qualifier, the client named in each line. A study with no headline numbers gives one
  outcome bullet instead. Never round, merge two studies' numbers or add one of your own.
- Next step: one sentence. No price, no free offer, no deadline.
- No tables. No competitor of theirs. No client but the ones in the proof. No quote unless it is a
  whole sentence from `testimonials.md`, never edited, with no dash or exclamation mark.
- Order on the page is the order above. Body at least 10 pt on paper: if it does not fit the 7.0 by
  9.8 inch box, cut words, not size, and never drop the proof.

## Example

[example-kit.md](example-kit.md) shows the facts, the copy and both drafts for a made-up company.
A test checks that every proof figure in it is in the pack and that both drafts are in the draft
file format.
