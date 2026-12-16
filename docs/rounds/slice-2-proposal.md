# Proposal: slice 2, Projects with a page of lines (for Scott's decision)

**Status:** **go-ahead from Scott, 15 Dec 2026, with every question as recommended.**
**Builds on:** slice 1 (on main), ADRs 0003 to 0006, `docs/ENGINEERING.md` (§9 now ends with the live check before Scott).
**Part of:** the plan to reach parity with the round-10 mock-up (spec §11 stage 2, no AI) in three slices:
- **2, Projects.** This proposal.
- **3, Meaning.** Date, Waiting on, @Name and "Jo to…"; "n for you"; the Next step card with Done / Not yet / What happened; Notes.
- **4, Privacy and desk.** Who can see this (Just me, Only for), Later on Ideas, the desk view.

## What you can do at the end
- The app opens on **Projects**, with two tabs, **Ideas | Projects**. Ask comes with AI in stage 3.
- See the Circle's Projects, newest activity first, and make a new one with a title.
- Open a Project and see its **page of lines**, with who added each line, shown quietly ("added by Jo, Tue").
- **+ Add a line:** one box with a live label saying what will be saved.
  - Kinds in this slice: Plain, list item ("- " at the start), Heading ("Tyres:"), and Tick (from the section, or the verb list).
  - Tap the label to switch between **Plain** and **Tick**, and the choice holds for the next lines.
  - A multi-line paste adds each line as Plain.
  - The box follows what you add (round 10a).
- **Change** a line's words, **tick and untick** (one tap, recording who and when), and **Drop / Bring back**. Delete is a Drop, so every line leaves a trace (P16).
- **Undo** reverses exactly one change, both from the 6-second toast and later on the line. If someone has changed it since, it says "Jo has changed this since" and overwrites nothing.
- From an Idea: **Make a Project** or **Add to a Project**.
- Everyone in Home sees every Project. Just me and Only for arrive in slice 4.
- **Nothing moves under you** (P20): the page doesn't jump as others' changes arrive.

**Not in slice 2:** Date, Waiting on and @Name cues; Next step; "for you"; Notes; Only for; Later; desk view; Ask; AI; photos; moving lines between sections.

## The PRs (each about 400 lines or fewer, excluding tests)
1. **Domain core for pages:**
   - the Project and Line types;
   - commands: create Project, rename, add line, change words, tick/untick, drop/bring back;
   - their take-backs, using ADR 0006 D2's `earlier` words;
   - position keys;
   - visibility (everyone in the Circle for now; the allow-list shape stays ready for slice 4);
   - `infer` for cues 0, 4, 5 and 6 in `src/domain/inference/`, with its verb list.
2. **Server:** table keys (`PROJECT#{pid}` header plus `PROJECT#{pid}#LINE#{id}`), `act` for the new commands, `projects` and `project(pid)` queries, conditional writes, and the same-reads rule for missing and not-yours. This needs a schema change, so the sandbox needs a redeploy, which you approve.
3. **Phone: Projects tab and the project page:** the list, new Project, the page, the add box with its live label, the line editor, tick, drop, Undo, and the save-watcher from slice 1.
4. **Idea → Project:** Make a Project and Add to a Project from the Ideas tab, each with Undo.

Then: one redeploy and test-site upload (your word), the **live check** (household and ui-tester), fixes, and then you try it.

## Real moments (each gets a test, and the household run plays them)
- Sam and Jo add lines to the same page at the same moment: both lines are kept, in a sensible order.
- Jo ticks a line while Sam is changing its words: both changes are kept, and neither is lost (the round 7 bug).
- Sam drops a line Jo has open in the editor: Jo's Save says it's been dropped, and Jo's words aren't lost.
- Undo after someone else changed the same line: "Jo has changed this since", and nothing is overwritten.
- Adding on a train with no signal: the line waits ("Not saved yet"), then saves on Try again, never twice.
- A page of 30+ lines, a paste of 10 lines, and a heading with nothing under it.
- Sam makes a Project from an Idea, then takes it back, while Jo has already added a line to it.
- Jo opens the Projects list just after Sam made a Project: when does she see it? (Question 5.)
- An Idea added to a Project whose words would become a Heading or a list item.
- The section rule: the same words get a different label under a tick-heavy section, and the label says why.

