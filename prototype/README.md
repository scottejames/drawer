# Prototype, round 9 (inference only)

A clickable prototype with fake data. There is no build step and no network. Open `index.html` straight from disk (`file://`). It is designed for a phone (390x844); the desk layout is for 1280x800. Round 8 is kept in `.sim-output/r8-snapshot/`.

Round 9 tests **one metaphor for adding a line**: the kind is inferred from limited context, with nothing to pick. Scott said: "commit to one metaphor … I like the infer from LIMITED context". See `docs/rounds/inference-only-proposal.md` and its Lead's synthesis. Principle 19 still holds: the meaning is worked out once, shown in a live label, then stored as fields. Nothing re-reads the words later.

## + Add a line
- **One box and a live label** that says exactly what will be saved, on one line:
  - "Date: Fri 18 Dec 2026 · Jo to do"
  - "Waiting on: Dan"
  - "Heading: Garages"
  - "Tick (like the rest of Ideas)"
  - "Plain (like the rest of References)"
  - "Plain · Izzy can't see this page"
  - "… · in the past"
- **Cues**, in this order, all in plain code:
  1. **Date**: the strict reader. A day plus a month name, or d/m/yyyy with the year in full. UK order. No bare numbers ("24/7", "10/12", "9.40"), no relative words, and two dates give none. A weekday that doesn't match is flagged.
     - With no year, the nearest date: this year, unless that was more than about 6 months ago.
     - The words are kept exactly as typed; the date is stored beside them.
     - A date beats everything below it ("Ring Priya back Thu 17 Dec" is a Date).
  2. **Waiting on**: "waiting on X" or "waiting for X" at the start. The prefix goes and X is stored.
  3. **Someone's to do**: "@Jo" anywhere (stripped) or "Jo to …" at the start (kept), only for Members who can see the page. With nothing else, it's a Tick.
  4. **Heading**: one to four words ending in ":" with nothing after.
  5. **The section** it is going into. At least 3 Tick or Plain lines and a strict majority decides. Ties, near-empty sections and "Top of the page" say nothing. The label names the section when it decides ("Tick (like the rest of Ideas)"), or when it overrules the verb list. **One change from the brief**: done ticks don't count (see "My calls" below). `SECTION_COUNTS_DONE` in `app.js` switches this back.
  6. **Verb list**, only when the section says nothing: a first word from call, ring, phone, text, email, buy, get, collect, pick up, send, pay, take, bring, pack, fix, ask, chase, print, fill in, renew, cancel or return, followed by a word. Book, order and check are not on the list.
  - Otherwise, **Plain**.
- **Tap the label** for the only escapes: **Plain** or **Tick**, whichever the line isn't (both if it's a Date, Waiting on or Heading). The choice sticks while typing, for that line only.
- **Where**: Top of the page, Under a heading, or At the end. It defaults to References if the page has it. Changing Where re-works the label before Add. A new Heading goes at the end, and the following lines go under it.
- **A multi-line paste** adds every line as Plain.
- There are no kind chips, no remembered kind, no Next step and no agree in Add. Next step is a tap in the line editor. Ask to agree is a tap on a saved Date line.

### My calls
- **The section rule leaves out done ticks.** As written ("done and dropped included"), The claim on the motorbike counts as 6 ticks to 2 plain lines, so "Priya says the excess is £250" would be a Tick, against the expected result. Counting only open ticks keeps every listed result: Ideas on Christmas is 6 open ticks to 4 plain, so "Theo: iPad" is still a Tick.
- **"A new project gives no opinion"** is met by the 3-line minimum, not by a separate rule. Once a new page has three lines, its section speaks.

## The page
- **Lines** show their fields, not trigger words:
  - "Jo to do" / "You to do";
  - "done by Jo, Tue";
  - "added by Izzy, Tue" (quiet, and only for lines added by others).
