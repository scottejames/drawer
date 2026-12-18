# 0006: Reconcile ADR 0003 with a page of lines

> **History (16 Dec 2026):** merged into [`docs/MODEL.md`](../MODEL.md), the current model. Build from that; read this only to see why a choice was made.

**Status:** **Accepted** by Scott, 15 Dec 2026, with every question as recommended. Revised before that after a paper review by the reviewer and slop-hunter (see "Review").
**Date:** 2026-12-15 (clean-up after the ADR review the same day: D4 wording, Consequences marked, "Open for slice 2" added)
**Amends:** [ADR 0003](0003-data-model-and-privacy.md) (§1 to §9), [ADR 0004](0004-project-page-is-lines.md), [ADR 0005](0005-meaning-inferred-at-entry.md) and one line of [ADR 0001](0001-stack.md).

## Context
ADR 0004 replaced Steps, the Briefing and KeyDates with a page of lines, and said that the rest of ADR 0003 "stands". It doesn't: most of 0003 §3 to §9 still describes Steps, KeyDates and since-lines, and some of it now contradicts 0004 and 0005. This ADR settles that in one place, so the builder has one model to copy.

**Why now:** slice 1 builds the activity record, taking back, and Delete of an Idea. D2 and D4 change those, so they must be settled before slice 1 PR 2 (the domain core). The rest is needed by slice 2, and is cheaper to settle together.

## Decisions

### D1. Taking someone off a page clears their to-dos and asks (reverses 0003 §4.5)
- 0003 §4.5 *refused* to take someone off a Project while they held a Step or a Date. 0004, 0005, the glossary and round 10 instead **clear their open to-dos (`todo`) and agree asks on that page**, with a note in Notes (P21). **Adopt that rule.** The person doing it is warned first ("Jo has 2 to-dos here; they'll be cleared").
- **The creator still can't be taken off** (0003 §4.1).
- **Every command that sets `todo` or `agree` checks the audience in the same transaction:** a ConditionCheck on the Project header that `sharedWith` is absent or contains that person. Otherwise Theo can make "@Jo book van" at the moment Sam takes Jo off, and Jo would get a heads-up about a page she can no longer see.
- **Undo of taking someone off is a widening, so it warns like one.** It's allowed (anyone in the audience can add Jo back, 0003 Q5), but if anything has been added to the page since, it says so first: "Jo will also see 2 lines added since." It restores only the to-dos and asks that command cleared. The note disappears with it, because notes about actions are rendered from the activity record and taken-back actions are dropped.
- **Combine** follows the same rule: if the joint audience leaves someone out, their to-dos and asks on both pages are cleared, after a warning. Taking back a Combine still never widens `sharedWith` (0003 §4.5), so it doesn't restore them.

