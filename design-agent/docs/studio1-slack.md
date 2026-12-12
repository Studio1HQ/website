# Studio1 Design: Slack

Two channels, one Slack app called Studio1 Design:

- `#leads`, a private channel. Each inbound lead gets one thread, and so does each Outreach
  prospect the agent works on. The worker posts there after every step the agent finishes or
  fails, and a founder can ask the agent for something, or hand over call notes or answers, by
  replying in a lead's thread. Every Monday the worker also posts the pipeline review there.
- `#design-requests`. Mention the bot with a design ask and it works on it in the thread, as the
  template's Slack app always has.

Run every command below from the `design-agent` folder.

## 1. Create the app

1. Open [api.slack.com/apps](https://api.slack.com/apps), choose **Create New App**, then
   **From a manifest**, and pick the Studio1 workspace.
2. Switch the format to YAML and paste everything in `config/slack-manifest.studio1.yaml`. Choose
   **Next**, then **Create**.
3. On **Basic Information**, find **App-Level Tokens** and choose **Generate Token and Scopes**.
   Name it `socket`, add the scope `connections:write`, and choose **Generate**. Copy the token
   that starts with `xapp-`. This is the app token.
4. Open **Install App** in the menu on the left, choose **Install to Workspace**, then **Allow**.
   Copy the **Bot User OAuth Token**, which starts with `xoxb-`. This is the bot token.

## 2. Put the two tokens in `.env`

Open the `.env` file in this folder (copy `.env.example` to `.env` if there is none) and fill in:

```bash
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...
```

`.env` never goes into git. Never paste a token into Slack, a document, a ticket or a chat.

## 3. Create `#leads` and invite the bot

1. In Slack, create a channel called `leads` and turn on **Make private**.
2. Add only the people who may see leads. Everyone in the channel can read every lead thread.
3. In `#leads`, send `/invite @Studio1 Design`.
4. Invite the bot to `#design-requests` the same way.

Do not share `#leads` with another company (Slack Connect). The worker checks, and posts nothing
to a channel that is public or shared outside Studio1.

## 4. Find the ids and put them in `.env`

- **The channel id.** Open `#leads`, click the channel name at the top, and scroll to the bottom
  of the **About** tab. The id starts with `C`. Copy it.
- **A founder's member id.** Click the founder's name or photo, open their profile, choose the
  three dots (**More**), then **Copy member ID**. It starts with `U`.

Add these lines to `.env` (they are also in `config/studio1.env.example`). Separate several
member ids with commas.

```bash
STUDIO1_SLACK_LEADS_CHANNEL=C0EXAMPLE1
STUDIO1_SLACK_FOUNDERS=U0EXAMPLE1,U0EXAMPLE2
STUDIO1_DASHBOARD_URL=https://dashboard.studio1hq.com
```

The Slack app also needs the three dashboard database settings the worker uses
(`STUDIO1_SUPABASE_URL`, `STUDIO1_SUPABASE_APIKEY`, `STUDIO1_SUPABASE_WORKER_JWT`), so it can queue
asks, notes and answers. See "Running from the dashboard queue" in [STUDIO1.md](../STUDIO1.md).

## 5. Start it

Two programs, each in its own terminal window:

```bash
uv run --env-file .env python -m studio1_worker serve    # the worker: runs events, posts to #leads
uv run --env-file .env python -m studio1_worker slack    # the Slack app: design asks and hand-over
```

`--env-file .env` reads the settings from `.env`. Leave it out if you set them in the terminal
instead.

What the first lines say:

- The worker: `slack: lead updates go to channel C...`, or `slack: lead updates are off (...)` with
  the reason, for example the channel is public or the bot is not in it.
- The Slack app: `slack: lead threads in channel C..., 2 founders, database set`, or why lead
  threads are off.

Run the Slack app in only one place, and never beside `design-agent slack` or the self-host
`--profile slack` service: Slack hands each message to just one of them, so the others would miss
messages at random.

## 6. Test it

Each test that reaches the agent starts a real run, which costs money. Use a test lead.

1. **A design ask.** In `#design-requests`, send `@Studio1 Design a 1200x630 card that says
   hello`. It answers in the thread.
2. **A lead thread.** On the dashboard, add a test lead. When the worker starts on it, `#leads`
   shows a card with the company, how it reached us, what they asked for and an **Open the lead
   page** button. Replies follow in its thread: what the company does once it has been looked up,
   then, when the run is done, the brief's "At a glance" lines, **Open the research** and **Open
   the deck** buttons and the three lists.
3. **An ask.** In the lead's thread, reply `@Studio1 Design make the cover headline shorter`. The
   bot answers "Queued: your ask. The result will post here." When the worker is done, the result
   appears in the same thread.
4. **Hand-over.** Move the test lead to **Call booked** on the dashboard. In its thread, reply
   `@Studio1 Design notes: test notes from the call`. The bot answers "Queued: call notes. The
   result will post here."
5. **Help.** In the thread, send just `@Studio1 Design`. It explains the three ways to use it and
   links the lead page. Nothing is queued.

## Asking and handing over

In a lead's thread, one message that mentions the bot. What follows the mention decides what it
is:

```text
@Studio1 Design on slide 4, lead with the ranking result
@Studio1 Design notes: what we heard on the call ...
@Studio1 Design answers: price, scope and start date ...
```

- Plain words are an **ask**: the agent does what you wrote on this lead's thread, such as changing
  a slide, redoing a section, or making a proposal, one-pager or report for this lead. Up to
  2,000 characters. Asks from Slack count as a founder's, so they may set prices and dates.
- `notes:` sends call notes. `answers:` sends your answers to the questions under "Waiting on a
  founder". Capital letters are fine. Up to 10,000 characters.
- Only the founders listed in `STUDIO1_SLACK_FOUNDERS` can do this. Anyone else gets a polite no.
- It works only in a thread the bot started for a lead. A mention anywhere else in `#leads`
  queues nothing.
- The lead must be at a stage where the dashboard allows it. An ask works at every stage but Won
  and Lost; notes and answers need **Call booked** or **Proposal**. Otherwise the bot says why and
  queues nothing.
- Only these three can be sent from Slack. A follow-up that came due is queued by the dashboard's
  daily job, and "Look the company up again" is on the lead page's menu. Typing either name in
  the thread just sends it as an ask.
- Each message is sent once. Editing it later does not send it again. Attached files are not
  read: paste the text into the message.
- Messages that do not mention the bot are ignored, so founders can talk in the thread.

## Mail the sorter is not sure about

The sorter makes a lead on its own only when the mail asks for our work and comes from the
company's own domain. If such a mail doesn't name the company, the company is named after its
website. Any other mail that could be a lead waits for a founder. That covers:

- a sender on Gmail or another free mail service;
- a mail that names a different website from the one it was sent from;
- a company name that doesn't look like the sender's domain, such as an agency writing for a
  client;
- a mail the model couldn't decide on.

For each one the worker works out which company it most likely is. It checks the website the mail
names or links, then the sender's own domain. If the mail gives only a name, it runs one web
search. It then posts a question of its own in `#leads`: who wrote, what they asked for, the guess
and why, and any other sites the mail shows. The guess is also added to the mail's reason on the
dashboard's review list.

Answer in that message's thread. No mention is needed:

```text
yes                      make the guessed company a lead and start its research
acme.dev                 the company is this one instead (or: Acme Labs, acmelabs.io)
no                       not a lead
```

- After `yes` or a website, the lead is made, its research starts, and the research posts in the
  same thread. The question's message changes to show who decided.
- If that company is already a lead, the mail is added to it and nothing new starts. If it is in
  Outreach or Clients, nothing changes and the bot says so.
- `no` puts the mail in the dashboard's skipped mail, where it stays for 15 days.
- Only the founders in `STUDIO1_SLACK_FOUNDERS` can answer. Other replies in the thread are left
  alone, so founders can talk it over first. A question (anything with `?`), two websites, or a
  long message is not read as an answer. Mention the bot to see how to answer.
- The same mail is on the dashboard's review list. Whichever answer comes first decides it, and a
  later one is told it was already decided. There, **Lead** opens a short form with the company's
  name and website, filled in from the guess (or a verified sender's own domain), to check before
  the lead is made. Research then starts only if "start research for mail" is on in the agent
  settings; a founder's `yes` in Slack always starts it.

Sales pitches, job asks, sponsorship asks and unproven replies from a lead's address stay on the
dashboard's review list, without a question in Slack.

## Outreach prospects

A prospect (a company we reach out to) gets its own thread the first time the agent works on it:
a "Prospect kit" from the company's Outreach page, or a "Checked for signals" that found
something new. The first message says it is an Outreach prospect, and every link in the thread
opens the company's Outreach page, not the Inbound one.

A signal check that found nothing new is not posted, so the daily checks do not fill the channel.
Nor is a check that was refused: the company is no longer watched, it was already checked twice
today, or the month's spending limit is reached. A check that failed for any other reason is
posted with its reason, like any step.

Asks, notes and answers from Slack are for inbound leads only. In a prospect's thread the bot
answers that it is not an inbound lead and queues nothing; use the Outreach page instead.

## The Monday pipeline review

Every Monday the dashboard prepares a short review of the pipeline, and the worker posts it as
one message at the top of `#leads` (not in a thread), with a link to the dashboard's GTM page:

- **No next step**: open leads with nothing queued, nothing waiting on a founder and no follow-up
  date.
- **Waiting a while**: open leads still waiting on something five or more days after the agent's
  last step.
- **Waiting on a founder**: how many, and the oldest few.
- **Drafts and files to approve**: counts only.

Each part shows at most eight company names. It never shows mail text, amounts or anyone's email
address: the worker checks every line again before posting, hides anything that looks like an
amount, and shows the rest as plain text, so nothing in it can ping people or open a link.

What happens to each review is on the dashboard:

- **Posted**: it is in `#leads`.
- **Failed**: Slack refused it or did not answer. The short reason is shown, such as
  `Slack said not_in_channel` (invite the bot again).
- **Skipped**: the review was still waiting two days after it was made, for example because no
  worker with Slack set up was running. A late review is skipped, never posted late: the next
  Monday brings a fresh one. A worker without Slack leaves reviews alone, so it cannot cancel one
  that the worker with Slack would post.

The worker looks for a review between steps, at most every five minutes, so a review can wait
behind a long step. Nothing else needs setting up: it uses the same bot, channel and dashboard
address as the lead threads.

## What gets posted, and what never does

Posted in `#leads`:

- Once per company: the company name, how it reached us (booked a call, or wrote by email) or
  that it is an Outreach prospect, and a link to its page.
- For every finished step: its name, such as "Call notes added", "Asked the agent", "Follow-up
  was due", "Looked the company up again", "Prospect kit" or "Checked for signals", and the three
  lists: Done, Waiting on a founder, Next. Amounts of money in the lists show as `[amount hidden]`.
- For every failed step: its name and the short reason.
- On Mondays, the pipeline review (above).
- For a held mail that could be a lead: who wrote, the subject, a short excerpt with amounts
  hidden, and the guess at the company (above).

Never posted:

- The agent's report, drafts, asks, call notes, answers or prices, and what a step spent. Open
  the lead page for those (spend is shown to founders only). A draft waits on the dashboard for a
  founder to approve; nothing is ever sent from Slack or from the agent.
- Anything that pings people or opens a link. Company names and list items come from outside
  Studio1, so they are shown as plain text: an `@channel` or a link inside them does nothing.

The Slack app never runs the agent in `#leads` itself. It only queues the asks, notes and answers
a founder sends, and a founder's answer to a mail question, and the worker runs them one at a
time, as it does for the dashboard.

The worker remembers which thread belongs to which lead in `workspace/state/slack/leads.json`. If
that file is deleted, or the channel id changes, the next step for each lead starts a new thread.

## Turn it off

- **Stop the posts in `#leads`.** Empty `STUDIO1_SLACK_LEADS_CHANNEL=` in `.env` and restart the
  worker. It then works exactly as it did before Slack. Monday reviews wait, and are skipped two
  days after they were made.
- **Stop asks and hand-over only.** Empty `STUDIO1_SLACK_FOUNDERS=` and restart the Slack app.
- **Stop the Slack app.** Press Ctrl+C in its terminal.
- **Remove the app.** On [api.slack.com/apps](https://api.slack.com/apps), open Studio1 Design,
  then **Basic Information**, **Delete App**. Both tokens stop working at once.
- **A token leaked.** For the bot token, open **OAuth & Permissions**, revoke the tokens, then
  reinstall the app and put the new token in `.env`. For the app token, revoke it under
  **App-Level Tokens** and generate a new one.
