# ADR 0003 critique (while Scott was away)

Two critics reviewed the proposed data model and privacy design. Condensed by the lead.

## Slop-hunter: verdict "a bit heavy"

The privacy and undo core is right-sized. The extra weight is in the items below, and every cut is a two-way door.

1. **Cut GSI1.** It contradicts §3.4: a "returned-snoozed" entry would need a timer, and §3.4 says there isn't one. It also stores "is open" twice. With about 5 people, partition queries filtered in the Lambda are enough.
2. **Drop `undoneBy`.** Writing it edits an old activity record, which breaks the append-only rule, and `undoes` already holds the same link.
3. **Drop the `*By`/`*At` fields that copy the activity record** (`doneBy`, `givenBy`, `decidedBy`, `lastActivityAt`, …). Keep only the state flags that filters need.
4. **Replace the fractional `rank` with `stepOrder: StepId[]`** on the Project.
5. **Defer `version`.** The take-back check that compares the current state with `after` already covers conflicts.
6. **Store `related` on one end only,** and cut the St5 field tables down to one line each.
7. **Remove repeated text** (about 20 lines).

Possible bug: the activity key `ACT#{createdAt}#{commandId}` is only safe to retry if `createdAt` stays the same on every retry. Make retries safe on `commandId` alone.

Keep as they are: the single Lambda with a pure filter, `hiddenFrom` on parents only, `sourceProjectId`, before-images from S1, soft removal, Fact `earlier`, our own `memberId`, `AISPEND`, and the single `act` command.

## Reviewer: verdict "approve with changes 1–10"

Option A (one Lambda + pure filter) is the right call; the holes are in the detail.

1. **Taking back a Merge reveals hidden work.** If the union is worked out on read, clearing `mergedInto` re-exposes B, including anything written while it was merged. Fix: Merge stores the union in both `hiddenFrom` fields, and taking it back never shrinks them.
2. **Suggestions can leak hidden content onto shared Things.** Fix: give Suggestions a `sourceProjectId`, carried over to the Fact.
3. **Writing back a filtered array wipes hidden entries** (`related`, `blockedBy`, `tags`, …). Fix: commands add or remove single elements, never replace a whole array.
4. **"The one to use" clears a flag on a hidden Thing.** Fix: only clear flags the actor can see; work out the pick per viewer.
5. **Key scheme:** the server clock in the SK breaks retries, items can't be found by id, and clock skew loses since-lines. Fix: UUIDv7 ids, key on the id, an overlap window on `seenUpTo`.
6. **The deny-list leaks private items to Members who join later.** One-way: an "only me" value, or new Members start hidden from everything currently hidden. **Scott decides.**
7. **Merge edge cases** (merged-into-merged, cycles, self-links, cross-Project blocks after a take-back, where new Steps go). Each needs a rule and a test. Order merged Plans by source, then position.
8. **Smaller leaks:** activity lines hide if any id they name is hidden; an Idea moved into a more-hidden Project widens its `hiddenFrom`; "not found" must look the same for hidden and missing items; block hiding from a Member an Event is `for`; a Merge union versus the creator; a Fact corrected inside a hidden Project keeps its `sourceProjectId`.
9. **Take-back wording:** the "current equals after" check must be a DynamoDB condition, and taking back a create needs a rule for its children.
10. **GSI1 can't stay derived without a timer.** (The slop-hunter independently says cut it.)

Amplify: put the CDK table in the function's stack; user-pool auth only; storage with no identity-pool grants (CDK assertion test); AppSync times out at about 30 s, so Ask may need an async path; **Cognito's native passwordless is an email one-time code, not a magic link** (and needs SES); pre-signed POST with size and type limits; strip photo location data.

Missing one-way doors: the id and key scheme; the activity record's shape versus erasure (Q10); "only me".

## Where the two critics overlap or conflict
- **GSI1:** both say it doesn't work as written. Resolved: cut it and filter in the domain core (the reviewer's fix needs it only if an index is kept).
- **`version` vs the conditional take-back:** the reviewer wants the check inside DynamoDB, and the slop-hunter says drop `version` because that check already covers it. Resolved: drop `version`; the take-back condition compares fields with `after`.
- **Array fields:** the slop-hunter wants `stepOrder: StepId[]`; the reviewer bans whole-array writes. Resolved: keep the array, changed only by add, remove and move commands.
