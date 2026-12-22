# Changelog

What changed in Drawer, newest first. Each prototype round has a report in [`docs/rounds/`](docs/rounds/); decisions are in [`docs/adr/`](docs/adr/). Nothing is released yet. The prototype (stage 1) is frozen; the real build (stage 2) has started with slice 1.

## Rows (22 Dec 2026, slice 3b)
No schema change: "was" and Undo come from the activity already stored.
- **Every Save in a line's menu has the same Undo on the line** (#101), for whoever made it, while it's the line's newest change, until the end of the next day: words, date, For, a Waiting on's name or a link. A tick or a chase after it takes its place; the line's menu still offers it. Only a change of date had it before. It isn't shown when it would be refused (For taken off someone who has left).
- **Removing a Tick's date says "was Sat 9 Jan"** (#101), as changing it does, and changing or removing For says "was for Jo". Old words are never shown.
- **The focus stays on the page's lines** (#99): Close on a link goes back to its Change; after Drop, Still waiting? No or "Undo adding it", it goes to the line that takes its place, else the one before, else the page's title. After the Undo on a line, it's on that line. Nothing scrolls and no keyboard opens. If another line's menu opens by itself as one closes (two Saves refused after being offline), the focus goes to that menu.
- **A short link name ("see") is a full tap**, 44 px wide on a phone (#99), in a row no taller. A heading's buttons sit beside its words: Undo, a link heading's Change, and ↑ ↓ Cancel Done as it moves.

## Line rules tidied (22 Dec 2026, slice 3b)
Only how a new line is read on Add changes: saved lines are never read again. No schema change.
- **A date comes out whole, and a name at the end** (#104): "-- Book a van 9 Jan @Jo" is "Book a van", Sat 9 Jan, For Jo, and "Pay by 12 Jan" is "Pay", Tue 12 Jan. "by", "on", "due" or "for" just before the date goes with it; "before", "after", "until" and "from" stay. A name anywhere else loses only its "@" ("Ask Jo for the key", "Jo get the van"). What a date or name leaves behind goes too: a comma, dash, colon or empty brackets ("Party (9 Jan)" is "Party"). If nothing would be left, a Tick keeps its words as typed; a Date shows just its day.
- **A marker alone can't be added** (#96): "--", "-", "—", "waiting on" or "waiting for" with nothing after it leaves Add off. In a paste it has no row, isn't added and isn't counted.
- **The preview says why for two more** (#98): "30 Feb isn't a day, kept as words" and "@Jo stays as words on a Date".
- **A paste of one line goes in the box** (#50), line break and all, as if typed, with the same preview; it used to show as a list of one.
- **A bare link's preview says "Named by its page title once added"** (#97), so the row renaming itself is expected.

## Slice 3b decided (22 Dec 2026; docs only)
- **The plan** is [`docs/rounds/slice-3b-proposal.md`](docs/rounds/slice-3b-proposal.md): the line rules tidied, then rows, renaming a Project and editing an Idea, Notes, and the next step. Asking someone to agree a date is parked.
- **ADR 0005 has one current table of cues**, with exactly what comes out of a line's words (#104). MODEL, the glossary and SPEC say the same.

## Ctrl+Z brings back a Drop (22 Dec 2026)
Scott's decision (issue #118), amending ADR 0007 D7.
- **On a computer, Ctrl+Z (⌘Z) undoes your newest move or Drop on the page.** A Drop counts while its toast row still offers Undo (30 seconds); Ctrl+Z does what that Undo does, and the row turns to "Undone. Redo". A Drop you Redo counts again while its "Redone." row offers Undo. After that it's passed by, and Ctrl+Z undoes the move before it. Still never in a text box, a line's menu or mid-move. Still waiting? No isn't included. No new dependency, no schema change.

## Moving lines (19 Dec 2026, decided; being built)
- **The screens** (ADR 0007 D1 to D4, D6, D7): with a mouse, press on any line and drag it; a press that moves under 5 px is still a click and opens the menu. On hover a faint ⋮⋮ grip and a hand show; the tick box, links and buttons keep their own clicks. A finger on a row only ever scrolls. The line's menu has **Move**: the line lifts with ↑, ↓ (44 px on a phone), **Cancel** and **Done** (the arrow keys too, a tap elsewhere is Done, and a finger can drag it), and Cancel or Escape puts it back. A heading takes its section, folded while it moves ("Food · 2 lines"), and lands only where the server would take it, between sections. A move carries at most 97 lines, so a bigger section isn't offered Move; dragged, it goes back and the toast says "Too many lines to move at once". While moving, the other lines slide apart to open a gap, the page scrolls near the screen's edge (never past its end), and where it would land is said aloud ("Pay deposit, under Food, 2 of 4"); dropped where it was, or off the page, nothing is sent. It lands marked for a moment, with nothing else on the page jumping, and the toast names it, "Moved Pay deposit to Food." or "Moved Food and its 4 lines above Gifts.", with **Undo** for 30 seconds, like a Drop's (taking it back any other way ends that toast). The toast is now a row per action: each Drop or Still waiting? No keeps its own row, named ("Dropped Cake.", "No longer waiting on Dan."), with Undo for its 30 seconds, and any other action shows as one more row. A row never moves under the pointer: an Undo's "Undone." takes the place of what it undid, and a second click within half a second on a row that has just changed is ignored. Fixes #115. **Ctrl+Z** (⌘Z) undoes your moves on the page, newest first, unless you're typing in a box or a line's menu is open; if someone has changed the newest since, nothing is sent and it says so. The menu says "Moved by Jo, Sat" with **Undo that move**. Someone else's move read meanwhile waits until you've finished moving, or closed the menu; one refused because Jo moved the line since puts it back and says "Jo has moved this since, so nothing was changed." (a section Jo added to: "Jo has changed this since", for its Undo too), in the toast, so it's in sight wherever the page is scrolled. No new dependency: plain pointer events.
- **The command, server and sweeper** (decisions 82 to 87 in `src/domain/README.md`): `moveLines` moves one line or a heading with its section in one action (`line.moved`, each line's keys in `moved`), refused as `changedSince` if anything moved, was dropped or joined the section since; its Undo and Redo put every key back in one step, refused like a move would be when the page changed round it (a heading still lands only between sections), and the menu offers it to anyone; a move never hides a line's own Undo or "Undo adding it". At most 97 lines (the ADR's 98 left out the Member check). A schema change (`PageActivity.moved`). The nightly clean-up takes an erased line's keys out of a move with it.
- **ADR 0007 accepted** (Scott, 19 Dec): drag a line on a computer, or Move in its menu on a phone; a heading takes its section; Undo from a 30-second toast naming the move, Ctrl+Z on a computer, or later from the line's menu. Sam, Jo and Izzy were consulted on paper first. MODEL §5.1 and §7, the glossary (**Move**) and SPEC §6 updated.

## Deleted means deleted (18 Dec 2026, deployed 19 Dec)
Scott's decision for production: a dropped line is gone, not kept as a struck-through trace. No schema change.
- **Drop and Still waiting? No are sent at once and take the line off everyone's page**: no "Dropped" trace, no "No longer waiting on Dan", no Bring back on a line. The toast says "Dropped." or "No longer waiting." with **Undo** for 30 seconds (other toasts still go after 6).
- **A line someone has open stays in their menu** if another person drops it meanwhile, so their Save is answered ("Jo has dropped this line since") and their words aren't lost.
- **The nightly clean-up** (a new `sweeper` Lambda, 02:00 London time, on the sandbox and every branch) erases every line dropped or ended an hour or more before, with its earlier words, every action about it, and any copy of its words still hidden on an Idea. A paste that added it with others keeps them, so its Undo still takes the rest back. It logs counts, and one error line, "clean-up failed for a Circle", with only the Circle's id and the error's name, for a Circle it couldn't read or finish (left for the next night), or "clean-up failed: could not list Circles" if it couldn't even start; it stops cleanly within its time. It may only scan for the Circles' ids, and query, update and delete inside a Circle's partition (CDK tests).
- **This erases stored data on a schedule, old items included (ENGINEERING §8a):** a run erases any line an older version dropped or ended. Production's table was emptied and Home seeded again on 18 Dec (Scott's decision), so there's none there now; the tests still run the sweep over the old shapes. Backups keep an erased line until they age out: 35 days of point-in-time recovery, about 91 days for an export.
- The Undo of making a Project now works when its only lines were dropped.
- **A Drop's Undo isn't lost to another toast:** a later toast shows for its own time, then the Drop's comes back for what's left of its 30 seconds. A Drop that turns out done already (the line had gone, or it waited over 10 minutes to send and was sent again) says "Dropped." with no Undo and no error.
- **A refused Save on a line dropped meanwhile keeps its words** after leaving the page and coming back, and for several lines at once.

## Docs: P16 and P21 for Drop (18 Dec 2026)
- **P16** is now "Every action can be taken back, and a Drop for 30 seconds": deleted means deleted. **P21**'s examples no longer include a dropped line, which leaves the page and is erased.

## A list carries on (18 Dec 2026)
Scott, after the first live use ("a plain line after a list is another list item"); an amendment to R1 of the line-model reset.
- **A line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list.** A line after a Tick, a Date, a Heading or a Waiting on is still Plain.
- **The preview shows it first:** the bullet and "After a list item"; Plain keeps the line plain, as typed. A paste reads each line against the one before it; a blank line in it ends the list ("- flour", "- eggs", a blank, "Mix it all together." leaves the last Plain).
- **No schema change:** a list item is stored as before (`listItem` on a Plain line), and stored lines are untouched.

## Compact lines, wider on a laptop (18 Dec 2026)
Scott, from real use on a laptop: "lists should be compact" and "better use the screen estate when we are not on mobile". Layout only; nothing behaves differently.
- **A Project's lines sit one row apart**, with no gap between them: 44 px a line on a touch screen (was 54), still a full tap; 32 px with a mouse and no touch screen. A touch screen laptop keeps 44 px. A heading has a little room above it. A tick box is drawn smaller inside its tap, lined up with the text, so two Ticks in a row don't touch.
- **Every compact button is one row tall**, so with a mouse and no touch screen they're 32 px too: Bring back, Undo, Undo adding it, Change, Plain, No date, Try again, Ideas' Add again and Bring back, and Archive.
- **Wider than a phone (700 px and up), the page is one column 760 px wide** (was 480), and the toast is as wide. A phone is unchanged. One column for now: the round-10 desk view's two panes aren't built yet.

## Docs: fixes and features side by side (18 Dec 2026)
- **ENGINEERING §8a:** `main` is always fit to deploy. A production fix is a small PR off `main` with a test, ahead of feature work; a feature slice merges only when finished and tested; one slice in progress at a time; reports name the site.

## Production setup (18 Dec 2026)
- **Weekly export to S3**, production only: every Sunday at 03:00 London time, EventBridge Scheduler exports the table to a private bucket, with no code of ours. Each export is kept about 91 days. The restore drill finds it in DynamoDB's Exports list, or the bucket's name in the root stack's `DrawerExportBucket` output (not in `amplify_outputs.json`). A sandbox has no export ([`docs/rounds/prod-deploy-plan.md`](docs/rounds/prod-deploy-plan.md)).
- **`amplify.yml`:** Amplify Hosting builds `main` on Node 24: the backend with `ampx pipeline-deploy`, then the web app. A merge to `main` deploys production ([`docs/rounds/prod-deploy-plan.md`](docs/rounds/prod-deploy-plan.md)).
- **ENGINEERING §8a, production data:** additive schema changes, old items still read, migrations tested on a copy, nothing copied from production, only a merge deploys. The reviewer checks each.

## The line-model reset: fix round (18 Dec 2026, not yet deployed)
Scott's decisions A to F on the review ([#95](https://github.com/scottejames/drawer/issues/95)), the reviewer's bugs, and the slop-hunter's cuts. No schema change.
- **A Tick still for someone who has left** can be saved with new words or a new date: the menu's For list shows them as "Izzy (left)", and Save no longer refuses it. Giving a line to someone who has left is still refused.
- **Undo adding these 3 lines:** the menu of any line of your own paste offers to take back the whole paste, as one line's own Add does.
- **"Undo adding it" is offered only while nothing has happened to the line since**: not after a tick then an untick, a chase (even one undone), or Still waiting? No. The server reads the page's actions to decide the same.
- **A link's name shows as it is:** a second web address in it stays part of the name, with no split.
- **The line's menu no longer changes under you** while someone else edits the line: it stays as it opened, and a Save that would overwrite their change is refused, keeping what you typed.
- **A year half typed in the Date field** ("0002") isn't a day: the menu says "Type the whole date, year and all." The server refuses it too.
- **Blank as the server finds it:** a line of only invisible characters (or "-- " and one) shows no preview and can't be added; a paste leaves it out. "waiting on the" and "waiting on https://…" aren't a Waiting on (the address stays the line's link).
- **Words nobody can see are none:** beside a link or a day, a zero-width space or similar is saved as no words, so a bare link shows its title or site name and a Date only its day. Sent any other way, the server refuses it. "waiting on the https://…" isn't a Waiting on either.
- **A refused Save shows what the line now says:** "Jo has changed this to "Book the van Friday" since, so nothing was changed." (decision G), as the row shows it: a Date's day, "Waiting on Dana …", a link's name.
- **Every Undo reads its page's actions**, a refused one included, so a refusal costs the same reads whatever it found.
- **A range isn't a date:** "Camp 12-14 Jan" (or "12–14 Jan", "Mon 12-Wed 14 Jan") stays as words, and the preview says "12-14 Jan is a range, kept as words". It used to read 14 Jan, leaving "Camp 12-".
- **With the keyboard up, the preview stays in sight while you type:** a box low on the page used to have its preview, reasons and Where under the keyboard, so Add was tapped unseen. The page now scrolls up just enough, the box staying in sight; nothing moves when they're in sight already, or as the box opens.
- **Code:** comments say the rule, not who decided it or when (slop rule 20); one `lineProblem` for the phone and the server; `readLine` on one path.

## The line-model reset (built 18 Dec 2026, not yet deployed)
Scott's reset ([#95](https://github.com/scottejames/drawer/issues/95), [`docs/rounds/line-model-reset-proposal.md`](docs/rounds/line-model-reset-proposal.md), ADR 0005 amended). A line's typed words are read once, on Add, into its kind, text and fields, then disregarded. **The GraphQL schema changed (`dateText` gone, `earlier` carries the link): the sandbox needs a redeploy; old test data isn't migrated (the test Circle starts empty).**
- **Reading on Add, explicit cues only, in one order:** a marker at the start ("-- " Tick, "- " list item, "waiting on Dan"), else ":" at the end a Heading, else one plain date a Date, else "@Jo" a Tick for Jo, else Plain. Inside a Tick the date and @Name are its fields. The date as typed and the "@" come out of the text; nothing else is tidied. Gone: "like the line above", the blank line, a date ending "?", "Jo to …", the label's taps.
- **The add box previews the real row**, with a short reason for anything not read ("12 Dec is past, kept as words"), and one **Plain** that keeps every word. A paste previews every line, each with its own Plain.
- **Rows** show the text, then the day ("Pay by · Tue 12 Jan"); "Waiting on Dan" then its text.
- **The line's menu edits the line in its own terms:** a "Words only" box that's never read, then only that kind's fields (a Tick's date and For; a Date's day; a Waiting on's name, I chased them, Still waiting? No; a link's name and address). One **Save** ("Saved."), **Drop**, **Close**, and **Undo adding it** for whoever added the line. The kind never changes. Nothing typed in the menu is kept on the phone.
- **Server:** `changeDate` and `dateText` are gone; `changeLine` carries the text and the kind's fields, never the kind; Undo puts an old link back.

## Docs: open items move to GitHub issues (17 Dec 2026)
- Everything still open (slice 3a's review and live-check findings, decisions for Scott, design questions, nits, live checks owed, and the parked ideas from `docs/LATER.md`, the AI spike questions and MODEL §10) is now a GitHub issue, #25–#82, with labels. LATER.md, OPEN-QUESTIONS.md and MODEL §10 point to them instead of listing them. CLAUDE.md: the lead files checked findings as issues; a fixing PR says "Fixes #N".
- **PRINCIPLES:** P2 and P11 reworded by Scott without "Step" (the next step, moving lines around); meaning unchanged. Fixes #38.
- **ENGINEERING §3:** slop rules 15–19 (one rule one function; a test next to what it can break; exports need an importer; placeholders name their PR; one function per window of days). Fixes #39.

## Slice 3a: dates, Waiting on and "for you" (16 Dec 2026)
Scott's slice 3a decisions ([`docs/rounds/slice-3-proposal.md`](docs/rounds/slice-3-proposal.md), ADR 0005's one table), on the phone, the server and the domain. Tested with the in-memory fakes; nothing has touched AWS. **The GraphQL schema changed: the sandbox needs a redeploy.** No migration: Home's stored item has no time zone, and is read as Europe/London.
- **The label reads dates, Waiting on and names as you type**, in plain code: "Date · Tue 12 Jan", "Tick · Sat 9 Jan", "Tick · For Jo" ("For you" when it's yours), "Waiting on Dan", "Date · Fri 18 Dec. Asking to agree comes later", and why a date stays as words ("12 Dec is past", "12 Jan is a Tuesday"). "-- " is a Tick whatever it says; a line ending ":" is a Heading; no year means the next one coming; the weekday always shows, the year only more than six months away; "today" is the Circle's (Europe/London for Home). Only current Members' whole names count. A paste reads the same way.
- **The label's taps:** a Date offers a Tick or Plain, a Waiting on Plain or a Tick, a "?" line a plain Date, a Tick or Plain, each its own word to tap.
- **On the page:** a Date, or a Tick with a date, starts with its day; a Tick for someone says "For Jo" or "For you"; a Waiting on is one quiet row, "Waiting on Dan about the quote", "since Tue", and "chased Mon" once chased.
- **The line's menu** (a tap on the line): **Change date** (pick the day in its Date field, then Save) rewrites the date in the words in the style it was typed, and "was Tue 12 Jan" shows until the end of the next day, from the action, never the words; if Jo changed it while Sam had the menu open, Sam's change says so. **I chased them** and **Still waiting? No**, which leaves "No longer waiting on Dan" struck through, with Bring back. A Date or Waiting on opens the menu with the keyboard down.
- **Undo on the line only for whoever did it** (a chase, a Change date), that day and the next; anyone else finds "Chased by Sam, Mon" with Undo that change in the line's menu.
- **"2 for you"** on each Project in the list: your open Ticks there. An archived Project shows none.
- **A paste's preview** shows each line's label with its taps, as typing does, so each can be changed before Add, and a Waiting on reads "Waiting on Dan …" as its row will.
- **No signal (household check):** "Not saved yet. Check your connection." with Try again now stays in sight under the tabs as you scroll, the toast goes under it, and a change that couldn't be sent is sent again by itself when the phone is back online or back in the app, so a chase made in a dead spot, and anything after it, is saved. It was there before, but at the top of the page and only on a tap.
- **Fixes from the 17 Dec checks:** the line's menu has one **Save** for everything changed there, words and a picked date together or either alone; the separate Change date button has gone, and a picked date shows in the words before Save (Fixes #25, #26). A date changed by editing the words shows "was" and the same Undo as one picked (Fixes #27). With no signal, the toast says what it will do, not that it's done: "Chased. It'll save when you're back online." (Fixes #28). Every Save closes the menu at once, with or without signal; what was typed (and a day picked) is kept on the phone until the server accepts it, and a refused Save opens the menu again with it. Typing a year into the Date field no longer leaves stray years in the words; a pick replaces a date the label can't use (a wrong weekday, a past day) rather than adding a second; the same day in another year is saved; a date is matched as a whole word ("12 Janets" isn't "12 Jan").
- **Scott's three decisions of 17 Dec on dates** (Fixes #33, #34, #35):
  - **A dated row doesn't say its date twice:** "**Sat 9 Jan** Book a van", not "Sat 9 Jan Book a van Sat 9 Jan". The words stay as typed, whole in the line's menu, and all come back if the line is made Plain. A line that's only a date shows just the day. Only where the date was is tidied: "on" before it, a stray comma or dash. After "by", "for", "until", "till", "before", "after", "from" or "due" ("Pay by 12 Jan") the row keeps the date in the words, as that word matters. A link whose words are only the date is named by its page's title or site.
  - **A line ending ":" is always a Heading**, even with a date or "@Jo" in it ("Sat 9 Jan:", "Ring @Jo:"); only "-- " and "- " come first. ADR 0005's ":" row moves up to row 4.
  - **A date with no year is always the next one coming** (today counts as today), so it's past only when its year is typed ("12 Dec 2026"). It replaces "the nearest one". Accepted: "-- Paid Dan 12 Jan" typed in February reads as next January, and the label says so before Add. A 29 Feb is the next leap year's. A year typed under 1000 ("0999") isn't a date. A day picked in the menu that isn't the next one coming has its year written into the words.
- **After Undo then Redo of a date change**, the row says "was Tue 12 Jan" and has its Undo again, as after the change itself, until the end of the day after the Redo (Fixes #89).
- **The line's menu opens on the line as saved** (consistency re-check, P19): a Date made Plain and saved opens again as Plain, and Save without an edit changes nothing; the words are read again only once they're edited or the label is tapped. A line saved under older rules opens as saved; this replaces Q14's "an old Plain line ending ':' opens as a Heading".
- **Hide till tomorrow is withdrawn** (Scott, 17 Dec, #37: "for now this is not a task tracking tool and hiding part of the information screen makes no sense"): no menu item, no command, no `ASIDE#` items, and the page read no longer has `hidden` (a schema change). "For you" on lines and "N for you" on the list stay.
- **The line's menu offers Undo of anyone's chase**, even after a later Undo on the line (Jo couldn't undo Sam's chase once he had ended and restored the wait).
- **One stored line that can't be read** no longer stops the whole Projects list loading: it's left out and logged. The read was measured on 16 Dec (MODEL §8): no index needed yet.
- **Stored and read back:** lines' dates (and the date as typed), To dos, Waiting on names, since, chased and ended; Undo keeps the text with the words. The reads name the Circle's time zone and who has left. Each new action says "Not saved yet" on its line until saved, with Try again.
- **Fixes to the line rules:** Undo can't put back a To do for someone who has left; fixing a typo in a Date more than half a year past keeps its year; a past date ending "?" doesn't say it will ask. LATER.md's inference gaps are tests now, each fixed or accepted. Domain decisions 62 to 66.

## Docs: slice 3 decided (16 Dec 2026)
Scott's slice 3 decisions, after the paper review ([`docs/rounds/slice-3-proposal.md`](docs/rounds/slice-3-proposal.md)). Nothing is built yet; 3a starts after this.
- **ADR 0005:** every cue in one table, in the order checked, with its label and what a tap on the label does. "-- " is a Tick whatever it says; a date makes a Date; "waiting on Dan" a Waiting on; "@Jo" a Tick For Jo; a date ending "?" a request to agree (3b). The old rejection of "?" is reversed.
- **MODEL:** the Circle's time zone (Europe/London for Home), `Idea.earlier`, Waiting on's fields, no `was?` on a Date, Hide till tomorrow, "For you"; §10 trimmed to what's still open.
- **GLOSSARY:** Undo and Bring back (Take back retired), For Jo / For you (Jo to do retired), Couldn't do it (Not yet retired), Hide till tomorrow (Back tomorrow retired), I chased them, Still waiting?, Change date (Move date retired), Date to agree typed with "?", and the next step's light rules.
- **Hide till tomorrow** (the draft's Back tomorrow, then Remind me tomorrow): on your own Ticks only; it sends nothing, just takes the Tick out of your "for you" count until tomorrow, and nobody else sees it.
- **A label tap** on a Date offers a Tick with that date or Plain; on a "?" ask, a plain Date, Tick or Plain. The lead's twelve readings of the gaps are confirmed by Scott.
- **PRINCIPLES:** P13 reworded by Scott ("After trying the next step, one tap says how it went: Done, or Couldn't do it with an optional line on what happened, kept in Notes."); P21's example "a Waiting on that's over" is now "a line that's been removed". **SPEC §5** matches: Done just ticks, Couldn't do it, Hide till tomorrow; no Not yet or back tomorrow.
- **LATER:** a help screen for the cues, written after Scott has tried slice 3. He'll play with it working, then say what to change.
- **The order of work:** measure the Projects list, the domain line rules, two builders in parallel, a live check and Scott's try (3a); then asking to agree, the next step, Notes and the small ones (3b).

## Joining: the link is checked first (16 Dec 2026)
The GraphQL schema gains a `checkInvite` query (already deployed on the sandbox and test site, and live-checked there).
- **"Join Home?"** is asked before the name box, so you know which Circle a link is for.
- **A link that doesn't work says so straight away**, with the one message every failure gives, before you type a name. With no signal, it says so, with **Try again**.
- **A link you've already used** just takes you into the app.
- Decision 54 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2b: a paste is saved as one (16 Dec 2026)
Scott's ask of 16 Dec. Tested with the in-memory fakes; nothing has touched AWS. **The GraphQL schema changed (`lineIds` on a page's action): the sandbox needs a redeploy.**
- **Add N lines sends one command** (`addLines`) holding every pasted line, read exactly as before. The server writes them all in one transaction with one action (`lines.added`), so a paste is saved whole or not at all, and nobody's page ever shows half of one.
- **One Undo for the lot:** the toast's Undo takes the whole paste back in one step, Redo puts it all back. If someone has ticked, changed or dropped one of its lines since, the Undo says so and nothing is taken back.
- **When it doesn't save:** every line says "Not saved yet" until its one answer comes; with no signal, one "Not saved yet. Check your connection." and Try again sends it all. If the server refuses it, its lines leave the page, one message says why, and the pasted lines are shown again to add.
- **Up to 50 lines a paste.** More, and the preview says "That's 63 lines: a paste can add up to 50 at a time.", with Add off; the server refuses more before reading anything. A new line may take at most 16,000 bytes, so an outsized paste is refused plainly rather than failing every Try again.
- A refused paste comes back in the preview even if Sam had left the page, and never replaces a paste he's looking at. One line says "Add 1 line".

## Docs: one current model, and an index (16 Dec 2026)
- **`docs/MODEL.md`** is the current data model, privacy and history rules, merged from ADRs 0003, 0004 and 0006 without the superseded parts (about 4,900 words in place of about 14,000). Those three ADRs are now history.
- **`docs/INDEX.md`** says which doc to read for which change. The builder and reviewer read its core (glossary, ENGINEERING, MODEL, the slice proposal), then only the rows their change touches, instead of every ADR.
- ENGINEERING.md, SPEC.md and the ui-tester now point at MODEL.md for current rules, not the old ADRs.
- No rule changed: the new files restate what was already decided.
## Sign-in: a wrong code for an email with no account (16 Dec 2026)
- A code typed after asking for one with an email that has no account now says "That code isn't right. Check the email and try again.", every time, as for a real account. It said "Something went wrong. Check your connection", which was untrue and told which emails have accounts. Found in the household live check; Cognito's answer was checked on the sandbox.
- As for a real account, the second wrong code (as seen on the test site), or one typed 3 minutes after asking, has expired, and every code's answer takes at least 0.8 seconds, so neither the answers nor their timing tell the two apart (review, 16 Dec). The 3 minutes are still to be confirmed on the sandbox.

## Slice 2: line rules you type, blank lines and links (16 Dec 2026)
Scott's decisions of 16 Dec ([`docs/rounds/slice-2-line-rules-and-links.md`](docs/rounds/slice-2-line-rules-and-links.md)), after a second heading wouldn't save as one.
- Decisions recorded; ADR 0005's cues amended.
- **The line rules:** "-- " or "—" makes a Tick, only "- " a list item, and any line ending in ":" a heading (no word limit, colons before it allowed; a tap made on another label never blocks it, and a tap on the Heading label keeps it Plain). "- Things to pack:" is a list item: the marker wins. In the editor, Save does what the label shows, so an old Plain line ending ":" becomes a heading unless the label is tapped (Q14); kept Plain, the label offers "make it a Heading" back. A line with no marker is like the line above where it lands ("Tick (like the line above)"). The verb list, the section rule, the held tap and the "- " the box started with are gone. The editor opens a Tick as "-- …", so its kind stays; changed words are read again.
- **Blank lines:** Enter on an empty box, or on a marker alone ("-", "--", "—"), adds one, stored as a Plain line with no words; the next line starts Plain. It shows as a small gap, about a third of a line, that opens like any line when tapped (Q15: below the 44 px tap target, Scott's choice).
- **Links** (round 10's L1): the first web address on a line is its link, stored as `Line.link` (a schema change), apart from its kind; the other words are its name, or with none, the site name ("pitchup.com"). It opens in a new tab, one tap target tall; **Change** opens the editor, which shows the name and the address apart, so a new name keeps the address.
- **A bare link's title**, fetched once by the server and stored (`linkTitle`, a new mutation; plain code, no AI). The phone asks once the line's add is answered, or when a page loads with one still missing, apart from its save queue, and shows the site name until then. Public http and https only: never a private, loopback or link-local address, typed, looked up or redirected to (the address is checked, then connected to, so the name can't be looked up again elsewhere); at most 3 s (the lookup included), 3 redirects and the first 64 KB; every HTML entity read, in the page's own character set. It's stored only while the line has no name, its page is live and the asker is still a Member, and stored as "" when the site answers with none, so it's never fetched again; a site that can't be reached is asked again later, up to 3 tries, then given up (the tries are stored on the link). `linkTitle` is recorded as the one write outside `act` (ADR 0003 §4.3, ENGINEERING §5). New dev dependency: `entities` (already in the tree under jsdom) to read HTML entities.
- **Two fixes from the live check** (`.sim-output/live/slice-2-phone-3`): a list or page that couldn't load reads again by itself on coming back online or back to the app (`LoadFailed`); and Redo of Make it a project opens the page again, unless Sam has moved on meanwhile, when the toast offers Open, as for a slow Make.
- **Anything that changes something is a button** (Scott, 16 Dec): Bring back, Archive, Change, Undo that change, Add again, Try again and "+ Add a line" are outlined buttons, compact on rows; getting out (‹ Projects, Invite, Sign out, Not now, Close) stays a word. The rule is in ENGINEERING §4. After the visual check: a darker edge (3.4:1), narrower row buttons with room round them, link lines no taller than others, and a gap under "+ Add a line".
- **Fixes from household live check 4 and its ui test** (`.sim-output/live/slice-2-phone-4`): the start-up "Couldn't reach the Drawer" reads again by itself, like the other load errors, and once more after 30 s. Every load error is also tried again when the window gets the focus. A link line opens in the editor with its name in a "Link name" box (the title or site for a bare link, never a blank line), judged with its address back in, as typing did, so Save with no edit changes nothing. A refused Save is said above the editor's buttons. A link's name keeps the words as typed (spaces tidied; empty brackets and quotes, and the address's full stop, gone; "[Docs](https://…)" is "Docs"), and a second address stays plain after the link. The Add button never adds a blank line (it's off while the box would add one), so fast taps add a line once; only Enter on an empty box adds a gap, and not within 300 ms of an add, so Enter pressed again in a hurry adds nothing. On a project page, the Projects tab goes back to the list, as "‹ Projects" does. Close with typed words asks first, as Archive does. A paste is read exactly as typing would: headings, the line above, and an empty line as a blank line. Bring back on an Idea now has a toast with Undo (archive it again), and archived Projects have Bring back on their row, with Undo.
- **One word, Archive** (Scott, 16 Dec): an Idea's choices are Make it a project and **Archive**; the Deleted row is **Archived (n)**, with **Bring back**. Toasts say "Archived …" and "Brought back …". In code and the API the Idea state is `archived` (`archiveIdea`, `idea.archived`, `archivedIn`: a schema change). The lead migrates the sandbox's items stored as `deleted` when deploying.

## Slice 2: Ideas become Projects; Archive (16 Dec 2026)
Scott's model of 16 Dec ([`docs/rounds/slice-2-proposal.md`](docs/rounds/slice-2-proposal.md), "Scott's decisions, 16 Dec"). Tested with the in-memory fake; nothing has touched AWS. **The GraphQL schema changed (`archived` on a Project and in an action's fields): the sandbox needs a redeploy.**
- **Every Project starts as an Idea.** Tap an Idea: **Make it a project** or **Delete**. Making one takes the Idea's words as the title, takes it off the Ideas list, and opens the new, empty page with the add box ready. The toast's Undo puts the Idea back and returns to Ideas. The Projects tab has no box to make one from a title; when it's empty it says how, with **Go to Ideas**. "Undo making this project" has gone.
- **Archive** on a Project's page, with Undo: it leaves the list for a quiet **Archived (n)** row at the bottom, which says who archived it. An archived page keeps every line and who did what, read-only, with one button, **Bring back**. If Jo archives a page Sam has open, Sam's next change says "Jo archived this project, so nothing was changed." and the page turns read-only.
- **The server refuses a Project made from a title** (`createProject` is no longer a command), so every Project comes from an Idea there too, not only in the app.
- **Add to a Project** is gone, until it comes back with AI ([`docs/LATER.md`](docs/LATER.md)).
- **The Ideas | Projects tabs sit at the top,** under the header, and stay there as a long page scrolls, as in the round-10 prototype (they were at the bottom).
- **Switching tabs reads the tab again,** as coming back to the app does.
- **Adding lines** (fixes from the ui check and the household check on the test site):
  - "+ Add a line" opens right under the first heading, as in round 10, and the box sits where the line will go, so the new line appears next to it, in sight. **Where** always shows its choice ("Under Izzy"), on a page with no headings too ("Top of the page"). At the end only when you pick it (Scott, 16 Dec).
  - A line added after others on a page with no headings is labelled by the whole page, as at the end (it was shown as a Tick after 60 Plain lines).
  - The box stays where your finger is as lines are added above it, so quick taps on Add keep landing on Add, and its Add button fits its card.
  - A paste of several lines shows them with their labels first; **Add N lines** or **Cancel**.
  - The toast says where a line went only when that's true ("Added under Jo: Plain."), and a heading by its words ("Added a heading: Sam."). A heading goes where the box is, like any line, not to the end of the page.
  - The toast moves to the top when the add box, an editor or the line you just tapped is in the lower half of the screen, so it never covers them (as in the round-10 prototype).
- **Make it a project waits for the server** (review, 16 Dec): it's sent once the Idea itself is saved, and the page opens once the Project is made; until then Ideas says "Making … a project…". If you've typed, or moved to another tab or page, by the time it's made, you stay where you are and the toast offers **Open** (review 4). A refused Make leaves you on Ideas, told why once. Undo of a Make goes back to Ideas once the server has taken it back; refused, you stay on the page. A Delete straight after an Undo waits for the Undo. **Not saved yet** shows on either tab.
- **Coming back to the app, or a pull down, on Ideas reads Ideas** (it read the Projects list).
- **"You're invited" reads again when you come back to the app,** so a laptop moves on once you've joined on your phone (household check).
- **Offline, nothing is lost** (household check, 16 Dec): a save with no signal, one that fails in any way, or one with no answer in 10 seconds now says **Not saved yet** with Try again. Before, an Idea captured offline showed as saved, the queue stuck, and it and every later Idea were lost on reload.
- **From the ui test on the test site** (16 Dec): Redo after Undo of a Make shows on Ideas and sorts the Idea again; picking **At the end** in Where keeps the box under your finger, focused; tapping the label leaves the typing in the box, so Enter adds; closing a line's editor puts the focus back on the line; the Add button holds still for the first line; an empty page has no empty card.
- **Archive asks first** when words are typed in the add box or an editor and not added, as leaving the app does.
- **Saying what happened:**
  - After an Undo the toast says "Undone." with **Redo**; after a Redo, "Redone." with Undo.
  - A refusal ("Jo has changed this since…") is said by the line it's about, or under the title, not at the foot of a long page.
  - Ticking a line Jo had already ticked says quietly "Already done by Jo." by the line.
  - A line's editor opens ready to type.
- **Getting around:** the browser's Back on a page goes back to the list (a plain History API step, no router), and the list keeps its scroll position when you come back to it.
- **Docs and process:** Scott's decisions of 16 Dec are in the slice 2 proposal, and the glossary (Idea, Ideas, Project, Archive), the spec and [`docs/LATER.md`](docs/LATER.md) follow them. The reviewer now traces every scope item to a PR and compares the layout with the round-10 prototype; the builder checks its "not in this PR" list against the proposal.
- Decisions 34 (revised), 49, 51 and 55 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2: Project pages, on the phone: changing a line (16 Dec 2026)
Slice 2 PR 3e. Tested with the in-memory fake (component tests, and Playwright on the phone at 390x844: the main journey, 30 lines and a paste of 10, offline then Try again, and Sam and Jo on one page from two phones); nothing has touched AWS.
- **Tap a line's words to change them:** the same live label, a warning when a ticked line would stop being a Tick ("no longer ticked (was done by Jo)"), **Drop**, and "Changed by Jo, Tue · Undo that change". A line pasted as "Book a van:" stays Plain when saved again.
- **Two people at once:** if Jo changed or dropped the line while Sam had it open, Sam's Save says so and keeps his words; Save again uses them. Jo's tick during Sam's change keeps both.
- **Leaving or reloading** with new words in the editor not yet saved asks first.
- Decision 53 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2: Project pages, on the phone: adding lines (16 Dec 2026)
Slice 2 PR 3d. Tested with the in-memory fake; nothing has touched AWS.
- **+ Add a line** opens one box under the line you last touched, with a live label from what you type ("Tick", "Heading", "List item", "Tick (like the rest of Tyres)"). Tap the label to switch Plain and Tick; the choice holds until you change Where or close the box. After a list item the box starts with "- "; an empty "- " ends the list. The box follows what you add.
- **A paste of several lines** adds each one as plain text, in order, with one Undo for all of them. Each says "Not saved yet" until its own save is answered.
- **Leaving or reloading** with words typed in the box and not yet added asks first.
- Decisions 51 and 52 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2: Project pages, on the phone: the page (16 Dec 2026)
Slice 2 PR 3c. Tested with the in-memory fake; nothing has touched AWS.
- **The project page:** its lines in order, with "added by Jo, Tue" once for a run of lines one person added together, and "done by Jo, today" on a ticked line. Tick and untick in one tap, with Undo. A dropped line stays struck through, with **Bring back**. Each line not yet saved says "Not saved yet" until its own save is answered.
- **A new Project opens its page** straight away; while it's empty, "Undo making this project" stays as a way back.
- A page is read again on opening, on coming back to the app, and on a pull down. One opened while a change waits for Try again says so instead of "Loading…".
- Decision 50 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2: Project pages, on the phone: the Projects tab (15 Dec 2026)
Slice 2 PR 3b. Tested with the in-memory fake (component tests, and Playwright on the phone); nothing has touched AWS.
- **Two tabs, Ideas | Projects,** at the bottom, opening on Projects. Projects are listed with the newest action first. A new one is made from a title, with "Made Winter tyres." and Undo. Every "Undone." offers Undo again, to put it back.
- **Not live:** the list is read again on coming back to the app, and on a pull down at the top.
- **Saving:** a change shows at once and is saved one at a time; with no signal, "Not saved yet. Check your connection." and **Try again**. Leaving or reloading the page with something not saved asks first, on the Ideas tab too.
- **A refused change** says why, naming who changed it since. If the list can't be read to show what's there now, it goes back to how it was.
- Decisions 48 and 49 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2: Project pages, on the phone: reading them (15 Dec 2026)
Slice 2 PR 3a, the groundwork for the Projects tab; nothing new on screen yet. **The GraphQL schema changed (`reader` and `names` on the projects and project reads): the sandbox needs a redeploy.**
- The app can read the Projects list and a page, with every Member's name, so a page can say who did what.
- The in-memory fake now acts as one server for two phones (two pages of one browser in the Playwright build), through the real rules.
- One id maker, one set of refusal messages, one toast and one "Try again" message for the whole app (the Ideas tab uses them too; it looks the same).
- Decision 47 in [`src/domain/README.md`](src/domain/README.md).

## Slice 2: Project pages, the server (15 Dec 2026)
Slice 2 PR 2: drawer-api accepts and stores the page commands, and answers two new queries. Tested against fakes; nothing has touched AWS. **The GraphQL schema changed (new `projects` and `project` queries and their types): the sandbox needs a redeploy.** The table and the Lambda's permissions are unchanged.
- **Stored** under the Circle as `PROJECT#{pid}` and `PROJECT#{pid}#LINE#{id}` (ADR 0003 §7, ADR 0006 D9). Every write to a page is conditioned on the Project's newest action, so two people at once are taken one at a time and both kept when they don't clash (two adds, a tick during a change); a lost race is decided again, never overwritten.
- **`projects`** lists the Circle's Projects, newest action first; **`project`** gives a page: its lines in order and the actions on it, naming a sorted Idea only to its author.
- **Line commands name their Project**, so a line is found only on its own page (decision 42).
- **`tooManyChanges`**, a new answer: a line or title whose kept words would no longer fit in storage can't be changed again (decision 43).
- **`unchanged`** reaches the app as its own answer (a tick someone else had just made), so it offers no Undo.
- **Several writes to one page at once** (a run of ticks, a paste): each lost race waits a moment and tries again, up to 5 times, so all are kept; a device sends a page's writes one at a time.
- **Live checks owed** on the sandbox before anyone tries it: see the PR description.

## Slice 2: Project pages, the rules (15 Dec 2026)
The domain core for Projects with a page of lines (slice 2 PR 1). Pure rules and tests: no server, screen or AWS change yet, and the server still accepts only slice 1's commands.
- **Projects:** make one with a title, rename it, and (from an Idea) Make a Project, where the Idea's words become the title. Everyone in the Circle sees every Project, the one with the newest action first (by the server's clock, not the phone's).
- **Lines:** add a line (Plain, list item, Heading or Tick), change its words, tick and untick (who and when), Drop and Bring back. A page lists its lines in order, dropped ones included. Add to a Project turns an Idea's words into a line.
- **Undo** of each of these reverses exactly that one action, only if what it wrote is still there; otherwise it's "changed since" and nothing is overwritten. Taking back a change keeps the words it replaces, so it can itself be undone. Making a Project can't be undone once anyone has added a line. Anyone who can change a Project can change or undo anything on it, other people's changes included (Scott, 15 Dec); protections are parked in LATER.md.
- **Two people at once:** two lines added at the same place are both kept, in the order they were made; a tick during a word change keeps both; ticking a line someone has just ticked is simply done; a Save on a line someone dropped, or changed meanwhile, is refused so the app can keep the typed words.
- **The label** (`infer`): "- " (or "* ", "• ") makes a list item; one to four words ending in ":" make a Heading; a section with a strict majority of open Ticks (at least 3 lines) makes a Tick and says so ("Tick (like the rest of Tyres)"); otherwise a line starting with a word from the verb list makes a Tick. Tapping the label for Plain or Tick overrides it. A dropped heading starts no section (its lines, and a line added under it, belong to the heading above), and dropped lines don't count. Dates, Waiting on and @Name arrive in slice 3.
- **Position keys** say where a line sits on its page, so adding one never moves another; a key of the wrong shape is refused rather than looped on.
- **The verb list** starts as the round 10 prototype's 22 verbs (`src/domain/inference/verbs.ts`); "book", "order" and "check" wait for the date cue in slice 3.
- Decisions 26 to 41 in [`src/domain/README.md`](src/domain/README.md); ADR 0006's "Open for slice 2" marks what they settle.

## Slice 1: joining without the link, on the phone (15 Dec 2026)
- Someone signed in with no Circle now sees "You're invited to Home." with **Join Home** for each Circle their email is invited to, instead of only "Ask someone for an invite". Join goes to the same name step as a link, and **Not now** goes back to the list. With no working invite (none, expired, or for another email) it's "Ask someone for an invite." as before.
- The link works as before. Joining on one device and tapping Join on another still lands you in the Circle. Signing out mid-join leaves nothing on screen for the next person.
- Tested with the in-memory fake (component tests and a Playwright run on the phone); not yet tried on the sandbox.

## Slice 1: joining without the link, server side (15 Dec 2026)
Found on the owner's first live try: Jo couldn't get Sam's link onto her phone, signed in with her own email, and landed on "Ask someone for an invite" with a working invite waiting. Tested against fakes; nothing has touched AWS. **The GraphQL schema changed (a new `invitedTo` query, and `joinCircle` takes a token or a Circle): the sandbox needs a redeploy.** The table and the Lambda's permissions are unchanged.
- **`invitedTo`** lists the Circles the signed-in, verified email has a working invite to, by name only, newest invite first, each once, leaving out any Circle the person is (or was) a Member of.
- **`joinCircle(circleId, name)`** joins one of those without the token, by the same rules as a link: the invite checked inside the transaction, the name only once it works, one answer for every invite failure, and a join sent again answered as success.
- **How invites are found by email:** making an invite also writes an `EMAIL#` lookup item in the same transaction, and joining deletes it. **Invites made before this deploy have no lookup**, so they still work by link but aren't listed: make a new one.
- **After review:** Not now after a refused join goes back to the list as the server has it now, so a dead invite isn't offered again. `invitedTo` reads only the Circle's own item, not its Members, and ENGINEERING §5 names it beside `joinCircle` as the operations an invite authorises. A test pins Cognito's rule that an email must be verified before it changes, since a verified email is the only proof for a join by Circle. The verified email is lower-cased in one place, where it's read from Cognito. Duplicate tests at the higher layers were cut.

## Process: Scott is the backstop (15 Dec 2026)
- A **live check** comes before Scott tries anything: the reviewer's owed live checks, then the new `household` agent (two or more people on separate phones, real sign-in, passing things between them outside the app) and the `ui-tester`, on the hosted test site (`docs/ENGINEERING.md` §9).
- Slice proposals list their real moments, including off-path ones.
- A test inbox lets agents read their own sign-in codes (`tools/sign-in-code.sh`).

## Test front end on the internet (15 Dec 2026)
- The sandbox's app is now served over HTTPS by Amplify Hosting at a test address, so invites can be tried on real phones anywhere. Test data only; updated by hand (see `docs/rounds/backend-deploy-plan.md`).

## Process: two more slop rules (15 Dec 2026)
- `docs/ENGINEERING.md` §3 gains rule 13 (no two tests checking the same thing) and rule 14 (one function per value derived from the same source), from the slop-hunter's invites review.

## Slice 1: invites, on the phone (15 Dec 2026)
The screens for inviting and joining, against the in-memory fake; not yet tried on the sandbox.
- **Invite:** a new **Invite** button at the top of Ideas opens "Invite someone": type their email, tap **Make an invite link**, then **Copy link** and send it yourself ("Drawer doesn't email them: you send them the link."). It says the link works once, only for that email, for 7 days. If the Drawer can't be reached, trying again resends the same invite, so there's never a second link.
- **Join:** opening a link asks you to sign in "with the email your invite is for", then to choose the name the others will see. "That name's taken, pick another." and the 40-character limit are the only specific answers; every other failure is "This invite doesn't work. Ask for a new one.". **Not now** leaves it. After joining you land on your own, empty Ideas, and the link leaves the address bar.
- **Privacy, end to end:** a Playwright test has Sam capture an Idea and invite Jo, then Jo join on the same phone. She sees none of Sam's Ideas in her list, and deleting or undoing by Sam's ids gets exactly the answer a made-up id gets.

## Slice 1: invites, server side (15 Dec 2026)
Any Member can invite someone by email, and they join by the link (ADR 0003 §4.3). Tested against fakes; nothing has touched AWS. **The schema is unchanged, but the Lambda's permissions and settings changed: the sandbox needs a redeploy.**
- **Inviting** is an `act` command. The app makes the link's token and sends only its hash; the Invite holds the Circle, the email and a 7-day expiry. Drawer sends no email: the inviter sends the link. The invited email is set up in Cognito, with no message, so it can sign in by code.
- **Joining** (`joinCircle(token, name)`): the Circle comes only from the invite, which must be there, unexpired (checked again inside the transaction) and for the signed-in, verified email. Every invite failure gives the same answer after the same reads. Then the name: unique in the Circle, ignoring case ("That name's taken" reaches only the invited person). One transaction uses up the invite and writes the name, the Person and sign-in lookup (if new), the Member, the membership and the activity. Sending the join again after it worked is answered as success.
- **After review:** names are compared by one rule (`nameKey`: NFC, invisible characters removed, spaces folded, case ignored), so a look-alike name is "taken"; the join's Delete also checks the invite's Circle and email; the email is read with `AdminGetUser`, not `ListUsers`. Invites making uncapped Cognito accounts is accepted at friends-only scale (Scott, 15 Dec; LATER.md).
- **New permissions for the Lambda:** delete an item (the invite) and, on the one user pool, `AdminGetUser` (the joiner's verified email, one person by username) and `AdminCreateUser` (the invited email). New dependency: `@aws-sdk/client-cognito-identity-provider`.

## Slice 1: a Delete keeps its id, for the Deleted row (15 Dec 2026)
Server side of Undo from the Deleted row (Scott, 15 Dec). **The schema changed: the sandbox needs a redeploy.**
- A Delete keeps its own activity id on the Idea (`deletedIn`), and the `ideas` read returns it (only to the Idea's author, as before).
- Undo checks it with the state (ADR 0006 D2): a Delete is taken back only while the Idea is still deleted by that Delete. Taking it back removes the id.
- Storage removes a field that's no longer set, and conditions on it being absent, instead of storing an empty value. Every deleted Idea has the field; no Idea was stored before it.

## Slice 1: the Ideas tab (15 Dec 2026)
The phone screen for Ideas, against the API from the backend PRs. Tested against an in-memory fake; not yet tried on the sandbox.
- **Capture:** one sentence, kept exactly as typed, at the top of the list straight away, with the box ready for the next. Blank words send nothing; over 1,000 characters (counted as a person counts them) stays in the box with a plain message. The app checks with the core rules' own `checkIdeaWords`. There's no Undo of a capture.
- **List:** your unsorted Ideas, newest first, only once loaded ("Loading your ideas…" until then). "Only you can see your ideas."
- **Delete with Undo:** tap an Idea, then Delete; it goes at once, and "Deleted. Undo" shows for 6 seconds. Undo puts it back in its place.
- **The Deleted row** (P16, ADR 0003 §6; Scott, 15 Dec): a folded "Deleted" row at the bottom of Ideas, closed by default, lists your deleted Ideas, each with Undo at any time, taken back through the normal command with a new id. A second Delete no longer loses the first one's way back. A Delete the server refused offers no Undo there, and saved words that weren't kept are listed under a "Not saved" heading.
- **Saving:** every change goes through one save-watcher, one command at a time and in order, so an Undo never overtakes its Delete. If a save fails, the change stays on screen with "Not saved yet. Check your connection. Try again"; Try again resends the same command under the same id, so nothing is written twice. Nothing retries on its own. If the server refuses, the list is reloaded as the server has it, with a plain reason, and refused words go back in the box. New ids are UUIDv7s made on the phone.
- **After review:**
  - **Try again more than 10 minutes later** gets "That waited too long to save, so it didn't. Try it again." (the server refuses ids that old), and the words go back in the box. The clock message is only for a fresh save the server says is off its clock. The app uses the core rules' own `withinClockWindow` to tell the two apart. Nothing is resent behind the person's back under a new id.
  - A refusal reloads the list only once nothing is left in the queue, and again if something changed on screen while it loaded, so no change vanishes.
  - A refused Delete takes its toast away (no Undo for a Delete that didn't happen).
  - Delete and Undo ignore a second tap.
  - Sign out asks first if a change isn't saved yet, and stops the queue, so nothing is sent after signing out.
  - `createdAt` is no longer fetched (nothing shows it).
  - **After the recheck:** when several saves waited too long, every one's words come back: the first in the box, the rest under "Not saved", each with Add again. A refused capture leaves the list at once, and a refused Delete's toast goes at once, without waiting for the rest of the queue. An answer that lands after Sign out no longer tells the next person they have unsaved changes.

## Slice 1: sign-in (15 Dec 2026)
The app's first real screens, against fakes; nothing here has touched AWS.
- **Sign in** with an emailed code (Cognito's choice-based sign-in, emailed code only, no passwords): your email, then the code. Plain messages for a wrong or expired code, too many tries, and anything else. **Sign out** from the top of the screen; it leaves the signed-in screens at once, even if Cognito's sign-out fails.
- **Nobody can find out who uses Drawer:** a known and an unknown email get the same screen ("If … is in the Drawer, we've emailed it a code.") and the same answer to a wrong code. The user pool client pins Cognito's `PreventUserExistenceErrors` (Amplify's default, now asserted in `amplify/backend.test.ts`).
- **Tab icon:** `public/favicon.svg`, so the browser's request for one doesn't fail.
- **No Circle yet:** someone signed in who isn't a Member anywhere sees "Ask someone for an invite."
- **Only what slice 1 has:** the app opens on Ideas with no tab bar. The three tabs, opening on Projects (spec §5), come back with Projects in slice 2.
- **One seam to AWS** (`src/backend.ts`): screens see sign-in and the three API operations, never Amplify, and every failure comes back as one "failed" answer with the detail in the console. `amplify-backend.ts` is the real one; `fake-backend.ts` runs the real core rules in memory for tests and the end-to-end build.
- **Settings:** the app reads `amplify_outputs.json` when it's built. CI has none, so its build says it can't reach the Drawer; the end-to-end tests use the fake. How to try it on the sandbox is in the README.
- New dependency: `aws-amplify`, the Amplify client for Cognito sign-in and AppSync (ADR 0002). Initial JS is 144 KB gzipped (limit 200).

## Fix: a reused id reveals almost nothing (15 Dec 2026)
- **Privacy:** a command under another Member's activity id now gets the same answer as one under an unused id (before, an old id gave "not found" if used and "invalid" if not). Only your own resend of the same command is answered as done; anything else under a used id goes through the clock and the rules, and is "invalid" where an unused id would be accepted. That one case still differs (a recent id with a command that would be accepted: "accepted" if unused, "invalid" if used). It isn't usable: ids are random (74 bits), never shown to another Member, and it works only within 10 minutes. Scott accepted that remaining case (15 Dec). Also a corrected handler comment, and an api test that couldn't fail removed (the membership guard is tested in `table.test.ts`).

## Slice 1: the backend's infrastructure (15 Dec 2026)
The Amplify Gen2 backend in `amplify/`, checked offline; nothing deployed. Deploying waits for Scott: [backend-deploy-plan.md](docs/rounds/backend-deploy-plan.md).
- **Sign-in:** Cognito's emailed one-time code on the Essentials plan, sent through SES from an address given at deploy time (`DRAWER_MAIL_FROM`; no domain in the repo). No self-sign-up, no password flows for the app, and account recovery is admin-only, so there's no forgot-password route to a password. Cognito still lists PASSWORD as a factor; the deploy plan says exactly what that leaves.
- **API:** `ideas`, `circles`, `act` and `joinCircle`, for signed-in people only, all answered by `drawer-api`. No `a.model()` tables, no API key.
- **Table:** one DynamoDB table in the function's stack: PK and SK, on-demand, point-in-time recovery, deletion protection, TTL on `expiresAt`. The Lambda may only get, query, put, update and condition-check items in it.
- **What Amplify always adds:** an identity pool (now with no guest access, and roles with no permissions) and an IAM mode on the API (which refuses identity-pool callers; the handler refuses anyone without a sign-in). Tests scan every stack, nested ones included, for any grant to either role and for any AppSync permission.
- **Seed:** `amplify/seed-home.ts` makes Home and Scott's Member, Person and sign-in link in one transaction; only Scott runs it. A fixed `SEED` item makes any second run fail, and it reads the table's name from `amplify_outputs.json`.
- **Deploy plan:** a sandbox is for testing only; real family data waits for a permanent branch deployment, a separate decision.
- **Domain:** `newId` makes UUIDv7 ids, for the seed now and the app next.
- New dev dependencies: `@aws-amplify/backend` and `@aws-amplify/backend-cli` (Amplify Gen2, ADR 0002), and `aws-cdk-lib` and `constructs`, its peer, pinned so npm keeps one copy (the table and the overrides Amplify can't express).

## Slice 1: the drawer-api handler (15 Dec 2026)
The server side of Ideas, in `amplify/functions/drawer-api/`. Tested against an in-memory store; nothing deployed.
- **Reads:** `ideas` returns only your own Ideas, newest first; `circles` lists the Circles you're a current Member of (empty means "Ask someone for an invite"). Someone who isn't a Member, a Circle that doesn't exist and a malformed id all get the same "not found".
- **Writes:** `act` reads the command at the boundary, loads only what it names, asks the core rules, and writes the changes and the activity in one transaction, each with its condition, and only while the actor is still a Member. If a condition fails it reloads and decides again, so a retry that raced its first attempt is answered as done, a real change by someone else is "changed since", and someone who left in between gets "not found". Three failed writes in a row is an error, not "changed since".
- **Reads in a safe order:** the Idea is read before the command's own activity, so a resend that crosses its first delivery is answered as done.
- **Who is calling:** only a signed-in person (a Cognito user-pool `sub`) is anyone; IAM and identity-pool callers are nobody. The caller's own Member item is read first, and nothing else of the Circle is read unless it's current. Undo of a missing activity and of someone else's cost the same reads. `joinCircle` has no handler until invites (PR 5).
- **Errors:** a caller only ever sees the refusals above or "Something went wrong. Try again."; the detail goes to the log, never to the caller.
- **Storage reads are checked:** a stored record that doesn't read as one fails the request instead of being trusted.
- New dev dependencies: the AWS SDK's DynamoDB client and document client, for the table.

## Slice 1: core rules (15 Dec 2026)
The pure domain core for Ideas, in `src/domain/` ([README](src/domain/README.md), with Scott's 15 accepted decisions).
- **Ideas:** capture one (words kept as typed; blank or over 1,000 characters is refused), delete it, and take the Delete back, which restores the state it had before (Later stays Later). There is no Undo of a capture.
- **Privacy:** an Idea is seen only by its author, in every state. Anyone else, and anyone who isn't a current Member, gets the same "not found" as for something that doesn't exist. Property tests check this over generated Circles.
- **History:** every accepted command returns the changes to write and its Activity record (states only, never words). Undo is refused with "changed since" if the Idea changed after; a retry of the same command returns the same activity and writes nothing; a command id more than 10 minutes off the server's clock is refused.
- **After review:** a command naming another Circle is "not found"; an id whose time can't be read is refused (`idFrom` reads ids at the boundary); a different command reusing a used id is refused rather than answered as done; characters are counted as a person counts them (👍🏽 is one); Undo checks every field the action wrote.
- 58 domain tests at 100% coverage. New dev dependency: fast-check, for the property tests.

## Docs follow-up: joining and AI (15 Dec 2026)
From the automatic review comments on PR #2.
- **Joining:** redeeming an invite is the one operation allowed before membership, authorised by a valid, unexpired invite for the signed-in email. Every failure gives the same message.
- **AI:** the spec no longer says the AI drafts a page's structure (ADR 0006 D7).

## ADR clean-up before the domain core (15 Dec 2026)
Docs only, from the ADR review, so slice 1 PR 2 has one direction. Index: [docs/adr/README.md](docs/adr/README.md).
- **Ideas:** an Idea is visible only to its author in every state, and only its author can delete it. Slice 1 has no Undo of capturing an Idea; Delete has Undo.
- **Writes:** one order of checks (membership, then a safe retry, then the clock, then the domain core). Taking back any create sets `removedAt`.
- **Joining:** no self-sign-up. Scott's one-off seed creates Home; everyone else joins by a single-use Invite for their own email, from any Member, and picks a name unique in the Circle.
- **Words:** glossary adds Person, Invite, Activity and Taking back; ENGINEERING §1 drops Step, KeyDate and Briefing; the spec and ADR 0003 are marked or fixed where ADR 0006 changed them.
- **Tracking:** ADR 0006 marks its Consequences done or pending and lists what is open for slice 2; the slice-1 proposal records Scott's go-ahead and answers.

## ADR 0006: ADR 0003 reconciled with pages of lines (15 Dec 2026)
Accepted by Scott, all as recommended. Details in [ADR 0006](docs/adr/0006-reconcile-0003-with-lines.md).
- **Taking someone off a page** clears their to-dos and agree asks, with a warning and a note, instead of being refused. Undo puts them back and warns if anything was added since.
- **Undo of edited words:** a line keeps its earlier words, so the activity record stays free of text. One take-back condition covers every record.
- **Removal:** Ideas use their `state`, deleting a line drops it, and everything else uses `removedAt`.
- **The next step** is stored on the Project (`pinnedLineId`), so only one can be pinned.
- **"New since you looked"** replaces since-lines; seen times live on the Member.
- **Dropped:** Steps, KeyDate `for`/`time`/`status`, Project-scoped Info, Blocked by between Ticks (to LATER.md), and context on Steps.
- **Wording:** P14 now says AI turns words and photos into Suggestions. ADR 0001 no longer says AI structures pages. 0003, 0004 and 0005 point to 0006, and the glossary, spec and LATER.md are updated to match.

## Slice 1
The real app (stage 2) starts. Plan: [slice-1-proposal.md](docs/rounds/slice-1-proposal.md).

### PR 1: scaffold and CI (15 Dec 2026)
- A Vite + React 19 + strict TypeScript app at the repo root. It shows the three tabs (Ideas, Projects, Ask), opens on Projects, and moves between them by tap or arrow keys; the panels are empty.
- `src/domain/` is the home of the pure core; it has no rules yet. Lint, a DOM-free typecheck and DOM-free tests keep it free of React, AWS, the Anthropic SDK and browser globals.
- Checks, each an npm script and a CI step: oxlint, strict typecheck, unit tests with ≥90% coverage of `src/domain/`, a Playwright smoke test on a phone-sized Chrome, and an initial JS budget of 200 KB gzipped. `npm run check` runs them all.
- The repo is now an ES module package. The AI spike keeps its own dependencies in `spike/ai/`; it and the prototype tests run as before.

## Decisions after round 10: prototype frozen (15 Dec 2026)
No prototype changes. These go into the real build. Details in [round-10.md](docs/rounds/round-10.md#scotts-answers-15-dec-2026).
- **Accepted:** ADR 0004 (a page is a list of lines) and ADR 0005 (a line's meaning is inferred once, shown, then stored).
- **Lists:** a line starting with "- " is always a list item; the box continues the list.
- **Privacy:** "Who can see this?" gains **Just me**; "Add to [Project]" says who will see an Idea.
- **P21:** Notes record what the page can no longer show.
- **Ask** says "We don't have that" rather than guess.
- **The spec** (v0.2) now describes pages of lines instead of Steps plus Info.
- **Known inference gaps** are parked in LATER.md as test cases.

## Agent team: cheaper runs (15 Dec 2026)
- Each agent now sets a model: Opus for builder, reviewer and principles-critic; Sonnet for designer, ui-tester, ux-reviewer, sim-user, slop-hunter and synthesiser.
- Each agent has only the tools it needs (no Gmail, artifacts or Chrome tools; browsers run through Playwright).
- Agents write their full report to `report.md` and hand back a short summary.
- The synthesiser reads only the current round's reports, not every old round in `.sim-output/`.
- The ui-tester checks by measuring the page and opens a screenshot only to confirm a failure.

## Round 10 and follow-up 10a (15 Dec 2026)
Fix pass after the round 9 hands-on reviews and the first UI tester run. Report: [round-10.md](docs/rounds/round-10.md).

**Fixed**
- **Undo:** reverses one change only. Before, it restored a whole saved copy and wiped later work. It no longer closes what you're typing in.
- **Nothing jumps (P20):** on desk, the right-hand pane jumped to the top after every action, including when a toast ran out. It now keeps its place.
- **Adding lines:** after Add, the box sits directly under the line you just added, so you can see it and type the next one.
- **Dates:**
  - a past date or a wrong weekday stays Plain;
  - a date with no year means the nearest one, backwards or forwards;
  - a past date never asks anyone to agree, and moving a date into the past clears an open ask.
- **Rename:** typed text survives a redraw.
- **Focus** goes into rename, Reply and "What happened?" as they open.
- **The toast** never covers a form or the thing just changed.
- **Tap targets** on the phone are at least 44 px.

**Changed**
- **Dates:**
  - a verb plus a future date gives a **Tick with a date** ("Book a van for Sat 9 Jan");
  - Move date rewrites the date in the words too.
- **The line editor** is just the words, the live label and the Plain/Tick escape. The kind chips are gone.
- **Lists:**
  - the Plain/Tick choice holds for the following lines until Where changes;
  - Where starts at the section you last used;
  - the toast says where the line went.
- **Delete is a Drop,** so it always leaves a trace. "Not any more" on a Waiting on leaves "No longer waiting on …".
- **Taking someone off a page** (Only for) clears their to-dos and asks there, with a note.
- **The suggestion** reads "Suggested · not checked yet", with Looks right / No thanks.

**Added**
- **Ways back after the toast has gone:**
  - remove your own note or reply, and Bring back;
  - Take back on a chase, and on Fine by me;
  - Cancel the ask;
  - Put back as an Idea.
- **"added by Izzy, Tue (3 lines)"** once per run of lines, and "changed by Jo".
- **Principle 20:** "Don't move what the person is looking at".
- **The `ui-tester` agent:** it checks every principle the screen can show, as pass/fail, in a real browser.
- **Tests:** `prototype/tests/undo.cjs` and `prototype/tests/scroll.cjs`. Each fails on the old code and passes on the new.

**Docs**
- ADRs 0004 and 0005 updated to match. Both are still Proposed.

## Round 9: inference only (14 Dec 2026)
Report: [round-9.md](docs/rounds/round-9.md). Proposal: [inference-only-proposal.md](docs/rounds/inference-only-proposal.md).
- **No kind picker:** a line's kind is worked out once, from its words and its section, shown in a live label, then stored. The only escapes are Plain and Tick.
- **Ask someone to agree** is a quiet tap on a Date line.
- **ADR 0004** (a Project page is a list of lines) and **ADR 0005** (meaning is inferred at entry) were written, both Proposed.
- **A repo `CLAUDE.md`** holds the round playbook, so a fresh session can carry on.

## Round 8: the live label (14 Dec 2026)
Proposal: [triggers-proposal.md](docs/rounds/triggers-proposal.md).
- **A live label** under the add box says what the line will be saved as.
- **Next step** can be set from Add a line.
- **Projects:** they can be renamed, and making one from an Idea asks "Who can see this?".
- **"New since you looked"** marks on lines, notes and the project list.

## Rounds 4–7: a project page is lines (14 Dec 2026)
Reviews: [round-5-reviews.md](docs/rounds/round-5-reviews.md), [round-7.md](docs/rounds/round-7.md).
- **Pages instead of steps:** a Project became a page of lines (plain, heading, tick, waiting on, date) rather than a list of Steps with a Briefing. Real projects aren't linear.
- **"Add a line"** was chosen over a markdown document, as "less scary".
- **Notes** are shown open, with avatars and replies.
- **Budgets removed:** summing prices from the words on every render was hidden logic. That led to **principle 19**: meaning is inferred once, shown, then stored.
- **Non-linear scenarios** for the simulated users ([scenarios-nonlinear.md](docs/scenarios-nonlinear.md)).

## Round 3: simplify (14 Dec 2026)
Report: [round-3.md](docs/rounds/round-3.md).
- **Plain words** throughout, and a Calls chip in place of the "What fits now" tiles.
- **Ask** sits under the capture box and says when it doesn't know.
- **Privacy:** "Only for" (an allow-list) replaced "Hide from".

## Rounds 1–2 and foundations (14 Dec 2026)
Reports: [round-1.md](docs/rounds/round-1.md), [round-2.md](docs/rounds/round-2.md).
- **Foundations:**
  - the spec, principles, engineering rules and glossary;
  - the agent team;
  - Family Brain was renamed **Drawer**, and the family data anonymised.
- **AI spike:** 43 eval cases on Claude Opus 5.5. Listen marks Events missed or cancelled instead of writing Facts.
- **ADRs:**
  - 0001 stack and 0002 Amplify Gen 2;
  - 0003 data model and privacy (Proposed): sign-in by email code, and private items as an allow-list;
  - principle 18: prefer the AWS way.
- **Home** is "For you" plus a Calls chip. "What happened?" at Done is optional. Spoons (effort) were dropped.
