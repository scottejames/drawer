# Later: ideas parked until proven needed

- Capture by email-in
- Capture via WhatsApp
- Phone share sheet / share-to-app capture
- Other link types between Projects beyond Blocked by / Related (simulated users should look for cases)
- Personal "hard for me" marking of Steps (replaces spoons, dropped in round 1: effort depends on the person, not the Step)
- Shared gifts across Members (e.g. Izzy and Ellie's joint present)
- **GDPR-scale data protection:** formal erasure requests, erasure per Circle, and data about people outside a group of friends. Deliberately deferred: Drawer is for Scott and his friends (Scott, 14 Dec). Review if it grows (ADR 0003 question 2).
- **Context chips, starting with 📞 Calls:** a filter showing only the Steps that fit the moment. Held after round 3: Scott chose three tabs (Ideas | Projects | Ask) instead. Nothing stores a context since ADR 0006, so bringing a chip back means adding a field to Ticks.
- **"Where" and "When I'm out":** a tick carries a place (Waterstones, in town, online), and a view shows the open and bought ticks for one place across projects (Scott's Waterstones moment). Built and reviewed in round 5, then removed by Scott (14 Dec) to get the bones of the page right first. Lessons kept in `docs/rounds/round-5-reviews.md`: private projects need opt-in, and show bought items greyed. The code is in `.sim-output/r5-snapshot/`.
- **Summarise long Notes with AI ("Motorbike so far"):** Scott likes it (14 Dec). Both reviewers said *later*: Ask already answers "where was I?", the cost grows with the project, and a summary can flatten disagreements (Lee vs Priya) or credit relayed words to the wrong person. When it comes (with the AI layer, St3), the conditions are:
  - it sits above Notes and never replaces or hides them;
  - it says which dates it covers;
  - every sentence names who said it and taps through to the note;
  - it is marked "not checked yet" (P6);
  - it is built per viewer from what they can see (Only for), and never stored as a note.

  Most useful at hand-over moments on long back-and-forth pages. See [`rounds/notes-proposal.md`](rounds/notes-proposal.md).
- **Blocked by between Ticks:** dropped by ADR 0006 (a page isn't a sequence, and no round since round 5 needed it). Blocked by between Projects stays.
- **Times on Dates:** a Date line stores only the day; a time stays in the words as typed (ADR 0006). Add a time field if a heads-up ever needs one.
- **Limits on invites:** any Member can invite any email, uncapped, and each invite makes a Cognito account that stays after the invite expires. Accepted at friends-only scale (Scott, 15 Dec; ADR 0003 §4.3). If Drawer goes beyond friends: cap pending invites per Member, and remove accounts from invites never used.
- **A page's own address** (slice 2 PR 3): the app has no routes, so a reload or a shared link lands on Projects, not the page. The phone's Back from a page returns to the list (one History API step, 16 Dec), but the address doesn't change. Add one when someone wants to send a page.
- **Folding dropped lines away** (slice 2 PR 3): dropped lines stay struck through where they were. A long page may want them folded ("3 dropped") once real pages grow.
- **One save queue per phone, not per tab** (slice 2 PR 3 review): the Ideas and Projects tabs each send one at a time, so a phone can send an Idea write and a page write at once. Harmless now. Decided in slice 2 (16 Dec): Make it a project, tapped on the Ideas tab, goes through the Projects tab's queue, so a page's writes stay one at a time, and the Ideas tab reads itself again once that queue is idle. Where the two queues touch the same Idea, one waits for the other (review A1, 16 Dec): Make it a project is sent once the Ideas queue is idle (so the Idea's own capture lands first), and an Archive of an Idea waits for the Projects queue (so an Undo of a Make lands first). One queue per phone would make both waits unnecessary.
- **Protections on changing or undoing other people's changes** (Scott, 15 Dec): anyone who can change a Project can change or undo anything on it, so he can tidy up after others (domain decision 33). Ideas to consider then: Undo of someone else's add leaves a trace (a Drop) instead of hiding the line; telling the person whose change it was; viewer and editor roles.
- **Add to a Project** (Scott, 16 Dec: "not really a thing here"): an Idea's words added to an existing Project as a line. Removed from the domain, server and fake in slice 2; bring it back with AI, which can suggest which Project an Idea belongs to.
- **Clearing the Archive for good, for Ideas and Projects** (Scott, 16 Dec): the Archived rows keep every archived Idea and Project whole, with Bring back. Add a way to clear them out for good.
- Prototype round 2 clutter list (`docs/rounds/round-2.md` §3.9) carries into the real build as requirements, not another prototype round.

## A help screen for the cues (Scott, 16 Dec)
- A screen that explains how to type the more complex things, so people learn to structure lines: dates, a date ending "?" to ask someone to agree, "waiting on Dan", "@Name" and "Name to", "-- " for a Tick, "- " for a list item, ":" for a heading. The cues are in [ADR 0005](adr/0005-meaning-inferred-at-entry.md#the-cues-from-16-dec-2026-slice-3-one-table).
- Written after slice 3: Scott tries it working first and says what to change ([`rounds/slice-3-proposal.md`](rounds/slice-3-proposal.md)).

## Inference gaps: test cases for the real build (round 10, Scott 15 Dec)
Not fixed in the prototype. Each became a test in slice 3a (`src/domain/inference/cues.test.ts`), fixed or accepted:
- Two Waiting on lines for the same person both show. *Fixed: each is its own Waiting on; nothing merges them.*
- A future date in a question makes a Date ("Did Jo say 18 Dec?"). *Accepted by Scott (16 Dec): it's a Date in 3a, labelled "Asking to agree comes later", and a request to agree in 3b; the label shows it before saving and one tap makes it Plain.*
- Information under a tick-heavy section becomes a Tick ("Theo says no to the shirt" under Ideas). *Accepted: the section rule is gone; a line typed straight under a Tick is a Tick, the label says "(like the line above)", and one tap makes it Plain.*
- The section rule counts dropped lines. *Fixed in slice 2: dropped lines and dropped headings no longer count (domain decisions 36 and 41), with tests. The section rule was removed on 16 Dec.*
- "Excess:" or "Ref:" on their own become Headings. *Accepted by Scott (16 Dec): any line ending ":" is a heading, and a tap keeps it Plain.*
- The section's guess depends on the order lines were added (a saved line never changes). *Gone with the section rule: a line now follows only the line directly above where it lands, shown in its label.*
- Two open tabs can overwrite each other: a prototype limit only; the real build's per-line commands fix it (ADR 0004).

## Several Circles per person (after the family trial)
Designed for in ADR 0003; see [`rounds/circles.md`](rounds/circles.md). Test with personas when built.
- **Switcher** between your Circles (Home, a club).
- **Gathered views:** the Projects list (with its "for you" marker) and "new" marks (ADR 0006 D8; first written as since-lines) gather across all your Circles by default, one query per Circle.
- **One-tap narrow** to a single Circle, which resets next time you open the app.
- **Capture into your own Ideas**, never asking which Circle. The AI may suggest one, but an item heading for a shared Circle stays visible only to you until you confirm it.
- **Busy blocks:** a Date in one Circle shows in your other Circles as "Sam busy", with no details. The only thing that crosses Circles.
- **Cross-Circle Ask:** searches each of your Circles separately; each answer says which Circle it came from.
- **Moving an Idea** to another Circle.
- **Moving a Project** to another Circle: copy plus soft-remove in the old one, never a move of records.
- **Copying a Thing** to another Circle, when the same car really is needed in both. Nothing points across.
- **Per-person AI cap** alongside each Circle's monthly cap.
