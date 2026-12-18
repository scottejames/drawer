# Line-model reset: words become a cue, once (decided)

**Status:** **Decided by Scott, 17 Dec 2026** ([#95](https://github.com/scottejames/drawer/issues/95)): the reset, the code/AI split, R1–R5 of the Lead's synthesis and Q1–Q4 as recommended. **Where the synthesis and the rules above disagree, the synthesis wins** (no "like the line above", no blank line, names keep their words, Drop, Close, an editable link address).
**Amended by Scott, 18 Dec 2026 (R1, a list carries on):** see "Amendment to R1" at the end.
**Why:** the line rules grew too many and too fragile. A line's words did two jobs: what was typed, and where its meaning lived (the "-- ", the date, "@Kit", the ":"). Every edit re-read the words, every date change rewrote them, and every row hid parts of them again. The 3a bugs #25–#27 and the design questions #45, #88–#93 all come from keeping words and fields in step.
**Builds on:** [ADR 0005](../adr/0005-meaning-inferred-at-entry.md) (to be amended), [`slice-3-proposal.md`](slice-3-proposal.md), [`slice-2-line-rules-and-links.md`](slice-2-line-rules-and-links.md), P6, P14, P19, and the 3a build (uncommitted, in the lead's worktree).

## The model, in Scott's words

> The line in the information box is entered as plain text; these words are parsed to create a cue for future readers. This cue has context based on the words: it could be an action that needs to be performed, it could be a list of things to remember. Once the words are converted into the cue, the cue is presented to future readers in a way that helps them to understand what the cue is. The original words are disregarded. The cue can be edited, but it is edited in the context of the cue; if the edit needs to change the cue (from a list to an action), the cue should be deleted and re-entered.

## The rules (the whole card)

1. **Code reads only what's explicit** (Scott, 17 Dec). Anything that needs judgement waits for AI, which will suggest in the same preview (P6). The app works fully without it (P14).
2. **What code reads, when you Add:**
   - `-- ` (or a long dash) at the start: a **Tick**. `- `: a **list item**. `:` at the end: a **Heading**. An empty line: a **blank line** (a gap).
   - `waiting on Dan` / `waiting for Dan` at the start: a **Waiting on** Dan.
   - A date in a plain format ("9 Jan", "Sat 9 Jan", "9 Jan 2027"): a **Date**, or the Tick's date with `-- `. No year means the next one coming (#35). A wrong weekday or a past date stays as words, and the preview says why.
   - `@Jo`, for a Member who can see the page: a Tick **for Jo**.
   - An address (http/https): the line's **link** (name and address, as in slice 2).
   - Nothing of these: like the line above (a Tick after a Tick, a list item after a list item), else **Plain**. A paste reads each line the same way.
3. **The cue parts come out of the words, and nothing else changes.** "-- Book a van 9 Jan @Theo" becomes a Tick, text "Book a van", Sat 9 Jan, for Theo. "Pay by 12 Jan" becomes a Date, text "Pay by", Tue 12 Jan: clumsy but predictable, and the text can be fixed in the menu. No tidying of leftover words in code.
4. **The preview shows the cue exactly as it will look** on the page, before Add, not just a label. One tap makes it **Plain**, which keeps every word typed. This is P19, and it matters more now: the words aren't kept.
5. **After Add, the words are gone.** A line stores its kind, its text and its fields. Nothing reads text again, ever.
6. **The menu edits the cue in its own terms:** the text (no markers in it), and only the fields that kind has: a Tick's date (add, change, remove) and who it's for (a Member, or no one); a Date's date (change); a Waiting on's name, I chased them, Still waiting? No; a link's name. One **Save**, one message: "Saved." **Delete** removes the line. The kind never changes: to make a Tick a list item, delete it and type it again.
7. **Undo and "was"** come from the activity record, per change, as now.

## What this removes

- **Code:** re-reading on edit (`inferEdited`, `inferInMenu`), markers put back for editing (`wordsToEdit`, `linkToEdit`), writing a picked date into the words (`withDatePicked`, `dateTextFor`, the year rule for it), the two commands behind Save and their "is the date as typed still in the words" check (`menuSave`, `changeDate`'s condition, the `dateText` field), the row's date hiding (`wordsWithoutDate` and its "by / for / until…" exceptions), label taps after saving (`keepPlain`, kept picks and taps), the link address put back and taken out of the words.
- **Rules parked until AI:** tidying leftover words; "Jo to …" at the start; loose dates ("2 may" #47, "12-14 Jan" #46, "next Tuesday", "29 Feb" with no year #48); "(@Jo)" #49; a date ending "?" as a request to agree (3b: a button on a Date, "Ask Jo", instead; AI may suggest it later).

## What happens to decisions and issues

| Issue | Now |
|---|---|
| #25, #26, #27 (menu date bugs) | The cause goes: dates are never written into words. |
| #33 date shown twice | Moot: the date isn't in the text. |
| #43 markers in the menu's box | **Reversed:** the box holds the cue's text, no markers. |
| #88 empty words then Save | Save needs text; Delete removes. |
| #89 "was" after Redo | Unchanged (activity record). |
| #90 tap Plain in the menu, #91 two toasts, #92 a Heading's Date field, #93 menu opens as saved | Moot: no kind change in the menu, one Save message, a Heading has only text. |
| #40 four kinds of Undo | Simpler: one Undo per change. To revisit. |
| #44 link's Change button | Stays; the menu is the name and the address. |
| #45 Cancel → Close, kept words | Close stays. Kept words: the add box only (to decide, Q4). |
| #34 ":" always a Heading, #35 no year = next one | Unchanged, at Add only. |
| #46–#49 parsing nits | Parked for AI; until then those words stay Plain text. |
| #75 a help screen for the cues | Becomes rule 2 above, one short card. |
| #79 asking to agree | Becomes a button on a Date (3b). |
| #80 "@Jo" Jo can't see, #94 unknown @Name | Simpler: who is a field picked from Members; an unknown name stays text, and the preview shows it isn't a Member. |

**Words to change:** "Keep words as the person typed them" (repo CLAUDE.md working rules, ADR 0005, GLOSSARY) becomes "keep the cue's text as typed, minus the cue parts". P19 holds and gets simpler: there is no text to re-read.

## Questions

**For Scott**
1. **The name.** Keep "line" in the UI and code (a line has a kind, text and fields), and use "cue" only for what's typed (`-- `, `@Jo`)? Recommend yes: no rename across code and docs.
2. **Saved lines on the test site.** Convert them once (strip markers and the date text), or start the test Circle empty? Recommend start empty: it's test data.
3. **The 3a work.** Commit it as it is on its branch (so git keeps it), then build the reset on top, removing code? Recommend yes.
4. **Kept words in the menu.** With the menu editing short text and a few fields, keep only the add box's kept words (rule 21) and drop them for the menu? Recommend yes.

**For the reviewers**
- Is rule 2 small enough to remember? Is anything on it judgement in disguise?
- Is "Pay by" with Tue 12 Jan acceptable until AI, or does the preview make it obvious enough to fix before Add?
- Does "delete and re-enter" to change a kind feel like punishment in any real moment (a Tick that should have been a list item, typed by someone else)?
- Can a Tick gain a date or a person in the menu (a field of its kind), or is that a change of cue?
- Anything the preview must show for a person to trust that their words are gone?

## Paper review (17 Dec 2026)

**ux-reviewer** (22 lines, Sam types, Jo edits later): much easier to learn than 3a. "Like the line above" is judgement in disguise and the main source of surprises: a pasted "butter" after a Tick becomes a Tick, and the reset makes that costly to fix. Cut it. Rule 2 has no stated order ("waiting on Dan 12 Jan", "Pay by 12 Jan @Jo", two dates). An unmarked date can surprise ("Paid Dan 12 Dec" becomes 12 Dec 2027); the biggest possible cut would require `-- ` for any date. Where a Waiting on name stops is a guess. The #44 row and rule 6 disagree on whether a link's address can be edited; it should be, because addresses get mistyped. Use "marker" for what's typed and never show "cue" in the app. Delete and retype is fine for a fresh line, but costly for a done Tick or one wrong line in a long paste. The preview must show the real row, plus a short reason for each part not read (not a Member, can't see this page, past, wrong weekday, two dates). The menu's text box must say it takes words only, or Jo types "@Kit" into it. Yes to Q1–Q4.

**principles-critic:** P14 and P19 get simpler. P17 ("never contradicts") gets safer, because a date lives in one place, so #25–#27 and #33 can't happen. Seven things to fix:
1. Removing a line is a **Drop** (a struck-through trace, with Bring back), not Delete.
2. Rule 2 needs the table's order.
3. P17: "Ask @Jo for the key" would lose "Jo" from the text. Fix: remove only the "@".
4. Two items are judgement in disguise: where the Waiting on name stops, and "like the line above".
5. Changing a kind is mostly fine, but 12 Ticks that should have been a list item is punishing. Fix: the author can Undo their own Add from the line's menu, with no trace.
6. The removal list is about half complete: all of `changeDate` goes; `dateText` goes from the schema and server; `kind`, `listItem` and untick go from `changeLine`; the escapes, "Jo to", `readDate`'s `kept`, the `datesIn`/`dateTextFor` helpers and the menu's kept words all go; and the paste preview's tap re-reads words through `wordsToEdit`.
7. Contradictions: a link's name vs name and address; Cancel vs Close.

Yes to Q1–Q4; keep the typed text in memory so a refused Save doesn't lose it.

## Lead's synthesis

Both reviewers back the model. They agree on five changes, which I recommend taking:

- **R1. Cut "like the line above"** (and the blank line, which only existed to end it). Every line is read on its own words. A list is typed with `- ` on each line; a paste reads each line alone.
- **R2. One order, on the card.** A marker at the start (`-- `, `- `, `waiting on`) decides first; else ":" at the end makes a Heading; else a date makes a Date; else an @Name makes a Tick for that person; else Plain. Inside a Tick the date and @Name become its fields, and inside a Waiting on the date stays as words. Two dates: none is read, and the preview says why.
- **R3. Names stay in the text.** "@" is the only thing removed ("Ask Jo for the key", for Jo). A Waiting on's name is a Member's name, else the next word, or "the" plus one word ("the plumber"); the menu fixes the rest.
- **R4. Changing a kind:** the author can **Undo their own Add** from the line's menu, which leaves no trace. Anyone else uses **Drop** (the existing word, which leaves a trace) and types the line again.
- **R5. The menu:** the text box says "Words only" and never reads markers. A link's name *and* address can be edited. The menu closes with **Close**. Typed text is kept in memory until Save is answered, but not stored on the phone.

Kept as proposed, against ux-reviewer's biggest cut: an **unmarked date is still a Date**, because appointments are the one kind of date the real world has (P5). The preview shows the year when it isn't this one, and one tap makes the line Plain.

The removal list will be completed from principles-critic's item 6 before any build. The preview shows the real row, plus a short reason for each part that wasn't read.

## Amendment to R1 (Scott, 18 Dec 2026)

After the first live use, Scott: "We seem to have lost the rule that a plain line after a list is another list item." R1 cut "like the line above" because it also turned a pasted "butter" after a Tick into a Tick. A narrower rule is back:

- **A list carries on:** a line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list (never after a Tick, Date, Heading or Waiting on).
- **Read once, on Add (P19):** the preview shows the bullet and "After a list item"; Plain keeps the line plain, as typed.
- **A paste:** each line against the one before it as it will be saved, the first against the line it goes after. A blank line ends the list: the line after it is read as if nothing came before it (Scott, 18 Dec).
- **The server** checks only the shape it's sent, as for a list item typed "- ". No schema change, and stored lines are untouched.
