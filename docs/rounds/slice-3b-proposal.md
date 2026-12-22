# Slice 3b: the next step, Notes, and tidying the line rules (proposal)

**Status:** Proposed, 18 Dec 2026. Owner's questions answered 22 Dec 2026 (below); paper review next; nothing is built until the owner says go.
**Builds on:** [`slice-3-proposal.md`](slice-3-proposal.md) (3b's first plan, 16 Dec), the line-model reset ([`line-model-reset-proposal.md`](line-model-reset-proposal.md), [#95](https://github.com/scottejames/drawer/issues/95)), [`prod-deploy-plan.md`](prod-deploy-plan.md), ENGINEERING §8a, [MODEL](../MODEL.md) §3 and §6, [ADR 0005](../adr/0005-meaning-inferred-at-entry.md) as amended.
**What's different from 16 Dec:** production now exists and a merge deploys it, so every PR must be whole and safe on stored data. The reset moved asking to agree from a typed "?" to a button on a Date (#95). Hide till tomorrow was withdrawn (#37), so it isn't on the card.

## What 3b is for
3a and the reset made the page read well. 3b makes it useful for getting a job done: one Tick can be pinned as the **next step**, at the top of the page, with **Done** and **Couldn't do it**; a Project gets its **Notes**, where "What happened?" and anything else worth keeping goes; and the small rough edges the reset's live check found (#96–#101, #104) are smoothed first, because the owner is now using it for real. Asking someone to agree a date comes last, and only if the owner still wants it after using the rest.

## What you can do at the end

### Part 1: the line rules, tidied (fixes first)
| # | What changes for the person | Where |
|---|---|---|
| [#104](https://github.com/scottejames/drawer/issues/104) | "-- Book a van 9 Jan @Jo" saves as "Book a van", Sat 9 Jan, For Jo; "Pay by 12 Jan" as "Pay", Tue 12 Jan. An @Name or date at the **start or end** comes out whole, with one linking word before a trailing date (by, on, for, until, before, after, from, due). In the middle only the "@" comes out. The preview shows the exact result; Plain keeps every word. | domain (`readLine`), tests; the phone shows it through the existing preview |
| [#96](https://github.com/scottejames/drawer/issues/96) | "--", "-" or "waiting on" with nothing after: Add stays off. | domain (`lineProblem`, shared by phone and server) |
| [#98](https://github.com/scottejames/drawer/issues/98) | "30 Feb" and an "@Jo" left as words on a Date line each get a reason in the preview ("30 Feb isn't a day", "@Jo stays as words on a Date"). | domain reasons, phone preview |
| [#50](https://github.com/scottejames/drawer/issues/50) | A single pasted line gets the same preview as typing. | phone |
| [#97](https://github.com/scottejames/drawer/issues/97) | A bare link's preview says "named by its page title once added", so the row renaming itself is expected. | phone words only |
| [#99](https://github.com/scottejames/drawer/issues/99) | After Close, Drop or Still waiting? No, focus goes back to the line (or where it was), never the page body. A short link name gets a 44 px tap target. | phone |
| [#100](https://github.com/scottejames/drawer/issues/100) | A dropped row and "No longer waiting on Dan" say who and when, as a ticked line does ("dropped by Jo, Tue"). | phone (from the activity already read); no new data |
| [#101](https://github.com/scottejames/drawer/issues/101) | Removing a Tick's date shows "was Sat 9 Jan", and every menu Save by you gets the same inline Undo, whatever it changed. | phone, from the activity record |

### Part 2: small ones
- **Rename a Project**: "Rename" in the page's menu. The server and domain already do it (with `earlier`, Undo and the "changed since" check); this adds the phone.
- **Edit an Idea's words**, with Undo. Adds `Idea.earlier` (decided 16 Dec), as a line has.
- **The Ideas box keeps typed words** on this phone, per person, cleared on sign-out, as the page's add box already does. Leaving never asks.

### Part 3: Notes
- A **Notes** section at the foot of each page, newest first, each note with who and when.
- **Add a note**: a small link under the Notes heading; words only (photos later, St4). No editing: remove and add again. A removed note is struck through with **Bring back** (P16, P21).
- Notes about actions are grey. In 3b only **Couldn't do it** writes one (see question 3).

### Part 4: the next step
- **Make this the next step** in an open Tick's menu pins it. One pin per Project; nothing is ever pinned automatically, and a page doesn't need one.
- The pinned Tick shows as a **card at the top of the page**: its words, its date and For if it has them, **Done** (just ticks) and **Couldn't do it** (an optional one-line "What happened?", saved as a note). The line stays where it is (P20).
- The **Projects list** shows a Project's next step under its title, so Sam can see a call he could make without opening anything (SPEC §2's success test).
- A pinned line ticked or dropped by anyone stops being the next step. A card open at the time says "That step was dropped" (or "Jo did that"), with nothing to tap.

### Part 5: asking to agree a date (last; see question 5)
- **Ask … to agree** in a Date's menu, picking one Member who can see the page. The Date row shows "Asking Jo to agree".
- Jo sees "Can you agree?" on the row and **Fine by me** (with Undo). It counts in her "for you".
- If the date is changed after Jo agreed, she's asked again (decided 16 Dec).

## Not in 3b
Who can see this (Just me, Only for), Later on Ideas and the desk view (slice 4); #80, #81, #82, #94 (slice 4); photos in Notes (St4); replies to notes; AI and Suggestions; reordering lines; a help screen for the cues (#75, after the owner has used it); #40's four kinds of Undo (only #101's part here); Hide till tomorrow (withdrawn, #37).

## Production data (ENGINEERING §8a)
Every item is additive. No migration anywhere.
| Part | Stored change | Old items still read? |
|---|---|---|
| 1. Line rules | None. Only how new words are read on Add changes; saved lines are never re-read. | Yes: untouched. |
| 1. #100, #101 | None: who/when and "was" come from activity already stored. | Yes. |
| 2. Rename | None new (`title`/`earlier` exist on every Project). | Yes. |
| 2. Edit an Idea | New optional `Idea.earlier`; new verb `idea.reworded`. | Yes: a missing `earlier` is "never edited". Tested. |
| 2. Ideas box | Phone storage only. | n/a |
| 3. Notes | New `NOTE#` items under a Project; new verbs `note.added`, `note.removed`. | Yes: a Project with no notes shows an empty Notes. |
| 4. Next step | New optional `Project.pinnedLineId`; new verbs `line.pinned`, `line.unpinned`. | Yes: missing means no next step. |
| 5. Ask to agree | New optional `agree`, `agreed` on Date lines; verbs `line.askedToAgree`, `line.agreed`. | Yes: missing means no ask. |

The GraphQL schema only gains fields and operations. Nothing is renamed or removed.

## The PRs, in order
Each is a whole thing a person can use when it merges, because a merge deploys production. Each gets reviewer and slop-hunter, then a sandbox and test-site check before the owner merges.
1. **This proposal, decided** (docs: MODEL, GLOSSARY, ADR 0005's #104 rule, SPEC).
2. **Line rules tidied:** #104, #96, #98, #50, #97.
3. **Rows:** #99, #100, #101.
4. **Rename a Project, edit an Idea, the Ideas box keeps words.**
5. **Notes.**
6. **The next step** (needs Notes for Couldn't do it).
7. **Ask to agree**, if question 5 says so.
Then household and ui-tester on the test site, and the owner tries it.

## Real moments (each gets a test; the household run plays them)
- Sam types "-- Ring the garage about the MOT by Fri 9 Jan" on the bus: "Ring the garage about the MOT", Fri 9 Jan. "-- Ask @Jo to ring Eastwick Garage" keeps "Ask Jo to ring Eastwick Garage", For Jo.
- Jo pastes 12 lines from a message, one of them "--" alone: it shows no preview row and isn't added.
- Sam pins "Ring Eastwick Garage" while Jo ticks it on her phone: whichever lands second is told, and nothing is pinned to a ticked line.
- Jo drops the pinned line while Sam has the card open: "That step was dropped", nothing to tap; next time no card.
- Sam taps Couldn't do it in a car park with no signal, types "closed till 2", and puts the phone away. It's saved once when he's back online, as a grey note.
- Sam taps Done, then Undo: the tick goes, the line is the next step again (if nothing else was pinned since).
- An Idea's words are edited on Sam's phone while he makes it a Project on the laptop: one wins, the other is told, nothing is lost.
- Izzy removes a note by mistake an hour later: it's struck through with Bring back.
- Jo renames "Car" to "Car: MOT and service" while Sam has the page open: Sam's page shows the new title on its next read.
- Asking: Sam asks Jo to agree "Dentist Tue 12 Jan"; Jo changes it to Thu 14 Jan; Sam's view says she changed it, and nobody is asked to agree a date that's gone.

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
