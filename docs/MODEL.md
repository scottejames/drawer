# The data model, privacy and history

**What this is:** the current model, in one place. It merges ADRs [0003](adr/0003-data-model-and-privacy.md), [0004](adr/0004-project-page-is-lines.md) and [0006](adr/0006-reconcile-0003-with-lines.md) (all accepted by Scott, 14–15 Dec 2026) and leaves out everything they superseded. Those three ADRs are now history: read them only to see why a choice was made.
**What wins:** where the code has settled something in more detail, [`src/domain/README.md`](../src/domain/README.md) (numbered decisions) and the code win; this file names the decision. A line's kind and how it's inferred are in [ADR 0005](adr/0005-meaning-inferred-at-entry.md), not here.
**Keep it current:** a change to the model is made here (and in a new ADR if it's a real decision), never only in an old ADR.

Words in **bold** are from [`GLOSSARY.md`](../GLOSSARY.md). On screen a piece of Info is a **Fact** in code. "P" numbers are [principles](PRINCIPLES.md).

**Stages:** **S1** slice 1 (sign in, Circle and Members, Invite, Ideas, Archive and Undo). **St2** Projects with pages of lines, Notes, "new" (slices 2 to 4). **St3** AI layer. **St4** Memory (Things and Facts). **St5** desktop depth (links, Tags, Combine; moving lines was brought forward by ADR 0007). *Built so far:* S1 and slice 2: Projects made from Ideas, lines (Plain, list item, Heading, Tick, links), Archive and Bring back. In slice 2 everyone in the Circle sees every Project; Only for arrives in slice 4. Scott's slice 2 decisions of 16 Dec are in [`rounds/slice-2-proposal.md`](rounds/slice-2-proposal.md) and [`rounds/slice-2-line-rules-and-links.md`](rounds/slice-2-line-rules-and-links.md).

## 1. The model in brief
1. **All data access goes through one API Lambda** (`drawer-api`). It loads records and passes them through the pure domain core (`src/domain/`) before anything leaves the server. Clients never read DynamoDB or S3.
2. **One DynamoDB table, defined with CDK**, keyed by Circle. No `a.model()` tables.
3. **Privacy is an allow-list, stored only on Projects and Things** as `sharedWith?: PersonId[]`. Absent means open to the whole Circle; present means **Only for** those people. Everything inside inherits it at read time. **An Idea is visible only to its author, in every state.**
4. **An append-only activity record** stores each action with a before-image. Undo, "new", notes about actions and "who did what" all come from it. Nothing is hard-deleted except a whole Circle.
5. **A Project page is a list of lines.** One line is one record with a **kind**. Edits are commands on one line; no command writes a page back.
6. **A line's meaning is inferred once, as it's typed, then stored** (ADR 0005, P19). Nothing works out a line's kind or fields from its words after it's saved. Search and Ask read words as text; an AI answer is a Suggestion (P6), never a stored field. AI doesn't structure a page.
7. **Dates and times are wall-clock** (`YYYY-MM-DD`) in the Circle's time zone, not UTC instants.
8. **People have one global id; a Circle is a sealed partition.** Membership is checked before every read and command, and nothing points across Circles. v1 builds one Circle (Home), but the shape allows several per person.

## 2. Conventions (all records)
- `id`: UUIDv7, made by the client. Sorts by time, allows optimistic updates and safe retries, and ends every key. The command id is the activity id.
- `circleId`: every read is scoped to one Circle.
- `createdBy`, `createdAt`: shown as "added by Izzy, Tue". `createdAt` is server time. Every stored reference to a person (`createdBy`, `sharedWith`, `todo`, `agree`, `by`) is a `personId`.
- `removedAt?`: hides a record as if it was never made. Set by taking back a create. Every read filters on it.
- **Removal, one way per kind:** an Idea is **Archived** (its `state`) and a Project is **Archived** (its `archived` mark), each with **Bring back**, and nothing is lost. A line is **Dropped**, for good: it's off the page at once, with Undo for 30 seconds, and erased overnight (§7; Scott, 18 Dec 2026: "deleted means deleted"). Only taking back a create uses `removedAt`.
- **Don't store what the activity record already holds** unless a read path measurably needs it. So there's no `updatedAt`, `updatedBy`, `version` or `changedBy`. "Changed by Jo" comes from the activity the page already reads, so a taken-back edit never shows as changed. *Exception, decision 27:* a Project stores `lastActivity` and `lastActivityAt`, because every page write is conditioned on it and the Projects list is ordered by it.
- Enumerated values are plain strings checked in the domain core, not GraphQL enums.
- **Arrays change one element at a time** (`list_append`, `ADD`/`DELETE` on sets, a conditional index update). No command writes back a whole array, because the client sees only the filtered view and would wipe entries it can't see.

## 3. Records

### Circle (S1)
`name` (shown on the invite, "Join Home"); `timeZone` (slice 3: `Europe/London` for Home; a Circle stored without one, as Home was before slice 3, is read as `Europe/London`, so no migration is needed). "Today" for dates and "was 12 Jan" is the date in this zone, for everyone in the Circle, whatever their phone says (Scott, 16 Dec; a one-way door, §9).

### Person (S1)
- `personId` is our own global id, not the Cognito `sub`. A `COGNITO#{sub}` lookup maps to it, so a rebuilt user pool means re-linking, not rewriting data. Email lives only in Cognito and pending invites. There's no Person record type in the domain core, only `PersonId`.

### Member (S1): a person's membership of one Circle
- `personId`; `name`, this Circle's display name, **unique within the Circle** (a `NAME#` item, §8); `leftAt?` (a Member who left can't read the Circle and shows as "a former Member").
- `seen: { [projectId]: serverTime }` (St2): when they last opened each Project, for "new" (§5.3). Updated with `SET seen.#p`, not recorded as an activity.

