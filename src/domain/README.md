# The domain core

Every rule that must be exactly right, in plain TypeScript with no React, AWS or browser (ENGINEERING §1). The `drawer-api` Lambda loads a Circle, asks this core what to do, and writes the answer; the app uses the same types for its commands.

**Status: slice 1, core rules, phase 1.** Types and tests only. `decide` and `visibleIdeas` throw "not implemented", so every test here fails until phase 2. Scott reviews the types and tests first.

## Decisions for Scott
Proposals from the builder. Each says what was chosen, then the alternative.
1. **One `decide(command, actor, snapshot, now)`** answers every command: accepted `{ changes, activity }` or refused `notFound | changedSince | invalid`. *Alt: one function per command, or errors thrown.*
2. **The whole order of checks is inside `decide`** (membership, then retry, then clock, then the rules), because all four are pure; the handler only loads and writes. *Alt: the handler does the first three, as ADR 0003 §4.3 reads.*
3. **Who may take back:** anyone who can see every record the activity names, now. In slice 1 that is only the Idea's author. *Alt: only the person who did the action.*
4. **A retry** (same command id, same person) is `accepted` with the stored activity and no changes, so nothing is written twice. *Alt: a separate `alreadyDone` answer.*
5. **Undo of a capture** is refused as `invalid`, but only after the visibility check, so for anyone else it's `notFound`. *Alt: `notFound` for everyone.*
6. **Deleting an Idea that is already deleted** is `changedSince` (another device got there first). *Alt: accept it as nothing to do.*
7. **The client makes the new Idea's id** (`ideaId` in the command), separate from the command id. A capture with an id that's taken is `notFound`, so it confirms nothing. *Alt: the Idea takes the command's id, which removes that case.*
8. **Words are kept exactly as typed;** only blank words are `invalid`. No length limit yet. *Alt: a cap, such as 500 characters, checked at the boundary in PR 3.*
9. **`visibleIdeas(person, snapshot)`** takes a person's id and does the membership check itself, returning `notFound` for a non-member, so reads and writes share one check. *Alt: `visibleIdeas(member, snapshot)` (the brief's shape), with the caller checking membership.*
10. **The clock check** refuses a command id more than 10 minutes from server time as `invalid`; exactly 10 is accepted. *Alt: a new reason such as `clockOff`.*
11. **Person has no record type here,** only `PersonId`; the Cognito lookup belongs to the backend. *Alt: a `Person` type now.*
12. **No `removedAt` on an Idea yet:** only taking back a capture would set it, and slice 1 has none. *Alt: add it now, as ADR 0003 §1 lists it for slice 1.*
13. **An Activity names one Idea** (`ideaId`); a take-back has the verb `takenBack` and `undoes`. Projects will need more ids. *Alt: a general list of named ids now.*
14. **Each kind of id has its own type** (`PersonId`, `IdeaId`, …), so mixing them up is a type error. *Alt: one `Id` type.*
15. **Property tests use fast-check** (new dev dependency). *Alt: a hand-written generator, with no shrinking of failures.*

## Files
- `ids.ts`: the id types and server time.
- `records.ts`: Circle, Member, Idea, Activity, and the Circle snapshot `decide` reads.
- `decide.ts`: slice 1's commands (capture an Idea, delete it, take back) and `decide`.
- `visibility.ts`: `visibleIdeas`, the Ideas list a person may see.
- `fixtures.ts`: the invented family (Sam, Jo, Izzy who has left, Kit who never joined), for tests only.

## How it's used (PR 3)
The handler loads a snapshot holding what the command names (the Members, the Idea, the activity), calls `decide`, and writes the changes and the activity in one transaction: creates only if nothing has that id, updates only if the fields still equal `before`. A failed condition is `changedSince`.