## Questions for Scott (recommendations in bold)
1. **Idea → Make a Project:** **the Idea's words become the title**, and the Idea leaves the Ideas list as "sorted" (kept, never deleted, so Undo works). Or should they become the first line, with an empty title?
2. **Idea → Add to a Project:** **the words become a line, inferred like any typed line, and the label is shown before it's added.** Or always add it as Plain?
3. **Tabs:** **Ideas and Projects only, opening on Projects**, with Ask added in stage 3. Or show Ask now as "coming soon"? (I'd not: P1, no element without a job.)
4. **Inference split:** **slice 2 does list items, headings, the section rule and the verb list; slice 3 adds Date, Waiting on and @Name** with the features that use them. Or all cues now?
5. **Seeing others' changes:** **the list and page refresh when you open them, come back to the app, or pull down.** Live updates (AppSync subscriptions) would be a later slice if the household run shows they're needed. Or live from the start?
6. **Position keys:** **fractional string keys, with ties broken by line id.** The format is in ADR 0006's "Open for slice 2".
7. **Process:** **one go-ahead for the whole slice** (four PRs, the reviewer and slop-hunter on each, then the live check). You merge each PR, and approve pushes and the deploy. That's the focus rule from today.

## Scott's answers (15 Dec 2026)
All seven as recommended: the Idea's words become the title; Add to infers a line with the label shown; Ideas and Projects tabs, opening on Projects; slice 2 cues are list item, heading, section and verbs; refresh on open, return or pull; fractional position keys; one go-ahead for the slice.

## Scott's decisions, 16 Dec 2026
Scott tried slice 2 on the test site and settled how Ideas and Projects relate. This replaces scope item 4 and the parts of question 2 about Add to a Project.
1. **Ideas is a private inbox that you empty.** Tapping an Idea offers exactly **Make it a project** and **Delete**. Later comes in slice 3. *Later the same day Scott renamed Delete to **Archive**, with **Bring back** in an "Archived (n)" row: one word for Ideas and Projects (see 8).*
2. **Make it a project:** the Idea's words become the title only. The Idea leaves the list, and you land on the new, empty page with the add box open. The toast offers Undo, which works while the page is as it was made.
3. **Every Project comes from an Idea.** The Projects tab has no box to make one from a title. An empty Projects tab says "Projects start as Ideas. Capture one, then tap it and choose Make it a project", with a button to the Ideas tab.
4. **The whole Circle sees the Project.** Its page says nothing about the Idea it came from.
5. **Archive:** anyone who can change a Project can **Archive** it from its page, with Undo on the toast. Archived Projects leave the list for a quiet **Archived (n)** row at the bottom, which says who archived each ("archived by Jo"). An archived Project is read-only (its lines and who did what) with one button, **Bring back**. Nothing is lost.
6. **Out of scope:**
   - **Add to a Project:** removed from the domain, the server and the fake. It comes back later with AI ([`LATER.md`](../LATER.md)).
   - **Put back as an Idea:** dropped for good. "Undo making this project" is no longer a lasting way back; Archive replaces it.
   - **Later** (slice 3), and **removing things from the Archive for good** ([`LATER.md`](../LATER.md)).
7. **Where a new line goes: where you can see it, next to the add box.** "+ Add a line" opens at the top of the page, right under the first heading (as in round 10); a heading typed in the box goes there too, like any line; opened from inside a section, it adds there. **At the end** is used only when someone picks it in Where, which counts as asking, so the page may then scroll to show the line. Where always shows its choice ("Under Izzy"), so the default never surprises anyone: that label is the real fix for the household check's "batteries went under Izzy". This reverses the builder's change to the end of the page. Scott's reason: adding at the end of a long page either puts the line off-screen (an update you can't see) or forces a jump-scroll you didn't ask for (P20).

8. **Consistent words** (Scott, later on 16 Dec): **Archive** for Ideas and Projects alike, and **Bring back** wherever something comes back. An Idea's choices are **Make it a project** and **Archive**; the Deleted row becomes **Archived (n)**, and its Undo becomes **Bring back**. Toasts say "Archived …" and "Brought back …". In code the Idea state `deleted` is `archived` (`archiveIdea`, `idea.archived`, `archivedIn`). Clearing the Archive for good, for Ideas and Projects, is in [`LATER.md`](../LATER.md).

The real moments above that named Add to a Project ("an Idea added to a Project whose words would become a Heading or a list item") no longer apply.

## Calls I made without you
- Split stage 2 into slices 2 to 4 as above, with Projects first because it's the core of the app.
- Left the desk view to slice 4; this slice is phone-first like the mock-up.
- Kept "Move date", Next step and Notes out, because they depend on slice 3's cues.