### Invite (S1)
- `circleId`, `tokenHash`, `email`, `expiresAt` (7 days, seconds, for TTL), `createdBy`. Making one is an `act` command; the app makes the token and sends only its SHA-256. Drawer sends no email: the inviter shares the link. Joining: §6.3.

### Idea (S1)
- `text` exactly as typed (at most 1,000 characters as a person counts them, not blank); `state`: `unsorted` | `later` | `archived` | `promoted` | `added` (`added` is unused since Add to a Project was removed); `laterUntil?` (slice 4, a local date); `archivedIn?` (the Archive's activity id, so Bring back from the Archived row can name it); `earlier: { words, activityId }[]` (slice 3b: words an edit replaced, oldest first, only ever added to, as on a line, so editing an Idea's words has Undo; Scott, 16 Dec).
- Tapping an Idea offers **Make it a project** and **Archive**. Only its author can archive it.
- **Visible only to its author in every state**, including Later and archived. Its words reach others only as a copy, when it's made into a Project.
- The Ideas list is newest first, by `id`.

### Project (St2)
| Field | Notes |
|---|---|
| `title`, `earlier` | Title exactly as typed; titles a rename replaced, oldest first, only ever added to. |
| `lastActivity`, `lastActivityAt` | The newest action on the Project or its lines, and the server's time of it. Every page command writes it on condition it's unchanged, so writes to one page never interleave (decision 27). Orders the Projects list. |
| `removedAt?` | Taking back its creation, allowed only while it has no lines and was never renamed (decision 31). |
| `archived?` | `{ by, at }`. Anyone who can change it can archive it. It moves to an **Archived (n)** row, keeps everything, and is read-only until brought back: every change, and any Undo but of the Archive, is `changedSince` (decision 55). |
| `sharedWith?` | Slice 4. Absent: open. |
| `pinnedLineId?` | Slice 3b. The next step: one pinned open Tick, or none, pinned from the line's menu ("Do this next", and "Not next" to unpin; a new pin replaces the old); the line stays where it is (P20). Pin, unpin, and ticking or dropping the pinned line change it on condition of its current value; Undo of that tick or drop puts it back only if nothing else was pinned since (#78). Nothing is pinned automatically. |
| `thingIds` | St4. The Things it uses. |
| `state`, `combinedInto?` | St5, for Combine (§5.5). There is no finished state: a Project falls quiet when it has no open Ticks, no future Dates and no open Waiting on. |

St5, one line each: `tags: string[]` (no Tag entity, P3); `blockedBy: ProjectId[]` (between Projects only); `related: ProjectId[]` (stored on one end).

