# Round 9: hands-on reviews of inference only

Prototype version 1797270535-3d94 (store key `fb-proto-r9`). Proposal: [inference-only-proposal.md](inference-only-proposal.md). ADRs [0004](../adr/0004-project-page-is-lines.md) and [0005](../adr/0005-meaning-inferred-at-entry.md) (Proposed).

## Principles critic (condensed)
Four sittings; Christmas grew to 53 lines (6.4 phone screens). Screens: `.sim-output/critic/r9-hands-on/`.

**Code vs ADR 0005, which is not ready to accept:**
1. A weekday mismatch falls through to the verb list: "Ring Jo Thu 18 Dec" saves as a Tick, not Plain.
2. Nearest date only rolls forward (with today set to 14 Feb 2027, "20 Dec" gives Dec 2027).
3. A past date can still ask: Move date into the past re-asks, and the editor's agree chips work on past dates (a second way to ask).
4. The section rule counts dropped lines; the label names the section only for Tick.

**ADR 0004 is close.** Add:
- who and when are always shown, including "changed by";
- undo is the inverse of one line's change;
- what happens to "to do" and "agree" when Only for changes.

**Bugs:**
- **Undo on the pin card restores a whole snapshot,** wiping a line and a note added afterwards (data loss).
- The waiting-on name is cut badly ("the man from the").
- Two waits for the same person show twice.

**P19:**
- After Move date, the words still say the old day and Ask repeats both.
- Display and search still read the words: phone links, the "References" default, the headphones suggestion, and Ask's phone matching.

**P16:**
- Delete line is gone for good after the toast.
- "Not any more" deletes the Waiting on line with no trace.
- "Fine by me" can't be taken back.
- Changing Tick to Plain in the editor silently drops `done`.

**Other findings:**
- **Privacy:** held for Izzy. Taking Jo off a page leaves "Jo to do" and "Jo hasn't said yet".
- **Greedy date cue:** records and questions become Date lines ("Paid £30 on 12 Dec", "Did Jo say 18 Dec?").
- **Section rule:** info under Ideas becomes a Tick ("Theo says no to the shirt").
- **"for you"** counts Date lines and can't be cleared.
- **P6:** the suggestion says "Suggested / No thanks", not the glossary's "not checked yet / Looks right".
- **P3:** "Ask someone to agree" appears on every future date.
- **Layout:** the toast covers the editor's buttons.

**Top 5:**
1. Undo as the inverse of one command.
2. A past date is Plain: no block, no asking.
3. No agree chips in the editor; clear the ask when a date passes.
4. Strip the date words on save, so Move date can't contradict them.
5. Delete and "Not any more" become Drop (a trace); show added by and changed by.

## UX reviewer (condensed)
Six sittings as Sam, Jo and Izzy, about 54 lines. Screens: `.sim-output/ux/r9-hands-on/`. (It saw part of the README cue list before sitting 1.)
- **Easy first time:** Date, Waiting on, to do, Heading.
- **Ticks on a new page or section:** every line came out Plain. The escape lasts one line, so a checklist needs a tap per line.
- **Under Bought:** a new item is Plain (done ticks don't count), and fixing it takes 5 taps.
- **Where causes more misfires than the kind does:**
  - the default "At the end" or References hides lines;
  - "Top of the page" put a line mid-page;
  - the label never mentions where the line goes.
- **The label misleads:**
  - "(like the rest of X)" blames the section when the real cause is an unrecognised date ("Ring Priya back 17/12");
  - the weekday warning is cut off at 390 px.
- **"Book a van for Sat 9 Jan" becomes a Date,** so the job can never be ticked off. "ring back Thu 17 Dec" in References has no one to do it.
- **The editor's Date chip sets today,** not the date in the words.
- **Paste:** no preview; "waiting on…" and dates become dead text.
- **Move date:** the words still say "Tue 5 Jan" beside a block showing 12 Jan.
- **Stripping @Name breaks sentences:** "@Jo can you bring the spare duvet" becomes "can you bring the spare duvet".
- **Izzy:** "added by Sam, today · new" on every line doubles the page.
- **Verdict:** keep inference for adding. But it isn't one metaphor while the line editor is a picker (5 kinds plus To do, Agree, Under and 4 buttons).
- **Top 5:**
  1. Let the label wrap; don't blame the section for a date that wasn't recognised.
  2. The editor's Date takes the day from the words.
  3. The escape sticks until Where changes.
  4. Move date updates the date in the words.
  5. Better placement: a sensible default for Where, the toast names the section, and "added by" is grouped.

## Lead's synthesis
Both reviewers agree:
- **Fix first:**
  - Undo restores a whole snapshot and loses later work (data loss);
  - the code breaks ADR 0005 (a weekday mismatch falls through, the nearest date only rolls forward, past dates can ask);
  - P16 gaps (Delete, Not any more, Fine by me, Tick to Plain dropping done).
- **Dates:**
  - a past date is Plain (records and questions stop becoming Dates);
  - a date plus a verb is a Tick with a date, so "Book a van for Sat 9 Jan" can be done;
  - Move date updates the date inside the words.
- **Lists:** the escape sticks until Where changes; Where defaults sensibly and the toast says where the line went.
- **Words as typed:** don't strip @Name.
- **"added by":** shown quietly, grouped for a burst from one person (the critic wants it always shown, the UX reviewer finds it noisy).
- **Open, for Scott:** is "infer to add, picker to fix" acceptable, or should the line editor also become words plus the Plain/Tick escape?

## UI tester (new agent, checks principles as pass/fail), on round 9
About 540 measured steps as Sam, Jo and Izzy, on phone and desk. Scripts and screens: `.sim-output/ui-tester/r9/`.

**Failures, worst first:**
1. **Desk:** `.desk-right` resets to 0 on every action, and when the toast expires (P20).
2. **A long page:** a new line lands 1,000–2,700 px below the add box, out of sight (P20).
3. **Undo:** restores a whole snapshot, so later notes are lost. Undo while typing loses the typed words (P16, P20).
4. **No way back once the toast goes:** a note, reply, delete, chase, Not any more, Fine by me, asking, deleting an Idea, making a project (P16).
5. **Rename:** typed text reverts when the toast expires (P20).
6. **Phone:** saving the editor as a Date jumps the window by about 500 px (P20).
7. **The toast covers the editor's buttons** (P20).
8. **Pinning from the editor:** the pin card appears off-screen above (P20).
9. **The suggestion** lacks "not checked yet" (P6).
10. **Ask guesses** instead of saying it doesn't know (P6).
11. **The pin card** has no phone number (P1/P2; the phone guess was cut as hidden logic in round 8).
12. **Move date:** the words contradict the block (P17).
13. **Focus** isn't put in rename, "What happened?" or reply (P20).
14. **Tap targets** under 44 px on the phone: line text, Change, links, Reply, Move date (P11).
15. **Make it a project** needs the "Who can see this?" step (deliberate).
16. **Two tabs:** stale state overwrites changes (a prototype limit: localStorage, no server).

**Passed:**
- P19 (the label matches what's saved, 13 inputs), P13, P15, P5, P14 (every date right; US order rejected) and P4 capture;
- privacy, by every route, in both views;
- phone scroll for most actions.

**Lead's note:** round 10 already fixes 1, 3 (snapshot), 9 and 12, and partly 4 and 7. The rest go to a round 10 follow-up pass, apart from 10, 11, 15 and 16, which are design questions or prototype limits for Scott.
