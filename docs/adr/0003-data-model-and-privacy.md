# 0003: Data model, privacy and history

> **History (16 Dec 2026):** merged into [`docs/MODEL.md`](../MODEL.md), the current model. Build from that; read this only to see why a choice was made.

**Status:** **Accepted** by Scott, 14 Dec 2026 (all questions answered)
**Date:** 2026-12-14 (revised the same day after critique; superseded markers and fixes added 2026-12-15 after the ADR review, with Scott's decisions on Undo of capture, joining and invites)
**Amended by:** [ADR 0004](0004-project-page-is-lines.md) (accepted 15 Dec): a Project page becomes a list of lines, replacing the Project/Step/Briefing/KeyDate shapes in §2. [ADR 0006](0006-reconcile-0003-with-lines.md) (accepted 15 Dec) says what that changes in the rest of this ADR: where a section is marked *superseded*, 0006 wins, and elsewhere a Step reads as a Tick, a KeyDate as a Date line and since-lines as "new".
**Decides:** the shape of stored data, how "Only for" (private items) is enforced, and how every action can be taken back. Builds on [ADR 0001](0001-stack.md) and [ADR 0002](0002-amplify-gen2.md). Answers the R4 list in [`OPEN-QUESTIONS.md`](../OPEN-QUESTIONS.md).

Words in **bold** are from [`GLOSSARY.md`](../../GLOSSARY.md), using Scott's own words, restored after round 3 on 14 Dec 2026: Idea, Project, Step, Notes (one entry is a note), Info (code `Fact`), Date (code `KeyDate`), Later, Combine. Data-model prose uses the code names, so a piece of Info is a **Fact** here. The critique and earlier rounds use older words. "P" numbers are [principles](../PRINCIPLES.md). The critique is in [`reviews/adr-0003-critique.md`](../reviews/adr-0003-critique.md). *Since [ADR 0006 D9](0006-reconcile-0003-with-lines.md#d9-what-changes-in-0003), a Step is a Tick line and a Date is a line of kind `date`; there is no `Step` or `KeyDate` type.*

## Changes after critique
*History: what the 14 Dec revision changed. Where it mentions Steps, `stepOrder` or since-lines, ADR 0006 supersedes it.*

- **Taking back a Combine no longer reveals anything.** Combine stores the joint audience on both Projects, and taking it back never widens it (reviewer 1). Now an intersection of `sharedWith` lists (§3.7); the creator conflict is question 4.
- **No GSI.** "Open work" needed a timer for returning Ideas put off with Later, which §3.4 says doesn't exist. Reads are partition queries filtered in the Lambda (slop-hunter 1, reviewer 10).
- **Ids are UUIDv7 and keys use the id, not a timestamp.** Retries are safe on the id alone, and since-lines read with an overlap window so clock skew can't lose a line (reviewer 5, slop-hunter's possible bug). Added to the one-way doors.
- **Fewer stored fields.** Dropped `version`, `undoneBy`, `rank` and the `*By`/`*At` copies of the activity record (`doneBy`, `givenBy`, `decidedBy`, `lastActivityAt`, …). New rule in §1 (slop-hunter 2, 3, 5). Step order is now `Project.stepOrder` (slop-hunter 4).
- **Arrays change one element at a time**, never by writing back a whole array, so a filtered view can't wipe entries the actor can't see (reviewer 3).
- **More leak rules:** Suggestions carry `sourceProjectId` (reviewer 2); "the one to use" is worked out per viewer (reviewer 4); activity lines, "not found", Date `for`, Ideas moved into private Projects and Fact corrections are covered (reviewer 8). Combine edge cases have rules (reviewer 7).
- **Take-back is a DynamoDB condition**, and taking back a create has a rule for its children (reviewer 9).
- **Amplify detail:** table in the function's stack, user-pool auth only, storage with no identity-pool grants (with a test), a possible async path for Ask, pre-signed POST with limits, photo location stripped (reviewer, Amplify notes).
- **Three one-way questions were left for Scott**: new Members and private items, the activity record versus erasure, and sign-in (questions 1 to 3, now decided below). `related` is stored on one end, St5 fields are one line each, and repeated text is cut (slop-hunter 6, 7).
- **Household becomes Circle, designed for several per person** ([`rounds/circles.md`](../rounds/circles.md), Scott's decision 14 Dec). v1 still builds one Circle (Home), but four choices that are cheap now and costly later are fixed here: a global `personId` with each membership a separate item (§2), a neutral `C#{circleId}` key (§7), a membership check before every read and command, and no reference across Circles (§4.1). Added to the one-way doors (§8).

## Decided by Scott (14 Dec)
Questions 1 to 3 and 15 are below; questions 5 to 14 and the two rules after them were accepted as recommended (§10).
- **Q1, private items:** an **allow-list**. An item is open (everyone in the Circle, including people who join later) or **Only for** the people listed (`sharedWith`). Someone who joins later is never added automatically. This is option (c) in spirit, made general; the deny-list `hiddenFrom` and option (b) are dropped.
- **Q2, history:** option (b). History holds ids, states and dates; text lives in the content record. A leaver shows as "a former Member". Kept minimal on purpose: Drawer is for Scott and his friends, so GDPR-scale concerns are deferred ([`LATER.md`](../LATER.md)).
- **Q3, sign-in:** Cognito's native passwordless **email one-time code**. SES must be set up for sending. New principle P18: prefer the AWS way.
- **Q15, Work and Scouts data:** no rules for particular kinds of Circle. "People can solve for this. Do not assume what sort of Circles we will have; this will emerge over time." The Work-owner-only and no-young-people rules are withdrawn.

## Context
- Slice 1 is the pattern every agent copies (ENGINEERING §10), so the data shape has to be right before it starts.
- Privacy is per record and inherited from a parent. Amplify's owner and group rules can't express "only Sam, Theo and Ellie, for this Project and everything inside it" (ADR 0002).
- Rounds 1 and 2 showed which relationships people need: order and Blocked by between Steps, Dates for one person, missed or cancelled Dates, Later that comes back, a quiet "not today", and taking back anything (P16). *(History: ADR 0006 later dropped Blocked by between Ticks and the status on Dates.)*
- Once real family data exists, some choices can't be changed without losing information. §8 lists them.

## Decision in brief
1. **All data access goes through one API Lambda.** It loads records and passes them through a pure domain filter (`src/domain/visibility.ts`) before anything leaves the server. Clients never read DynamoDB or S3 directly.
2. **One DynamoDB table, defined with CDK**, keyed by Circle. No `a.model()` tables.
3. **Privacy is an allow-list, stored only on Projects and Things** as `sharedWith?: PersonId[]`. Absent means open to the whole Circle; present means Only for those people. Everything inside them inherits it at read time. **An Idea record is visible only to its author, in every state** (round 3, Scott's Q1), so it needs no `sharedWith`. Making it into a Project or adding it to one copies its words there, where the Project's audience sees them.
4. **An append-only activity record** stores each action with a before-image. Undo, Reopening, "new" marks ([ADR 0006 D8](0006-reconcile-0003-with-lines.md#d8-new-since-you-looked-replaces-since-lines-replaces-0003-5); first written as since-lines), the system lines in Notes and "who did what" all come from it. Nothing is hard-deleted except when a whole Circle is deleted.
5. *Superseded by ADR 0006 D5 and D8: the Briefing is gone, the next step is stored (`pinnedLineId`) and since-lines are replaced by "new".* **Derived, not stored:** the Briefing (internal: the Facts shown with a Step, rendered from Fact references, so a corrected Fact fixes every Step that shows it, P17), the next step, the "for you" marker, since-lines, "happened" on Dates, and whether an Idea put off with Later is back.
6. **A Fact keeps its earlier values**, each marked *wrong* or *changed*. Wrong values and declined Suggestions are never suggested again (P17).
7. **Dates and times are wall-clock** (`YYYY-MM-DD`, optional `HH:mm`) in the Circle's time zone, not UTC instants.
8. **People have one global id; a Circle is a sealed partition.** Every stored reference to a person uses `personId`. Membership is checked before any read or command, and nothing points across Circles. v1 builds one Circle (Home), but the shape allows several per person.

**When each field is needed:** **S1** is slice 1 (sign in, Circle and Members, capture an Idea (visible only to its author), the Ideas list, Delete and take it back; it includes privacy and undo because agents copy those patterns). **St2** is the rest of the walking skeleton (Projects with pages of lines, Notes, "new"; ADR 0006). **St3** AI layer, **St4** Memory (Things and Facts), **St5** desktop depth (reordering lines, links, Tags, Combine). *Slice 1 offers no Undo of capturing an Idea; Delete of an Idea has Undo (Scott, 15 Dec; [ADR 0006 D4](0006-reconcile-0003-with-lines.md#d4-one-way-to-remove-each-kind-of-record-tidies-0003-1-and-0004)).*

---

## 1. Conventions (all records)
| Field | Why it earns its place | When |
|---|---|---|
| `id` | UUIDv7, made by the client (ENGINEERING §5). Sorts by time, allows optimistic updates and safe retries, and is the key (§7). | S1 |
| `circleId` | Part of the key. Every read is scoped to one Circle. | S1 |
| `createdBy`, `createdAt` | Shown on every note and Fact ("who added each fact", round 1), and needed for the creator invariant (§4.1). `createdBy` is a `personId`, like every stored reference to a person (`sharedWith`, `for`, `by`, `to`). `createdAt` is server time. | S1 |
| `removedAt?` | Soft removal, so it can be taken back (P16). Taking back any create sets it, Ideas included. Every read filters on it. | S1 |

- *Removal: see ADR 0006 D4. A Delete of an Idea uses its `state`, a Delete of a line is `dropped` (then erased overnight, since 18 Dec 2026: MODEL §7), and everything else, including taking back any create, uses `removedAt`.*
- **Rule: don't store a value the activity record already holds unless a read path measurably needs it.** That's why there's no `updatedAt`, `updatedBy`, `version`, `doneBy`, `givenBy`, `decidedBy`, `removedBy`, `retiredBy` or `lastActivityAt`. Keep only the state flags that filters need. If a screen is measurably slow without one, add it back with that reason.
- Enumerated values are plain strings checked in the domain core, not GraphQL enums (ENGINEERING §5).
- **Arrays change one element at a time.** Commands add, remove or move a single element (DynamoDB `list_append`, `ADD`/`DELETE` on sets, or a conditional index update). No command writes back a whole array, because the client only sees the filtered view and would wipe entries it can't see.

## 2. Entities

### Circle (S1)
| Field | Why | When |
|---|---|---|
| `name` | Shown in the app and on the invite ("Join Home"). | S1 |
| `timeZone` | Back tomorrow (withdrawn 17 Dec 2026, #37), Later and the Date heads-up all need a local day. Default `Europe/London`. | S1 |

### Person (S1)
- **`personId`: our own global id, not the Cognito `sub`.** A `COGNITO#{sub}` lookup maps to `personId` only, so a rebuilt user pool means re-linking, not rewriting data.
- Every stored reference to a person (`createdBy`, `sharedWith`, `for`, `by`, `to`) is a `personId`, never a membership id, so the same person is the same id in every Circle.

### Member (S1)
A Member is **a person's membership of one Circle**. It's a separate item from slice 1 (§7), so a second Circle later is a new item, not a migration.
| Field | Why | When |
|---|---|---|
| `personId` | Who. Part of the key. | S1 |
| `name` | This Circle's display name for them ("Jo"). A person can be "Dad" in Home and "Sam" in a club's Circle. Unique within the Circle, enforced by a `NAME#` item written in the same transaction when someone joins or renames (§7) ([ADR 0006 D10](0006-reconcile-0003-with-lines.md#d10-gaps-in-adr-0005)). | S1 |
| `seenUpTo` | *Superseded by ADR 0006 D8: `seen: { [projectId]: serverTime }`.* Server time the Member has seen this Circle's activity up to. Since-lines start here (§5). | St2 |
| `leftAt?` | A Member who leaves this Circle can't read it. Their name then shows as "a former Member" (question 2). The membership check reads it from slice 1 (§4.3). | S1 (read), St2 (set) |

- Email lives only in Cognito and the pending invite.
- **Invite** (S1): `circleId`, `tokenHash`, `email`, `expiresAt`, `createdBy`, under `INVITE#{tokenHash}` with a DynamoDB TTL. Who can invite, and how joining works: §4.3, "Joining a Circle".

### Idea (S1)
| Field | Why | When |
|---|---|---|
| `text` | The one sentence. | S1 |
| `state` | `unsorted` \| `later` \| `deleted` \| `promoted` \| `added`. | S1 (`unsorted`, `deleted`), St2 (others) |
| `laterUntil?` | Local date it returns (§3.4). | St2 |
| `deletedIn?` | The id of the Delete that deleted it, so Undo from the "Deleted" row can take it back; removed when that Delete is taken back. Part of the fields the take-back condition checks (`src/domain/README.md` decision 17). | S1 |

- **Visible only to `createdBy`, in every state** (round 3, Scott's Q1), including Later and deleted. Making it into a Project or adding it to one copies its words there, where the Project's audience sees them. This closes round 3's leak, where Jo's present for Sam showed in his list before she could make it private, and takes the privacy row off capture. Present ideas (round 1, the biggest trust breaker) get Only for when they're sorted into a Project.
- **The Ideas list is newest first**, by `id` (a UUIDv7), as in the prototype.
- Where an Idea went when it was made into a Project (`promoted`) or added to one (`added`) is in the activity record, not on the Idea. Dropped from the prototype: "captured by voice".

### Project (St2)
*Partly superseded by ADR 0006 D5 and D9: `stepOrder` goes (lines have a sortable `position`), `pinnedLineId?` is added, and the next step is the pinned line, never derived. "Falls quiet" means no open Ticks, no future Dates and no open Waiting on.*

| Field | Why | When |
|---|---|---|
| `title` | | St2 |
| `sharedWith?` | Chosen by the author while sorting the Idea into a Project (absent: open), then editable. | St2 |
| `state` | `open` \| `combined`. There's no finished state: a Project with no open Steps falls quiet (question 9). | St2, St5 (`combined`) |
| `stepOrder: StepId[]` | The order of its Steps. Changed only by add, remove and move commands. | St2 |
| `thingIds` | The Things it uses; the Thing page filters on it. | St4 |

St5, one line each:
- `combinedInto?`: the Project it was combined into (§3.7).
- `tags: string[]`: plain strings. **No Tag entity** (P3).
- `blockedBy: ProjectId[]`: one direction.
- `related: ProjectId[]`: stored on one end only; the other end is found by reading the Circle's Project headers, which every page loads anyway.

The **next step** (`nextStep`) is the first open, unblocked Step in `stepOrder`.

### Step (St2)
*Superseded by ADR 0004 and ADR 0006 D9: a Step is now a Tick line.*

| Field | Why | When |
|---|---|---|
| `projectId`, `title` | | St2 |
| `context` | `phone` \| `out` \| `computer` \| `home`, kept for context chips (held, LATER.md). Exactly one. | St2 |
| `status` | `open` \| `done`. | St2 |
| `for?: PersonId` | Who it's for, set by Giving or Taking it. Empty means anyone. The "for you" marker is worked out from it. | St2 |
| `briefing`, `more: FactId[]` | References in display order; the rest sit behind "More" (round 1). | St3/St4 |
| `blockedBy: StepId[]` | Same Project only (§3.1). | St5 |

- Who did it, and whether it was Given or Taken, come from the activity record.
- **No handover-note field.** A handover note and whatever is written under "What happened?" after Done or Not yet are notes with a `stepId`.
- **No "assigned" state separate from Given.** Setting `for` at creation is a Give by the creator.

### Briefing (internal, derived)
*Superseded by ADR 0004: there is no Briefing.*

The Facts shown with a Step. It has no heading on screen.
- Rendered at read time from the Step's Fact references. A hand-written line (round 2) is a Project-scoped Fact ("What to say").
- A Fact on a retired Thing is still shown, marked retired, not dropped.
- Lines from Notes reach the Briefing only as accepted Suggestions (St3).
- *Trade-off:* one more read (the Facts), which sit in the same partition.

### Note (St2), one entry in a Project's Notes
| Field | Why | When |
|---|---|---|
| `projectId`, `text?` | | St2 |
| `photoKey?` | S3 key. One photo per entry. | St2 |
| `stepId?` | *Now `lineId?` (ADR 0006 D9).* For "What happened?" and handover notes, so the AI knows which line it's about. | St2 |

- **System lines** ("Done: Call Smiths Garage · Undo") are rendered from the activity record and placed among Notes by time. They aren't stored as notes.
- Notes are shown newest first. A note can't be edited. They can be removed, and the removal taken back.

### KeyDate (St2), shown as "Date"
*Superseded by ADR 0004 and ADR 0006 D9: a Date is a line, with no `for`, `time?` or `status`.*

The code type is `KeyDate` so it doesn't clash with JavaScript's `Date`.
| Field | Why | When |
|---|---|---|
| `projectId`, `what` | | St2 |
| `date`, `time?` | Wall-clock, local. Never pre-filled with today (round 2, P5). | St2 |
| `for: PersonId[]` | Who it's for ("Izzy 21 Dec, Theo 29 Dec" is two Dates). Drives the heads-up. Empty means everyone in the Circle. | St2 |
| `status` | `planned` \| `missed` \| `cancelled`. "Happened" is derived: planned and in the past. | St2 |

### Thing (St4)
| Field | Why | When |
|---|---|---|
| `name` | | St4 |
| `role?` | Plain string ("garage") grouping Things that stand in for each other. | St4 |
| `oneToUseSince?` | Set when chosen as the one to use for its role. Its time picks the winner per viewer (§3.8). | St4 |
| `sharedWith?` | Lacey's Jewellers, Only for Sam, Theo and Ellie. Starts as the Project's when first made inside a private Project. | St4 |
| `retiredAt?`, `retiredWhy?` | Retired Things aren't suggested; round 2 asked for the reason. | St4 |

- Dropped from the prototype: `kind` (`role` covers it) and `aliases` (matching by meaning is AI work, P14).

### Fact (St3 for Project-scoped, St4 for Things), shown as Info
*ADR 0006 D9: Facts are on Things only; `thingId` is required.*

| Field | Why | When |
|---|---|---|
| `thingId` **or** `projectId` | Exactly one. | St3 |
| `label`, `value` | `createdBy`/`createdAt` record who accepted it. | St3 |
| `kind` | `text` \| `phone` \| `address` \| `photo`. Gives `tel:` and map links without guessing. | St3 |
| `sourceProjectId?` | The Project it was learnt in, for privacy (§4.4). | St3 |
| `source?` | Plain-text source, if it came from a Suggestion. | St3 |
| `earlier: { value, reason: 'wrong' \| 'changed', activityId }[]` | Corrections keep history (P17). Who and when come from the activity. | St3 |

### Suggestion (St3)
*ADR 0006 D9: `target` is a Project, Thing or line; the rest is redesigned in St3.*

| Field | Why | When |
|---|---|---|
| `target` | A Project, Thing or Step id. | St3 |
| `kind` | `step` \| `fact` \| `date` \| `research` \| `context`. | St3 |
| `payload` | Validated per kind at the boundary (AI output is untrusted). | St3 |
| `source` | Always shown (P6). | St3 |
| `sourceProjectId?` | The Project whose content produced it. Carried to the Fact on accept, so a Suggestion on an open Thing can't leak a private Project (§4.1). | St3 |
| `state` | `open` \| `accepted` \| `declined`. Shown as "not checked yet" while `open`; **Looks right** accepts it. What it became is in the accept's activity record. | St3 |

- **Links:** Blocked by and Related live on Project as above (Blocked by between Ticks is parked, ADR 0006 Q6). No link records until a third link type proves needed (LATER.md).

---

## 3. Behaviours (the R4 list)

### 3.1 Step order, and Blocked by between Steps
*Superseded by ADR 0006 D9: lines have position keys, and Blocked by between Ticks is parked in LATER.md.*

- Order is `Project.stepOrder`. Moving a Step is one "move" command on that array.
- **Blocked by is a hard rule.** A Step with an open blocker isn't the next step and doesn't earn its Project the "for you" marker. It stays in the Project's Later steps, labelled "after: Fill in the form".
- Blockers must be in the same effective Project (§3.7). The domain core refuses cycles and self-links. Blocking across Projects stays at Project level.
- *Glossary change needed:* Blocked by currently covers Projects only.

### 3.2 Who a Date is for, and its status
*Superseded by ADR 0006 (questions 4 and 5): the heads-up goes to everyone who can see the page (a Tick with a date: its `todo`, or everyone); no missed or cancelled status.*

- One appointment per person means one Date per person. The day-before heads-up goes to `for`; if empty, to everyone who can see the Project (question 6).
- `missed` and `cancelled` can be set by any Member and taken back. Wording follows P15: "Appointment missed, needs rebooking", never "Sam missed it". In St3 a missed Date can prompt a "Rebook" Suggestion.
- You can't make a Date for someone who can't see the Project.

### 3.3 One Step for several people (four dentist check-ups)
*Read with ADR 0006 D9: a Step is a Tick, `for` is `todo`, and each Date is a Date line. The rule stands: one Tick is one action by one person.*

- **A Step is one action by one person.** "Call Oakfield Dental to book Izzy's and Theo's check-ups" is one call, so one Step. What it produces is per person: one Date each.
- If each person really does their own action, those are separate Steps; the AI may suggest splitting (St3).
- *Trade-off:* a Step can't be "for you" for two people at once. Round 2 gave no case that needed it.

### 3.4 Later that comes back
- **Later** sets `state = later` and `laterUntil`.
- **Coming back is derived, not scheduled.** The Ideas list shows Ideas put off with Later whose date is today or earlier, marked "back". No timer, nothing that can fail to fire.
- Bringing one back early restores `unsorted`. Ideas put off with Later stay findable in a folded "Later" row. Choices: a week or a month on the phone, plus pick a day on desktop (question 7).

### 3.5 "Back tomorrow" on a Step (after Not yet)
*Withdrawn (Scott, 17 Dec 2026, #37): Back tomorrow, later named Hide till tomorrow, isn't built, and there are no `ASIDE#` items.*
- **Not yet** always saves what was written under "What happened?" as a note. **Back tomorrow** (for no answer) then sets the Step aside for that Member.
- Stored per Member at `ASIDE#{personId}#{lineId}` (ADR 0006 D9) with `until` (tomorrow, local) and a TTL.
- **The set-aside itself is not in the activity record, not counted, never shown to anyone else** (spec §5). Until tomorrow the Step doesn't give that Member the "for you" marker. Toast undo deletes the record.

### 3.6 Reopening a Step
*Superseded by ADR 0006 D8 and D9: reopening is unticking, with Undo on the line itself (no "Done: …" system line), and "new" replaces since-lines. What was written at Done is still kept.*

- A domain action of its own (`step.reopened`) that sets `status = open`, available at any time from the system line "Done: … · Undo".
- What was written at Done (a note, Dates) is kept (P17). Since-lines about that Done disappear (§5).

### 3.7 Combine, and taking it back
*Partly superseded by ADR 0006 D1 and D9: lines are ordered by page (the target first), then by position, and a line moves only within its own page; to-dos follow D1; the rules about Step order and Step blocks go with `stepOrder` and Blocked by between Ticks. The intersection rule, chains and "taking it back never widens" stand.*

- Combining A into B sets `A.state = combined` and `A.combinedInto = B`, and **writes the intersection of both audiences to `sharedWith` on both Projects** in the same transaction (§4.5). Open counts as everyone, so combining an open Project into a private one makes both private to the same people.
- **Nothing else moves.** A's Steps, Notes, Dates and Facts keep `projectId = A`. The domain core finds the *effective Project* by following `combinedInto` to the end, and B's view is the union.
- **Taking it back** clears `combinedInto` and sets `A.state = open`. `sharedWith` on both stays as the intersection.
- Edge cases, each with a rule and a test (reviewer 7):
  - **Target:** must be `open`. Combining B (with A in it) into C makes a chain A → B → C; reads follow it. A Project can't be combined into itself or into anything already combined into it, so there are no cycles.
  - **Step order:** grouped by source (the target first, then combined-in Projects in the order they were combined), then by position in each `stepOrder`.
  - **New Steps added while combined** belong to the target and stay there after a take-back.
  - **Links between A and B** are hidden while combined (they'd be self-links) and come back after.
  - **Step blocks across A and B made while combined** are dormant after a take-back: kept, not shown and not enforced, and live again if combined again. The take-back warns "2 Steps were linked across these; those links will pause."
- *Trade-off:* every read must resolve Combines. That's one tested domain function, simpler than moving and moving back dozens of records.

### 3.8 Retiring, and "the one to use"
- Retiring sets `retiredAt` and optional `retiredWhy`, and clears `oneToUseSince`; the UI offers to choose another. Retired Things aren't suggested or offered to new Projects; their Facts and history stay readable. Unretiring doesn't restore the one to use.
- **Choosing the one to use** sets `oneToUseSince` and, in the same transaction, clears it **only on Things of that role the actor can see**.
- **Per viewer**, the one to use is the visible Thing of that role with the latest `oneToUseSince`. So a private Thing's flag is never touched by someone who can't see it, and its existence isn't revealed.

### 3.9 Correcting a Fact
- A correction moves the old value into `earlier` with `reason` **`wrong`** (never true: the AI's Northgate number) or **`changed`** (true then: the garage moved).
- **Wrong values, and declined Suggestions for the same target and label, are never suggested again.** The St3 Suggestion writer checks both before saving (plain code, P14), and the list is passed to the AI as context.
- `changed` values remain answerable ("what was the old address?"). Taking back a correction restores the value and pops it off `earlier`.
- Correcting never changes `sourceProjectId` (§4.1).

---

## 4. Privacy ("Only for")

### 4.1 The rule
- `sharedWith` lives on **Project and Thing** only. An Idea is visible only to its author, in every state. **No child stores its own audience**, so a child can't be left behind when the audience changes.
- **It's an allow-list.** Absent means open: everyone in the Circle, including people who join later. Present means Only for the people listed. Nobody is ever added automatically, so a Member who joins later sees nothing private until someone adds them.
- **What a Member can see:**
  - An Idea: only its author, in every state (sorted, Later or deleted). Its words reach others only as a copy, when it's made into a Project or added to one.
  - A Project or Thing: if it's open, or they're in its `sharedWith`.
  - Lines, Notes and Suggestions on a Project (ADR 0006 D9): if they can see the Project.
  - A Fact on a Thing, or a Suggestion on a Thing: if they can see the Thing **and** its `sourceProjectId` (if any).
  - A link: if they can see both ends. Otherwise it's absent, not "blocked by something you can't see".
  - An activity line: if they can see **every** record it names, *now*, not when it happened.
  - A photo: if they can see the note or Fact it belongs to.
- **Invariants** (domain core):
  - **Circle membership is checked before any read or command; a Circle you aren't in looks exactly like not found.** The one exception is redeeming an Invite (§4.3, "Joining a Circle"), which the invite itself authorises.
  - **No reference crosses a Circle.** Every id a record points at is in the same partition. A Circle's AI prompts and stored Suggestions use only that Circle's data.
  - **The creator is always in `sharedWith`.** Making something private adds them; any change that would drop them (an edit or a Combine) is refused.
  - A Member who can't see something can't change it.
  - **"Not found" looks the same for private and missing items**: same error, same timing path, for every query and command. *One known exception, for an activity id reused as a command id within its 10 minutes: §4.3, "Order of checks".*
  - A Member outside the audience gets no badge, count or gap that shows something is missing.
- **Choosing the audience** (Scott, 15 Dec, after round 10):
  - "Who can see this?" offers **Just me**, **Everyone**, or chosen people. *Just me* is `sharedWith = [creator]`; tapping it clears the others. Tapping a person starts a list of you plus them.
  - It's asked when an Idea is made into a Project and is in the Project's own panel. A new Project starts on **Everyone**.
  - **Add to [Project]** on an Idea says who will see it when that's more than the author ("Add to Christmas · Sam, Theo and Ellie will see it").
  - Ideas stay private to their author in every state; there is no shared Ideas list.

### 4.2 Options for enforcing it server-side
| | **A. One API Lambda with a pure domain filter** | B. Per-record reader lists (`allow.ownersDefinedIn('readers')`) | C. Per-Member copies, or field-level rules |
|---|---|---|---|
| One rule, one place | **Yes.** The same function serves views, Ask, AI context and "new" (first written as since-lines). | No. Ask, AI and "new" run in Lambdas anyway, so the rule is in two places. | No. |
| Inheritance | Computed on read, can't drift. | Fanned out to every child on each change. A missed child is a leak. | Same, times Members. |
| New Member joins | Nothing to rewrite: they see open items only. | Rewrite `readers` on every record. | Copy everything. |
| Tamper risk | No direct table access. | An owner can edit the owner field by default. | Field rules don't fit per-record privacy. |
| Testability | Pure function, ≥90% covered, property-tested. | Relies on Amplify rules; hard to unit-test. | Hard. |
| Cost | No generated CRUD, codegen or subscriptions; more handler code; cold starts (about 0.3 to 1 s). | Keeps the Amplify client and subscriptions. | High write amplification. |

**Recommendation: A.** Privacy must be exactly right (P14), and A is the only option where the rule exists once, in tested pure code, covering Ask and the AI too. What it gives up (subscriptions, generated CRUD) the spec doesn't want: spec §8 says changes show when you open the app. B is the fallback if the Lambda proves too slow; `readers` can be computed from `sharedWith` at any time.

### 4.3 How A is built
- **Auth:** Cognito user-pool auth only. Sign-in is Cognito's native passwordless email one-time code, sent through SES (set up for sending first; P18). No API key, no IAM and no identity-pool access to the API, table or bucket.
- **Schema:** only `a.customType` views, custom `a.query` operations and two mutations, `act` for every command and `joinCircle` for redeeming an invite ("Joining a Circle", below), all `allow.authenticated()` and handled by one `drawer-api` Lambda (one warm container, one domain bundle). *Amended 18 Dec 2026:* a second Lambda touches the data, the nightly clean-up's `sweeper`, which nobody calls: it may only find the Circles, read one, and erase dropped and ended lines with their history, inside a Circle's partition ([MODEL](../MODEL.md) §7).
- **One exception to "every write is an `act` command": `linkTitle`** (Scott, 16 Dec). It writes one field the server owns, a bare link's fetched title (`link.title`). That's not an action, so it has no activity and no Undo. It's one transaction with ConditionChecks: the caller is still a Member, the page is live (not archived or hidden), and the line is unchanged (same address, no words, no title).
- **Table:** defined with CDK **in the function's stack** (`Stack.of(backend.drawerApi.resources.lambda)`), which avoids a circular dependency between the data and function stacks.
- **Identity:** the Lambda reads `identity.sub` and looks up `COGNITO#{sub}` for the `personId`. Every query and command names its Circle; the Lambda **first checks that the person is a Member of that Circle: a Member item exists and has no `leftAt`**. If not, it returns the same "not found" as a missing item. Then it loads the Circle's Members. No Cognito groups.
- **Joining a Circle** (Scott, 15 Dec):
  - **No self-sign-up.** A one-off seed, run by Scott, creates the Home Circle and his own Person and Member. Everyone else joins only by Invite.
  - A signed-in person with no membership sees "Ask someone for an invite", and nothing else.
  - **Any Member can invite.** An invite carries its `circleId` and works only for the email it was sent to (the signed-in email must match).
  - **An invite is single-use:** joining deletes it, in the same transaction that creates the Member.
  - The joiner picks their name, which must be unique in the Circle ([ADR 0006 D10](0006-reconcile-0003-with-lines.md#d10-gaps-in-adr-0005)).
  - On first join, the Person and its `COGNITO#{sub}` lookup are created, with the `MEMBER#` and `PERSON#` items (§7).
  - **Redeeming an invite is the one operation allowed before membership.** It's a separate `joinCircle(token, name)` mutation, not an `act` command, because the person has no Member item yet. The handler:
    1. hashes the token and reads `INVITE#{tokenHash}`;
    2. checks it exists, `expiresAt` is in the future (TTL deletes lazily, so this is checked, not assumed), and its `email` equals the signed-in person's verified Cognito email;
    3. takes the Circle from the invite's `circleId`, never from the request;
    4. checks the name is free in that Circle (a quick read; the transaction is what enforces it). "That name's taken, pick another" is the one specific answer, and it can only be reached after steps 1 and 2 pass, so only the invited person, signed in with the invited email, ever sees it;
    5. writes in one transaction: delete the invite (condition: it still exists **and** `expiresAt` is after the handler's current time, so an invite can't be used in the moment it expires), create the `NAME#{name}` item (condition: `attribute_not_exists`, so two people joining at once can't take the same name), create the Person and `COGNITO#{sub}` if this person has none (condition: `attribute_not_exists`), the `MEMBER#` and `PERSON#` items (condition: not already a Member), and the activity record.
  - **Every invite failure looks the same:** a missing, expired, used or other person's invite all give "This invite doesn't work. Ask for a new one." Nothing says which, so an invite link reveals nothing about the Circle.
  - Every other read and command goes through the membership check as normal, including for someone who has just joined.
- **Reads:** `projects`, `ideas`, `project`, `thing` and `ask`. Each returns a view already filtered and shaped for its screen. *(The `since` read went with since-lines, ADR 0006 D8.)*
- **Ask:** AppSync times out at about 30 s. Plain search (St2) fits easily. If AI Ask (St3) doesn't, `ask` starts a job and the client fetches the answer with a second query when it's ready (no subscriptions). Decide in St3 from measurements.
- **Writes:**
  - `act` takes one domain command (`{ id, type, … }`), validated at the boundary. The domain core decides whether it's allowed and returns the changes plus the activity record.
  - The handler writes it all in one `TransactWriteItems`. Each change carries a **DynamoDB condition that the fields it changes still equal `before`**, so two Members editing at once can't overwrite each other. This replaces `version`.
  - **Order of checks** for `act` (joining has its own, above): (1) the membership check; (2) if `ACT#{id}` already exists and is the same caller's same command, it gets the same result (a safe retry); (3) the clock check (a command id more than 10 minutes from server time is refused, ADR 0006 D8); (4) the domain core decides. Any other command under a used id gets what an unused id would get, except "invalid" where that would be accepted. That leaves one case where a used id and an unused one answer differently: a recent id with a command that would be accepted. It isn't usable, as ids carry 74 random bits, are never shown to another Member, and the case works only within the 10-minute window (accepted by Scott 15 Dec, after the PR #5 review; `src/domain/README.md` decision 16). Creates are written with `attribute_not_exists(PK)`. The command id is the activity id (§6).
  - *Trade-off:* one JSON command mutation loses per-operation GraphQL typing; the client shares the TypeScript command types from `src/domain/` instead (question 13).
- **Photos:**
  - Upload is a **pre-signed POST** to `c/{circleId}/incoming/{id}` with a size limit (for example 10 MB) and image content types only.
  - On attach, the Lambda **strips location (EXIF GPS) data** and moves the photo to its final key before anyone else can fetch it.
  - Download is a pre-signed GET (5 minutes), issued only for photos the Member can see.
  - Storage has **no identity-pool grants**. A CDK assertion test fails the build if any IAM policy gives the authenticated or unauthenticated role access to the bucket.
- **AI and Ask** use the same domain repository. Context is built **only from one Circle's data, and only from what the asking or capturing Member can see there**; otherwise "This sounds like Izzy's 21st" could be offered to Izzy.
- **Tests:** domain property tests over generated Circles (no view built for M contains any id or text M can't see); Playwright: a private Project never reaches a Member outside its audience, including one who joined later, through any view, Ask, photo URL, guessed id or "not found" difference (ENGINEERING §7).
- *Settled in code (slice 1 PR 3, `amplify/`):*
  - **What Amplify always adds is kept inert.** `defineAuth` always makes an identity pool, and `defineData` always adds an IAM mode to the API; removing either breaks Amplify's outputs. The pool gives no guest credentials and its roles have no permissions; the generated resolvers refuse identity-pool callers; and the handler treats any caller without a user-pool `sub` as nobody. CDK assertion tests scan every stack for a grant to either role and for any AppSync permission.
  - **Sign-in is by code only, as far as Cognito allows.** Cognito requires PASSWORD among the first factors. People are created without one, the app client allows only the choice-based flow and refresh, and account recovery is admin-only. A person may still be able to set their own password with their own token.
  - **A `circles` read** lists the Circles a person is a current Member of, so the app can name a Circle in every request, and show "Ask someone for an invite" when the list is empty.
  - **A failed condition** is reloaded and decided again up to three times, then answered `changedSince`. Reads are strongly consistent, so the reload sees the write that beat ours.
- *Settled in code (slice 1 PR 5, invites; [`src/domain/README.md`](../../src/domain/README.md) decisions 18 to 22):*
  - **Making an invite is an `act` command.** The app makes a random token and sends only its SHA-256, which keys the Invite (`PK = INVITE#{tokenHash}`, `SK = INVITE`); the link carries the token. An invite lasts 7 days.
  - **Drawer sends no invite email.** The app shows the link, and the inviter sends it however they like. Because there's no self-sign-up, an accepted invite creates the person in Cognito (`AdminCreateUser`, email marked verified, no welcome message), so they can sign in by code; someone who can already sign in is left as they are.
  - **The signed-in email is read from Cognito** by the handler (`AdminGetUser` by the identity's `username`, one person, so the Lambda can't list the pool), because the app sends an access token, which has no email. Only a verified email counts.
  - **Invites create Cognito accounts, uncapped, and they stay** after the invite expires or goes unused. Any Member can do this for any email, and each such account can be sent sign-in codes. *Accepted by Scott, 15 Dec 2026, at friends-only scale; revisit if Drawer goes beyond friends* ([`LATER.md`](../LATER.md)).
  - **A join sent again after it worked** is answered as success: the membership item (`PERSON#`/`CIRCLE#`) records the invite it used, so the handler finds it once the invite is gone.
  - The Lambda may also delete items (the join's Delete of the invite) and call `AdminGetUser` and `AdminCreateUser` on the one user pool.
- *Settled in code (slice 1, joining without the link, after the owner's first live try; [`src/domain/README.md`](../../src/domain/README.md) decisions 24 and 25):*
  - **A signed-in person with no Circle sees the Circles their verified email has a working invite to**, by name only ("You're invited to Home"), and can join one without the link. Before this, someone who signed in without opening the link landed on "Ask someone for an invite" with a working invite waiting.
  - **Found through a lookup item, not an index:** making an invite also writes `PK = EMAIL#{email}`, `SK = INVITE#{tokenHash}` (`tokenHash`, `expiresAt` for TTL) in the same transaction; joining deletes it in the join's transaction, with no condition, so an invite made before the lookup existed still joins by its link. The `invitedTo` query and a join by Circle read the caller's own `EMAIL#` partition and then each invite under its hash, so the Invite stays the one record that says whether it works. No GSI, no change to the table or its permissions. The lookup holds the email in its key; like the invite, it goes when the invite is used or expires (it's part of "the pending invite", §2).
  - **`joinCircle(token?, circleId?, name)`**: exactly one of the token (from a link) or a Circle (from `invitedTo`). By Circle, the verified email matching the invite is the proof, and the steps above hold unchanged: the invite is checked inside the transaction, the Circle written is the invite's, the name is checked only once the invite works, and every invite failure is "This invite doesn't work. Ask for a new one." A person only ever reads their own email's invites, so naming a Circle reveals nothing about it.

### 4.4 Inheritance
- **Idea → Project:** the Idea was visible only to its author, so sorting it is when the author chooses who sees it: open, or Only for chosen Members.
- **Idea added to an existing Project:** its text joins the Project and is seen by the Project's audience. Only the author can do this, and choosing the Project is the choice of who sees it, so there's no audience check beyond being able to see the Project. *This replaces the 14 Dec rule (narrower audience taken on, partial overlap warned), which assumed an Idea could already be open or Only for; round 3's Q1 made Ideas private to their author.*
- **Project → lines, Notes, Suggestions** (ADR 0006 D9)**:** always inherited, never stored.
- **Project → Thing:** a Thing first made inside a private Project starts with its `sharedWith`, then is independent, because the same garage serves many Projects.
- **Project → Fact or Suggestion on a Thing:** visible only to those who can see both the Thing and its `sourceProjectId` Project. If the Project's audience later widens, it appears to them. Correcting a Fact never changes its `sourceProjectId`, so a correction can't widen it.
  - *Trade-off:* a useful Fact (a corrected phone number added in Izzy's 21st) can't be seen by Izzy. Those who can see it get a note: "Only for Sam, Jo and Theo, because it came from Izzy's 21st" (question 10).

### 4.5 Give, Combine and changing who it's for
*Superseded by [ADR 0006 D1](0006-reconcile-0003-with-lines.md#d1-taking-someone-off-a-page-clears-their-to-dos-and-asks-reverses-0003-45) and D10 (Q3): there is no Give or "Add Jo to it?"; "@Jo" when Jo can't see the page only says so in the label; taking someone off a page clears their to-dos and asks, with a warning and a note, instead of being refused. Still in force: Combine stores the intersection, warns before narrowing and refuses to drop a creator; taking back a Combine never widens.*

- **Give, Take and Date `for`:** the server refuses them if the target Member can't see the Project. Instead the UI asks "Jo can't see this. Add Jo to it?"; yes adds Jo to `sharedWith` (its own recorded command, a deliberate widening), then gives. Both actions are recorded (accepted by Scott, 14 Dec).
- **Removing someone from `sharedWith` who holds a Step (`for`) or is in a Date's `for`** is refused: "Sam has a Step in this. Give it to someone else first." No silent un-give.
- **Combine:**
  - The **intersection** of both audiences (open counts as everyone) is **stored on both Projects** when they're combined.
  - If that narrows either side, the Member is warned first: "After combining, Christmas presents is Only for Sam and Jo."
  - Refused if the result would drop a Member a Step or Date is for.
  - **Refused if the result would drop either Project's creator** ("Theo started Christmas presents, and Secret Santa isn't shared with him"). This is the creator invariant (§4.1), so question 4 is settled by question 1.
- **Taking back a Combine never widens `sharedWith`.** Undo never reveals; widening is a separate, deliberate action.
- **Who may change who an item is Only for:** anyone it's already shared with (question 5, decided), never dropping the creator.

---

## 5. Since-lines
*Superseded by ADR 0006 D8: "new since you looked", per Member and Project.*

- Built per Member at read time from activity after `seenUpTo`:
  - **Overlap window:** read activity ids from `seenUpTo` minus 10 minutes (ids are client-made UUIDv7s, so their order is approximate), then keep only records whose server `at` is after `seenUpTo`. The server refuses new commands whose id time is more than 10 minutes from its own clock, so the window always covers skew.
  - the Member's own actions are excluded, and the visibility filter is applied;
  - actions later taken back (an activity record with `undoes` pointing at them) are dropped, so a mis-tapped Done never reports "Sam called the council";
  - grouped: first "2 things for you" (Given to you, Dates for you, Steps you're waiting on finished), then the rest folded away (round 2).
- **Wording must be true.** "Jo got this ready for you" only when the Give came with a handover note or Fact references; otherwise "Jo gave you …".
- Counts are taken after filtering. `seenUpTo` moves to the server time when the Member opens home.
- **No settling delay** before others see a line (question 14, decided).

## 6. History and taking back (P16)
*Extended by ADR 0006 D2: a line keeps its earlier words, and one take-back condition covers every record.*


| | Event sourcing | **State records + activity record with before-images** | Soft delete only |
|---|---|---|---|
| Undo anything later | Yes | **Yes** | Only removals |
| Read cost | Rebuild or snapshot | **Direct** | Direct |
| Complexity / fits DynamoDB | High / poorly | **Moderate / well** | Low / well |

**Recommendation: state records plus an activity record.**
- **Activity record** `ACT#{id}` (the command id), never edited after it's written:
  - `by`, `at` (server time), `verb` (for example `idea.deleted`; the list lives in the domain core, ADR 0006 D9, and the Step verbs are gone);
  - the ids it names (`to?` for Give went with Give, ADR 0006 D1);
  - `before` and `after`, holding only the fields the action changed, as **ids, states and dates, never text**. Text lives in the content record (the note, the Idea, a Fact's `earlier`), so if someone's words ever have to go, they're removed in one place and history stays intact (question 2);
  - `undoes?`. There's no `undoneBy`: that would edit an old record, and `undoes` already links them.
- **Removal is always soft.** Any Member can remove a note or line they can see. An Idea can be removed only by its author (§4.1). Every removal is recorded and can be taken back (question 8). Hard deletion only when a whole Circle is deleted. No erasure machinery is built: GDPR-scale concerns are deferred (question 2, [`LATER.md`](../LATER.md)). *Superseded for lines, 18 Dec 2026 (Scott: "deleted means deleted"):* a line's removal is no longer soft or taken back later. Drop and Still waiting? No take the line off everyone's page at once, with the toast's Undo for 30 seconds, and a nightly clean-up erases it with its earlier words, its actions and any Idea copy of its words ([MODEL](../MODEL.md) §7). Notes, Ideas and Projects are unchanged.
- **Taking back** is a new command that applies `before`, with a DynamoDB condition that the record's current fields still equal `after`. If not, the Member sees "Jo has changed this since" and nothing is overwritten. Taking back is recorded, so it can itself be taken back.
- **Taking back a create** (for example, making an Idea into a Project) sets `removedAt` on what was created, Ideas included (ADR 0006 D4). Its children stay attached and are hidden with it; taking that back restores them all. *Slice 1 offers no Undo of capturing an Idea (Scott, 15 Dec).*
- **Where you take things back:** where the thing lives, never a history screen (spec §4): Undo on a ticked line (ADR 0006 D8; first written as the Done system line), the "Deleted" and "Later" rows in Ideas, a Fact's earlier values, the Suggestion ("Looks right · Undo"), the combined Project's line ("Combined into Christmas · Separate again").
- **Not recorded:** "back tomorrow" set-asides (withdrawn 17 Dec 2026, #37) and updates to a Member's `seen` times (ADR 0006 D8).
- **Volume:** about 10k activity records a year for a busy family, well under 10 MB. Kept forever.

---

## 7. Storage: one table, keyed by Circle

### Why one CDK table, not `a.model()` tables
- With option A, generated model resolvers are attack surface we'd have to disable model by model. Our own table leaves nothing to forget.
- One Circle fits in one partition, so a page is a single `Query`, and transactions (Combine, the one to use, a command plus its activity) stay in one table.
- **We lose** the Amplify data manager, model codegen, and the ENGINEERING §5 guidance on model `.authorization` and `authMode` (§9 updates it).
- **Alternative:** per-model tables with `disableOperations` and `allow.resource(drawerApi)`. Moving later is a migration over tens of MB: two-way, with a toll, made safe by point-in-time recovery.

### Keys
*Updated for ADR 0006 D9: Project children are `PROJECT#{pid}#LINE#{id}`; there are no STEP, DATE or Project FACT keys.*

`PK = C#{circleId}`. The prefix is neutral on purpose: renaming key prefixes later means rewriting data. Every SK ends in the record's own UUIDv7 id, so items can be found by id and sort by time without a server clock in the key.

| SK | Record |
|---|---|
| `CIRCLE` | Circle |
| `MEMBER#{personId}` | Member (this person's membership of this Circle) |
| `NAME#{normalisedName}` | Holds a Member's name so it's unique in the Circle: written with `attribute_not_exists` on join, swapped (delete old, create new) in the same transaction on rename. Normalised = trimmed and lower-cased; *in code (slice 1 PR 5)*, `nameKey`: invisible format characters removed, then NFC, runs of spaces folded to one, trimmed, lower-cased. |
| `IDEA#{id}` | Idea |
| `PROJECT#{projectId}` | Project header |
| `PROJECT#{projectId}#LINE#{id}`, `#NOTE#{id}`, `#SUGG#{id}` | Children of a Project |
| `THING#{tid}`, `THING#{tid}#FACT#{id}`, `THING#{tid}#SUGG#{id}` | Thing and its children |
| `ACT#{id}` | Activity |
| `ASIDE#{personId}#{lineId}` | Back tomorrow (TTL). Withdrawn 17 Dec 2026 (#37): not written or read |
| `AISPEND#{yyyy-mm}` | AI cost counter, atomic `ADD` (St3) |

Lookups under their own partition keys:
- `COGNITO#{sub}` → `personId` only.
- `PK = PERSON#{personId}`, `SK = CIRCLE#{circleId}`: one item per membership, listing a person's Circles. Written in the same transaction as the `MEMBER#` item, from slice 1.
- `INVITE#{tokenHash}` (TTL).
- `PK = EMAIL#{email}`, `SK = INVITE#{tokenHash}` (TTL): finds an email's invites without the link (§4.3, *settled in code*, joining without the link).
- *Settled in code (slice 1 PR 3):* the lookup is `PK = COGNITO#{sub}`, `SK = PERSON`; the Person itself is `PK = PERSON#{personId}`, `SK = PERSON` (its id and `createdAt`). Every item holds its record's own fields beside `PK` and `SK`, and each is checked as it's read. The one-off seed also writes `PK = SEED`, `SK = HOME` (`circleId`), so it can never run twice.

**No GSI.** Reads are partition queries filtered in the domain core; with about five people that's enough. If a measured read gets slow, a GSI can be added online. Any such index must not depend on the date (an Idea put off with Later stays in it while it's away), because nothing runs on a timer.

### Access patterns
| Screen or need | Read |
|---|---|
| Projects tab / "for you" marker | `begins_with PROJECT#` + Members (+ this Member's `ASIDE#` records: withdrawn 17 Dec 2026, #37) |
| Ideas tab | `begins_with IDEA#`, keeping only this Member's own |
| Project page | `begins_with PROJECT#{projectId}` (+ combined-in Projects) + the activity naming it, for system lines |
| Thing page | `begins_with THING#{tid}` + Project headers using it |
| Ask (St2 plain search) | Facts + Notes for the Circle, filtered and searched in the Lambda |
| Gathered views (the Projects list and its "for you" marker across Circles; after the family trial) | `PERSON#{personId}` for the list, then one query per Circle (about 3), each through the membership check and visibility filter. No index. |

*The since-lines row was removed (ADR 0006 D8): "new" is worked out from the activity the Project page already reads.*

Reading activity for the Project page and the growing Notes for the Projects tab are the first candidates for an index if they get slow. *In code (slice 2 PR 2):* the Projects list's `begins_with PROJECT#` also returns every line, which the handler drops; the page's activity is every `ACT#` item in the Circle, filtered to the page. Both are fine at family scale and are where an index goes first: **the trigger is a `project` read over 1 s with 5,000 activity items in the Circle** (a GSI on `projectId`, sorted by `at`). A line is read by its full key, so every line command names its Project. Every line write also writes its Project's newest action, so a page's writes take turns; if that contends in use, a line's write is conditioned on the line alone (src/domain/README.md, decision 45).

### Table settings
On-demand capacity; point-in-time recovery **on**; deletion protection **on**; TTL attribute `expiresAt`; AWS-owned encryption at rest (question 11, decided; a customer-managed key can be switched in place later); region `eu-west-2`; no LSIs (so no 10 GB item-collection limit). *In code (slice 1 PR 3):* the table is kept if its stack is deleted, except in an Amplify sandbox, where Amplify makes everything delete with the stack and deletion protection is what keeps the data. The region comes from the deploy command, not the template.

---

## 8. One-way and two-way doors

### One-way: hard or impossible to change once real family data exists
1. **Recording history from day one.** Actions not recorded with before-images can never be taken back or shown as "new". *This is why slice 1 includes the activity record.*
2. **The activity record's shape.** `before`/`after` hold ids, states and dates; text lives in the content record. *Decided by Scott, 14 Dec (question 2).*
3. **Privacy is an allow-list (`sharedWith`).** A Member who joins later sees only open records. Changing it later would silently change who sees existing family data. *Decided by Scott, 14 Dec (question 1).*
4. **Ids and keys (proposal):** UUIDv7 ids made by the client, every key ending in the id, no timestamps in keys. Rewriting every key later is a full migration.
5. **Fact history semantics (`wrong` vs `changed`).** Corrections made before this existed can't be classified afterwards.
6. **The Cognito user pool's sign-in settings** can't be changed after creation: email one-time code (*decided by Scott, 14 Dec, question 3*). *Mitigated* by our own `personId` and the `COGNITO#{sub}` lookup: a rebuilt pool means re-linking, not rewriting data.
7. **Data region (`eu-west-2`).** Decided in ADR 0001.
8. **Wall-clock dates in the Circle's time zone.** Reinterpreting stored dates later is error-prone; the time zone is stored so the meaning is never lost.
9. **A global `personId`** in every stored reference to a person, with each membership a separate item. Swapping per-Circle member ids for person ids later means rewriting every record.
10. **Circle key naming (`C#{circleId}`, `PERSON#`/`CIRCLE#`).** Neutral, never "household": renaming a key prefix means rewriting data.
11. **The membership check** before every read and command. Data written before it existed can't be told apart by who was meant to see it.
12. **No reference across Circles.** Once a Thing in Home is pointed at from another Circle, separating them means deciding, item by item, who should have seen what.

### Two-way: a migration or a code change
- Single table vs per-model tables; adding a GSI (online, with a backfill).
- Option A vs B for enforcement.
- One `act` mutation vs typed mutations.
- Position keys on lines (ADR 0006 D9; first written as a `stepOrder` array).
- Tags as strings vs a Tag entity; links as arrays vs link records.
- Fields dropped by the §1 rule (each can be backfilled from the activity record).
- Encryption key choice; Later choices.
- **One Circle per person in v1.** Two-way, given doors 9 to 12: adding a Circle is a new `PERSON#`/`MEMBER#` pair, and gathered views are extra queries, not a data change.

---

## 9. Consequences
- **Glossary updates before code** (ENGINEERING §1; **Only for** is already in): **Invite**, **Person** (internal), **Activity** (internal) and **Taking back** (internal; on screen it's always **Undo**, after UX review 1), *done 15 Dec*; **The one to use**, *pending, for St4*. *Dropped by ADR 0006:* Blocked by between Steps and Since-line. *Done 14 Dec:* the plain-words rename, then back to Scott's own words after round 3 (Idea, Project, Step, Notes/`Note`, Info/`Fact`, Date/`KeyDate`, Not yet, Later, Delete, Combine).
- **ENGINEERING §5 changes:** replace "every model declares its own `.authorization`" and "set `authMode` on owner/group calls" with: "no `a.model()` tables; all data access through `drawer-api`; user-pool auth only; every custom operation is `allow.authenticated()` and the handler applies the domain visibility filter; commands change arrays one element at a time." Keep the save-watcher and `{ data: null, errors }` rules. *Done 15 Dec (ENGINEERING §5).*
- **The domain core gains:** `visibility`, `forYou`, `combine`, `takeBack`, `oneToUse` and `retire`, plus `infer`, `pin`, `takeOff` and `newSince` (ADR 0006 D9, which dropped `nextStep`, `sinceLines` and `give`), all pure and ≥90% covered.
- **Slice 1 proves the whole pattern on the smallest surface:** Lambda, command, activity, take back and privacy filter, with Circle, Member (and its `PERSON#` item), Invite, Idea (visible only to its author), Delete and taking a Delete back. No Undo of capturing an Idea (Scott, 15 Dec). Questions 1 to 3, which it needed, are answered.
- **Latency:** one Lambda call per screen. Optimistic updates hide cold starts for writes; for reads, keep the bundle small (AWS SDK v3, arm64).

## 10. Questions for Scott
**One-way doors (needed before slice 1), decided by Scott, 14 Dec:**
1. **Members who join later and private items.** *Decided:* "If something is marked private only those with permission to see it should be able to see it; new users would not be given access unless explicitly granted." Privacy is an allow-list: open, or **Only for** the people in `sharedWith`. This is option (c), "only me", made general; the deny-list and option (b), starting new Members hidden from private items, are dropped (§4).
2. **The activity record's shape.** *Decided:* option (b). `before`/`after` hold only ids, states and dates; text lives in the content record (the note, the Idea, a Fact's `earlier`). A leaver's name shows as "a former Member". Scott: "don't go nuts with this": no per-Circle erasure machinery is built, and GDPR-scale concerns are deferred until Drawer grows beyond Scott and his friends ([`LATER.md`](../LATER.md)).
3. **Sign-in.** *Decided:* Cognito's native passwordless **email one-time code**, not a magic link (which needed custom auth challenge Lambdas). SES must be set up for sending. Scott added principle **P18, prefer the AWS way**. Pool settings can't change later, but our own `personId` limits the damage.

**Other decisions** (questions 5 to 14 accepted by Scott as recommended, 14 Dec):

4. **Combine versus the creator.** *Settled by question 1:* the creator is always in `sharedWith` and any change that drops them is refused, so a Combine whose intersection would leave out either Project's creator is refused (§4.5).
5. **Who may change who an item is Only for?** *Decided:* anyone the item is already shared with, adding or removing anyone; the creator is never dropped.
6. **Date heads-up when `for` is empty.** *Decided:* everyone who can see it gets the heads-up.
7. **Later choices.** *Decided:* "a week" and "a month" on the phone, plus "pick a day" on desktop.
8. **Removing other people's things.** *Decided:* anyone can remove someone else's Idea or note; it's recorded and can be taken back. *Since round 3, Ideas: author only (§4.1). Notes and lines: anyone who can see them (§6).*
9. **Finishing a Project.** *Decided:* no finish action. A Project with nothing left falls quiet and drops out of lists, until real use shows a need. So `Project.state` has no `finished` value.
10. **Facts learnt in a private Project stay private**, even on an open Thing (§4.4), as written for Only for, with a visible note to those who can see them. *Decided:* yes.
11. **Encryption.** *Decided:* AWS-owned encryption at rest.
12. **Real data in the public repo.** *Decided:* fixtures stay invented (Sam, Jo, Izzy, 01632 numbers), and no real data export or backup is ever committed.
13. **API style.** *Decided:* one `act` command with shared TypeScript types.
14. **Since-line settling delay.** *Decided:* none. *(Since-lines were replaced by "new", ADR 0006 D8; it has no delay either.)*

**Also accepted (14 Dec):**
- ~~Adding an Idea to a Project with a narrower audience takes on that audience; a partial overlap asks the user, defaulting to keeping it as its own Project.~~ *Replaced after round 3:* Ideas are private to their author until sorted (§4.4).
- ~~Giving a Step to someone who can't see it asks "Add Jo to it?", and both actions (the widening and the Give) are recorded (§4.5).~~ *Superseded by ADR 0006 D1 and D10 (Q3): "@Jo" when Jo can't see the page only says so in the label.*

15. **Work and Scouts data.** *Decided by Scott, 14 Dec:* "These constraints are not required, people can solve for this. Do not assume what sort of Circles we will have; this will emerge over time." No rules for particular kinds of Circle; the Work-owner-only and no-young-people proposals are withdrawn.

## Calls I made without you
- **No Tag entity and no link records** (P3), which differs from the glossary's framing of Tag.
- **One Step = one action by one person** for the dentist case. *(Now one Tick, ADR 0006 D9.)*
- **System lines in Notes derived from the activity record**, though the prototype stored them in its Log.
- **Slice 1 includes privacy (Ideas visible only to their author) and taking back a Delete**, so the copied patterns include privacy and undo.
- **Allow-list details** (after Scott's Q1 answer): `sharedWith` absent means open, so there's no empty-list case; an Idea added to a Project with a different audience is kept separate by default (replaced after round 3, §4.4); a Give to someone outside the audience is refused by the server, and the UI offers to add them first (superseded by ADR 0006 D1 and Q3: there is no Give).
- Dropped the prototype's `aliases`, `kind` on Thing and "captured by voice"; after critique, also `rank`, `version`, GSI1 and the `*By`/`*At` copies.
