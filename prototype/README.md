# Prototype, round 10 (fix pass: one metaphor for adding and changing a line; follow-up 10a)

A clickable prototype with fake data. There is no build step and no network. Open `index.html` straight from disk (`file://`). It is designed for a phone (390x844); the desk layout is for 1280x800. Round 9 is kept in `.sim-output/r9-snapshot/`, and round 10 before the follow-up in `.sim-output/r10a-snapshot/`.

Round 10 fixes what the round-9 hands-on reviews found (`docs/rounds/round-9.md`). It also brings the code in line with ADR 0005: a line's meaning is inferred from its words and its section, shown in a live label, then stored. Nothing re-reads the words later (principle 19).
- **Add** and **the line editor** now work the same way: words plus a live label, with Plain or Tick as the only escape.
- **Undo** is the inverse of one change.
- **Nothing is removed without a trace** (principle 16).
- **Nothing moves under you** (principle 20).

## Adding a line
- **One box and a live label** that says what will be saved. The label wraps to two lines when it needs to. Examples:
  - "Date: Fri 18 Dec 2026"
  - "Tick · Sat 9 Jan 2027"
  - "Waiting on: Dan"
  - "Heading: Garages"
  - "Tick (like the rest of Ideas)"
  - "Tick · Jo to do"
  - "Plain · Izzy can't see this page"
  - "Plain · 18 Dec 2026 is a Friday"
  - "Plain · Sat 12 Dec 2026 is past"
- **Cues**, in this order, all in plain code:
  1. **Waiting on**: "waiting on X" or "waiting for X" at the start. The prefix goes and the name is stored.
     - The name stops at "to", "about", "for", "re", "since", "until", a comma, or 4 words.
     - Only a name counts: one starting with a capital, a Member's name, or "the …" kept whole ("the man from the market stall").
     - Anything else ("waiting for my passport") isn't a Waiting on.
  2. **Date**: the strict reader.
     - It reads a day with a month name, or d/m/yyyy written in full, always in UK order.
     - No bare numbers ("24/7", "10/12", "9.40"), no relative words, and two dates in one line count as none.
     - With no year, the **nearest** date, backwards or forwards.
     - A weekday that doesn't match, or a **past date**, keeps the line **Plain**, and no other cue is tried.
     - A **future** date: with a cue verb it's a **Tick with a date**; otherwise it's a **Date**. Book, order and check count as verbs here, but only with a date.
     - The words are kept exactly as typed, and the matched date text is stored with the date.
  3. **Someone's to do**: "@Jo" anywhere or "Jo to …" at the start, both kept in the words, only for Members who can see the page. With nothing else, it's a Tick.
  4. **Heading**: one to four words ending in ":" with nothing after.
  5. **The section** it's going into. At least 3 open Tick or Plain lines, with a strict majority, decides. Done ticks don't count. Ties, near-empty sections and the top of the page say nothing.
     - The label names the section when it decides, or when it overrules the verb list.
     - It never names the section when the words hold a date the reader couldn't read ("17/12", "Thursday").
     - An empty box already shows what the section would say.
  6. **Verb list**, only when the section says nothing: call, ring, phone, text, email, buy, get, collect, pick up, send, pay, take, bring, pack, fix, ask, chase, print, fill in, renew, cancel, return.
  - Otherwise, **Plain**.
- **Tap the label** to get the escapes: **Plain** or **Tick**, whichever the line isn't (both if it's something else). The choice sticks for the following lines too, until Where changes or the box closes, so a checklist needs one tap.
- **Where**:
  - It defaults to the section of the last line you added or changed on this page in this visit. Otherwise it's the first section, or the top of the page if there are no headings. Never References or the end by default.
  - Lines added one after another keep the order you typed them in.
  - "Top of the page" really is the top.
  - Changing Where works the label out again.
  - The toast says where the line went: "Added under Ideas: Tick (like the rest of Ideas)".
- **A multi-line paste** adds every line as Plain: "Added 3 lines as plain text under Wrapping", with Undo.

## Changing a line (the line editor)
- **The words, with the same live label and the same Plain/Tick escape.** There are no kind, To do, Agree or date pickers.
  - To change who it's for, edit "@Jo" in the words. When a line's to-do isn't in its words, the editor puts "@Jo" in front.
  - To change the date, edit the words or use **Move date**.
- **It re-infers only from a cue in the words.** A date, "waiting on", "@Jo" or "Heading:" can change the kind, shown in the label before Save. The section and the verb list never change a saved line's kind, so fixing a typo leaves a Tick as a Tick.
- **A done Tick is never quietly undone.** If new words or the Plain escape would stop it being a Tick, the label says "no longer ticked (was done by Jo)" before Save, and Undo puts it back.
- **Buttons**: Where (move), Next step, Drop / Bring back, Delete, Save and Cancel. **Delete** is now a Drop with no reason asked, so it leaves a trace.

