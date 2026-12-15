# Round 10: report for Scott (15 Dec 2026)

**Prototype:** https://claude.ai/artifact/7FbptREYRtaB928TUnYF5n (round 10 with follow-up 10a; add `&reset=1` to start clean).
**Commits (local only, not pushed):** `75e490f` (rounds 3–9, ADRs 0004–0005, handover), `09c221e` (round 10 plus 10a), and a last one with this report and the new `CHANGELOG.md`.

## What was done since you last looked
1. **Round 9 hands-on reviews** by the UX reviewer and the principles critic. They're in `round-9.md`.
2. **Round 10 fix pass** (the plan you approved):
   - **Undo:** reverses one change. Round 9 restored a whole saved copy, which wiped later work.
   - **Dates:**
     - a past date or a wrong weekday stays Plain;
     - a date with no year means the nearest one, backwards or forwards;
     - a verb plus a future date gives a **Tick with a date** ("Book a van for Sat 9 Jan");
     - Move date rewrites the date in the words, so the words and the date block agree;
     - a past date never asks anyone to agree.
   - **The line editor is option (b):** just the words, the same live label and the Plain/Tick escape, with no kind chips. Fixing a typo can't change a line's kind.
   - **Lists:** the Plain/Tick choice holds for the following lines until Where changes. Where starts at the section you last used. The toast says where the line went.
   - **Delete is a Drop,** so it always leaves a trace. "Not any more" leaves "No longer waiting on Priya". Fine by me has Take back.
   - **Only for:** taking someone off a page clears their to-dos and asks there, with a note.
   - **"Suggested · not checked yet"** has Looks right / No thanks.
3. **Your desk scroll bug** (adding a note jumped to the top). Every redraw replaced the right-hand pane. I checked the rest of the app, and the same jump hit every desk action, including the toast running out. Fixed, with a test.
4. **New principle P20:** "Don't move what the person is looking at" (your words, 14 Dec).
5. **New agent `ui-tester`:** it hammers the UI in a real browser and checks every principle the screen can show as pass/fail. Its round 9 run found 19 failures (in `round-9.md`).
6. **Follow-up 10a** fixed the tester's bugs:
   - **Adding lines:** after Add, the box moves to sit directly under the line you just added, so you can see it and type the next one.
   - **Undo** no longer closes what you're typing in.
   - **Notes and replies** you wrote can be removed and brought back.
   - **Taking things back:** you can take back a chase, cancel an ask, or put a project back as an Idea.
   - **Typing kept:** rename text survives a redraw.
   - **Focus** goes into fields as they open.
   - **Tap targets** on the phone are at least 44 px.
   - **The toast** never covers a form or what you just changed.
7. **ADRs 0004 and 0005 updated to match round 10.** Both are still **Proposed**.
8. **Handover:** a repo `CLAUDE.md` with the round playbook, so a fresh session can carry on.
9. **`CHANGELOG.md`:** what changed, round by round. The README links to it, and each round now updates it.

## Tests
| Test | Old code | Round 10 + 10a |
|---|---|---|
| `prototype/tests/undo.cjs` | r9: 3 failed; r10 before 10a: 5 failed | all pass |
| `prototype/tests/scroll.cjs` | r9: 2 failed; r10 before 10a: 2 failed | all pass |
| Designer's checks (dates, cues, misfires, editor, privacy, desk) | n/a | 145 pass, 0 fail |
| Privacy (Jo never sees her present; Izzy never sees Christmas or her 21st) | pass | pass |

I ran the undo and scroll tests myself against both versions. The anonymity grep is clean.

## UI tester on round 10 (partial: stopped part-way)
The run was stopped after its P20 (nothing moves) pass. That covers about 490 measured steps as Sam, Jo and Izzy on phone and desk, plus an isolation pass. The other principles weren't re-checked on round 10. Logs are in `.sim-output/ui-tester/r10/`.

- **Fixed since round 9:**
  - the desk pane jumping on every action and when the toast runs out;
  - the new line landing out of sight;
  - Undo losing later work and what you were typing;
  - rename text lost;
  - saving a Date jumping the phone page;
  - the toast covering the editor (checked in four positions);
  - focus.
  - Double taps on Add and Done, and five chases in quick succession, each make one change.
- **Left as "fails", none of them real:**
  - **Add and paste** scroll about 130–150 px so the new line and the box are in view. That's the intended P20 behaviour; the harness fails any move over 50 px.
  - **"Toast expires with a half-typed note"** jumps about 1,000 px, because the script taps a Reply link off-screen and Playwright scrolls to it. The tester's direct version of the step held (1914 → 1914).
  - **Ideas:** the script looks for an `idea-row-` selector that matches nothing, and treats the toast itself as covering the result.
