# Slice 3b: the next step, Notes, and tidying the line rules (proposal)

**Status:** **Decided by the owner, 22 Dec 2026**, after the paper review (below): build it, in the order of the PRs here.
**Builds on:** [`slice-3-proposal.md`](slice-3-proposal.md) (3b's first plan, 16 Dec), the line-model reset ([`line-model-reset-proposal.md`](line-model-reset-proposal.md), [#95](https://github.com/scottejames/drawer/issues/95)), [`prod-deploy-plan.md`](prod-deploy-plan.md), ENGINEERING §8a, [MODEL](../MODEL.md) §3 and §6, [ADR 0005](../adr/0005-meaning-inferred-at-entry.md) as amended.
**What's different from 16 Dec:** production now exists and a merge deploys it, so every PR must be whole and safe on stored data. The reset moved asking to agree from a typed "?" to a button on a Date (#95). Hide till tomorrow was withdrawn (#37), so it isn't on the card.

## What 3b is for
3a and the reset made the page read well. 3b makes it useful for getting a job done: one Tick can be pinned as the **next step**, at the top of the page, with **Done** and **Couldn't do it**; a Project gets its **Notes**, where "What happened?" and anything else worth keeping goes; and the small rough edges the reset's live check found (#96–#99, #101, #104) are smoothed first, because the owner is now using it for real. Asking someone to agree a date is parked.

## What you can do at the end

### Part 1: the line rules, tidied (fixes first)
| # | What changes for the person | Where |
|---|---|---|
| [#104](https://github.com/scottejames/drawer/issues/104) | "-- Book a van 9 Jan @Jo" saves as "Book a van", Sat 9 Jan, For Jo; "Pay by 12 Jan" as "Pay", Tue 12 Jan. The exact rule is below. The preview shows the result; Plain keeps every word. | domain (`readLine`), tests; the phone shows it through the existing preview |
| [#96](https://github.com/scottejames/drawer/issues/96) | "--", "-" or "waiting on" with nothing after: Add stays off. | phone only: on the server it would mean reading words again (P19), and the line's menu may set any words |
| [#98](https://github.com/scottejames/drawer/issues/98) | "30 Feb" and an "@Jo" left as words on a Date line each get a reason in the preview ("30 Feb isn't a day", "@Jo stays as words on a Date"). | domain reasons, phone preview |
| [#50](https://github.com/scottejames/drawer/issues/50) | A single pasted line gets the same preview as typing. | phone |
| [#97](https://github.com/scottejames/drawer/issues/97) | A bare link's preview says "named by its page title once added", so the row renaming itself is expected. | phone words only |
| [#99](https://github.com/scottejames/drawer/issues/99) | After Close, Drop or Still waiting? No, focus goes back to the line (or where it was), never the page body. A short link name gets a 44 px tap target. | phone |
| [#101](https://github.com/scottejames/drawer/issues/101) | Removing a Tick's date shows "was Sat 9 Jan", and every menu Save by you gets the same inline Undo, whatever it changed. | phone, from the activity record |

**#104's rule** (plain code, P19):
1. **A date that's read comes out wherever it is**, as now, with one linking word just before it if that word only says "this date": **by, on, due, for**. "Ring the garage on 9 Jan about the MOT" is "Ring the garage about the MOT", Sat 9 Jan.
2. **"before", "after", "until" and "from" stay**, because they change the meaning. The row shows the day after the text, so it still reads right: "Don't book before · Sat 9 Jan".
3. **An @Name that's read comes out whole at the end** of what's left once the date is out, a web address after it aside. Anywhere else, the start included, only the "@" comes out ("Ask Jo for the key"). No linking word goes with a name: "Get the keys for @Jo" is "Get the keys for", For Jo.
4. **Only what was read comes out.** A past date, a wrong weekday, an "@Jo" on a Date line, and anything in a Waiting on or a Heading keep every character.
5. **What's left round a date or name goes with it:** a full stop, comma or "!" after it (before it, only a comma), a dash or colon left at either end, and brackets left empty ("Party (9 Jan)" is "Party").
6. If nothing is left ("-- by 12 Jan"), the words stay as typed; a Date that is only its date shows just the day.

*Points 3, 5 and 6 as changed by the owner on 22 Dec, once the first build showed what they did: a name at the start used to come out whole, which left "and @Kit bring the tent".*

### Part 2: small ones
- **Rename a Project**: "Rename" in the page's menu. The server and domain already do it (with `earlier`, Undo and the "changed since" check); this adds the phone. Whoever renamed it gets the same inline Undo as a menu Save (#101).
- **Edit an Idea's words**, with Undo. Adds `Idea.earlier` (decided 16 Dec), as a line has, and the same inline Undo on its row. If the edit is refused (someone made the Idea a Project meanwhile), the edited words stay in the box to copy.
- **The Ideas box keeps typed words** on this phone, per person, cleared on sign-out, as the page's add box already does. Leaving never asks.

### Part 3: Notes
- A **Notes** section at the foot of each page, newest first, each note with who and when.
- **Add a note**: a small link; words only (photos later, St4). With no notes there's only the link, no heading. No editing: remove and add again. A note's way out is **Remove**: it's struck through with **Bring back** (P16). Not "Drop", which erases a line for good.
- **"2 notes" near the top** of the page when there are any; a tap goes down to them. Nothing when there are none.
- No grey notes about actions in 3b: nothing here needs one (see the synthesis). They come with taking someone off a page (slice 4).

### Part 4: the next step
- **Do this next** in an open Tick's menu pins it, and **Not next** unpins it. One pin per Project: a new pin replaces the old one, and its Undo puts the old one back. Nothing is ever pinned automatically, and a page doesn't need one.
- The pinned Tick shows as a **card at the top of the page**: its words, its date, For and link if it has them, **Done** and **Couldn't do it**. The line stays where it is (P20), with a small grey "Next", and a tap on the card's words goes to it. Pinning from further down never moves the line being looked at. No card on an archived page.
- **Done** ticks the line. The card stays in place, saying "Done by you · Undo", until the page is next opened, so nothing jumps (P20).
- **Couldn't do it** leaves the line open and still next. It asks "What happened?" (optional, one line). With words, they're saved as an ordinary note, shown with the step's words, and the toast says "Kept in Notes" with Undo. With none, nothing is saved: a row of empty "Couldn't do it" notes would be a tally of failures (P15). The note is saved even if the line was ticked, dropped or unpinned meanwhile.
- **Someone else changes the step while the page is open:** the card stays, says what happened ("Done by Jo", "That step was dropped", "Jo changed the next step") and offers nothing to tap; the next open shows the page as it is.
- The **Projects list** shows a Project's next step under its title, in full, never cut short, and without its date or For. SPEC §2's success test (a call Sam can make without opening anything) is met when the number is in the step's own words.

### Part 5: asking to agree a date
Parked by the owner (question 5), with #79.

## Not in 3b
Asking to agree a date (parked, with #79); grey notes about actions (slice 4); #100 (closed: a dropped line leaves the page); Who can see this (Just me, Only for), Later on Ideas and the desk view (slice 4); #80, #81, #82, #94 (slice 4); photos in Notes (St4); replies to notes; AI and Suggestions; reordering lines; a help screen for the cues (#75, after the owner has used it); #40's four kinds of Undo (only #101's part here); Hide till tomorrow (withdrawn, #37).

## Production data (ENGINEERING §8a)
Every item is additive. No migration anywhere.
| Part | Stored change | Old items still read? |
|---|---|---|
| 1. Line rules | None. Only how new words are read on Add changes; saved lines are never re-read. | Yes: untouched. |
| 1. #101 | None: "was" comes from activity already stored. | Yes. |
| 2. Rename | None new (`title`/`earlier` exist on every Project). | Yes. |
| 2. Edit an Idea | New optional `Idea.earlier`; new verb `idea.reworded`. | Yes: a missing `earlier` is "never edited". Tested. |
| 2. Ideas box | Phone storage only. | n/a |
| 3. Notes | New `NOTE#` items under a Project, with an optional `removed` mark (who and when) for Bring back; new verbs `note.added`, `note.removed`. | Yes: a Project with no notes shows an empty Notes. |
| 4. Next step | New optional `Project.pinnedLineId`; new verbs `line.pinned`, `line.unpinned`. | Yes: missing means no next step. |

The GraphQL schema only gains fields and operations. Nothing is renamed or removed.

## The PRs, in order
Each is a whole thing a person can use when it merges, because a merge deploys production. Each gets reviewer and slop-hunter, then a sandbox and test-site check before the owner merges.
1. **This proposal, decided** (docs: SPEC; GLOSSARY and MODEL, including "Book a van Theo", "Pay by", "Done writes a note", Date to agree marked parked; ADR 0005's stale cue table replaced by one current table with #104's rule).
2. **Line rules tidied:** #104, #96, #98, #50, #97.
3. **Rows:** #99, #101.
4. **Rename a Project, edit an Idea, the Ideas box keeps words.**
5. **Notes.**
6. **The next step** (needs Notes for Couldn't do it).
Then household and ui-tester on the test site, and the owner tries it.

## Real moments (each gets a test; the household run plays them)
- Sam types "-- Ring the garage about the MOT by Sat 9 Jan" on the bus: "Ring the garage about the MOT", Sat 9 Jan. "-- Ask @Jo to ring Eastwick Garage" keeps "Ask Jo to ring Eastwick Garage", For Jo. "-- Don't book before 9 Jan @Jo" keeps "before". "Pay by 12 Jan @Jo." on a Tick is "Pay".
- Jo pastes 12 lines from a message, one of them "--" alone: it shows no preview row and isn't added, and the button says **Add 11 lines**.
- Sam pins "Ring Eastwick Garage" while Jo ticks it on her phone: whichever lands second is told, and nothing is pinned to a ticked line.
- Jo drops the pinned line while Sam has the card open: "That step was dropped", nothing to tap; next time no card.
- Sam taps Couldn't do it in a car park with no signal, types "closed till 2", and puts the phone away. It's saved once when he's back online, as a note, even though Jo has ticked the line by then.
- Sam taps Couldn't do it four times in a week and types nothing: no notes, and the step is still next.
- Jo pins another Tick while Sam has the page open: his card says "Jo changed the next step" and nothing moves.
- Sam taps Done, then Undo: the tick goes, the line is the next step again (if nothing else was pinned since).
- An Idea's words are edited on Sam's phone while he makes it a Project on the laptop: one wins, the other is told, nothing is lost.
- Izzy removes a note by mistake an hour later: it's struck through with Bring back.
- Jo renames "Car" to "Car: MOT and service" while Sam has the page open: Sam's page shows the new title on its next read.

## Questions for the owner
1. **Order:** fixes first (PRs 2–4), then Notes, the next step, and asking last? *Recommend yes:* you're using production, so the rough edges you meet daily go first ("fixes first", ENGINEERING §8a).
2. **The pin (#78):** (a) ticking or dropping the pinned line clears the pin in the same write; (b) Undo of that tick or drop puts the pin back only if nothing else was pinned since; (c) unpin with "Not the next step" in the line's menu. *Recommend yes to all three:* one pin, cleared by anything that finishes the line, and a plain way off.
3. **Which actions write a note:** only **Couldn't do it** (one grey note: "Couldn't do it: closed till 2", or just "Couldn't do it" with no words)? Or Done too? *Recommend only Couldn't do it:* a tick already shows who and when on its line (P21), and Done "just ticks" (P13). The 16 Dec text said both; this would change it.
4. **What the asked person sees first, and a past ask (#79):** Jo sees "Can you agree?" on the Date row and it counts in her "for you"; once the date has passed, an unanswered ask just stops showing (no "missed", P15). *Recommend yes:* no new screen, no blame.
5. **Asking to agree:** build it last in 3b, or park it until you or Jo find you need it (P8)? *Recommend park it:* nobody has asked a date in real use yet; the rest of 3b doesn't depend on it, and #79 can wait with it.
6. **PR size:** ENGINEERING §9 says about 400 lines. Notes and the next step may each run over, and splitting them would merge half a feature into production. Allow a whole feature to go over, or split into invisible plumbing (domain and server) first, then the screen? *Recommend allow it to go over:* plumbing nobody can reach is dead code in production (slop rule 17), and one reviewed feature is simpler to test.
7. **#101:** "was …" on removing a date too, and the same inline Undo after every menu Save by you? *Recommend yes:* one rule for every change made in the menu.
8. **The card's words:** the next step card shows only the pinned line (its text, date, For, link) and nothing else from the page? *Recommend yes:* P2 holds only when the line itself carries what's needed (a phone number typed in it), as SPEC §4 says; nothing is guessed from the rest of the page.

## Owner's answers (22 Dec 2026)
1. **Order:** yes, fixes first.
2. **The pin:** already decided on 17 Dec, as recommended (#78).
3. **Notes:** only **Couldn't do it** writes a note; Done just ticks.
4. **The asked person:** decided on 17 Dec (#79), but parked with question 5.
5. **Asking to agree:** parked until someone needs it. Part 5 and PR 7 leave 3b.
6. **PR size:** a whole feature may go over ~400 lines, kept clean; no unreachable plumbing in production.
7. **#101:** yes, one consistent rule for every Save made in the menu.
8. **The card:** shows only the pinned line; nothing guessed from the page.

## Questions for the paper reviewers
**ux-reviewer**
- Is "Make this the next step" findable in a Tick's menu by someone who's never been told? Would "Pin as next step" be clearer?
- The card at the top and the line further down are the same thing: is that confusing, or reassuring?
- Is "Couldn't do it" plus an optional line enough, or does a person expect to say *why* first?
- Notes at the foot of a long page: will anyone find them? Should the page say "2 notes" near the top?
- Does a #104 result like "Pay", Tue 12 Jan read naturally, or should "Pay by" stay?

**principles-critic**
- P1 and P2: does the card put everything needed to do the step in one place, when the line is all it shows?
- P21: is a grey "Couldn't do it" note the only action note justified, given what the page still shows?
- P16: can every new action (pin, unpin, Done from the card, Couldn't do it, add or remove a note, rename, edit an Idea) be taken back, and where?
- P19: is #104's "start or end" rule explicit enough to be code, or is "one linking word" judgement in disguise?
- P8: is anything here built before it's proved needed (question 5 in particular)?
- P20: does Done on the card move anything the person is looking at?

## Paper review (22 Dec 2026, condensed)
**ux-reviewer**
- "Make this the next step" won't be found cold and "pin" is a computer word: use "Do this next" and "Not next".
- The card and the line below read as duplicates unless the line is marked.
- The biggest hole: the proposal never said what Couldn't do it does to the line.
- Notes at the foot need a count near the top, or the newest note under the card; no empty heading.
- "Pay by" reads better than "Pay": keep "by", "until", "before" and "due".
- Also: hide removed notes after a while; show "Not sent yet" on an offline note; say why Add is off for a lone "--".

**principles-critic**
- P19: #104 said nothing about a date in the middle, order, punctuation or parts that weren't read; "before", "after", "until" and "from" carry meaning ("Don't book before 9 Jan" would save as "Don't book").
- P21 and P15: an empty Couldn't do it isn't a trace the page needs, and repeated ones are a tally of failures. With words it's an ordinary note; activity can't hold words anyway (MODEL §7).
- P20: Done on the card removed the card and made the page jump.
- P16: rename, an Idea edit and Couldn't do it had no stated way back later. Pinning over a pin was undefined.
- P2: the success test holds only when the number is in the step's words; never cut the step short in the list.
- P8: editing an Idea adds a one-way door (`Idea.earlier`) with no reported need: confirm or park.
- The glossary, MODEL §3 and ADR 0005's table are out of date.

## Lead's synthesis
The owner accepted the review's recommendations on 22 Dec, and they're written into the parts above. Where the reviewers differ, or the app has moved on:
- **Linking words:** "by", "on", "due" and "for" come out (critic; the owner's own #104 example is "Pay"). "before", "after", "until" and "from" stay (both reviewers). This narrows #104's list.
- **A date in the middle: comes out, not "stays as typed".** The critic wanted it kept. But then changing the date in the menu leaves the old day in the words, the fault the line-model reset removed. Taking its linking word too fixes the damage the critic found ("Ring the garage on about the MOT") with one rule for every position. Confirmed by the owner, 22 Dec.
- **Couldn't do it** keeps its name (P13), and keeps the line open and next.
- **Notes near the top:** the count, not the newest note under the card, because the owner settled that the card shows only the line.
- **Removing a note stays "Remove".** The critic proposed "Drop", but since 18 Dec a Drop erases for good, and a note can be brought back.
- **Editing an Idea stays in**, as decided on 16 Dec.
- **Not taken:** hiding removed notes (wait for real use, P8); "Not sent yet" on a note (the page already says "Not saved yet").
