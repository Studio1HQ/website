# Questions per section

Each helper answers the sections its brief names, by the rules in [helper-rules.md](helper-rules.md).
Findings go in `research/<section>.md` as bullets: the claim, the figure, the link, the year. Say
"not found" rather than guess.

## A. The company, and what they asked

- What the product is, in one plain sentence, and who pays for it. Main products by name.
- What they asked us for, quoted from the lead's message, and which Studio1 service in
  `references/services.md` it maps to. "Not stated" when the message does not say.
- Stage and funding: rounds, amounts, dates, lead investors, from the company or a press release.
- Team size now, and the rough trend (careers page, public profiles). Say how you counted.
- Recent launches in the last 12 months: name, date, link.
- Who their developers are: the language, stack or job they have; where they gather; what the
  docs and examples assume they know.
- Where they sell, only when the site names countries, regions or currencies.

The worker's company profile (in the prompt) already holds the tagline, products, links, funding
news, launches and GitHub facts it found. Start from it; search only for what it lacks.

## B. The market, in three lines (search results only, no pages opened)

- The category name people search for, and the neighbouring categories.
- One or two market figures, each with the report, publisher and year, when a search result
  states them. Show both when they differ; never pick the middle. "Not found" is fine.
- What is changing for this category this year, with a link.

## C. Competitors (the four the lead named, and up to two more you find)

- For each: one line of positioning in their words, who it is for.
- How they are doing: the latest funding round from their own announcement or press (amount,
  date), GitHub stars of the main repository (`lookup_company`), team size if public.
- What they launched in the last six months: name, date, link.
- Public pricing: plan names and limits as published; no pricing means "not public".
- Add a competitor only when buyers compare it with the company: an "alternatives" page, a
  review site's comparison, or the company's own comparison page. Say which.

## D. What they publish and where (the company and the four competitors)

Run the router's `content_inventory` and `distribution` on each homepage (pass the company name).
Their numbers are the numbers: copy them with their `method` and the date, never recount by eye.
Neither tool counts against the page budget. When `window_complete` is false, or a channel's `note`
says "at least", write "at least N". Then, for each company:

- Blog: posts in the last 30 and 90 days, months with no post in the last 12, the type tally
  (tutorial, comparison, announcement, customer, research, changelog). The tally is "by title";
  say so.
- What they write about: the themes in the latest titles, in your words, with two example titles
  and links each.
- Comparison pages, customer stories and a learn or docs hub: the section counts.
- Distribution, from `distribution.channels`: for each channel `found`, `url`, `last_90 / last_365`
  and the newest item. Channels: blog, engineering blog, cookbook, changelog, docs, newsletter,
  DEV, Hashnode, Medium, Substack, beehiiv, YouTube, GitHub, Hacker News, Reddit, Product Hunt, X,
  LinkedIn, Discord. X, LinkedIn and Discord are "linked, not counted"; Reddit and Product Hunt
  may be web search results, also not counted. `summary` says where they are active and where not.
- The channel the lead asked about, in depth (one page opened per company at most):
  - blog or content: series, authors (engineers or marketers), code in posts, a newsletter;
  - GitHub: main repository stars, README quality, examples repo, release cadence;
  - launch: their last three launches, where they posted them, how they were received;
  - docs: quickstart length, examples, an AI-friendly docs file (`llms.txt`);
  - video: channel, uploads in the last 90 days, typical views.

If `content_inventory` returns no counts for a site, open its blog index once, count the posts with
dates in the last 90 days, and write "counted from the blog index" beside the number. If
`distribution` missed a channel a person would find in a minute (a YouTube channel, a DEV org),
one search for it is fine; write the link and "found by search, not counted".

The brief's "Where everyone publishes" section is these results, channels by companies.

## E. What the company is not doing (drafted by the brief writer, from C and D)

- Each gap is one line with numbers on both sides and the links: "Competitor X published 11
  tutorials in 90 days; the company published 2 (content_inventory, 4 Dec 2026)".
- Only gaps the evidence shows. A channel nobody in the set uses is not a gap.
- Rank them by how close they are to what the lead asked for.

## F. Where we can help: the pitch (drafted by the brief writer, checked by the lead)

The founders do not want to be taught what they or their competitors do. C, D and E stay in the
brief as evidence; F is what the deck says, and each part uses the deck outline's field names and
limits (`skills/studio1-pitch-deck/references/proposal-outline.schema.json` refuses longer
strings). Write them as a JSON-shaped list in the brief so the deck step copies them.

- **Where we can help** (`actions`, 2 to 3): `found` (one clause, at most 90 characters; the slide prints
  "We found" before it, so don't repeat it), `action` (at most 64, what we will do), `how` (at most 120, one line). Each `found` rests
  on a number or a link from C, D or E, cited [n] in the brief.
- **What we would write or make** (`make`, 3 to 6): `name` (at most 28, the kind of piece),
  `example` (at most 64, a title or deliverable specific to this company), `where` (at most 36,
  the channel).
- **How it helps them** (`benefits`, exactly 3): `headline` (at most 48) and `line` (at most 120).
  No digits, no currency signs, no promised numbers.
- **The service**: a heading from `skills/studio1-context/references/services.md` that answers the
  ask.
- **The pilot** (`pilot`, 2 to 3 tracks): `name` (at most 28), `line` (at most 72), 0 to 3
  bullets (at most 40 each). Tied to a gap in E. No prices, counts or dates; a founder adds those.
- **Case studies**: the first three under "Case studies that fit" in the service's pitch file
  (`skills/studio1-pitch-deck/references/pitches/`), each with its snippet for that service. Name others only when the company gives a reason the map
  can't see (a client in its category, a competitor among the picks), with one line on why.
  Numbers only from `skills/studio1-context`.
- **Conflict**: any current Studio1 client that competes with the company, or the company itself as
  a current client. Say "none found in `references/clients.md`" when there is none.

## Sources

The brief ends with a numbered list: `1. <title or what it supports>, <year>, https://...`. Every
link used anywhere in the brief is in it exactly once, as a full https URL; text cites [n]. Tool
results count as sources: the `distribution` and `content_inventory` pages they read, with the
date run.

## G. Who we are meeting

Only when the request names a person from the lead's side. Never look for people the request did not
name. The questions:

- Their current role at this company, from the company's team page or their own public profile.
- Their public professional background: talks, posts or repositories of their own, with the link
  and year for each.
- Five lines at most, each with its source. Say "Not found" rather than guess.
- Strictly professional and public. Leave out family, home, age, health, politics, religion,
  personal social accounts, home or personal contact details and photos.
- If more than one person fits the name, report "Unclear which person is meant" and stop.
