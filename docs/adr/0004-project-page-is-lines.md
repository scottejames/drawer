# 0004: A Project page is a list of lines

> **History (16 Dec 2026):** merged into [`docs/MODEL.md`](../MODEL.md), the current model. Build from that; read this only to see why a choice was made.

**Status:** **Accepted** by Scott, 15 Dec 2026, after round 10 (with the list-item flag below).
**Date:** 2026-12-14 (proposed), accepted 2026-12-15
**Amends:** [ADR 0003](0003-data-model-and-privacy.md) §2: Project, Step, Briefing and KeyDate. Its privacy, activity record, ids and Circle rules stand (except taking someone off a page: [ADR 0006 D1](0006-reconcile-0003-with-lines.md#d1-taking-someone-off-a-page-clears-their-to-dos-and-asks-reverses-0003-45)).
**Amended by:** [ADR 0006](0006-reconcile-0003-with-lines.md) (accepted 15 Dec): `addedBy`/`addedAt` are named `createdBy`/`createdAt`; `changedBy` is read from the activity record, not stored; `pinned` becomes `pinnedLineId` on the Project; a line keeps `earlier` words for Undo; taking someone off a page follows D1.

**Decision.** A Project is a title, Only for, an ordered list of **lines**, and its Notes. One line is one record. It has a **kind** and the fields that go with that kind:

| Kind | Fields |
|---|---|
| Plain | words, `listItem?` (a list item, shown with a bullet; see ADR 0005, cue 0) |
| Heading | words |
| Tick | words, `todo?` (a Member), `done?` {by, at}, `pinned` (at most one open pinned Tick: the next step), `date?` and `dateText?` (a Tick with a date) |
| Waiting on | `waitOn` (a name as typed), words, `since`, `chased?` |
| Date | `date` (ISO), `dateText` (the date as typed in the words), words, `agree?` (Members), `agreedBy?`, `was?` (the date it moved from) |

Every line has `addedBy`, `addedAt`, `changedBy?`, its position, and `dropped?` {reason, by, at}. Delete is a Drop with no reason asked, and "Not any more" on a Waiting on is a Drop too, so every line leaves a trace (P16).

**Why.** Rounds 4 to 7 showed that real projects aren't linear. Scott: "more like a wiki… don't force [next steps]". ADR 0003's model, with a Step list, a derived Briefing of Facts, and separate KeyDates, forced every page into a to-do list with attachments. A page of lines holds a reference number, a heading, a list of presents and a date in the order the person wants. A single pinned Tick keeps the next step when there is one, without making one compulsory.

**Considered options**
- **A markdown document per Project.** We built a spike on 14 Dec, and Scott chose "Add a line" as "less scary". A document also can't hold per-line who/when, ticks by different people, or per-line edits without parsing the text again. That is hidden logic (principle 19).
- **Keep Steps plus Facts plus a Briefing (ADR 0003).** Rejected for the reasons above.

**Consequences**
- **Edits are commands on one line:** add, change, move, tick, drop, delete, pin, move date. No command writes the whole page back. That fixes round 7's lost line, where Jo's tick wiped Izzy's new line. It also follows ADR 0003's rule that arrays change one element at a time.
- **Undo is the inverse of one command.** It reverses only the fields, lines and notes that command touched, never a saved copy of the page. Round 9's snapshot undo wiped work done after the action; `prototype/tests/undo.cjs` guards this.
- **Who and when are shown quietly:** "added by Izzy, Tue" (once for a run of lines one person added together), and "changed by Jo" when someone else edits.
- **Only for changes:** taking someone off a page clears their open to-dos and asks there, with a note, and Undo puts them back.
- **Ordering:** each line has a sortable position key, so a move or insert changes one record.
- **"New since you looked"** needs a per-Member, per-Project seen mark. That replaces ADR 0003's per-Circle `seenUpTo` for pages.
- **Facts and Things (ADR 0003, St4) are not dropped,** but a line is no longer a Fact. How lines feed long-term memory is decided when St4 is designed.
- **The meaning of a line's words** is decided once, when it's entered. See [ADR 0005](0005-meaning-inferred-at-entry.md).