## The page
- **Who and when**, quiet:
  - "done by Jo, Tue".
  - "added by Izzy, Tue" shows once at the start of a run of lines one person added, with "(3 lines)" when there are several. "new" also shows once per run.
  - "changed by Jo" when someone other than the adder changed the line.
- **Date lines**: a small calendar block with the stored date, and the words as typed.
  - **Move date** rewrites the date inside the words the way it was written ("Tue 5 Jan" becomes "Tue 12 Jan"). The old date is struck through with "moved".
  - Moving into the past clears an open ask, with a note. Moving to another future day asks again.
  - **Ask someone to agree**: a quiet link on a future Date line no one has been asked about. A past date never asks.
  - **Fine by me** can be taken back with **Take back**.
- **Tick with a date**: a tick box plus a small date. Tapping the date moves it.
- **Waiting on**: **They replied**, then **Not any more**, keeps the line as a trace: "No longer waiting on Priya at Shield Direct".
- **"n for you"** in the list counts open Ticks that are yours, never Date lines.
- **Only for**: taking someone off a page clears their "to do" and any open ask there, with a note. Undo puts it all back.
- **Suggested**: "Suggested · not checked yet: Batteries for the headphones", with **Looks right** and **No thanks**.
- **Undo** (toast or the next-step card) reverses only that one change. Lines, notes and replies added since are kept.
- **Scroll**: nothing jumps. Re-rendering keeps the desk's right pane and the phone page where they were. The toast moves to the top when an open form, or the line or note just changed, is in the lower half of the screen, so it never covers them.

## Follow-up 10a (P16, P20)
- **The add box follows what you add.** After Add, or a paste, the box moves to sit directly under the line just added (or the last pasted line), still open, with focus. The page scrolls only as much as it needs to show both. Close puts the box back at the top of the page.
- **Undo while typing.** The toast's Undo reverses that one change and nothing else: the add box, editor and panels stay open, and half-typed words are kept. If the undo takes away the line the box sits under, the box moves up to the line before.
- **A way back after the toast** (the toast's Undo lasts 6 seconds; these don't run out):
  - adding a note now gets a toast with Undo;
  - your own notes and replies have a quiet **Remove**. A removed note leaves "Note removed" with **Bring back** (ADR 0003);
  - **Take back** on the Waiting on line, after you chased;
  - **Cancel the ask** on a Date line that someone hasn't said yet to;
  - **Put back as an Idea** on a project made from your Idea: in "…" on the desk, and in Change on the phone. The project is hidden, not deleted, and the Idea comes back.