- **Date lines** have their own look: a small calendar block with the weekday (and the year, if it isn't this year), and the words as typed.
  - **Ask someone to agree**: a quiet link on a saved Date line in the future that no one has been asked about. It opens chips of the other people on the page. A past date never asks.
  - **Move date** strikes the old date through with "moved", puts the new one in its place, and asks again if the date was to agree.
  - **Fine by me** is shown to the person asked.
- **Waiting on: Dan**, with since when and last chased. **I chased them** and **They replied** use the stored name.
- **Tap a line** to edit it. The editor shows the fields (kind, the waiting-on name, the day, To do, Ask to agree, Under).
  - Only when the words change, and only if they carry a cue that means something else, the editor says "These words look like: …" with **Use that**.
  - The kind never changes silently. The editor keeps its Next step button.
- **Rename**: tap the title. On desk, also from "…".
- **Who can see this**: "Only for you and Jo" (or "Everyone can see this") sits under the title, with **Change**, on the phone too.
- **New since you looked**: a quiet "new" on list rows, lines, notes and replies added by others since you last opened that project. It clears once you've looked. In the seed, Jo has added a line (mulled wine), a note and a reply that are new for Sam.
- **Notes**: open, with avatars. Replies sit at one level, as many as people need.
- **Projects list**: shows the pinned step, otherwise "n to do · waiting on Dan (since 4 Dec)". "n for you" counts every open line that is yours to do.

## Ideas
**Make it a project** first asks **Who can see this?**: Everyone, or pick people (you are always in). The new project takes the Idea's words as its title and as one Plain line. There is no guessed first step.

## Hidden logic removed
- The waiting-on name is stored, not read from the first capital word.
- The next-step card's phone-number guess is gone.
- "n to do", "for you", the list order and Ask use stored fields only.
- Ask still matches words to find things, but it decides no line's meaning.
- The one Suggestion kept: ticking the headphones offers "Batteries for the headphones".

## How to open
- `index.html?as=sam|jo|izzy`, plus `&view=desk` and `&reset=1` (or the Reset button). State is in localStorage under `fb-proto-r9`.
- Links: `#/projects`, `#/projects/<id>`, `#/ideas`, `#/ask`.
- `window.FB_readDate(text)` and `window.FB_infer(text, pid, under, escape)` expose the plain date reader and the inference for checks.

## Fake data (`data.js`)
Today is Mon 14 Dec 2026. Each page is written in an internal shorthand that is read once at load into lines with fields; people never see it.
- **Christmas**: a Date to agree (Fri 18 Dec, wrapping, Ask Jo to agree), and the jumper to take back, which is "Jo to do".
- **Motorbike** and **Home security**: Waiting on lines with stored names (Priya at Shield Direct; Dan).

Names, places and 01632 numbers are made up.

## data-testid reference
- Bar: `proto-as-*`, `proto-view`, `reset`. Toast: `toast`, `toast-undo`. Tabs: `tab-ideas|projects|ask`.
- Ideas: `idea-input`, `idea-mic`, `idea-submit`, `idea-row-<id>`, `idea-promote-<id>`, `idea-add-<id>`, `idea-later-<id>`, `later-option-*`, `idea-delete-<id>`.
  - Promote: `promote-who`, `promote-who-all|<member>`, `promote-go`, `promote-cancel`.
- Projects: `projects-list`, `project-row-<pid>`, `row-sub-<pid>`, `for-you-<pid>`, `row-new-<pid>`.
- Page: `project-view`, `back`, `project-title`, `rename-input`, `rename-save`, `rename-cancel`, `project-admin`, `admin-rename`, `admin-who`, `project-only`, `who-change`, `who-panel`, `only-all|<member>`, `related-<pid>`, `page`, `new-mark`.
- Lines: `line-<lineId>`, `edit-line-<lineId>`, `tick-line-<lineId>`, `done-by-<lineId>`, `todo-<lineId>`, `added-by-<lineId>`.
  - Waiting on: `wait-on-<lineId>`, `wait-meta-<lineId>`, `chase-<lineId>`, `replied-<lineId>`, `still-waiting`, `wait-over`.
  - Dates: `date-<lineId>`, `agree-<lineId>`, `agree-wait-<lineId>`, `move-date-<lineId>`, `move-date-input`, `move-date-save`, `move-date-cancel`, `moved-<lineId>`, `ask-agree-open-<lineId>`, `ask-agree-<member>`, `ask-agree-cancel`.
  - Also: `dropped-toggle`, `sugs`, `sug-accept`, `sug-close`.
- Add a line: `add-line-open`, `add-line-input`, `add-label`, `add-escapes`, `add-escape-text|tick`, `add-under`, `add-line-submit`, `add-line-cancel`.
- Line editor: `line-editor`, `kind-text|tick|wait|date|h`, `ed-wait`, `ed-date`, `line-input`, `ed-meaning`, `ed-use`, `todo-none|<member>`, `agree-none`, `ed-agree-<member>`, `move-under`, `line-save`, `line-pin`, `line-drop`, `drop-reason`, `drop-confirm`, `line-undrop`, `line-delete`, `line-cancel`.
- Next step: `pin-card`, `pin-title`, `pin-done`, `pin-notyet`, `pin-edit`, `pin-undo`. What happened: `happened-input`, `happened-save`, `happened-cancel`, `happened-saved`, `happened-close`.
- Notes: `notes`, `note-input`, `note-photo`, `note-submit`, `note-<noteId>`, `reply-open-<noteId>`, `reply-input`, `reply-submit`, `reply-cancel`, `reply-<noteId>-<n>`.
- Ask: `ask-input`, `ask-submit`, `ask-answer`, `ask-from`, `ask-open`.

## Not built (known gaps)
- Two people editing at once, linking or combining pages, attaching files, one line in two projects, private lines, Circles.
- "Seen" is kept per person in this browser's storage. A real build keeps it on the server.
- The label cuts a very long result with "…" to keep it on one line.
- The section rule depends on order: as a section fills up, the same words can get a different kind. Each line is still fixed once it is saved.
- The words of a Date line keep the date as typed, so after **Move date** they can still say the old day. The calendar block and the struck-through "moved" line show the right one.
- "Excess:" or "Ref:" on their own become headings.
- Ask is word matching, and the one Suggestion is canned.
