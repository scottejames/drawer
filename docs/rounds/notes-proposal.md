# Proposal: what Notes record, and compressing them (for review)

## 1. Notes record actions on the page (Scott, 14 Dec)
"Notes should represent something done to the data; adding data is not enough." Accepting a date, dropping, and completing are actions. Adding a line is not.

How the current prototype measures up:

| Action | Today | Proposed |
|---|---|---|
| I chased them | note ✓ | keep |
| Fine by me (date) | note ✓ (but shows "You agreed" to others) | keep, fix wording |
| Make it a project | "Made this a project" ✓ plus the Idea's words copied in | keep the first; drop the copy |
| Tick a line | nothing | "Jo ticked: Wrapping paper" |
| Untick | nothing | "Sam unticked: …" |
| Drop a line | nothing | "Sam dropped: Perfume (she's allergic)" |
| Done on the next step | note only if words are typed | always "Done: …", plus any words |
| Waiting ends (Not any more) | line vanishes silently | "No longer waiting on Priya" |
| Delete a line | nothing | "Sam deleted: …" |
| Move date, rename project, change who can see, pin next step (round 8) | n/a | a note each |
| Edit a line's words | nothing | a note only when the meaning changes (kind, date, who it's for), not rewording |
| Add a line / accept a suggestion | nothing | nothing (adding is not an action) |

Automatic notes would be short, grey, with the person's avatar, set apart from what people actually wrote.

**The worry:** clutter. Christmas has ~20 ticks; that's 20 automatic notes burying "Ha! I'll take mine back Saturday."

## 2. Compress notes with AI (Scott's suggestion)
A way to ask the AI to summarise a run of notes, e.g. "Motorbike so far" or "last 2 weeks", into a few lines.

## Questions for reviewers
1. Is "notes record actions" the right rule? Does it help "where was I?" and "who did what, when" (round 7), or does it clutter Notes?
2. If clutter, what's the simplest fix: group them ("Jo ticked 4 things, Sat"), a filter (Said / Everything), collapse automatic notes, or only some actions?
3. Would you want AI compression of notes? When, and what must it look like to be trusted (principles 6, 14, 17, 19)? Does it replace reading, or sit on top? What could go wrong (wrong summary, lost who-said-what, privacy across Only for)?
4. Which edits deserve a note?

## Principles critic (condensed)
- **Keeps P17** (who did what, when), and Notes stay mostly people's own words. **Strains P3:** ticked, dropped and agreed lines already show who and when on the page, so "Jo ticked: …" repeats it, and that's most of the clutter (P5).
- **P15:** say "Removed: …", not "Sam deleted". **P16:** an undone action and its undo leave no note.
- **Real build:** action notes are ADR 0003's activity record, shown, not stored as notes. The prototype's stored `kind:'sys'` notes break that, which is why Sam sees "Jo: You agreed…".
- **Rules for the build:**
  1. Note only the actions the page can't show itself: remove, a wait ending, rename, date moved, Only for changed, next step pinned.
  2. An undo hides both the action and the undo.
  3. Group a run of one action by one person on one day ("Jo ticked 4").
  4. Changes of meaning come from the stored fields.
  5. Ask and Listen never treat action lines as anyone's words.
  6. Show a line only if the viewer can see everything it names.
  7. "Removed" doesn't repeat the removed text.
  8. Show the actor's name per viewer; never "You" to anyone else.
- **Verdict on the rule:** adopt it, changed to "notes record the actions the page itself can't show".
- **Verdict on AI compression: later.** No need shown yet (Sam found "where was I?" in about 5 seconds), Ask already covers it, its cost grows with the project, and it loses who said what. If it ever comes: built per viewer, never stored, every sentence attributed and linked, above Notes and never replacing them, marked "not checked yet".

## UX reviewer (condensed)
- Mock-up: Christmas after a fortnight gives 30 rows of Notes, of which only 6 are people's words. "Ha! I'll take mine back Saturday" sinks from row 4 to about row 22. On the motorbike, one send is recorded three times.
- **Rule changed to:** does the page still show it? Ticks, drops and agreements carry who and when on their own line (add "by Sam" to dropped). Notes get untick, delete, date moved, rename, a change of who can see it, a wait ending, and "Made this a project" (without copying the Idea's words).
- **Clutter:** group ticks into one grey row per person per day, with no Reply ("Jo ticked 4 · Sat: …"), which helps Jo catch up. Fold repeated chases into one row ("Chased Dan 3×: 4, 8, 11 Dec"). No Said/Everything filter.
- **AI summary:** later, and only for long back-and-forth pages (the motorbike, at hand-over). It must sit above Notes, give the dates it covers, attribute each thing said, tap through to the source, and never be stored. Risks: flattening the Lee/Priya contradiction, crediting relayed words to Sam, going stale, and pulling in a linked private page.

## Lead's synthesis (both reviewers agree)
- **Principle 20 (proposed):** Notes record the actions the page can no longer show. What the page still shows (ticked, dropped, agreed) carries who and when on its own line.
- **Notes get:** untick, remove ("Removed", without the text), a wait ending, date moved, rename, a change of who can see it, next step pinned, Made this a project. Ticks get one grouped grey row per person per day; repeated chases fold into one row. Action rows have no Reply. An undo hides both the action and the undo. Never "You" to others. Action rows are drawn from the activity record (ADR 0003), never stored as notes.
- **AI compression of notes:** later (LATER.md), with the conditions above.
