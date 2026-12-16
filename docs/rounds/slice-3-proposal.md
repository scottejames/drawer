# Proposal: slice 3, meaning on the page (for Scott's decision)

**Status:** **Scott answered all ten questions as recommended (16 Dec 2026).** Next: the paper review (ux-reviewer, principles-critic), then his go-ahead to build. No code until then.
**Builds on:** slice 2 (on main), [`MODEL.md`](../MODEL.md), [ADR 0005](../adr/0005-meaning-inferred-at-entry.md), [`slice-2-line-rules-and-links.md`](slice-2-line-rules-and-links.md), the round-10 prototype.
**Part of:** parity with the round-10 mock-up (spec §11 stage 2, no AI): slice 2 Projects (done), **slice 3 meaning**, slice 4 privacy and desk. Then Scott and Jo use it for real.

## What you can do at the end
- **Type a date and it's a Date.** "Dentist 12 Jan" is saved as a **Date** line, shown with its day ("Tue 12 Jan"). "Book a van for Sat 9 Jan" is a **Tick with a date**. A past date or a wrong weekday stays Plain (ADR 0005 cue 2). **Move date** changes the date in the words and on the line together.
- **Ask someone to agree a date:** a tap on a saved, future Date line, then a person. They see **Fine by me** (and can take it back); everyone else sees "Jo hasn't said yet".
- **Waiting on:** "waiting on Dan about the quote" is saved as **Waiting on: Dan**, with since when. **Chase** records when you last chased; **They replied** then **Not any more** ends it, leaving "No longer waiting on Dan".
- **Someone's to do:** "@Jo" anywhere, or "Jo to …" at the start, makes a Tick that's Jo's to do, shown "Jo to do".
- **"2 for you"** on the Projects list: your open to-dos there.
- **The next step:** tap **Make this the next step** on an open Tick. It shows as a card at the top of the page with everything round it in the page, and **Done** / **Not yet**. Both open **What happened?**: what you write goes into the Project's **Notes**. Not yet also offers **Back tomorrow** (sets it aside for you only, until tomorrow; no count, nobody told).
- **Notes:** a Notes section on each page, newest first. **Add a note** (words). Notes can be removed and brought back, never edited. Notes about actions are shown only for what the page can no longer show (P21).
- **Edit an Idea's words** and **rename a Project** (Scott, 16 Dec; sim Sam: typos stay).
- **Ideas box keeps typed words** on this phone, as the page's add box does since slice 2 (it replaces the "unsaved-words warning" task: leaving never asks).
- **A paste reads dates, Waiting on and names too**, exactly as typing would.

**Not in slice 3:** Who can see this (Just me, Only for), Later on Ideas, the desk view (slice 4); photos in Notes; AI, Suggestions, Ask; replies to notes; reordering lines; times on Dates.

## The PRs (each about 400 lines or fewer, excluding tests)
0. **Projects index first** (a GSI or a list record): opening the Projects list read 0.4 to 0.8 s at 5,000 actions against a 1 s limit, and "for you" adds to that read. Schema change: sandbox redeploy.
1. **Domain: the new cues.** Waiting on, Date (with the Circle's "today"), @Name / "Jo to …", in front of slice 2's rules; Move date; the shape checks the server runs. The LATER.md inference gaps become failing tests here, then fixed or accepted.
2. **Server and phone: Dates and Waiting on.** Show them, Move date, Ask to agree / Fine by me, Chase / They replied / Not any more, each with Undo.
3. **Server and phone: to-dos and "for you".**
4. **Next step and Notes:** pin, the card, Done / Not yet / What happened, Back tomorrow, Notes.
5. **Small ones:** edit an Idea's words, rename a Project, the Ideas box keeps typed words.

Builders in parallel where files don't overlap (0 and 1 first, then 2 and 4). Each PR gets the reviewer and slop-hunter; then one deploy, the live check (household and ui-tester), fixes, and you try it.

## Real moments (each gets a test; the household run plays them)
- Sam types "Dentist 12 Jan" on 13 Jan: it's Plain (past). On 11 Jan it's a Date. "Tue 12 Jan" in a year where 12 Jan is a Wednesday: Plain.
- "Did Jo say 18 Dec?" (a question with a future date): today a Date. Question 4.
- Two "waiting on Dan" lines on one page.
- Jo moves a Date while Sam is agreeing to it: Sam's Fine by me says it moved, and asks again.
- Sam pins the next step while Jo ticks it on her phone.
- The pinned line is dropped, or its add is undone.
- Done on the next step with no signal: the tick and the note wait together, and save once.
- Sam types "@Izzy" but Izzy isn't a Member: it's just words.
- Back tomorrow at 23:50, then opened at 00:10.
- An Idea renamed on one phone while it's made into a Project on another.

## Questions for Scott (recommendations in bold)
1. **Size:** **two halves with a try in between**: 3a = PRs 0 to 3 (meaning: dates, waiting on, to-dos, "for you"), live check, you try it; 3b = PRs 4 and 5 (next step, Notes, small ones). Or all at once?
2. **"Today" for dates:** **one fixed time zone per Circle, Europe/London for Home**, stored on the Circle (a one-way door: MODEL §9). Or the phone's own zone?
3. **Agreeing a date:** **one person per ask** (ask again for another). Or several people at once? (MODEL §10.)
4. **Questions with dates** ("Did Jo say 18 Dec?"): **a line ending "?" stays Plain**, and the label says so. Or accept that it becomes a Date and the label tap fixes it?
5. **Fine by me's way back:** **Undo** (the same word everywhere, as with Archive / Bring back). Or "Take back" as the glossary says now?
6. **Two "waiting on Dan" lines:** **allowed, both show** (they may be about different things). Or warn on the label ("already waiting on Dan above")?
7. **The pinned line dropped or taken back:** **the page has no next step** until someone pins one (nothing chosen automatically). Or the card says "The next step was dropped"?
8. **Moved dates:** **"was 12 Jan" shown for a day**, worked out from the line's earlier words (no new field). Or always shown?
9. **Notes photos:** **later** (with Things, St4). Or in 3b?
10. **Later on Ideas:** the tracker has it in slice 4, your 16 Dec notes say slice 3. **Slice 4**, with the other Ideas changes. Or here?

## Scott's answers (16 Dec 2026)
All ten as recommended: two halves, 3a (PRs 0 to 3) then a try, then 3b (PRs 4 and 5); one time zone per Circle, Europe/London for Home; one person per ask; a line ending "?" stays Plain; Undo for Fine by me; two "waiting on Dan" lines both show; a dropped pinned line leaves no next step; "was 12 Jan" shown for a day, from the earlier words; Notes photos later; Later on Ideas in slice 4.

## Calls I made without you
- Put the Projects index first, because "for you" makes the slow read slower.
- Dropped the "unsaved-words warning" in favour of keeping typed words, since slice 2's "leaving never asks" (16 Dec) replaced the warning.
- Left replies to notes out (no round since 10 has needed them).
