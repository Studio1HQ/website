# Docs and DX audit pitch

## When to use
- "Review our docs", onboarding drop-off, confusing quickstart, README that is not converting.
- Before a launch, or after a launch that brought visitors who did not try the product.
- Docs that mix several journeys (SDK, API, gateway) in one path.

## The pitch in one line
We'll walk your README, docs and onboarding like a new developer, show what we found with
screenshots, and fix the highest-impact pages with you.

Section order: Areas in focus (README, docs, onboarding) / Findings, numbered, each with a screenshot
and a suggested rewrite / A reference example / Fix plan / What you'll do / Timeline / Case studies.

## Where we can help
- We found the README opens with `<detail>` before what the product does, so we'll rewrite the introduction and section names.
- We found a link to `<page>` that does not resolve, so we'll fix it and add a link check.
- We found the architecture is text only, so we'll draw a diagram of the flow.
- We found the quickstart mixes `<journey A>` and `<journey B>`, so we'll split it into two short paths.
- We found large media files that load slowly, so we'll replace them with lighter formats.
- We found API pages without a working example, so we'll add runnable snippets checked against the product.

## What we'll write / make
| Type | Example titles | Goes to |
| --- | --- | --- |
| Audit report | "`<product>` README, docs and onboarding: findings and fixes" | your team |
| Rewrite | "Quickstart: `<product>` in `<n>` minutes" | docs |
| Cookbook or example | "`<use case>` cookbook for `<product>`" | docs, repo |
| Diagram | "How `<product>` works: request to result" | README, docs |
| Information architecture | "Learn, Guides, Reference: a map for `<product>`" | docs |

## How it helps you
- New developers reach a first working result faster.
- Support questions that repeat become pages.
- Each finding is specific, with a suggested fix you can accept or edit.
- Journeys are clearer, so fewer people give up before trying.

## What you'll do
- Give docs and repo access, and a contact for questions.
- Review findings and tell us which fixes to make.
- Tell us who the first user is and what "first success" means.

## Pilot shape
- Audit: README, docs and onboarding with screenshots. [areas: founder to fill]
- Fix: highest-impact pages rewritten with you. [pages: founder to fill]
- Follow-up: recheck after changes. [date: founder to fill]
- Pricing: [founder to fill].

## Success measures and reporting
- Findings fixed against findings raised; broken links and failed snippets at zero.
- Time to first working request or first successful run, from tracking you set up with us.
- Signup-to-activation and support-question trends after the changes.
- A short written summary with a before and after view.

## Case studies that fit
Ranked best first from the service map in `studio1_pptx/presets.toml` (`[services."Developer Documentation & DX Audits"]`), which is the source of truth. The snippet is the one the deck shows for this service; a deck with no `case_studies` in its outline takes the first three, and you may name your own.
- `litellm`: Docs revamp: SDK and Gateway quickstarts, zero to first working request in minutes.
- `corsair`: Onboarding audits of the hosted app, docs and first-run flow.
- `openlore`: DX audit of the README, install and docs, with recommendations shipped by the founders.
- `ittybit`: Cookbooks and code examples checked against the product.