- **New bugs found in round 10:** none in the P20 pass.
- **Not re-run on round 10:** P6, P11, P13 to P17 and privacy. The designer's own 145 checks cover privacy, dates and the editor, and all pass.

## Known gaps (not fixed, by design or not yet)
- **Waiting on:** two Waiting on lines for the same person both show.
- **Questions with dates:** a future date in a question still makes a Date ("Did Jo say 18 Dec?").
- **Information in to-do sections:** it becomes a Tick when the section is mostly open ticks. The section rule also counts dropped lines.
- **Labels:** "Excess:" on its own becomes a heading.
- **Order:** the section's opinion depends on the order lines were added.
- **Ask guesses** instead of saying "we don't have that" (the tester's row 13).
- **No phone number on the Next step card.** The round 7 guess was cut as hidden logic (row 14).
- **Two tabs:** in the prototype, two open tabs can overwrite each other. It's only a prototype limit (no server); the real build's per-line commands fix it.
- **The artifact is now public** (the read setting changed since round 9). It's all fictional data, but say if you meant it to stay private.

## Decisions for you
1. **ADRs 0004 (a page is lines) and 0005 (meaning inferred at entry):** accept, change, or keep as Proposed after trying round 10.
2. **The Notes principle:** "notes record the actions the page can no longer show". P20 has gone, so it would be **P21**. Accept, reword, or drop.
3. **Ask:** should it say "We don't have that" more readily, rather than offer its best guess?
4. **Next step card:** show a phone number only when you've put one in that line (no guessing), or leave it as it is?
5. **The known gaps above:** fix them in round 11, or park them in LATER.md?
6. **The UI tester's full run on round 10:** finish it (about 15 minutes), or skip it, since P20 passed?
7. **Sim-users:** run the simulated family (Sam, Jo, Izzy) on round 10 next, or wait until you've tried it yourself?
8. **The real-life trial with Jo:** when to put it in front of her, and on which device.

## How I'll work differently
- **A fresh designer for each round.** This round reused one agent carrying history back to round 4, which made it slow. From the next round, each one starts fresh with a brief that points at the files.
- **The spend limit stopped the designer once, mid-fix.** It resumed cleanly after you raised the budget.

## Scott's answers (15 Dec 2026)
All recommendations accepted after a question-by-question review (Q1 to Q21). Recorded in the docs as listed.
1. **ADRs 0004 and 0005: accepted.** 0005 gains cue 0: a line starting with "- ", "* " or "• " is always a list item (Plain, with a bullet), checked before every other cue; the box continues the list; an empty "- " ends it; Tick by tapping the label.
2. **P21 accepted:** "Notes record what the page can no longer show" (`PRINCIPLES.md`).
3. **Ask says "We don't have that"** rather than guess, and says where an answer came from (spec §5).
4. **Next step card:** a phone number only when it's typed in that line.
5. **Known gaps:** parked in `LATER.md` as test cases for the real build.
6. **UI tester full run:** skipped. **7. Sim-users on round 10:** skipped. Design rounds stop here; the prototype is frozen.
8. **Trial:** Scott (about 20 minutes) and Jo (about 10 minutes) each try round 10 on their phones. If either finds it jumbled, stop and rethink before building.

**Also decided:**
- "Who can see this?" offers **Just me**, Everyone or chosen people; a new Project starts on Everyone (ADR 0003 §4.1).
- Ideas stay private until sorted; **Add to [Project]** says who will see it.
- No fixed Info section: people make their own sections, with a hint in the empty box (ADR 0005).
- The AI spot-check moves to the first slice that uses AI. The prototype link stays public.
- All of these are built in the real version, not the prototype.

## Scott's own trial (15 Dec 2026)
- **Links:** a URL in a line isn't clickable. Decided (L1): a link shows as a readable name and can be tapped. The name is the words typed with it; if the line is only a link, the page's title, fetched once by the server when the line is saved (plain code, not AI); failing that, the site name. It can be renamed, and the address is stored as a field (P19). Built in slice 2.
- **Put back as an Idea** loses the project's content. Decided (A1): remove it and add **Archive**. Archive keeps everything and who can see it, moves the project to a folded Archived list, and **Bring back** restores it exactly; anyone who can see the project can archive it, with a note in Notes (P21). This reverses ADR 0003 question 9 ("no finish action until real use shows a need"). Built in slice 2.
