# The domain core

Every rule that must be exactly right, in plain TypeScript with no React, AWS or browser (ENGINEERING §1). The `drawer-api` Lambda loads a Circle, asks this core what to do, and writes the answer; the app uses the same types for its commands.

## Decisions (accepted by Scott, 15 Dec 2026)
1. One `decide(command, actor, snapshot, now)` answers every command: accepted `{ changes, activity }` or refused `notFound | changedSince | invalid`.
2. The whole order of checks is inside `decide`: membership (a command naming another Circle counts as not a Member), then a safe retry, then the clock, then the rules. The handler only loads and writes.
3. Who may take back: anyone who can see every record the activity names, now. In slice 1 that is only the Idea's author.
4. A retry (same command id, same person, same command) is `accepted` with the stored activity and no changes. A different command under a used id is `invalid`.
5. Undo of a capture is `invalid`, but only after the visibility check, so for anyone else it's `notFound`.
6. Deleting an Idea that is already deleted is `changedSince`.
7. The client makes the new Idea's id (`ideaId` in the command). A capture with an id that's taken is `notFound`.
8. An Idea's words are kept exactly as typed. Blank words (spaces and invisible characters such as zero-width spaces only), or more than 1,000 characters as a person counts them (👍🏽 and 🇬🇧 are one each), are `invalid`. The app's counter must count the same way.
9. `visibleIdeas(person, snapshot)` takes a person's id and does the membership check itself.
10. A command id more than 10 minutes from server time, or whose time can't be read, is `invalid`; exactly 10 is accepted.
11. Person has no record type here, only `PersonId`.
12. No `removedAt` on an Idea yet: only taking back a capture would set it, and slice 1 has none.
13. An Activity names one Idea (`ideaId`); a take-back has the verb `takenBack` and `undoes`.
14. Each kind of id has its own type (`PersonId`, `IdeaId`, …).
15. Property tests use fast-check.

## Files
- `ids.ts`: the id types, server time, `idFrom` (reads a UUIDv7 at the boundary), and reading the time inside one.
- `records.ts`: Circle, Member, Idea, Activity, and the Circle snapshot `decide` reads. A Circle's time zone arrives with Later, the first rule that needs a local day.
- `decide.ts`: slice 1's commands (capture an Idea, delete it, take back) and `decide`.
- `visibility.ts`: who may see what: `visibleIdeas` for the Ideas list, and the membership and Idea checks `decide` uses.
- `fixtures.ts`: the invented family (Sam, Jo, Izzy who has left, Kit who never joined), for tests only.

## Tests
`npm run test` runs them with coverage; every file here must stay at 90% or more of lines and branches. Test data comes from `fixtures.ts`.

## How it's used (PR 3)
- Read every id in a request with `idFrom`; anything else is refused before `decide` is called.
- Load a snapshot of the Circle the command names, holding what the command names (the Members, the Idea, the activity), and call `decide`.
- Write the changes and the activity in one transaction: creates only if nothing has that id, updates only if the fields still equal `before`.
- **If a condition fails, reload and call `decide` again;** don't answer `changedSince` straight away. A retry that raced its first attempt then gets the retry's answer, and a real change by someone else gets `changedSince`. PR 3 needs a test that reproduces that race.