### Line (St2): one row on a page
Every line has `projectId`, `createdBy`, `createdAt`, `kind` (`plain`, `heading`, `tick`, `date`, `waitingOn`), `words` (the line's text: what was typed minus the parts read on Add, which are its marker, a heading's ":", "waiting on" and its name, its date, an "@Name" and the link's address, exactly as [ADR 0005](adr/0005-meaning-inferred-at-entry.md#the-cues-now-22-dec-2026) says; never read again (line-model reset, #95)), `position` (§5.1), `link?` (§5.9), `earlier: { words, waitOn?, link?, activityId }[]` (words a change replaced, with the Waiting on name and link kept beside them, oldest first, only ever added to), and the marks `done?: { by, at }`, `dropped?: { by, at, reason? }` and `removedAt?`. A done Tick can also be dropped. A dropped line is shown to nobody, and erased overnight (§7).

| Kind | Its own fields | Built |
|---|---|---|
| Plain | `listItem?` (shown with a bullet; typed "- ", or carried on: a line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list; no new field) | slice 2 |
| Heading | none | slice 2 |
| Tick | `done?`, `todo?` (a Member: "For Jo"), `date?` (a Tick with a date, typed "-- …"; added, changed or removed in the menu). A changed or removed `todo` shows "was for Jo", from the Save's `before.todo`, for as long as a date's "was" (#101) | slice 2 (`todo` and dates: slice 3a) |
| Waiting on | `waitOn` (a name as typed, usually someone outside the Circle: "Dan", "the plumber"; it comes out of the text: "waiting on Dan about the quote" is `waitOn` "Dan", text "about the quote" (line-model reset, #95)); `since` (the server's date, in the Circle's zone, when it was added); `chased?` (the date someone last tapped I chased them; who is in the activity); `ended?: { by, at }` (a mark, set by Still waiting? No: as for `dropped`, the line is shown to nobody, and erased overnight, §7) | slice 3a |
| Date | `date` (ISO; the date as typed comes out of the text on Add, and the row shows the text, then the day (line-model reset, #95)), `agree?` (one Member) and `agreed?` (when they said Fine by me), both parked (Scott, 22 Dec). "was 12 Jan" isn't stored: it's shown from the `before.date` of the Save in the menu that changed it, or removed a Tick's, until the end of the next day | slice 3a (agree: parked) |

- **There's no blank line** (line-model reset): Headings give a page its sections. A line's text may be empty only when the line shows something else (a day, a Waiting on's name, a link).
- **One Tick is one action by one person.** "Call Oakfield Dental to book Izzy's and Theo's check-ups" is one call, so one Tick; what it produces is one Date each.
- A Date has no time field (a time stays in the words) and no status: a cancelled Date is dropped with the reason "cancelled"; a missed one is moved or dropped.
- **The server doesn't re-infer.** The client sends the kind and fields the person accepted. The server checks their shape: `date` is a real date, `todo` and `agree` pass the audience check (§4.4). A change never sends a kind: the menu edits the text and that kind's fields only (line-model reset, #95). `since` is the server's own. `waitOn` and `link` are text, so they are never in the activity record: they go with the words in `earlier`. It never rejects a past Date, because the menu's date field can make one. "Today" is the date in the Circle's time zone, and today isn't past. How the phone reads a date is ADR 0005's: with no year typed it's the next one coming (today counting), so only a date typed with its year can be past (Scott, 17 Dec, #35); the server takes the `date` it's sent.
- `todo` is read from "@Jo" against this Circle's current Member names, whole names only ("Jo to …" waits for AI). Anyone else is just words, and the preview says so. If Jo can't see the page (slice 4), the preview says "Jo can't see this page" and the line isn't Jo's to do. In the menu it's picked from the Members; a Tick still For someone who has left keeps them through a Save, shown as "Izzy (left)". On screen it's "For Jo", or "For you".
- How the words set the kind and fields is one table in [ADR 0005](adr/0005-meaning-inferred-at-entry.md#the-cues-now-22-dec-2026) (Scott, 22 Dec).

### Note (St2): one entry in a Project's Notes
`projectId`, `text?`, `photoKey?` (one photo; St4, not slice 3), `lineId?` (for "What happened?": the note shows with that line's words, read from the line and never copied, so once a dropped line is erased the note stands alone), `removed?` (who and when, for **Bring back**). Can't be edited (remove it and add it again); can be removed, and the removal brought back. Newest first. No replies. **Notes about actions aren't stored:** they're rendered from the activity record, shown grey, and only for what the page can no longer show (P21). None exist in slice 3b. **Couldn't do it** with words adds an ordinary stored note (`note.added`), accepted even if the line was ticked, dropped or unpinned meanwhile; with no words it saves nothing, and Done writes no note (Scott, 22 Dec). I chased them and a change of date in the menu don't, because the line shows them. A tick from the page isn't repeated in Notes; its Undo is on the line.

### Thing (St4)
`name`; `role?` (a plain string, "garage", grouping Things that stand in for each other); `oneToUseSince?`; `sharedWith?` (starts as the Project's when first made inside a private Project, then independent); `retiredAt?`, `retiredWhy?`.

### Fact (St4), shown as Info: on Things only
`thingId`; `label`, `value`; `kind`: `text` | `phone` | `address` | `photo` (gives `tel:` and map links without guessing); `sourceProjectId?` (where it was learnt, for privacy); `source?`; `earlier: { value, reason: 'wrong' | 'changed', activityId }[]`. On a Project, information is simply lines.

### Suggestion (St3)
`target` (a Project, Thing or line); `kind`; `payload` (validated per kind at the boundary: AI output is untrusted); `source` (always shown, P6); `sourceProjectId?`; `state`: `open` | `accepted` | `declined`. The rest is designed in St3.

### Activity (S1)
`ACT#{id}`, never edited, except by the nightly clean-up (§7), which erases an action naming an erased line, or takes the line out of a paste's `lineIds`: `by`, `at` (server time), `verb` (the list lives in `src/domain/records.ts`), the ids it names (one line as `lineId`, or a paste's lines, in order, as `lineIds`), `before` and `after` (only the fields the action changed, as **ids, states and dates, never text**), `undoes?`. Text lives in the content record (`earlier` on a line, title or Fact), so someone's words can be removed in one place.

## 4. Privacy ("Only for")

### 4.1 Who sees what
- An Idea: its author only.
- A Project or Thing: if it's open, or they're in its `sharedWith`. A new Project starts on **Everyone**.
- Lines, Notes and Suggestions on a Project: if they can see the Project (inherited, never stored).
- A Fact or Suggestion on a Thing: if they can see the Thing **and** its `sourceProjectId` Project. Those who can see it get a note: "Only for Sam, Jo and Theo, because it came from Izzy's 21st". Correcting a Fact never changes `sourceProjectId`.
- A link: if they can see both ends; otherwise it's absent.
- An activity line: if they can see **every** record it names, now.
- A photo: if they can see the note or Fact it belongs to.
- `projectOpenTo` is the one place that says who may see a Project (decision 37).

### 4.2 Invariants (domain core)
- **Membership is checked before every read and command; a Circle you aren't in looks exactly like not found.** The only exceptions are redeeming an Invite and `invitedTo` (§6.3).
- **No reference crosses a Circle.** A Circle's AI prompts and Suggestions use only that Circle's data, and only what the asking Member can see.
- **The creator is always in `sharedWith`.** Any change that would drop them (an edit or a Combine) is refused.
- A Member who can't see something can't change it. Anyone who can change a Project can change or undo anything on it, other people's changes included (decision 33).
- **"Not found" looks the same for private and missing items**: same error, same reads, same timing path. Every refusal reason is the same whether the thing is missing or someone else's.
- A Member outside the audience gets no badge, count or gap that shows something is missing.
- Nobody is ever added to `sharedWith` automatically, so someone who joins later sees only open things.

### 4.3 Choosing the audience (slice 4)
- "Who can see this?" offers **Just me** (`sharedWith = [creator]`), **Everyone**, or chosen people (tapping a person starts a list of you plus them). Asked when an Idea is made into a Project, and in the Project's panel.
- Making an Idea into a Project is when its author chooses who sees its words. *(If Add to a Project comes back, it says who will see the Idea when that's more than the author.)*
- Anyone the item is shared with may change who it's for, never dropping the creator.

### 4.4 Taking someone off a page
- It **clears their open to-dos (`todo`) and agree asks on that page**, after a warning ("Jo has 2 to-dos here; they'll be cleared"), with a note in Notes. The creator can't be taken off.
- **Every command that sets `todo` or `agree` checks the audience in the same transaction** (a ConditionCheck on the Project header), so "@Jo book van" can't land at the moment Jo is taken off.
- **Undo of taking someone off is a widening, so it warns:** "Jo will also see 2 lines added since." It restores only what that command cleared.

## 5. Behaviours

### 5.1 Order on a page
Each line has a position key: a base-36 fraction as a string, never ending in "0", at most 1,000 characters. Ties are broken by line id (decision 28). An insert changes one record, and so does moving one line.

**Moving lines** ([ADR 0007](adr/0007-move-lines-by-dragging.md), Scott, 19 Dec 2026): `moveLines` moves one line, or a heading with its section (every line down to the next heading; at most 97, so the lines, the Project, the action and the Member check fit one transaction of 100 items). It sends each line's new key and the key it has now; it's `changedSince` if any of them has moved since, and neighbours moving meanwhile don't refuse it. A heading lands only between sections. Nothing about a moved line changes but its `position`: not its kind (P19), fields, who added it, or the pinned next step. The action is `line.moved`, naming the lines in `lineIds` and keeping each one's keys in `moved` (`from` and `to`, in the same order); its Undo puts every `from` back while every line is still at its `to`. A move isn't "new" (§5.3) and doesn't make a line "changed by".

### 5.2 Idea → Project
**Every Project starts as an Idea** (Scott, 16 Dec): the server has no command to make one from a title. Only an unsorted Idea can be made into a Project. **Make it a project** uses the Idea's words exactly as the title and sets the Idea to `promoted`, so Undo puts it back (decision 34). The page says nothing of the Idea it came from. *Add to a Project was removed on 16 Dec; it may come back with AI (LATER.md).*

### 5.3 "New since you looked"
A line, note or reply is **new** for a Member if someone else added or changed it (from the activity) after their `seen` time for that Project, and it passes the visibility filter. Taken-back actions are dropped. The server refuses a command whose id time is more than 10 minutes from its clock, so activity stays in order.

### 5.4 Later and "For you"
- **Later** on an Idea sets `state = later` and `laterUntil` (a week or a month on the phone; pick a day on desktop). **Coming back is derived, not scheduled:** the Ideas list shows ones whose date is today or earlier, marked "back". No timer.
- *Hide till tomorrow was withdrawn* (Scott, 17 Dec 2026, #37: "for now this is not a task tracking tool and hiding part of the information screen makes no sense"). There are no `ASIDE#` items.
- **"For you"** counts open Ticks whose `todo` is you: "2 for you" on the Projects list (`forYou` on each Project in the `projects` read). A line shows "For Jo", or "For you" when it's yours. Dates never count.

### 5.5 Combine (St5)
- Combining A into B sets `A.state = combined`, `A.combinedInto = B`, and writes **the intersection of both audiences** to `sharedWith` on both, in one transaction (open counts as everyone). It warns first if that narrows either side, and is refused if it would drop either creator. To-dos and asks of anyone left out are cleared, as in §4.4.
- **Nothing else moves.** Lines and Notes keep their `projectId`; reads follow `combinedInto` to the end. Lines are ordered by page (the target first), then by position, and a line moves only within its own page.
- **Taking it back** clears `combinedInto` and never widens `sharedWith`. Targets must be open; no cycles; links between A and B are hidden while combined.

### 5.6 Archive and Bring back
Ideas and Projects are archived, never deleted (§2). Archiving one already archived, or bringing back one that isn't, is `changedSince`: someone got there first. Undo of an Archive brings it back, and Undo of that archives it again.

### 5.7 Things: retiring and the one to use (St4)
- Retiring sets `retiredAt`, `retiredWhy?`, clears `oneToUseSince`; retired Things aren't suggested.
- Choosing the one to use sets `oneToUseSince` and clears it only on Things of that role the actor can see. **Per viewer**, the one to use is the visible Thing of that role with the latest `oneToUseSince`.

### 5.8 Correcting a Fact (St4)
The old value moves to `earlier` with reason **`wrong`** (never true) or **`changed`** (true then). Wrong values, and declined Suggestions for the same target and label, are never suggested again (plain code, P14). Taking back a correction restores the value.

### 5.9 Links
- The first `http` or `https` address on a line, found as it's added, is stored as `link: { url, title?, tries? }`; the other words are its name. Any kind of line can have one; other addresses stay as words. Details: `src/domain/links.ts`, decision 59.
- **A bare link's title is fetched once by the server** (`linkTitle`, §6.1), only for a line with no words on a live page, outside the save queue. `""` means none was found, so it's never fetched again; after 3 tries that can't reach the site it's `""`. The fetch is plain code with safety rules: public http and https only, no private or loopback addresses or redirects to one, a time limit, and only the start of the page (decision 60).
- The line's name shows the words, or the title, or the site name. Renaming keeps the address.

## 6. The API (option A)

### 6.1 Shape
- **Auth:** Cognito user-pool auth only, passwordless email one-time code through SES (P18). No API key, no IAM and no identity-pool access to the API, table or bucket. What Amplify always adds (an identity pool, an IAM mode) is kept inert, and CDK assertion tests fail the build on any grant to those roles.
- **Schema:** only `a.customType` views, custom `a.query` reads, and three mutations: `act` (every command), `joinCircle`, and `linkTitle`. All `allow.authenticated()`, handled by one `drawer-api` Lambda.
- **Reads:** `circles`, `invitedTo`, `ideas`, `projects`, `project`, later `thing` and `ask`. Each returns a view already filtered for its screen. `projects` and `project` name who's who (`reader`, `names`, former Members included, with `leftAt`) and the Circle's `timeZone`, which the phone reads a typed line against; `project` brings the page's actions, newest first, for Undo and "Jo has changed this since" (decisions 44, 47).
- **`linkTitle` is the one write that isn't an `act` command** (Scott, 16 Dec): it writes a field the server owns, a bare link's title, so it has no activity and no Undo. It's one transaction with ConditionChecks: the caller is a Member, the page is live, and the line is unchanged.
- **Identity:** the handler reads `identity.sub`, looks up `COGNITO#{sub}` for the `personId`, and treats any caller without a user-pool `sub` as nobody.

### 6.2 Writes (`act`)
- `act` takes one domain command (`{ id, type, … }`), checked at the boundary (`idFrom` for every id). `decide(command, actor, snapshot, now)` answers accepted `{ changes, activity }` or refused `notFound | changedSince | invalid` (decision 1).
- **Order of checks** (inside `decide`): membership; a safe retry (same caller, same command, same id gets the same answer); the clock (an id more than 10 minutes from server time is `invalid`); the rules. A used id that isn't the caller's retry gets the answer an unused id would (decision 16).
- The handler writes changes and activity in **one `TransactWriteItems`**: creates with `attribute_not_exists`, updates on condition the fields still equal `before`, all on condition the actor's Member item still has no `leftAt`.
- **A failed condition is reloaded and decided again.** `act` tries 5 times, waiting a random 20 to 150 ms after each lost race; `joinCircle` tries 3 times. Then it's "Something went wrong", never `changedSince`, which comes only from the rules. Reads are strongly consistent.
- **Writes to one page take turns** (every page write is conditioned on the Project's `lastActivity`). **Each device must send a page's writes one at a time, in order**; the app's save-watcher does (decision 45).
- **Every line command names its Project** (`projectId`), because a line is stored under it; a line named on another page is `notFound` (decision 42).
- **A paste is one command** (`addLines`, at most 50 lines): every line, the Project and one action in one transaction, so it's saved all or nothing, and its Undo and Redo take every line back or bring every line back in one step (decision 61).
- **The words a record keeps must fit in storage:** a change that would take its words (with `earlier`) past 300,000 bytes is refused as `tooManyChanges` (decision 43).
- **The app decides first** with the same `decide`, shows the result, then saves; when the server's answer differs, it reads again (decision 48).
- One JSON command mutation; the client shares the TypeScript command types from `src/domain/`.

### 6.3 Joining a Circle
- **No self-sign-up.** A one-off seed creates Home and Scott's Person and Member (`PK = SEED`, `SK = HOME` stops it running twice). Everyone else joins by Invite. Any current Member can invite.
- An accepted invite creates the person in Cognito (`AdminCreateUser`, email verified, no message) so they can sign in by code. These accounts are uncapped and stay (accepted at friends-only scale; a `later` issue).
- A signed-in person with no Circle sees the Circles their verified email has a working invite to, by name only (`invitedTo`), or "Ask someone for an invite".
- **`joinCircle(token?, circleId?, name)`**, exactly one of token or Circle: (1) find the invite (by token hash, or through the caller's own `EMAIL#` lookup); (2) check it exists, hasn't expired, and its email equals the caller's verified Cognito email (read with `AdminGetUser`); (3) take the Circle from the invite, never the request; (4) check the name is free; (5) in one transaction: delete the invite (condition: exists and unexpired), create `NAME#` (`attribute_not_exists`), the Person and `COGNITO#` if new, the `MEMBER#` and `PERSON#` items, and the activity.
- **Every invite failure is one answer:** "This invite doesn't work. Ask for a new one." "That name's taken" is reachable only after the invite works. A join sent again after it worked is answered as success.

### 6.4 Photos (St2)
Upload by pre-signed POST to `c/{circleId}/incoming/{id}` (size limit, images only). On attach the Lambda strips location data and moves it to its final key. Download is a 5-minute pre-signed GET, only for photos the Member can see. No identity-pool grants on the bucket, with a CDK test.

### 6.5 Ask and AI
Plain search (St2) runs in the Lambda. If AI Ask (St3) exceeds AppSync's ~30 s, `ask` starts a job and the client fetches the answer with a second query. AI context is built only from one Circle and only from what the asking Member can see.

## 7. History and taking back (P16)
- **State records plus an append-only activity record.** No event sourcing, no history screen.
- **Taking back** is a new command that applies the activity's `before`, on one condition for every record: **what this activity wrote must still be there.** Non-text fields still equal `after`; for words, the newest `earlier` entry is this activity's. If not, the Member sees "Jo has changed this since" (naming the person behind the newest action on that line, decision 40) and nothing is overwritten.
- **Taking back an edit pushes, never pops:** the words it replaces go onto `earlier` under the take-back's own id, so a take-back can itself be taken back. Every change of a line or title adds to `earlier`, and the editor sends the change it saw (decision 29).
- **Taking back a create** sets `removedAt`, only while the record is exactly as created (decision 31). Its children are hidden with it.
- **Where you take things back:** where the thing lives. **Undo** for a live mark, **Bring back** for an Archive. Undo is inline on the line only for whoever made the change (I chased them, or any Save in the line's menu, #101), while it's the line's newest change, until the end of the next day: a tick or a chase after the Save takes its place, and the line's menu still offers it; everyone else finds it in the line's menu (Scott, 16 Dec), and anyone may still take back anything (decision 33). Undo on a ticked line, a moved line ("Moved by Jo, Sat" with Undo that move; ADR 0007 D7; on a computer Ctrl+Z also takes back your newest move or still-undoable Drop on the page), the Archived and Later rows, a Fact's earlier values, the Suggestion ("Looks right · Undo"), "Combined into Christmas · Separate again". Slice 1 offers no Undo of capturing an Idea.
- **A line's removal is for good** (Scott, 18 Dec 2026: "deleted means deleted"; this replaces "removal is always soft" for lines). Any Member who can change the page can **Drop** a line, or end a Waiting on with **Still waiting? No**. Either is sent at once and takes the line off everyone's page (the marks `dropped` and `ended`, which every read leaves out); the toast's **Undo** takes it back, for 30 seconds. Then the **nightly clean-up** (the `sweeper` Lambda, 02:00 London time) erases every line dropped or ended an hour or more before: the line with its earlier words, every action naming it, and any Idea still "added" whose words it was made from (Add to a Project, removed 16 Dec); that Idea's own actions (capture, archive: ids and states, no words) stay. A paste's or a move's action that named the line with others keeps them (a move loses that line's keys with it), so its Undo still takes the rest back. The hour means a 30-second Undo can never race it, and each erase holds only while the line still has the mark it was read with. A run that stops (out of time, or a conflict three times) leaves the rest for the next night, which also erases any action naming a line no longer stored. **Backups keep it for a while:** point-in-time recovery for 35 days, and an export until it ages out (about 91 days). Notes, Ideas and Projects are still removed softly; hard deletion of anything else only for a whole Circle.
- **Not recorded:** `seen` updates.
- Volume: about 10k activity records a year for a busy family. Kept forever.

## 8. Storage: one table, keyed by Circle
`PK = C#{circleId}` (neutral on purpose: renaming a prefix means rewriting data). Every SK ends in the record's own id.

| SK | Record |
|---|---|
| `CIRCLE` | Circle |
| `MEMBER#{personId}` | Member |
| `NAME#{nameKey}` | Holds a Member's name so it's unique: written with `attribute_not_exists` on join, swapped in one transaction on rename. `nameKey`: invisible format characters removed, NFC, spaces folded, trimmed, lower-cased. |
| `IDEA#{id}` | Idea |
| `PROJECT#{projectId}` | Project header |
| `PROJECT#{projectId}#LINE#{id}`, `#NOTE#{id}`, `#SUGG#{id}` | A Project's lines, Notes and Suggestions (the position is an attribute) |
| `THING#{tid}`, `THING#{tid}#FACT#{id}`, `THING#{tid}#SUGG#{id}` | Thing and its children |
| `ACT#{id}` | Activity |
| `AISPEND#{yyyy-mm}` | AI cost counter, atomic `ADD` (St3) |

Under their own partition keys: `COGNITO#{sub}` / `PERSON` → `personId`; `PERSON#{personId}` / `PERSON` (the Person); `PERSON#{personId}` / `CIRCLE#{circleId}` (one per membership, written with the `MEMBER#` item, recording the invite used); `INVITE#{tokenHash}` / `INVITE` (TTL); `EMAIL#{email}` / `INVITE#{tokenHash}` (TTL; finds an email's invites without the link, deleted by the join); `SEED` / `HOME`.

**Access patterns**

| Need | Read |
|---|---|
| Projects tab, "for you" | `begins_with PROJECT#` (lines come back too, for "for you"; one that can't be read is skipped and logged) + Members |
| Ideas tab | `begins_with IDEA#`, keeping only this Member's own |
| Project page | `begins_with PROJECT#{projectId}` (+ combined-in Projects) + every `ACT#` in the Circle, filtered to the page |
| Thing page | `begins_with THING#{tid}` + Project headers using it |
| Ask (St2) | Facts + Notes for the Circle, searched in the Lambda |

**No GSI.** Before slice 3 adds "for you", the Projects read is measured at 5,000 actions; an index comes only if it goes over 1 s (P8; Scott, 16 Dec). **Measured 16 Dec 2026** (the lead, from a laptop, DynamoDB time only, Lambda cold start not included): one Circle with 5,000 activity items and 1,200 lines; the Projects read (lines, `MEMBER#`, and `ASIDE#` items since withdrawn) about 60 ms median, a page read about 250 ms. No index needed; measure again near 20,000 actions. Partition queries filtered in the domain core are enough for about five people. **The index trigger:** a `project` read over 1 s with 5,000 activity items in the Circle; then add a GSI on `projectId` sorted by `at`. Any index must not depend on the date, because nothing runs on a timer.

**Table settings:** on-demand; point-in-time recovery on; deletion protection on; TTL attribute `expiresAt`; AWS-owned encryption; `eu-west-2`; no LSIs. The table is defined in the function's stack and kept if the stack is deleted (except in a sandbox).

## 9. One-way and two-way doors
**One-way** (hard to change once real family data exists): recording history from day one; the activity record holds ids, states and dates, never text; privacy as an allow-list; UUIDv7 ids with every key ending in the id; a line's kind and fields stored and never re-derived; a line keeps its earlier words; Fact `wrong` vs `changed`; Cognito sign-in settings (mitigated by our own `personId`); region `eu-west-2`; wall-clock dates in the Circle's zone; the Circle's time zone (Europe/London for Home); an Idea keeps its earlier words, as a line does; a global `personId`; neutral key prefixes (`C#`, `PERSON#`/`CIRCLE#`); the membership check; no reference across Circles.

**Two-way** (a migration or a code change): single table vs per-model tables; adding a GSI; option A vs per-record reader lists; one `act` mutation vs typed ones; position key format; Tags and links as arrays; fields dropped by the §2 rule (they can be backfilled from the activity record); encryption key; Later choices; one Circle per person in v1.

## 10. Still open
Each is settled with Scott before the slice that needs it, and tracked as a GitHub issue labelled [`decision`](https://github.com/scottejames/drawer/issues?q=is%3Aissue+label%3Adecision) (#78–#82 came from this list on 17 Dec 2026).

**Settled 16 Dec 2026** ([`rounds/slice-3-proposal.md`](rounds/slice-3-proposal.md)): Undo for Fine by me ("Take back" retired); "was 12 Jan" comes from the activity's `before.date`, so there's no `was?`; one person per ask; no replies to notes in slice 3; Waiting on's fields (§3) and Still waiting? No in place of "They replied"; the Circle's time zone; `Idea.earlier`.
