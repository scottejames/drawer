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
16. *Refines 2 and 4 (after the PR #5 review):* a used id that isn't the caller's retry goes on to the clock and the rules, and gets the answer an unused id would, except `invalid` where that would be accepted. One case still tells them apart: a recent id with a command the rules would accept gets `accepted` if the id is unused and `invalid` if it's used. It isn't usable: ids carry 74 random bits, no Member is ever shown another's, and it works only within the 10-minute clock window. (Accepted by Scott, 15 Dec 2026.)

17. *For the Deleted row (Scott, 15 Dec 2026, slice 1 PR 4):* a Delete keeps its own activity id on the Idea as `deletedIn`, so Undo from the Deleted row can name it after a reload. It's one of the `IdeaFields`, so the Delete's activity records it in `after`, and ADR 0006 D2's take-back condition checks it with the state: a Delete can be taken back only while the Idea is still deleted *by that Delete*. Taking it back removes the field. An absent field has no key, and storage removes the attribute rather than storing undefined. Every deleted Idea has it: no Idea was stored before this (the sandbox held only Home and Scott), so there is no older shape to support.

*For invites (slice 1 PR 5), proposed for Scott's review:*

18. **Making an Invite is an `act` command (`invite`)**, so it gets the membership check, a safe retry, the clock check and an activity, like every command (ADR 0003 §4.3 has two mutations, `act` and `joinCircle`). Any current Member can invite.
19. **The app makes the token and sends only its SHA-256** (`tokenHash`, 64 lower-case hex digits). The server never sees a token until someone joins with it, and a retry of the same command can't make a second link. The Invite holds the email, trimmed and lower-cased; its activity holds the hash, never the email.
20. **An Invite lasts 7 days** (`expiresAt`, in seconds, which DynamoDB's TTL reads). An email must look like one (something@something.something, at most 254 characters), or the command is `invalid`.
21. **`decideJoin(name, snapshot, now, fresh)`** answers `joinCircle`, in ADR 0003 §4.3's order: the invite first (there, unexpired, and for the signed-in email as Cognito has verified it), then the name. Every invite failure is the one `inviteDoesntWork`. A current Member of that Circle gets `alreadyMember`, which the handler answers as success: that covers a join sent again after it worked, found through the invite recorded on their membership. A former Member gets `inviteDoesntWork`; rejoining arrives with leaving (St2). A name is trimmed and 1 to 40 characters as a person counts them (`nameInvalid` otherwise), and unique in the Circle, ignoring case (`nameTaken`).
22. **An Activity is an Idea's or a Member's** (`member.invited`, `member.joined`, each naming the invite's hash). Only an Idea's can be taken back in slice 1; anything else is `notFound`.

23. **One rule for names, `cleanName` and `nameKey`** (after the PR 5 review): a name is stored and counted as its clean form (invisible format characters (the ones an Idea's blank check ignores) removed first, then NFC, runs of spaces folded to one, trimmed), and two names are the same if their clean forms match ignoring case. `nameKey` is the `NAME#` key, so "Sam" with a zero-width space, or "Zoë" typed with a separate accent, is `nameTaken`. The 1 to 40 characters are counted on the clean form. Full-width letters (NFC, not NFKC) count as a different name: accepted at friends-only scale.

*For joining without the link (slice 1, after the owner's first live try, 15 Dec 2026; approved by Scott, proposed for his review):*

24. **An invite is also found by the signed-in email.** Someone who signs in without opening the link (it's on another device, or they never got it) sees the Circles their verified email has a working invite to, by name only, and can join one. `circlesInvitedTo(invites, email, memberOf, now)` lists them newest invite first, each Circle once, leaving out any Circle the person has a Member item in (current, or former: rejoining arrives with leaving, St2). The link still works as before.
25. **A join names its invite by the link's token or by a Circle, never both** (`joinCircle(token?, circleId?, name)`). By Circle, the handler reads only the caller's own invites (by their verified email) and `workingInviteTo` picks the working one to that Circle, the one lasting longest, with the hash settling a tie. Then `decideJoin` decides exactly as for a link: the invite first, the name only once it works, every invite failure `inviteDoesntWork`. The verified email matching the invite is the proof, as it already was; the token adds nothing a person signed in with that email doesn't have. The Circle written is still the invite's. For a join sent again, `joinedWith` is the Circle the request names, so a current Member of it gets `alreadyMember` (success), and anyone else `inviteDoesntWork`. Naming a Circle reveals nothing: the reads are the same whether it exists, has invites for other people, or none.

## Files
- `ids.ts`: the id types, server time (`serverTime`), `idFrom` (reads a UUIDv7 at the boundary), and reading the time inside one.
- `records.ts`: Circle, Member, Idea, Activity, and the Circle snapshot `decide` reads. `ideaStates` and `verbs` list the allowed values, so storage reads can check them. A Circle's time zone arrives with Later, the first rule that needs a local day.
- `decide.ts`: slice 1's commands (capture an Idea, delete it, take back, invite) and `decide`; `checkIdeaWords`, which the app also uses to check words before sending.
- `joining.ts`: names (`cleanName`, `nameKey`, and `checkName`, which the app also uses before sending a name, counting the clean form); making an Invite (`makeInvite`, called by `decide`), `emailFrom`, finding a person's invites by email (`circlesInvitedTo`, `workingInviteTo`), and joining a Circle (`inviteWorks`, `decideJoin`).
- `words.ts`: blank and length as a person counts them, for every rule that limits what people type.
- `visibility.ts`: who may see what: `visibleIdeas` for the Ideas list (in `newestFirst` order, which the app uses too), and the membership and Idea checks `decide` uses.
- `fixtures.ts`: the invented family (Sam, Jo, Izzy who has left, Kit who never joined) and invites, for tests only.

## Tests
`npm run test` runs them with coverage; every file here must stay at 90% or more of lines and branches. Test data comes from `fixtures.ts`.

## How it's used
The `drawer-api` Lambda ([`amplify/functions/drawer-api/`](../../amplify/functions/drawer-api/)) does this; later handlers copy it.
- Read every id in a request with `idFrom`; anything else is refused before `decide` is called (`command.ts`).
- Read the caller's own Member item first and stop with `notFound` unless it exists with no `leftAt`, so a non-member, a former Member and a missing Circle all stop after that one read. Then load the Circle's Members and what the command names, and call `decide` (`api.ts`).
- Read the Idea before the command's own activity, so a resend whose first delivery commits between the two reads sees that activity whenever it sees the change. An Undo's target activity is read first, and its Idea is looked up even when the target is missing, so a missing activity and someone else's cost the same reads.
- Write the changes and the activity in one transaction: creates only if nothing has that id, updates only if the fields still equal `before`, and all of it only if the actor's Member item still has no `leftAt` (`table.ts`).
- **If a condition fails, reload and call `decide` again;** don't answer `changedSince` straight away. A retry that raced its first attempt then gets the retry's answer, and a real change by someone else gets `changedSince`. Three failed writes in a row is an error ("Something went wrong"), not `changedSince`: `changedSince` comes only from the core rules. `api.test.ts` reproduces both races.
- Reads are strongly consistent, so the reload sees the write that beat ours.
- Any failure reaches the caller as one plain message ("Something went wrong. Try again."); the detail goes to the log.
- **An accepted `invite`** (new or a retry) then lets the email sign in to Cognito, with no message sent: after the write, so a refused invite lets nobody in, and on a retry too, in case Cognito failed the first time.
- **`invitedTo`** reads the caller's verified email from Cognito, then their invites through the `EMAIL#` lookup and their own memberships, and returns only each listed Circle's own item (id and name), never its Members.
- **`joinCircle`** by link hashes the token and reads the invite and the caller's verified email from Cognito (the app's access token carries no email), plus, if the caller is already a person, the Circle they joined with this invite. Every invite failure stops there, after the same reads. By Circle, it reads the caller's own invites by email in place of the invite, and their own Member item in that Circle in place of the joined-with lookup. Only once the invite works (or they joined with it before) does it read their Member item and the name, call `decideJoin`, and write it all in one transaction (`table.ts`). A failed condition is reloaded and decided again, up to three times, as for `act`.
