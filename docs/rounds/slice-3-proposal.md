# Slice 3: meaning on the page (decided)

**Status:** **Decided by Scott, 16 Dec 2026**, after the paper review and a question-by-question session. This docs PR records it. The build of 3a starts after this PR merges.
**How we'll work on slice 3** (Scott, 16 Dec): build it as decided, Scott plays with it, then he says what to change. He accepts this is less efficient, but he needs to see it working to work out how to make it work.
**Builds on:** slice 2 (on main), [`MODEL.md`](../MODEL.md), [ADR 0005](../adr/0005-meaning-inferred-at-entry.md) (amended 16 Dec for slice 3, with one table of cues), [`slice-2-line-rules-and-links.md`](slice-2-line-rules-and-links.md), the round-10 prototype.
**Part of:** parity with the round-10 mock-up (spec §11 stage 2, no AI): slice 2 Projects (done), **slice 3 meaning**, slice 4 privacy, desk and Later on Ideas. Then Scott and Jo use it for real.

The prototype is frozen and isn't the spec here. Its "Chased" and "Moved" notes, its inline "Take back" links and its "Ask someone to agree" tap are all replaced below.

## What you can do at the end

### 3a: meaning
- **Type a date and it's a Date.** "Dentist 12 Jan" is saved as a **Date** line, shown with its weekday ("Date · Tue 12 Jan"). Tapping the label offers a Tick with that date, or Plain.
- **A Tick can have a date.** "-- Book a van for Sat 9 Jan" is a Tick whatever else it says, with the date stored ("Tick · Sat 9 Jan"). A past date stays as words, and the label says why: "Tick (12 Dec is past, kept as words)".
- **Change date** (behind a tap on the line) changes the date in the words and on the line together. The line shows "was 12 Jan" until the end of the next day.
- **Waiting on:** "waiting on Dan about the quote" is one quiet row: "Waiting on Dan · since Tue". A tap offers **I chased them** and **Still waiting? No**. No ends it and leaves "No longer waiting on Dan".
- **For Jo:** "@Jo" anywhere, or "Jo to …" at the start, makes a Tick marked "For Jo" ("For you" when it's yours). Only Members' names count.
- **"2 for you"** on the Projects list: your open Ticks there.
- **Hide till tomorrow** on your own Ticks (For you), from the line's menu: it leaves your count until tomorrow. Nobody else sees it.
- **Undo** is inline on the line only for whoever made the change. Everyone else finds it in the line's menu, so anyone can still undo anything (decision of 15 Dec).
- **A paste reads all of this too**, exactly as typing would.
- A line with a date ending in "?" is saved as a plain Date in 3a, and the label says "Asking to agree comes later".

### 3b: next step, asking to agree, Notes
- **Ask to agree a date by typing it:** a Plain line with a date ending in "?" ("Jo, is 12 Jan OK for the dentist?") asks one person to agree. The label shows it before saving, naming who is asked ("Ask Jo to agree · Tue 12 Jan"); a tap on it offers a plain Date, a Tick or Plain instead. The person is the name in the line (@Jo, or "Jo, …" at the start); with none, you pick who before Add ("Ask someone to agree · pick who"). One person per ask. They see **Fine by me**, with Undo.
- **The next step, light and optional:** **Make this the next step** in a Tick's menu pins it. Nothing shows until someone pins one, and nothing is ever pinned automatically. The card shows the line's words, **Done** (just ticks, no questions), **Couldn't do it** (an optional one-line "What happened?" saved to Notes) and **Hide till tomorrow** if it's yours. No section is shown on the card, and the line stays where it is on the page (P20).
- **Notes:** a Notes section on each page, newest first. **Add a note** is a small link under the Notes heading. Notes can't be edited: remove one and add it again. Notes about actions are grey. Only Done and Couldn't do it on the card write one; Change date and I chased them don't, because the line shows them (P21).
- **Edit an Idea's words**, with Undo, and **rename a Project**.
- **The Ideas box keeps typed words** on this phone, as the page's add box has since slice 2. Leaving never asks.

**After slice 3 (backlog, [`LATER.md`](../LATER.md)):** a **help screen for the cues** (Scott, 16 Dec), explaining how to type the more complex things (dates, "?" to agree, waiting on, @Name, "--", "- ", ":"). Written once Scott has tried slice 3 and said what to change.

**Not in slice 3:** Who can see this (Just me, Only for), Later on Ideas and the desk view (slice 4); photos in Notes (St4, with Things); replies to notes; AI, Suggestions, Ask; reordering lines; times on Dates (a time stays in the words).

## How a line is read (ADR 0005, amended 16 Dec)
One table, checked in order; the first that applies sets the kind. It's in full in [ADR 0005](../adr/0005-meaning-inferred-at-entry.md#the-cues-from-16-dec-2026-slice-3-one-table). In short:
1. "-- " or "—" at the start: a **Tick**, whatever else it says. A date in it that's today or later is its date; a past one stays as words. "@Jo" makes it For Jo.
2. "- " at the start: a **list item**.
3. An empty box, or a marker alone: a **blank line**.
4. A date, ending in "?": a **request to agree** (3b; a plain Date in 3a).
5. "waiting on" or "waiting for" at the start: **Waiting on**.
6. A date: a **Date**.
7. "@Jo" anywhere, or "Jo to" at the start: a **Tick For Jo**.
8. Ending in ":": a **Heading**.
9. Otherwise: **like the line above** (a Tick after a Tick, a list item after a list item, else Plain).

"Today" is the date in the Circle's own time zone: Europe/London for Home, stored on the Circle (a one-way door). A date with no year is the nearest one, backwards or forwards. The weekday is always shown.

## The PRs, in order
Each about 400 lines or fewer, excluding tests. Each code PR gets the reviewer and the slop-hunter.

**3a**
1. **This docs PR:** the decisions, ADR 0005's cue table, MODEL, GLOSSARY.
2. **Measure the Projects list** with "for you" at 5,000 actions. Build the index (the GSI MODEL §8 names) only if the read goes over 1 s (P8).
3. **Domain: the line rules.** The cue table, the Circle's time zone, Waiting on's fields, Change date, Hide till tomorrow, and the shape checks the server runs. The LATER.md inference gaps become failing tests first, then are fixed or accepted.
4. **Two builders in parallel**, in worktrees:
   - **A: Dates and Waiting on** (server and phone): show them, Change date, I chased them, Still waiting? No, each with Undo.
   - **B: For Jo and "2 for you"** (server and phone): the line marker, the count, Hide till tomorrow from the line's menu.
5. **Review, deploy, live check** (household and ui-tester), fixes. **Then Scott tries it.**

**3b**
6. **Ask to agree:** the "?" request, Fine by me, Undo.
7. **The next step:** pin, the card, Done, Couldn't do it, Hide till tomorrow, the dropped-step message.
8. **Notes:** Add a note, remove, Bring back, grey action notes.
9. **Small ones:** edit an Idea's words (`Idea.earlier`), rename a Project, the Ideas box keeps typed words.

Then review, deploy, live check, and Scott tries it again.

## Real moments (each gets a test; the household run plays them)
**Typing**
- Sam types "Dentist 12 Jan" on 13 Jan: kept as words, and the label says 12 Jan is past. On 11 Jan it's a Date.
- "Tue 12 Jan" in a year when 12 Jan is a Wednesday: the date isn't used, and the label says why.
- **A January date typed in late December:** "Dentist 12 Jan" on 20 Dec is next January's, "Date · Tue 12 Jan".
- "-- Paid deposit 12 Dec" on 16 Dec: "Tick (12 Dec is past, kept as words)".
- **A date with a time:** "Dentist 12 Jan 3pm" is a Date on Tue 12 Jan. "3pm" stays in the words, and the label never claims a time.
- **A line with a date and a waiting on:** "waiting on Dan for Thu 14 Jan" is Waiting on Dan. The date stays in the words.
- **"waiting on the plumber about the quote"**: Waiting on the plumber.
- Two "waiting on Dan" lines on one page: both show.
- **Jo and Joe are both Members:** "@Jo" is Jo, "@Joe" is Joe, "Joe to ring the garage" is Joe's. Only a whole name counts.
- Sam types "@Izzy" when Izzy isn't a Member: just words. "sam@example.com" isn't a name.
- "Did Jo say 18 Dec?" on 16 Dec: in 3a, "Date · Fri 18 Dec" and "Asking to agree comes later". In 3b, "Ask Jo to agree · Fri 18 Dec", and a tap offers a plain Date, a Tick or Plain.
- A 20-line paste with dates, waiting ons and names, at 390x844: every label and its tap can be reached before Add.

**On the page**
- Sam taps I chased them on a bus, then the toast goes. An hour later the Undo is still inline on the line for him; Jo finds it in the line's menu.
- "Dentist Sat 2 Jan" changed to 9 Jan on 30 Dec: "was Sat 2 Jan" (from the activity, never from the words) until the end of 31 Dec.
- **Hide till tomorrow** at 23:50, opened at 00:10: back in the count (midnight, London time).
- **Hide till tomorrow offline:** tapped at 23:55 in a shop with no signal, sent at 00:20. It's for the day it was tapped, so the Tick is already back. Nothing is lost or doubled.
- Two people: Jo changes a Date while Sam is opening it. Sam's next change says "Jo has changed this since".

**3b**
- **A first look at an ask:** Jo opens Drawer for the first time that day and an ask is waiting for her. She sees it on the line. (Whether the Projects list says so too is settled when 3b starts.)
- Jo changes the date of a Date Sam has agreed: Sam is asked again.
- Sam pins the next step while Jo ticks it on her phone.
- Jo drops the pinned line while Sam has the card open: Sam's card says "That step was dropped", with nothing to tap. Next time there's no card.
- Done on the card with no signal: the tick waits in the save queue and saves once.
- An Idea's words edited on one phone while it's made into a Project on another.

## Questions for Scott (asked 16 Dec, before the paper review)
1. **Size:** two halves with a try in between, or all at once?
2. **"Today" for dates:** one fixed time zone per Circle, or the phone's own?
3. **Agreeing a date:** one person per ask, or several at once?
4. **Questions with dates** ("Did Jo say 18 Dec?"): stay Plain, or become a Date?
5. **Fine by me's way back:** Undo, or "Take back"?
6. **Two "waiting on Dan" lines:** both show, or warn?
7. **The pinned line dropped:** no next step, or a message?
8. **Moved dates:** "was 12 Jan" for a day, or always?
9. **Notes photos:** later, or in 3b?
10. **Later on Ideas:** slice 3 or slice 4?

## Scott's answers (16 Dec 2026)
All ten as recommended: two halves, 3a then a try, then 3b; one time zone per Circle, Europe/London for Home; one person per ask; a line ending "?" stays Plain; Undo for Fine by me; two "waiting on Dan" lines both show; a dropped pinned line leaves no next step; "was 12 Jan" shown for a day, from the earlier words; Notes photos later; Later on Ideas in slice 4.

Answers 4 and 8 were changed after the paper review (below).

## Paper review (16 Dec)
Full reports: the ux-reviewer's and the principles-critic's, kept with the lead. Condensed here, with what happened to each.

### ux-reviewer: a newcomer with a phone
1. **Waiting on is a stack of buttons and meta rows.** Make it one quiet row with the buttons behind a tap; keep "I chased them"; replace "They replied" then "Not any more" with one question. **Taken:** "Waiting on Dan · since Tue", then I chased them / Still waiting? No.
2. **Ask to agree is the weakest idea on the phone.** Hide it and move it to 3b. **Changed:** moved to 3b, and it's typed with "?", not tapped.
3. **"Move date" reads like a calendar word.** Say "Change date", behind a tap. **Taken.** Showing "was" until the date passes: **not taken** (until the end of the next day).
4. **Three words for undoing.** Drop "Take back"; one rule for Undo and Bring back; where is the way back an hour later? **Taken:** Undo for live marks, Bring back for struck-through things, and the line's menu any time.
5. **"Jo to do" and "2 for you" are half-sentences.** Suggested "Jo's job" and "2 jobs for you". **Changed:** "For Jo" / "For you" and "2 for you"; the glossary avoids "jobs".
6. **The next step card is crowded.** Pin from the menu, cut Change, rename Not yet, make What happened optional, "Remind me tomorrow". **Taken**, except the name: **changed** to Hide till tomorrow (it sends nothing).
7. **Notes:** one small "Add a note" link, action notes grey. **Taken.** No edit stays (remove and add again). Collapsing runs of action notes: **not taken**.
8. **The 3a split:** move the ask to 3b (**taken**) and "for you" to 3b (**not taken**: it stays in 3a).
9. Other words ("Waiting for", "Job" for Tick, "History"): **not taken**.

### principles-critic: the principles
1. **No order for the new cues** after the verb list went (P19). **Taken:** one table in ADR 0005; "Book a van for Sat 9 Jan" needs "-- " now.
2. **"was 12 Jan" from the earlier words re-reads words** (P19, P14). **Taken:** it comes from the activity's `before.date`; `was?` is dropped. A note in Notes when "was" stops showing: **not taken** (Change date writes no note).
3. **The index is built before its trigger** (P8). **Taken:** measure first.
4. **An edited Idea has no way back** (P16). **Taken:** `Idea.earlier`.
5. **Which actions write a note?** (P21). **Taken**, in Scott's form: only Done and Couldn't do it.
6. **Inline Undo everywhere is clutter** (P3). **Taken:** inline only for whoever made the change.
7. **Back tomorrow does nothing on a line that isn't yours.** **Taken:** only on your own Ticks.
8. **The card's "everything round it" is undefined, and pinning moves the line** (P2, P20). **Changed:** no section on the card, and the line doesn't move. The other pin races stay open (MODEL §10).
9. **The "?" rule's scope.** **Changed:** "?" with a date is now a request to agree, shown before saving; a "-- " marker still wins.
10. Smaller: a past Date with an open ask, the six-monthly dentist, `@` inside an email, a private draft on a shared phone, a 20-line paste. **Taken** as tests or 3b requirements, except the past-Date ask, which is settled when 3b starts.

## Scott's decisions after the paper review (16 Dec 2026)
**Typing lines**
- A line starting "-- " (or "—") is a Tick whatever else it says. A date in it that's today or later is stored as the Tick's date; a past date stays as words and the label says why.
- An unmarked line with a date is a Date. Tapping the label offers a Tick with that date, or Plain.
- A Plain line with a date ending in "?" is a request to agree that date (3b). The label shows it before saving, naming who is asked, and a tap offers a plain Date, a Tick or Plain. Who: a name in the line (@Jo or "Jo, …"), else the person picks who before Add. One person per ask. This reverses answer 4, and ADR 0005's rejection of "?" (round 10: it misfires on "Did Priya say 18 Dec?"). The label shown before saving is the mitigation (P19). In 3a such a line saves as a plain Date, labelled "Asking to agree comes later".
- "waiting on Dan …" or "waiting for Dan …" at the start is Waiting on (ADR 0005's cue 1 rules).
- "@Jo" anywhere or "Jo to …" at the start makes a Tick For Jo (Members' names only).
- Labels: "Date · Tue 12 Jan", "Tick · Sat 9 Jan", "Tick (12 Dec is past, kept as words)", "Waiting on Dan", "Tick · For Jo", "Ask Jo to agree · Tue 12 Jan" (3b), "Ask someone to agree · pick who" (3b). The weekday is always shown.
- Today is one fixed time zone per Circle, Europe/London for Home, stored on the Circle (a one-way door).
- A paste reads these cues too, exactly as typing.

**On the page**
- Waiting on: one quiet row, "Waiting on Dan · since Tue". A tap offers I chased them and Still waiting? No (which ends it, leaving "No longer waiting on Dan"). "Chase", "They replied" and "Not any more" are retired. Two waiting-on lines for the same person both show.
- **Change date** (was Move date), behind a tap. It shows "was 12 Jan" until the end of the next day, taken from the activity's `before.date`, never by reading words again. This changes answer 8.
- Undo: inline on the line only for whoever made the change; everyone else through the line's menu. Struck-through things get **Bring back**; live marks get **Undo**. "Take back" is retired.
- **Hide till tomorrow** (was Back tomorrow) only on your own Ticks (For you), on the card and in the line's menu. It hides the Tick from your count until tomorrow; nobody else sees it.
- The Projects list says "2 for you". The line says "For Jo" or "For you", never "jobs".

**Next step (3b), light and optional**
- Pinned from the line's menu ("Make this the next step"). Nothing shows until it's pinned; never automatic.
- The card: the line's words, Done (just ticks), Couldn't do it (was Not yet; an optional one-line "What happened?" saved to Notes), and Hide till tomorrow if it's yours. No section on the card. The line doesn't move (P20).
- A pinned line dropped while a card is open: the card says "That step was dropped", with nothing to tap. No card next time.

**Notes (3b)**
- "Add a note" is a small link under Notes. Notes can't be edited (remove and add again). Action notes are grey. Only Done and Couldn't do it write a note. No photos (later, St4). No replies.

**Also**
- Editing an Idea's words is undoable: `Idea.earlier`, as a line has.
- An index on the Projects list only if the read measures over 1 s with "for you" added (P8).
- Buttons stay words (the label tap, the toast's Undo, Blank line).
- Asking to agree moves to 3b. Later on Ideas is slice 4.
- The order of work is the PR list above.
- **Hide till tomorrow** is the name (was Remind me tomorrow in the first draft): it sends nothing, only takes the Tick out of your "for you" count until tomorrow, and nobody else sees it.
- P13 reworded by Scott: "After trying the next step, one tap says how it went: Done, or Couldn't do it with an optional line on what happened, kept in Notes." P21's example "a Waiting on that's over" becomes "a line that's been removed".
- A help screen for the cues goes on the backlog (LATER.md), written after Scott has tried slice 3.

**The lead's readings, confirmed by Scott (16 Dec):**
1. **"-- " lines still read "@Jo"**: "-- @Jo book the van Sat 9 Jan" is a Tick with a date, For Jo.
2. **An unmarked line with a date and "@Jo"** is a Date (the date is checked first), and "@Jo" stays words. Tapping the label offers a Tick with that date (then For Jo), or Plain.
3. **An unmarked past date, or a wrong weekday,** isn't used: the line goes on to the later cues (often "like the line above"), and the label says why. ADR 0005's old cue 2 kept it Plain and stopped there.
4. **An unmarked future date under a Tick** is a Date, not a Tick with a date. Type "-- " for that.
5. **A "?" line with a past date** is no ask: as in 3.
6. **A "?" line naming two people** asks the first, and the label says who is asked ("Ask Jo to agree").
7. **"- " list items read no date or name**, as before ("- Sat 9 Jan van" stays a list item).
8. **The year** shows only when the date is more than six months away (Scott's labels show "Tue 12 Jan" for 2027).
9. **"No longer waiting on Dan"** is struck through, so it has Bring back.
10. **Hide till tomorrow from the line's menu is in 3a** (builder B); on the card it comes with 3b.
11. **The Ideas box's saved words** are kept per person and cleared on sign-out (a private draft on a shared phone, P12).
12. **A tap on a Date's label offers both Tick and Plain**, so a future date can still be kept as just words; on a "?" ask's label, a plain Date, Tick or Plain.

## Lead's synthesis
Both reviewers asked for less on the screen, and Scott went further than either. Every new thing is now one quiet row or one tap away: Waiting on is a row, Change date and the next step live in the line's menu, and Undo shows inline only to the person who did it. The biggest change is Scott's reversal on "?": asking to agree is typed, not tapped. That is the misfire round 10 feared, so the label shown before saving carries the weight (P19), and 3a ships the plain Date first so the reading can be watched before anyone gets asked. The critic's blocker, an undefined cue order, is now one table in ADR 0005; PR 3's tests should pin every row of it, and the twelve confirmed readings, before any screen is built. Scott chose to see it working before tuning it: he'll play with 3a and say what to change, and the help screen for the cues waits until then.