- **Rename** keeps what you've typed when the page redraws.
- **Focus** goes into the field you open: rename, Reply, "What happened?". After adding an Idea, focus stays in the Idea box.
- **Pin from the editor** moves the view to the Next step card.
- **Tap targets on the phone** are at least 44 px high (line text, Change, See also, phone links, Reply, Move date, Ask someone to agree, the tick's date, I chased them, They replied, the title, "+ Add a line"). The extra height is padding taken back with a negative margin, so lines don't spread out.

## How to open
- `index.html?as=sam|jo|izzy`, plus `&view=desk` and `&reset=1` (or the Reset button). State is in localStorage under `fb-proto-r10`.
- Links: `#/projects`, `#/projects/<id>`, `#/ideas`, `#/ask`.
- Test hooks:
  - `window.FB_readDate(text, todayIso?)`;
  - `window.FB_restyleDate(oldDateText, newIso)`;
  - `window.FB_infer(text, pid, under, escape)`.

## Tests
Run these from the repo root. Each takes an optional folder, so it can be pointed at an older snapshot.
- `node prototype/tests/undo.cjs [folder]`: Undo never loses later work.
  - On the pin card: Done, add a line, save "What happened?", then Undo on the card.
  - In the toast: tick a line, add a note, then Undo; only the note goes.
  - Undo while typing in the add box keeps the box and the words.
  - Remove a note, then Bring back.
  - The first two fail on `.sim-output/r9-snapshot`; the last two fail on `.sim-output/r10a-snapshot`; all pass now.
- `node prototype/tests/scroll.cjs [folder]`, in desk and phone views:
  - adding a note and ticking a line keep the scroll within 50 px (fails on r9-snapshot: desk 1400 to 0);
  - after Add at the end of Christmas, the new line and the add box are both in view, with focus (fails on r10a-snapshot);
  - desk: the toast running out keeps the scroll; phone: saving a line as a Date in the editor keeps the scroll (these already held on r10a).

## Fake data (`data.js`)
Today is Mon 14 Dec 2026. Each page is written in an internal shorthand, read once at load into lines with fields; people never see it. Date lines now hold their date in the words ("Fri 18 Dec, evening: wrapping together"), so Move date can rewrite it.

Names, places and 01632 numbers are made up.

## data-testid reference
- Bar: `proto-as-*`, `proto-view`, `reset`. Toast: `toast`, `toast-undo`. Tabs: `tab-ideas|projects|ask`.
- Ideas: `idea-input`, `idea-mic`, `idea-submit`, `idea-row-<id>`, `idea-promote-<id>`, `idea-add-<id>`, `idea-later-<id>`, `later-option-*`, `idea-delete-<id>`.
  - Promote: `promote-who`, `promote-who-all|<member>`, `promote-go`, `promote-cancel`.
- Projects: `projects-list`, `project-row-<pid>`, `row-sub-<pid>`, `for-you-<pid>`, `row-new-<pid>`.
- Page: `project-view`, `back`, `project-title`, `rename-input`, `rename-save`, `rename-cancel`, `project-admin`, `admin-rename`, `admin-who`, `project-unpromote`, `project-only`, `who-change`, `who-panel`, `only-all|<member>`, `related-<pid>`, `page`, `new-mark`.
- Notes: `note-input`, `note-submit`, `note-<id>`, `note-<id>-remove`, `note-<id>-removed`, `note-<id>-bring-back`, `reply-open-<id>`, `reply-input`, `reply-submit`, `reply-cancel`, `reply-<id>-<n>`, `reply-<id>-<n>-remove`, `reply-<id>-<n>-bring-back`.
- Lines: `line-<lineId>`, `edit-line-<lineId>`, `tick-line-<lineId>`, `tick-date-<lineId>`, `done-by-<lineId>`, `todo-<lineId>`, `added-by-<lineId>`, `changed-by-<lineId>`.
  - Waiting on: `wait-on-<lineId>`, `wait-meta-<lineId>`, `chase-<lineId>`, `unchase-<lineId>`, `replied-<lineId>`, `still-waiting`, `wait-over`.
  - Dates: `date-<lineId>`, `agree-<lineId>`, `agreed-<lineId>`, `unagree-<lineId>`, `agree-wait-<lineId>`, `ask-cancel-<lineId>`, `move-date-<lineId>`, `move-date-input`, `move-date-save`, `move-date-cancel`, `moved-<lineId>`, `ask-agree-open-<lineId>`, `ask-agree-<member>`, `ask-agree-cancel`.
  - Also: `dropped-toggle`, `sugs`, `sug-accept`, `sug-close`.
- Add a line: `add-line-open`, `add-inline` (the box under the line just added), `add-line-input`, `add-label`, `add-escapes`, `add-escape-text|tick`, `add-under`, `add-line-submit`, `add-line-cancel`.
- Line editor: `line-editor`, `line-input`, `ed-label`, `ed-escapes`, `ed-escape-text|tick`, `move-under`, `line-save`, `line-pin`, `line-drop`, `drop-reason`, `drop-confirm`, `line-undrop`, `line-delete`, `line-cancel`.
- Next step: `pin-card`, `pin-title`, `pin-done`, `pin-notyet`, `pin-edit`, `pin-undo`. What happened: `happened-input`, `happened-save`, `happened-cancel`, `happened-saved`, `happened-close`.
- Notes: `notes`, `note-input`, `note-photo`, `note-submit`, `note-<noteId>`, `reply-open-<noteId>`, `reply-input`, `reply-submit`, `reply-cancel`, `reply-<noteId>-<n>`.
- Ask: `ask-input`, `ask-submit`, `ask-answer`, `ask-from`, `ask-open`.

## Not built (known gaps)
- Two people editing at once, linking or combining pages, attaching files, one line in two projects, private lines, Circles.
- Two Waiting on lines for the same person both show.
- A future date in a question still makes a Date ("Did Jo say 18 Dec?"), and information under a tick-heavy section still becomes a Tick ("Theo says no to the shirt" under Ideas). The section rule still counts dropped lines.
- The section rule depends on order: as a section fills up, the same words can get a different kind. A saved line never changes.
- "Excess:" or "Ref:" on their own become headings.
- "Seen" is kept per person in this browser's storage. A real build keeps it on the server.
- Ask is word matching, and the one Suggestion is canned.
- Left alone in 10a, as asked: Ask guessing (round-9 tester row 13), the pin card's phone number (row 14), who can see the Next step (row 18), and two tabs overwriting each other's changes (row 19).
- Remove is for your own notes and replies only. The Notes "Took back" and "No longer asking" lines are system notes and can't be removed.
