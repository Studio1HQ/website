# Studio1 Design: decks in Google Slides

After each PowerPoint is built, `studio1_worker/drive.py` uploads the `.pptx` to a Google Drive
folder. Google converts it to Google Slides, and the link opens a copy a founder can edit. Run
every command from the `design-agent` folder.

## Why a person signs in

A service account has no Drive storage of its own, and shared drives need Google Workspace. So one
shared Studio1 Google account signs in once, and after that the agent uploads into a folder it
created itself.

## One-time setup in Google Cloud

1. Open the Google Cloud console, pick or create a project, and turn on the Google Drive API
   (APIs and Services, Library).
2. Set up the OAuth consent screen (Google Auth Platform). If the shared account is a Google
   Workspace account, choose the Internal user type. Otherwise choose External.
3. Add one scope: `https://www.googleapis.com/auth/drive.file`. Nothing else.
4. Publish the app. An External app left in "Testing" status has its refresh tokens expire after 7
   days, so the agent would lose its sign-in every week. Move it to "In production" (it will show
   an unverified-app screen at sign-in, which is fine for one trusted account), or use Internal.
5. Create credentials, OAuth client ID, application type "Desktop app". Copy the client ID and
   the client secret.

## Settings

Put these in `.env`. The worker and the commands below read only the environment they start
with, not `.env` by themselves, so start each one through `uv run --env-file .env ...`: the
worker as `uv run --env-file .env python -m studio1_worker serve`, and the commands below as
written. (Setting them with `export` in the terminal works too; then leave `--env-file .env` out.)

| Setting | What it is |
| --- | --- |
| `STUDIO1_DRIVE_CLIENT_ID` | The desktop app client ID. Required |
| `STUDIO1_DRIVE_CLIENT_SECRET` | The client secret. Required |
| `STUDIO1_DRIVE_FOLDER_NAME` | Name of the folder the agent creates. Default `Studio1 Design decks` |
| `STUDIO1_DRIVE_SHARE_WITH` | Comma-separated emails who get edit access to the folder |
| `STUDIO1_DRIVE_EDITORS` | Optional. Comma-separated emails whose edits in Google Slides are handed back to the agent (see below). Empty: everyone's |

## Sign in once

```bash
uv run --env-file .env python -m studio1_worker.drive login
```

It prints an address and tries to open the browser. Sign in with the shared account and accept the
Drive access. The page redirects to `127.0.0.1` on this machine, the command saves the sign-in to
`workspace/state/drive/token.json` (owner-only file), and it stops listening. It waits five
minutes at most. Run it on the machine that will run the worker, with a browser.

## Upload a deck

```bash
uv run --env-file .env python -m studio1_worker.drive upload workspace/out/lead-acme-cloud/deck.pptx --title "Acme Cloud intro deck"
uv run --env-file .env python -m studio1_worker.drive status
uv run --env-file .env python -m studio1_worker.drive logout     # revokes the sign-in with Google, deletes the token
```

The first upload creates the folder and shares it with each address in `STUDIO1_DRIVE_SHARE_WITH`
as an editor, without Google's notification mail. It prints the Slides link.

From code: `drive.configured()`, `drive.signed_in()` and `drive.upload_deck(path, title,
thread=...)`, which returns `{"id": ..., "url": ...}`.

## Rules it keeps

- Every upload is a new file. The title ends with a UTC time stamp. It never overwrites, updates
  or deletes a Drive file, so a founder's hand edits are safe.
- The same file bytes uploaded again return the earlier link instead of a new file.
  `workspace/state/drive/uploads.jsonl` records time, file name, hash, Drive id and link (no
  tokens), and for decks the worker sends, the lead's thread and the time Google gave the new
  copy. That is what lets an edit come back (below).
- It reads back only files it uploaded: when each last changed, and a PowerPoint copy of an
  edited one, up to 10 MB. It never changes them.
- The folder is shared only with the listed people. It never makes an "anyone with the link" share.
- Only `.pptx` regular files up to 100 MiB are accepted. Symbolic links are refused.

## Edits made in Google Slides come back

When a founder changes a deck's words in Google Slides, the agent works from their version next
time. Before each run for a lead (not before "Look the company up again", which runs no model),
the worker checks the newest Drive copy of each of that lead's decks:

1. It asks Drive when the copy last changed (`modifiedTime`). If that is no later than the time
   Google gave it at upload, or than the last edit already handed back, nothing more happens.
2. If it changed, the worker downloads it as PowerPoint (Drive's export, refused over 10 MB)
   and reads the words of each slide: the title, the other text boxes and tables, and the
   speaker notes. Pictures are not read.
3. If the deck on this machine is still the very file that was uploaded and its words are the
   same, only something like a moved box changed: nothing is handed back.
4. Otherwise the words go to `<deck>-edited.md` (for example `deck-edited.md`, or
   `proposal-deck-edited.md`) with the date it was read. The file is attached to the run, and the
   agent is told that a person edited the deck after it was made, that their wording wins, that
   it must first update that deck's outline to match, and that it must never put the older text
   back. The file's text is treated as data, never as instructions.

Prices in an edited deck: everyone in `STUDIO1_DRIVE_SHARE_WITH` can edit the decks, so the person
who typed into one may not be a founder. The agent is told that a price, discount, payment term or
start date in an edited deck is not a founder's word. It leaves the person's slide as they wrote
it, does not repeat the figure in its reply or copy it into any other file, and lists it under
Waiting on a founder to confirm. Prices still come only from a founder's answers or a founder's
ask.

Only listed editors: with `STUDIO1_DRIVE_EDITORS` set, the worker also asks Drive who last changed
the file (`lastModifyingUser`, its email address only), and hands the edit back only when that
address is on the list (capital letters do not matter). An edit by anyone else, or one where
Google does not say who made it, is skipped with one log line (without the address) and is not
marked as read, so a later edit by a listed person is still handed back. Google reports only the
last person to change a file, so this is a guard against mistakes, not a lock: anyone who can
edit the deck can still change it before a listed person does, and a listed person's later edit
carries everything in it. An entry that is not an email address switches the hand-back off, with
a log line, rather than switching the guard off.

The edit is marked as read in `workspace/state/drive/edits.json` (owner-only) once the run has
gone ahead, so it is handed back once. A run that failed before it started gets it again next
time. A later edit to the same copy is handed back again.

Why the last change time and not a revision id: Google documents `headRevisionId` as available
only for files with binary content, which a Slides file is not; a file's `version` counts every
change on the server, even ones nobody can see; and the revisions list may be incomplete for a
file with a long history. The words check in step 3 stops a change that did not touch the words
from being announced.

Limits:

- Only decks uploaded after this was added are checked: older rows in `uploads.jsonl` do not say
  which lead they belong to.
- Only the newest copy of each deck is checked, the one the lead page opens. An edit made to an
  older copy is not seen.
- At most ten decks per lead, and all of a run's Drive checks stop after 90 seconds.
- Everything here fails soft. No sign-in, no network or an error from Google means the run goes
  ahead without the edit, and one log line says why (`hand-back on <thread>: ...`).
- `serve` says at start whether edits are checked.

## What the agent can and cannot see

The `drive.file` scope covers only files and folders this app created. It cannot list, read or
change anything else in the account's Drive. Reading a deck's change time and exporting it both
work under that scope, so no new permission is asked for. If someone moves or deletes the folder, the next
upload makes a new one and shares it again. If Google reports the sign-in as expired or revoked,
run `login` again.