### D2. Undo of edited words: a line keeps its earlier words (extends 0003 §6)
0003 §6 keeps text out of the activity record (Scott's Q2, a one-way door), but a line's words can be edited and Move date rewrites `dateText`. Undo needs the old text somewhere.
- **A line keeps `earlier: { words, dateText?, activityId }[]`**, as a Fact already does. An edit or a date move pushes the replaced values onto `earlier`, and the activity record holds ids only.
- **Taking back an edit also pushes**, never pops: the words it replaces go onto `earlier` under the take-back's own activity id. So a take-back can itself be taken back (0003 §6).
- **One take-back condition for every record** (it's what slice 1's `takeBack` implements): *what this activity wrote must still be there.* Non-text fields still equal `after`. For words, the newest `earlier` entry is this activity's (`size(earlier) = :n AND earlier[n-1].activityId = :a`). If not, the Member sees "Jo has changed this since" and nothing is overwritten.
- *Alternative:* allow text in `before`/`after` for word edits only. That's simpler, but it breaks Q2.

### D3. Lines store only the who and when that filters or every view need (0003 §1 rule kept)
- **Stored:** `createdBy` and `createdAt` (0003's names; on screen "added by"), `done?: { by, at }`, `dropped?: { reason?, by, at }`, `agree?` and `agreedBy?`. These are states that filters and counts need, or what every line shows. A done Tick can also be dropped; the two are independent.
- **Not stored: `changedBy`** (from 0004). "Changed by Jo", and "new" for a changed line, come from the activity record. The page already reads the activity that names the Project, and that way an edit that was taken back never shows as "changed". Add the field back only if a page is measurably slow (0003 §1).
- Every `by`, `todo`, `agree` and `agreedBy` is a `personId`.

### D4. One way to remove each kind of record (tidies 0003 §1 and 0004)
**A person's Delete of a line is `dropped`** (it stays struck through, with Bring back). *Superseded for lines, 18 Dec 2026 (Scott: "deleted means deleted"):* a line's removal is no longer soft or taken back later. Drop and Still waiting? No take the line off everyone's page at once, with the toast's Undo for 30 seconds, and a nightly clean-up erases it with its earlier words, its actions and any Idea copy of its words ([MODEL](../MODEL.md) §7). Notes, Ideas and Projects are unchanged. **An Idea uses its `state`** (`deleted`, shown in the "Deleted" row). **Everything else uses `removedAt`**, including taking back the add of a line, which hides the line as if it was never added.
- **Taking back any create sets `removedAt`, Ideas included.** A Delete of an Idea uses `state`. Every read filters `removedAt`.
- For slice 1: Delete sets the Idea's `state` to `deleted`, and taking it back applies the activity's `before`, like every take-back. It doesn't hard-code `unsorted`, so Later (St2) fits the same pattern.
- **Slice 1 offers no Undo of capturing an Idea** (Scott, 15 Dec). Delete of an Idea has Undo, so a mistaken capture is deleted, and that can be undone.

### D5. The next step is stored on the Project (replaces 0003 "Decision in brief" 5)
- **`pinnedLineId?` on the Project header** replaces 0004's `pinned` flag on a line and 0003's derived `nextStep`. Pinning, unpinning and ticking the pinned line change it with a condition on its current value, so two people pinning at once can't leave two next steps.
- Ticking the pinned line clears it. **Nothing is pinned automatically:** a next step is optional (Scott, round 5).

### D6. What "never re-read the words" covers (clarifies 0005)
New wording for 0005: "Nothing works out a line's **kind or fields** from its words after it's saved. Search and Ask read the words as text, and an AI answer is a Suggestion (P6), never a stored field."

### D7. AI doesn't structure a page (corrects 0001)
New wording for 0001: "Claude API for research, answering Asks and Suggestions. A line's meaning is inferred by plain code (ADR 0005)." P14 says "AI turns messy words and photos into structure", which is no longer true of a page. That wording is Scott's, so it's question 8.

### D8. "New since you looked" replaces since-lines (replaces 0003 §5)
- **`Member.seen: { [projectId]: serverTime }`** replaces `seenUpTo`. It's updated with `SET seen.#p` when the Member opens a Project, and not recorded as an activity.
- A line, a note or a reply to a note is **new** for a Member if it was added (or, from the activity, changed) by someone else after their seen time, and it passes the visibility filter. Taken-back actions are dropped, as in 0003 §5.
- **Since-lines, the `since` read, `seenUpTo` and "2 things for you" grouping go.** The rule that the server refuses commands whose id time is more than 10 minutes off its clock stays, so activity stays in order.
- **Notes about actions** are rendered from the activity record (0003 §2) **only for what the page can no longer show** (P21). A tick isn't repeated in Notes, so 0003's "Done: … · Undo" system line becomes Undo on the line itself.

### D9. What changes in 0003
**Rule for everything not listed:** a Step reads as a Tick, `for` as `todo`, Giving or Taking as setting `todo` (by editing the words, 0005 cue 3), Reopening as unticking, a KeyDate as a Date line, `stepId` as `lineId`, and since-lines as "new" (D8). Other sections stand.

| 0003 | Change |
|---|---|
| Header ("everything else stands") | Replaced by a pointer to this ADR. |
| §2 Project | `stepOrder` goes; lines have a sortable `position`. `pinnedLineId?` is added (D5). "Falls quiet" means no open Ticks, no future Dates and no open Waiting on. |
| §2 Step | Goes. A Tick has `todo?`, `done?`, `date?` and `dateText?` (0004). `context`, `briefing`, `more` and `blockedBy` go. |
| §2 KeyDate | Goes. A Date line has no `for` (heads-up: Q4), no `time?` (a time stays in the words) and no `status` (Q5). |
| §2 Fact | Things only (Q7). `thingId` becomes required. |
| §2 Suggestion | `target` is a Project, Thing or line. The rest is redesigned in St3. |
| §3.1 Blocked by between Steps | Goes (Q6). Blocked by between Projects stays (St5). |
| §3.2 Date `for` and status | Replaced by Q4 and Q5. |
| §3.7 Combine | Lines are ordered by page (the target first), then by position. A line moves only within its own page. To-dos follow D1. |
| §4.5 | Replaced by D1. |
| §5 since-lines | Replaced by D8. |
| §6 history | Extended by D2. Verb names live in the domain core, not in the ADR. |
| §7 keys and access | `PROJECT#{pid}#STEP#`, `#DATE#` and `#FACT#` become **`PROJECT#{pid}#LINE#{id}`**; the position is an attribute, so every key still ends in the id. `ASIDE#` uses `lineId` (since withdrawn with Hide till tomorrow, 17 Dec 2026, #37). Remove the since-lines row. |
| §8 doors | One-way: a line's kind and fields are stored and never re-derived (0005); a line keeps its earlier words (D2). Two-way: "`stepOrder` vs rank strings" becomes "position keys on lines"; since-line grouping goes. |
| §9 domain core | `nextStep`, `sinceLines` and `give` go. `forYou` counts open Ticks whose `todo` is you, that aren't set aside (set-asides withdrawn 17 Dec 2026, #37); Dates never count. Add `infer`, `pin`, `takeOff` and `newSince`. |

### D10. Gaps in ADR 0005
- **Whose "today".** Inference is a pure function in `src/domain/` that takes `today`: the date in the **Circle's time zone** (0003 §7), not the device's. **Today isn't past**, so "Dentist 15 Dec" typed on 15 Dec is a Date.
- **The server doesn't re-infer.** The client sends the kind and fields the person accepted (P19). The server checks their shape: `dateText` occurs in the words, `date` is a real date, and `todo` and `agree` pass D1's audience check. It never rejects a past Date, because Move date can make one.
- **The verb list lives in one place,** `src/domain/inference/verbs.ts`, starting from the round 10 prototype's `VERBS`. Changes go in CHANGELOG.md; under 0005's one-way door they only affect lines typed afterwards.
- **Names.** `todo` is a `personId`, matched from "@Jo" or "Jo to …" against this Circle's Member names, which are **unique within a Circle** (enforced by a `NAME#` item when someone joins or renames, ADR 0003 §7). `waitOn` is the name as typed, not a person reference, because it's usually someone outside the Circle.
- **"@Jo" when Jo can't see the page:** the label says "Jo can't see this page", and the line isn't Jo's to do (Q3). That tells the typer nothing new: they can already see the page's audience.
- **Agree asks** go only to Members who can see the page (D1's check).

## Review (15 Dec, on paper)
**Reviewer**, accepted: a race between "@Jo" and taking Jo off (fixed by the audience check, D1); Undo of taking off could reveal later work (it now warns, D1); two lines could be pinned at once (`pinnedLineId`, D5); undo by popping `earlier` couldn't itself be undone (push instead, with one condition rule, D2); the creator rule (D1); Idea undo applies `before` (D4); missed 0003 references (D9 rewritten); P14 (question 8); an undone edit showing as "changed" (fixed by D3); duplicate names (D10).
**Slop-hunter**, accepted: derive `changedBy` from the activity record; keep seen times on the Member item instead of a new key type; one removal rule in a sentence; don't list verbs in the ADR; trim the D9 table.
**Not accepted:**
- Merging `done` and `dropped`: a done Tick can also be dropped.
- Deriving the next step from line order: Scott chose a tapped next step, never forced (round 5).
- Folding Idea `deleted` into `removedAt`: an Idea already has a `state`, and the Deleted row needs it.
- Conditioning undo on a `changedAt`: that field is now cut.

## Questions for Scott
Recommendations are in bold. **Scott, 15 Dec: all as recommended.**
1. **D1, taking someone off a page:** clear their to-dos and asks with a warning and a note, in place of 0003's refusal; Undo puts them back, warning if anything was added since? **Yes.**
2. **D2, undo of edited words:** a line keeps its earlier words, so the activity record stays free of text? **Yes.**
3. **"@Jo" when Jo can't see the page:** only say so in the label (**recommended**), or also offer "Add Jo to this page?"
4. **Date heads-up:** who gets the day-before push now that a Date has no `for`? **Everyone who can see the page, as already decided for an empty `for` (0003 Q6). For a Tick with a date: its `todo`, or everyone if none.**
5. **Missed and cancelled Dates:** no status field. A cancelled Date is dropped with the reason "cancelled"; a missed one is moved or dropped, and St3 may suggest a "Rebook" Tick. **Yes.** This changes spike decision S1 ("the Event marked missed").
6. **Blocked by between Ticks:** drop it and park it in LATER.md? **Yes.**
7. **Project-scoped Facts:** drop them (information on a page is a line) and keep Facts for Things (St4)? **Yes.**
8. **P14's wording:** change "AI turns messy words and photos into structure" to "AI turns messy words and photos into Suggestions"? **Yes.**
9. **Everything else** (D3 to D10 as written)? **Yes.**

## Consequences
Marked as of 15 Dec.
- **Before slice 1 PR 2:** D2's take-back condition and D4's Idea removal. *Pending: built in PR 2 ([slice-1 proposal](../rounds/slice-1-proposal.md)).*
- **After acceptance:**
  - Add "superseded by ADR 0006" markers in 0003, and update 0003's header. *Done 15 Dec (completed after the ADR review).*
  - Apply D6 and D7 to 0005 and 0001, and P14 if question 8 is yes. *Done.*
  - Glossary: Step, Giving, Taking, Reopening, Not yet, Briefing, Context chip, Date, For you, Since-line, Blocked by, Suggestion. *Done.*
  - ENGINEERING §1: the domain-core list and the naming examples (no Step, KeyDate or Briefing). *Done 15 Dec.*
  - Principles that still say Step (P1, P2, P10, P11, P13), with Scott's approval of the wording. *P1 and P10 done; P2, P11 and P13 pending Scott's wording.*
  - Spec §5: "A Project whose next step is yours" becomes the "for you" count. *Done.*
  - LATER.md: Blocked by between Ticks, and times on Dates. *Done.*
  - A CHANGELOG entry. *Done.*
- **Not changed:** privacy as an allow-list, the membership check, Circles, Things, ids, one table, option A.

## Open for slice 2
Found by the ADR review (15 Dec). None blocks slice 1; each is settled before the slice-2 PR that needs it. Items marked **Settled** were settled by slice 2 PR 1 (the domain core); the reasons are in [`src/domain/README.md`](../../src/domain/README.md), decisions 26 to 41. The rest belong to slices 3 and 4, with the features that need them.
- **"Take back" or "Undo" for Fine by me:** the glossary (Date to agree) says Take back; 0003 §9 says on screen it's always Undo. Scott picks.
- **Moved Date:** 0004's `was?` and D2's `earlier` both hold the old date. Say `was?` is for display and `earlier` for Undo, or derive `was?` from `earlier`.
- **One or several people to agree:** 0004 has `agree?` (Members, plural); the glossary's Date to agree has one person. Scott decides.
- **Replies to notes:** "new" covers them (D8), but no shape is written.
- **Position keys:** the format and how ties are broken. **Settled:** a base-36 fraction as a string, never ending in "0", at most 1,000 characters; ties are broken by line id, so the line made first comes first, and a line added after either of two tied lines lands after both (decision 28).
- **`pinnedLineId`** when the pinned line is dropped or removed, or when Undo races a new pin.
- **"@Jo" when Jo can't see the page:** stored as a Tick with no `todo`, or as Plain?
- **Waiting on:** types for `since` and `chased?`, and how "They replied" is stored.
- **Undo of taking someone off (D1):** all or nothing?
- **Setting or clearing `sharedWith`** as one guarded write.
- **Idea → Project:** does the Idea become the title or a line, and does inference run on it? **Settled** (Scott, 15 Dec): Make a Project uses the Idea's words as the title; Add to a Project infers a line, with the label shown, and the server checks only that the words are the Idea's (decision 34). The Idea is kept as `promoted` or `added`, so Undo works.
- **Also settled by slice 2 PR 1** (new, not from the review): every page command writes the Project's `lastActivity` with a condition, so writes to one page never interleave and the Projects list is ordered without reading the activity record (decision 27); every change of a line adds to `earlier`, and the editor sends the change it saw (decision 29); taking back a create hides the record only while it's exactly as created, so a Project with lines can't be taken back (decision 31).
