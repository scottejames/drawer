# 0003: Data model, privacy and history

**Status:** Proposed: waiting for Scott's approval. Questions 1, 2, 3 and 15 are **decided by Scott, 14 Dec**; question 4 follows from question 1; questions 5 to 14 are open.
**Date:** 2026-12-14 (revised the same day after critique)
**Decides:** the shape of stored data, how "Only for" (private items) is enforced, and how every action can be taken back. Builds on [ADR 0001](0001-stack.md) and [ADR 0002](0002-amplify-gen2.md). Answers the R4 list in [`OPEN-QUESTIONS.md`](../OPEN-QUESTIONS.md).

Words in **bold** are from [`GLOSSARY.md`](../../GLOSSARY.md). "P" numbers are [principles](../PRINCIPLES.md). The critique is in [`reviews/adr-0003-critique.md`](../reviews/adr-0003-critique.md).

## Changes after critique
- **Taking back a Merge no longer reveals anything.** Merge stores the combined audience on both Projects, and taking it back never widens it (reviewer 1). Now an intersection of `sharedWith` lists (§3.7); the creator conflict is question 4.
- **No GSI.** "Open work" needed a timer for returning snoozed Ideas, which §3.4 says doesn't exist. Reads are partition queries filtered in the Lambda (slop-hunter 1, reviewer 10).
- **Ids are UUIDv7 and keys use the id, not a timestamp.** Retries are safe on the id alone, and since-lines read with an overlap window so clock skew can't lose a line (reviewer 5, slop-hunter's possible bug). Added to the one-way doors.
- **Fewer stored fields.** Dropped `version`, `undoneBy`, `rank` and the `*By`/`*At` copies of the activity record (`doneBy`, `givenBy`, `decidedBy`, `lastActivityAt`, …). New rule in §1 (slop-hunter 2, 3, 5). Step order is now `Project.stepOrder` (slop-hunter 4).
- **Arrays change one element at a time**, never by writing back a whole array, so a filtered view can't wipe entries the actor can't see (reviewer 3).
- **More leak rules:** Suggestions carry `sourceProjectId` (reviewer 2); "the one to use" is worked out per viewer (reviewer 4); activity lines, "not found", Event `for`, Ideas moved into private Projects and Fact corrections are covered (reviewer 8). Merge edge cases have rules (reviewer 7).
- **Take-back is a DynamoDB condition**, and taking back a create has a rule for its children (reviewer 9).
- **Amplify detail:** table in the function's stack, user-pool auth only, storage with no identity-pool grants (with a test), a possible async path for Ask, pre-signed POST with limits, photo location stripped (reviewer, Amplify notes).
- **Three one-way questions were left for Scott**: new Members and private items, the activity record versus erasure, and sign-in (questions 1 to 3, now decided below). `related` is stored on one end, St5 fields are one line each, and repeated text is cut (slop-hunter 6, 7).
- **Household becomes Circle, designed for several per person** ([`rounds/circles.md`](../rounds/circles.md), Scott's decision 14 Dec). v1 still builds one Circle (Home), but four choices that are cheap now and costly later are fixed here: a global `personId` with each membership a separate item (§2), a neutral `C#{circleId}` key (§7), a membership check before every read and command, and no reference across Circles (§4.1). Added to the one-way doors (§8).

## Decided by Scott (14 Dec)
- **Q1, private items:** an **allow-list**. An item is open (everyone in the Circle, including people who join later) or **Only for** the people listed (`sharedWith`). Someone who joins later is never added automatically. This is option (c) in spirit, made general; the deny-list `hiddenFrom` and option (b) are dropped.
- **Q2, history:** option (b). History holds ids, states and dates; text lives in the content record. A leaver shows as "a former Member". Kept minimal on purpose: Drawer is for Scott and his friends, so GDPR-scale concerns are deferred ([`LATER.md`](../LATER.md)).
- **Q3, sign-in:** Cognito's native passwordless **email one-time code**. SES must be set up for sending. New principle P18: prefer the AWS way.
- **Q15, Work and Scouts data:** no rules for particular kinds of Circle. "People can solve for this. Do not assume what sort of Circles we will have; this will emerge over time." The Work-owner-only and no-young-people rules are withdrawn.

## Context
- Slice 1 is the pattern every agent copies (ENGINEERING §10), so the data shape has to be right before it starts.
- Privacy is per record and inherited from a parent. Amplify's owner and group rules can't express "only Sam, Theo and Ellie, for this Project and everything inside it" (ADR 0002).
- Rounds 1 and 2 showed which relationships people need: order and Blocked by between Steps, Events for one person, missed or cancelled Events, Snooze that comes back, a quiet "not today", and taking back anything (P16).
- Once real family data exists, some choices can't be changed without losing information. §8 lists them.

## Decision in brief
1. **All data access goes through one API Lambda.** It loads records and passes them through a pure domain filter (`src/domain/visibility.ts`) before anything leaves the server. Clients never read DynamoDB or S3 directly.
2. **One DynamoDB table, defined with CDK**, keyed by Circle. No `a.model()` tables.
3. **Privacy is an allow-list, stored only on Ideas, Projects and Things** as `sharedWith?: PersonId[]`. Absent means open to the whole Circle; present means Only for those people. Everything inside them inherits it at read time.
4. **An append-only activity record** stores each action with a before-image. Undo, Reopening, since-lines, system Log lines and "who did what" all come from it. Nothing is hard-deleted except when a whole Circle is deleted.
5. **Derived, not stored:** the Briefing (rendered from Fact references, so a corrected Fact fixes every Briefing, P17), the Next Step, What fits now, For you, since-lines, "happened" on Events, and whether a snoozed Idea is back.
6. **A Fact keeps its earlier values**, each marked *wrong* or *changed*. Wrong values and declined Suggestions are never suggested again (P17).
7. **Dates are wall-clock** (`YYYY-MM-DD`, optional `HH:mm`) in the Circle's time zone, not UTC instants.
8. **People have one global id; a Circle is a sealed partition.** Every stored reference to a person uses `personId`. Membership is checked before any read or command, and nothing points across Circles. v1 builds one Circle (Home), but the shape allows several per person.

**When each field is needed:** **S1** is slice 1 (sign in, Circle and Members, capture an Idea with Only for, Inbox, dismiss and take it back; it includes privacy and undo because agents copy those patterns). **St2** is the rest of the walking skeleton (Projects, Steps, Log, Events, since-lines). **St3** AI layer, **St4** Memory (Things and Facts), **St5** desktop depth (Plan, links, Tags, Merge).

---

## 1. Conventions (all records)
| Field | Why it earns its place | When |
|---|---|---|
| `id` | UUIDv7, made by the client (ENGINEERING §5). Sorts by time, allows optimistic updates and safe retries, and is the key (§7). | S1 |
| `circleId` | Part of the key. Every read is scoped to one Circle. | S1 |
| `createdBy`, `createdAt` | Shown on every Log entry and Fact ("who added each fact", round 1), and needed for the creator invariant (§4.1). `createdBy` is a `personId`, like every stored reference to a person (`sharedWith`, `for`, `by`, `to`). `createdAt` is server time. | S1 |
| `removedAt?` | Soft removal, so it can be taken back (P16). Every read filters on it. | S1 |

- **Rule: don't store a value the activity record already holds unless a read path measurably needs it.** That's why there's no `updatedAt`, `updatedBy`, `version`, `doneBy`, `givenBy`, `decidedBy`, `removedBy`, `retiredBy` or `lastActivityAt`. Keep only the state flags that filters need. If a screen is measurably slow without one, add it back with that reason.
- Enumerated values are plain strings checked in the domain core, not GraphQL enums (ENGINEERING §5).
- **Arrays change one element at a time.** Commands add, remove or move a single element (DynamoDB `list_append`, `ADD`/`DELETE` on sets, or a conditional index update). No command writes back a whole array, because the client only sees the filtered view and would wipe entries it can't see.

## 2. Entities

### Circle (S1)
| Field | Why | When |
|---|---|---|
| `name` | Shown in the app and on the invite ("Join Home"). | S1 |
| `timeZone` | "Not today", Snooze and the Event heads-up all need a local day. Default `Europe/London`. | S1 |

### Person (S1)
- **`personId`: our own global id, not the Cognito `sub`.** A `COGNITO#{sub}` lookup maps to `personId` only, so a rebuilt user pool means re-linking, not rewriting data.
- Every stored reference to a person (`createdBy`, `sharedWith`, `for`, `by`, `to`) is a `personId`, never a membership id, so the same person is the same id in every Circle.

### Member (S1)
A Member is **a person's membership of one Circle**. It's a separate item from slice 1 (§7), so a second Circle later is a new item, not a migration.
| Field | Why | When |
|---|---|---|
| `personId` | Who. Part of the key. | S1 |
| `name` | This Circle's display name for them ("Jo, Sun"). A person can be "Dad" in Home and "Sam" in a club's Circle. | S1 |
| `seenUpTo` | Server time the Member has seen this Circle's activity up to. Since-lines start here (§5). | St2 |
| `leftAt?` | A Member who leaves this Circle can't read it. Their name then shows as "a former Member" (question 2). | St2 |

- Email lives only in Cognito and the pending invite.
- **Invite** (S1): `tokenHash`, `email`, `expiresAt`, `createdBy`, under its own key with a DynamoDB TTL. *Not yet in the glossary.*

### Idea (S1)
| Field | Why | When |
|---|---|---|
| `text` | The one sentence. | S1 |
| `sharedWith?` | Present ideas (round 1, the biggest trust breaker). Absent: open. Present: Only for these people, always including the creator. | S1 |
| `state` | `inbox` \| `snoozed` \| `dismissed` \| `promoted` \| `added`. | S1 (`inbox`, `dismissed`), St2 (others) |
| `snoozedUntil?` | Local date it returns (§3.4). | St2 |

- Where a promoted Idea went is in the activity record, not on the Idea. Dropped from the prototype: "captured by voice".

### Project (St2)
| Field | Why | When |
|---|---|---|
| `title` | | St2 |
| `sharedWith?` | Copied from the Idea when promoted, then editable. | St2 |
| `state` | `open` \| `finished` \| `merged`. How a Project is finished is question 9. | St2, St5 (`merged`) |
| `stepOrder: StepId[]` | The Plan's order. Changed only by add, remove and move commands. | St2 |
| `thingIds` | The Things it uses; the Thing page filters on it. | St4 |

St5, one line each:
- `mergedInto?`: the Project it was merged into (§3.7).
- `tags: string[]`: plain strings. **No Tag entity** (P3).
- `blockedBy: ProjectId[]`: one direction.
- `related: ProjectId[]`: stored on one end only; the other end is found by reading the Circle's Project headers, which every page loads anyway.

The **Next Step** is the first open, unblocked Step in `stepOrder`.

### Step (St2)
| Field | Why | When |
|---|---|---|
| `projectId`, `title` | | St2 |
| `context` | `phone` \| `out` \| `computer` \| `home`, for What fits now. Exactly one. | St2 |
| `status` | `open` \| `done`. | St2 |
| `for?: PersonId` | Who it's for, set by Giving or Taking it. Empty means anyone. For you filters on it. | St2 |
| `briefing`, `more: FactId[]` | References in display order; the rest sit behind "More" (round 1). | St3/St4 |
| `blockedBy: StepId[]` | Same Project only (§3.1). | St5 |

- Who did it, and whether it was Given or Taken, come from the activity record.
- **No handover-note field.** A handover note and the "What happened?" line at Done are Log entries with a `stepId`.
- **No "assigned" state separate from Given.** Setting `for` at creation is a Give by the creator.

### Briefing (derived)
- Rendered at read time from the Step's Fact references. A hand-written line (round 2) is a Project-scoped Fact ("What to say").
- A Fact on a retired Thing is still shown, marked retired, not dropped.
- Log lines reach the Briefing only as accepted Suggestions (St3).
- *Trade-off:* one more read (the Facts), which sit in the same partition.

### Log entry (St2)
| Field | Why | When |
|---|---|---|
| `projectId`, `text?` | | St2 |
| `photoKey?` | S3 key. One photo per entry. | St2 |
| `stepId?` | For "What happened?" and handover notes, so the AI and Briefing know which Step it's about. | St2 |

- **System lines** ("Done: Call Smiths Garage · Not done after all") are rendered from the activity record and placed among Log entries by time. They aren't stored as Log entries.
- Log entries can't be edited. They can be removed, and the removal taken back.

### Event (St2)
| Field | Why | When |
|---|---|---|
| `projectId`, `what` | | St2 |
| `date`, `time?` | Wall-clock, local. Never pre-filled with today (round 2, P5). | St2 |
| `for: PersonId[]` | Who it's for ("Izzy 21 Dec, Theo 29 Dec" is two Events). Drives the heads-up. Empty means everyone in the Circle. | St2 |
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

### Fact (St3 for Project-scoped, St4 for Things)
| Field | Why | When |
|---|---|---|
| `thingId` **or** `projectId` | Exactly one. | St3 |
| `label`, `value` | `createdBy`/`createdAt` record who accepted it. | St3 |
| `kind` | `text` \| `phone` \| `address` \| `photo`. Gives `tel:` and map links without guessing. | St3 |
| `sourceProjectId?` | The Project it was learnt in, for privacy (§4.4). | St3 |
| `source?` | Plain-text source, if it came from a Suggestion. | St3 |
| `earlier: { value, reason: 'wrong' \| 'changed', activityId }[]` | Corrections keep history (P17). Who and when come from the activity. | St3 |

### Suggestion (St3)
| Field | Why | When |
|---|---|---|
| `target` | A Project, Thing or Step id. | St3 |
| `kind` | `step` \| `fact` \| `event` \| `research` \| `context`. | St3 |
| `payload` | Validated per kind at the boundary (AI output is untrusted). | St3 |
| `source` | Always shown (P6). | St3 |
| `sourceProjectId?` | The Project whose content produced it. Carried to the Fact on accept, so a Suggestion on an open Thing can't leak a private Project (§4.1). | St3 |
| `state` | `open` \| `accepted` \| `declined`. What it became is in the accept's activity record. | St3 |

- **Links:** Blocked by and Related live on Project and Step as above. No link records until a third link type proves needed (LATER.md).

---

## 3. Behaviours (the R4 list)

### 3.1 Step order, and Blocked by between Steps
- Order is `Project.stepOrder`. Moving a Step is one "move" command on that array.
- **Blocked by is a hard rule.** A Step with an open blocker isn't the Next Step and isn't in For you or What fits now. It stays in the Plan, labelled "after: Fill in the form".
- Blockers must be in the same effective Project (§3.7). The domain core refuses cycles and self-links. Blocking across Projects stays at Project level.
- *Glossary change needed:* Blocked by currently covers Projects only.

### 3.2 Who an Event is for, and its status
- One appointment per person means one Event per person. The day-before heads-up goes to `for`; if empty, to everyone who can see the Project (question 6).
- `missed` and `cancelled` can be set by any Member and taken back. Wording follows P15: "Appointment missed, needs rebooking", never "Sam missed it". In St3 a missed Event can prompt a "Rebook" Suggestion.
- You can't make an Event for someone who can't see the Project.

### 3.3 One Step for several people (four dentist check-ups)
- **A Step is one action by one person.** "Call Oakfield Dental to book Izzy's and Theo's check-ups" is one call, so one Step. What it produces is per person: one Event each.
- If each person really does their own action, those are separate Steps; the AI may suggest splitting (St3).
- *Trade-off:* a Step can't show in For you for two people at once. Round 2 gave no case that needed it.

### 3.4 Snooze that comes back
- Snoozing sets `state = snoozed` and `snoozedUntil`.
- **Coming back is derived, not scheduled.** The Inbox shows snoozed Ideas whose date is today or earlier, marked "back from snooze". No timer, nothing that can fail to fire.
- Unsnoozing restores `inbox`. Snoozed Ideas stay findable in a folded "Snoozed" row. Choices offered: question 7.

### 3.5 "Not today" on a Step
- Stored per Member at `NOTTODAY#{personId}#{stepId}` with `until` (tomorrow, local) and a TTL.
- **Not in the activity record, not counted, never shown to anyone else** (spec §5). It only filters that Member's For you. Toast undo deletes the record.

### 3.6 Reopening a Step
- A domain action of its own (`step.reopened`) that sets `status = open`, available at any time from the system line "Done: … · Not done after all".
- What was written at Done (a Log entry, Events) is kept (P17). Since-lines about that Done disappear (§5).

### 3.7 Merge, and taking it back
- Merging A into B sets `A.state = merged` and `A.mergedInto = B`, and **writes the intersection of both audiences to `sharedWith` on both Projects** in the same transaction (§4.5). Open counts as everyone, so merging an open Project into a private one makes both private to the same people.
- **Nothing else moves.** A's Steps, Log entries, Events and Facts keep `projectId = A`. The domain core finds the *effective Project* by following `mergedInto` to the end, and B's view is the union.
- **Taking it back** clears `mergedInto` and sets `A.state = open`. `sharedWith` on both stays as the intersection.
- Edge cases, each with a rule and a test (reviewer 7):
  - **Target:** must be `open`. Merging B (with A in it) into C makes a chain A → B → C; reads follow it. A Project can't be merged into itself or into anything already merged into it, so there are no cycles.
  - **Plan order:** grouped by source (the target first, then merged-in Projects in merge order), then by position in each `stepOrder`.
  - **New Steps added while merged** belong to the target and stay there after a take-back.
  - **Links between A and B** are hidden while merged (they'd be self-links) and come back after.
  - **Step blocks across A and B made while merged** are dormant after a take-back: kept, not shown and not enforced, and live again if merged again. The take-back warns "2 Steps were linked across these; those links will pause."
- *Trade-off:* every read must resolve merges. That's one tested domain function, simpler than moving and moving back dozens of records.

### 3.8 Retiring a Thing, and "the one to use"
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
- `sharedWith` lives on **Idea, Project and Thing** only. **No child stores its own audience**, so a child can't be left behind when the audience changes.
- **It's an allow-list.** Absent means open: everyone in the Circle, including people who join later. Present means Only for the people listed. Nobody is ever added automatically, so a Member who joins later sees nothing private until someone adds them.
- **What a Member can see:**
  - An Idea, Project or Thing: if it's open, or they're in its `sharedWith`.
  - Steps, Log entries, Events, Project Facts and Suggestions on a Project: if they can see the Project.
  - A Fact on a Thing, or a Suggestion on a Thing: if they can see the Thing **and** its `sourceProjectId` (if any).
  - A link: if they can see both ends. Otherwise it's absent, not "blocked by something you can't see".
  - An activity line: if they can see **every** record it names, *now*, not when it happened.
  - A photo: if they can see the Log entry or Fact it belongs to.
- **Invariants** (domain core):
  - **Circle membership is checked before any read or command; a Circle you aren't in looks exactly like not found.**
  - **No reference crosses a Circle.** Every id a record points at is in the same partition. A Circle's AI prompts and stored Suggestions use only that Circle's data.
  - **The creator is always in `sharedWith`.** Making something private adds them; any change that would drop them (an edit, a Merge, adding an Idea to a Project) is refused.
  - A Member who can't see something can't change it.
  - **"Not found" looks the same for private and missing items**: same error, same timing path, for every query and command.
  - A Member outside the audience gets no badge, count or gap that shows something is missing.

### 4.2 Options for enforcing it server-side
| | **A. One API Lambda with a pure domain filter** | B. Per-record reader lists (`allow.ownersDefinedIn('readers')`) | C. Per-Member copies, or field-level rules |
|---|---|---|---|
| One rule, one place | **Yes.** The same function serves views, Ask, AI context and since-lines. | No. Ask, AI and since-lines run in Lambdas anyway, so the rule is in two places. | No. |
| Inheritance | Computed on read, can't drift. | Fanned out to every child on each change. A missed child is a leak. | Same, times Members. |
| New Member joins | Nothing to rewrite: they see open items only. | Rewrite `readers` on every record. | Copy everything. |
| Tamper risk | No direct table access. | An owner can edit the owner field by default. | Field rules don't fit per-record privacy. |
| Testability | Pure function, ≥90% covered, property-tested. | Relies on Amplify rules; hard to unit-test. | Hard. |
| Cost | No generated CRUD, codegen or subscriptions; more handler code; cold starts (about 0.3 to 1 s). | Keeps the Amplify client and subscriptions. | High write amplification. |

**Recommendation: A.** Privacy must be exactly right (P14), and A is the only option where the rule exists once, in tested pure code, covering Ask and the AI too. What it gives up (subscriptions, generated CRUD) the spec doesn't want: spec §8 says changes show when you open the app. B is the fallback if the Lambda proves too slow; `readers` can be computed from `sharedWith` at any time.

### 4.3 How A is built
- **Auth:** Cognito user-pool auth only. Sign-in is Cognito's native passwordless email one-time code, sent through SES (set up for sending first; P18). No API key, no IAM and no identity-pool access to the API, table or bucket.
- **Schema:** only `a.customType` views, custom `a.query` operations and one `act` mutation, all `allow.authenticated()` and handled by one `drawer-api` Lambda (one warm container, one domain bundle).
- **Table:** defined with CDK **in the function's stack** (`Stack.of(backend.drawerApi.resources.lambda)`), which avoids a circular dependency between the data and function stacks.
- **Identity:** the Lambda reads `identity.sub` and looks up `COGNITO#{sub}` for the `personId`. Every query and command names its Circle; the Lambda **first checks that the person has a Member item in that Circle** and, if not, returns the same "not found" as a missing item. Then it loads the Circle's Members. No Cognito groups.
- **Reads:** `home`, `inbox`, `project`, `thing`, `since` and `ask`. Each returns a view already filtered and shaped for its screen.
- **Ask:** AppSync times out at about 30 s. Plain search (St2) fits easily. If AI Ask (St3) doesn't, `ask` starts a job and the client fetches the answer with a second query when it's ready (no subscriptions). Decide in St3 from measurements.
- **Writes:**
  - `act` takes one domain command (`{ id, type, … }`), validated at the boundary. The domain core decides whether it's allowed and returns the changes plus the activity record.
  - The handler writes it all in one `TransactWriteItems`. Each change carries a **DynamoDB condition that the fields it changes still equal `before`**, so two Members editing at once can't overwrite each other. This replaces `version`.
  - Retries: if `ACT#{id}` already exists, the handler returns its result. The command id is the activity id (§6).
  - *Trade-off:* one JSON command mutation loses per-operation GraphQL typing; the client shares the TypeScript command types from `src/domain/` instead (question 13).
- **Photos:**
  - Upload is a **pre-signed POST** to `c/{circleId}/incoming/{id}` with a size limit (for example 10 MB) and image content types only.
  - On attach, the Lambda **strips location (EXIF GPS) data** and moves the photo to its final key before anyone else can fetch it.
  - Download is a pre-signed GET (5 minutes), issued only for photos the Member can see.
  - Storage has **no identity-pool grants**. A CDK assertion test fails the build if any IAM policy gives the authenticated or unauthenticated role access to the bucket.
- **AI and Ask** use the same domain repository. Context is built **only from one Circle's data, and only from what the asking or capturing Member can see there**; otherwise "This sounds like Izzy's 21st" could be offered to Izzy.
- **Tests:** domain property tests over generated Circles (no view built for M contains any id or text M can't see); Playwright: a private Project never reaches a Member outside its audience, including one who joined later, through any view, Ask, photo URL, guessed id or "not found" difference (ENGINEERING §7).

### 4.4 Inheritance
- **Idea → Project:** promoting copies `sharedWith`.
- **Idea added to an existing Project:** if the Project is more private (its audience is within the Idea's), the Idea takes on the Project's audience. Otherwise the Idea would reach people it isn't for, so the Member is warned and chooses "make the Project Only for Sam and Jo too" (the people both share) or "keep it as its own Project" (default). Narrowing the Project is refused if it would drop its creator or someone with a Step or Event in it.
- **Project → Steps, Log, Events, Project Facts, Suggestions:** always inherited, never stored.
- **Project → Thing:** a Thing first made inside a private Project starts with its `sharedWith`, then is independent, because the same garage serves many Projects.
- **Project → Fact or Suggestion on a Thing:** visible only to those who can see both the Thing and its `sourceProjectId` Project. If the Project's audience later widens, it appears to them. Correcting a Fact never changes its `sourceProjectId`, so a correction can't widen it.
  - *Trade-off:* a useful Fact (a corrected phone number added in Izzy's 21st) can't be seen by Izzy. Those who can see it get a note: "Only for Sam, Jo and Theo, because it came from Izzy's 21st" (question 10).

### 4.5 Give, Merge and changing who it's for
- **Give, Take and Event `for`:** the server refuses them if the target Member can't see the Project. Instead the UI asks "Jo can't see this. Add Jo to it?"; yes adds Jo to `sharedWith` (its own recorded command, a deliberate widening), then gives.
- **Removing someone from `sharedWith` who holds a Step (`for`) or is in an Event's `for`** is refused: "Sam has a Step in this. Give it to someone else first." No silent un-give.
- **Merge:**
  - The **intersection** of both audiences (open counts as everyone) is **stored on both Projects** when the Merge happens.
  - If that narrows either side, the Member is warned first: "After merging, Christmas presents is Only for Sam and Jo."
  - Refused if the result would drop a Member a Step or Event is for.
  - **Refused if the result would drop either Project's creator** ("Theo started Christmas presents, and Secret Santa isn't shared with him"). This is the creator invariant (§4.1), so question 4 is settled by question 1.
- **Taking back a Merge never widens `sharedWith`.** Undo never reveals; widening is a separate, deliberate action.
- **Who may change who an item is Only for:** any Member who can see it (question 5), never dropping the creator.

---

## 5. Since-lines
- Built per Member at read time from activity after `seenUpTo`:
  - **Overlap window:** read activity ids from `seenUpTo` minus 10 minutes (ids are client-made UUIDv7s, so their order is approximate), then keep only records whose server `at` is after `seenUpTo`. The server refuses new commands whose id time is more than 10 minutes from its own clock, so the window always covers skew.
  - the Member's own actions are excluded, and the visibility filter is applied;
  - actions later taken back (an activity record with `undoes` pointing at them) are dropped, so a mis-tapped Done never reports "Sam called the council";
  - grouped: first "2 things for you" (Given to you, Events for you, Steps you're waiting on finished), then the rest folded away (round 2).
- **Wording must be true.** "Jo got this ready for you" only when the Give came with a handover note or Briefing references; otherwise "Jo gave you …".
- Counts are taken after filtering. `seenUpTo` moves to the server time when the Member opens home.
- **Not done:** a settling delay before others see a line (question 14).

## 6. History and taking back (P16)

| | Event sourcing | **State records + activity record with before-images** | Soft delete only |
|---|---|---|---|
| Undo anything later | Yes | **Yes** | Only removals |
| Read cost | Rebuild or snapshot | **Direct** | Direct |
| Complexity / fits DynamoDB | High / poorly | **Moderate / well** | Low / well |

**Recommendation: state records plus an activity record.**
- **Activity record** `ACT#{id}` (the command id), never edited after it's written:
  - `by`, `at` (server time), `verb` (`idea.dismissed`, `step.done`, `step.given`, `project.merged`, `fact.corrected`, `suggestion.accepted`, …);
  - the ids it names, and `to?` (Give);
  - `before` and `after`, holding only the fields the action changed, as **ids, states and dates, never text**. Text lives in the content record (the Log entry, the Idea, a Fact's `earlier`), so if someone's words ever have to go, they're removed in one place and history stays intact (question 2);
  - `undoes?`. There's no `undoneBy`: that would edit an old record, and `undoes` already links them.
- **Removal is always soft.** Hard deletion only when a whole Circle is deleted. No erasure machinery is built: GDPR-scale concerns are deferred (question 2, [`LATER.md`](../LATER.md)).
- **Taking back** is a new command that applies `before`, with a DynamoDB condition that the record's current fields still equal `after`. If not, the Member sees "Jo has changed this since" and nothing is overwritten. Taking back is recorded, so it can itself be taken back.
- **Taking back a create** (for example, a promote) soft-removes what was created. Its children stay attached and are hidden with it; taking that back restores them all.
- **Where you take things back:** where the thing lives, never a history screen (spec §4): the Done system line, the Inbox's "Dismissed" and "Snoozed" rows, a Fact's earlier values, the Suggestion ("Accepted · Take back"), the merged Project's line ("Merged into Christmas · Separate again").
- **Not recorded:** "not today" and `seenUpTo` moves.
- **Volume:** about 10k activity records a year for a busy family, well under 10 MB. Kept forever.

---

## 7. Storage: one table, keyed by Circle

### Why one CDK table, not `a.model()` tables
- With option A, generated model resolvers are attack surface we'd have to disable model by model. Our own table leaves nothing to forget.
- One Circle fits in one partition, so a page is a single `Query`, and transactions (Merge, the one to use, a command plus its activity) stay in one table.
- **We lose** the Amplify data manager, model codegen, and the ENGINEERING §5 guidance on model `.authorization` and `authMode` (§9 updates it).
- **Alternative:** per-model tables with `disableOperations` and `allow.resource(drawerApi)`. Moving later is a migration over tens of MB: two-way, with a toll, made safe by point-in-time recovery.

### Keys
`PK = C#{circleId}`. The prefix is neutral on purpose: renaming key prefixes later means rewriting data. Every SK ends in the record's own UUIDv7 id, so items can be found by id and sort by time without a server clock in the key.

| SK | Record |
|---|---|
| `CIRCLE` | Circle |
| `MEMBER#{personId}` | Member (this person's membership of this Circle) |
| `IDEA#{id}` | Idea |
| `PROJECT#{pid}` | Project header |
| `PROJECT#{pid}#STEP#{id}`, `#LOG#{id}`, `#EVENT#{id}`, `#FACT#{id}`, `#SUGG#{id}` | Children of a Project |
| `THING#{tid}`, `THING#{tid}#FACT#{id}`, `THING#{tid}#SUGG#{id}` | Thing and its children |
| `ACT#{id}` | Activity |
| `NOTTODAY#{personId}#{stepId}` | Not today (TTL) |
| `AISPEND#{yyyy-mm}` | AI cost counter, atomic `ADD` (St3) |

Lookups under their own partition keys:
- `COGNITO#{sub}` → `personId` only.
- `PK = PERSON#{personId}`, `SK = CIRCLE#{circleId}`: one item per membership, listing a person's Circles. Written in the same transaction as the `MEMBER#` item, from slice 1.
- `INVITE#{tokenHash}` (TTL).

**No GSI.** Reads are partition queries filtered in the domain core; with about five people that's enough. If a measured read gets slow, a GSI can be added online. Any such index must not depend on the date (a snoozed Idea stays in it while snoozed), because nothing runs on a timer.

### Access patterns
| Screen or need | Read |
|---|---|
| Home / For you / What fits now | `begins_with PROJECT#` + Members + this Member's `NOTTODAY#` records |
| Inbox | `begins_with IDEA#` |
| Project page | `begins_with PROJECT#{pid}` (+ merged-in Projects) + the activity naming it, for system lines |
| Thing page | `begins_with THING#{tid}` + Project headers using it |
| Since-lines | `ACT#` from `seenUpTo` minus the window |
| Ask (St2 plain search) | Facts + Log for the Circle, filtered and searched in the Lambda |
| Gathered views (For you, What fits now, since-lines across Circles; after the family trial) | `PERSON#{personId}` for the list, then one query per Circle (about 3), each through the membership check and visibility filter. No index. |

Reading activity for the Project page and the growing Log for home are the first candidates for an index if they get slow.

### Table settings
On-demand capacity; point-in-time recovery **on**; deletion protection **on**; TTL attribute `expiresAt`; AWS-owned encryption at rest (a customer-managed key can be switched in place, question 11); region `eu-west-2`; no LSIs (so no 10 GB item-collection limit).

---

## 8. One-way and two-way doors

### One-way: hard or impossible to change once real family data exists
1. **Recording history from day one.** Actions not recorded with before-images can never be taken back or become since-lines. *This is why slice 1 includes the activity record.*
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
- `stepOrder` array vs per-Step rank strings.
- Tags as strings vs a Tag entity; links as arrays vs link records.
- Fields dropped by the §1 rule (each can be backfilled from the activity record).
- Encryption key choice; Snooze choices, since-line grouping, the settling delay.
- **One Circle per person in v1.** Two-way, given doors 9 to 12: adding a Circle is a new `PERSON#`/`MEMBER#` pair, and gathered views are extra queries, not a data change.

---

## 9. Consequences
- **Glossary updates before code** (ENGINEERING §1; **Only for** is already in): **Blocked by** between Steps in one Project; **Invite**; **Finishing a Project** (or Scott's word); **The one to use**; **Activity** (internal) and **Since-line**; **Taking back** as the product word for undo-later, keeping "Undo" for the toast.
- **ENGINEERING §5 changes:** replace "every model declares its own `.authorization`" and "set `authMode` on owner/group calls" with: "no `a.model()` tables; all data access through `drawer-api`; user-pool auth only; every custom operation is `allow.authenticated()` and the handler applies the domain visibility filter; commands change arrays one element at a time." Keep the save-watcher and `{ data: null, errors }` rules.
- **The domain core gains:** `visibility`, `nextStep`, `forYou`, `whatFitsNow`, `sinceLines`, `merge`, `takeBack`, `give`, `oneToUse` and `retire`, all pure and ≥90% covered.
- **Slice 1 proves the whole pattern on the smallest surface:** Lambda, command, activity, take back and privacy filter, with Circle, Member (and its `PERSON#` item), Invite, Idea, Only for, Dismiss and taking a Dismiss back. Questions 1 to 3, which it needed, are answered.
- **Latency:** one Lambda call per screen. Optimistic updates hide cold starts for writes; for reads, keep the bundle small (AWS SDK v3, arm64).

## 10. Questions for Scott
**One-way doors (needed before slice 1), decided by Scott, 14 Dec:**
1. **Members who join later and private items.** *Decided:* "If something is marked private only those with permission to see it should be able to see it; new users would not be given access unless explicitly granted." Privacy is an allow-list: open, or **Only for** the people in `sharedWith`. This is option (c), "only me", made general; the deny-list and option (b), starting new Members hidden from private items, are dropped (§4).
2. **The activity record's shape.** *Decided:* option (b). `before`/`after` hold only ids, states and dates; text lives in the content record (the Log entry, the Idea, a Fact's `earlier`). A leaver's name shows as "a former Member". Scott: "don't go nuts with this": no per-Circle erasure machinery is built, and GDPR-scale concerns are deferred until Drawer grows beyond Scott and his friends ([`LATER.md`](../LATER.md)).
3. **Sign-in.** *Decided:* Cognito's native passwordless **email one-time code**, not a magic link (which needed custom auth challenge Lambdas). SES must be set up for sending. Scott added principle **P18, prefer the AWS way**. Pool settings can't change later, but our own `personId` limits the damage.

**Other decisions:**

4. **Merge versus the creator.** *Settled by question 1:* the creator is always in `sharedWith` and any change that drops them is refused, so a Merge whose intersection would leave out either Project's creator is refused (§4.5). The alternative, relaxing the creator rule, no longer fits Scott's answer. Scott only needs to object if he disagrees.
5. **Who may change who an item is Only for?** *Recommended:* any Member who can see it, adding or removing anyone except the creator. Alternative: only its creator.
6. **Event heads-up when `for` is empty:** everyone who can see the Project (*recommended*) or no one?
7. **Snooze choices:** *recommended* "a week" and "a month", plus "pick a day" on desktop.
8. **Removing other people's things:** can any Member remove someone else's Log entry or Idea? *Recommended:* yes, recorded and able to be taken back.
9. **Finishing a Project:** an explicit action (and what's it called), or does a Project with no open Steps just fall quiet?
10. **Facts learnt in a private Project stay Only for that Project's audience, even on an open Thing** (§4.4), with a visible note to those who can see it. OK?
11. **Encryption:** AWS-owned at-rest encryption, or a customer-managed KMS key (about £1 a month, and you control deletion)?
12. **Real data in the public repo:** confirm fixtures stay invented (Sam, Jo, Izzy, 01632 numbers) and no export or backup of the real table is ever committed.
13. **API style:** one `act` command mutation with shared TypeScript types (*recommended*, and both critics agree), or one typed GraphQL mutation per command?
14. **Since-line settling delay:** none for now (*recommended*: dropping taken-back actions should be enough), or a few minutes before others see a line?
15. **Work and Scouts data.** *Decided by Scott, 14 Dec:* "These constraints are not required, people can solve for this. Do not assume what sort of Circles we will have; this will emerge over time." No rules for particular kinds of Circle; the Work-owner-only and no-young-people proposals are withdrawn.

## Calls I made without you
- **No Tag entity and no link records** (P3), which differs from the glossary's framing of Tag.
- **One Step = one action by one person** for the dentist case.
- **System Log lines derived from the activity record**, though the prototype stored them in the Log.
- **Slice 1 includes Only for and taking back a Dismiss**, so the copied patterns include privacy and undo.
- **Allow-list details** (after Scott's Q1 answer): `sharedWith` absent means open, so there's no empty-list case; an Idea added to a Project with a different audience is kept separate by default; a Give to someone outside the audience is refused by the server, and the UI offers to add them first.
- Dropped the prototype's `aliases`, `kind` on Thing and "captured by voice"; after critique, also `rank`, `version`, GSI1 and the `*By`/`*At` copies.
