# 0005: A line's meaning is inferred at entry, then stored

> **Amended 22 Dec 2026 (slice 3b, Scott, [#104](https://github.com/scottejames/drawer/issues/104)).** What comes out of the words is now exact, and the current rules are one table: **["The cues now"](#the-cues-now-22-dec-2026)**. It wins where anything else here disagrees; the older lists and tables are kept for the record. Details: [`rounds/slice-3b-proposal.md`](../rounds/slice-3b-proposal.md).
>
> **Amended 18 Dec 2026 (a list carries on, Scott; an amendment to R1 of the reset).** A line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list (never after a Tick, Date, Heading or Waiting on). It's read once, on Add, with the rest: the preview says "After a list item", and Plain keeps it plain. A paste reads each line against the one before it. Details: [`rounds/line-model-reset-proposal.md`](../rounds/line-model-reset-proposal.md), "Amendment to R1".
>
> **Amended 17 Dec 2026 (line-model reset, Scott, [#95](https://github.com/scottejames/drawer/issues/95)); this amendment wins where the text below disagrees.** The typed words are read once, on Add, into the line's kind, text and fields, then disregarded: a line no longer keeps its words as typed. Code reads only explicit cues, in this order: a marker at the start (`-- ` Tick, `- ` list item, `waiting on` Waiting on); else `:` at the end, Heading; else one plain-format date, Date; else `@Name`, Tick for that Member; else Plain. Inside a Tick the date and `@Name` are its fields; only the `@` comes out of the text. Removed: "like the line above", the blank line, a date ending `?` (asking to agree becomes a button), "Jo to …", label taps after saving, and re-reading words in the menu. Judgement (leftover-word tidying, loose dates, natural phrasing) waits for AI, which will suggest in the same preview (P6). The preview shows the line as it will look, with one tap to Plain. The menu edits the text and that kind's fields, never the kind. Details: [`rounds/line-model-reset-proposal.md`](../rounds/line-model-reset-proposal.md).
>
> **Amended 16 Dec 2026 (slice 3).** Scott's slice 3 decisions ([`rounds/slice-3-proposal.md`](../rounds/slice-3-proposal.md)) add dates, Waiting on, For Jo and a typed request to agree to the 16 Dec line rules. **All the cues are now one table, below: ["The cues from 16 Dec 2026 (slice 3): one table"](#the-cues-from-16-dec-2026-slice-3-one-table).** It replaces the numbered cues and the "cues from 16 Dec" list, which are kept for the record. A "?" with a date, rejected below under Considered options, is now a cue (reversed by Scott, 16 Dec). Asking to agree is no longer "a tap, never typed".

**Status:** **Accepted** by Scott, 15 Dec 2026, after round 10, with cue 0 (list items) added the same day.
**Date:** 2026-12-14 (proposed), accepted 2026-12-15
**Amended by:** [ADR 0006](0006-reconcile-0003-with-lines.md) D6 and D10 (accepted 15 Dec): whose "today", the verb list's home, names, and what "never re-read" covers.
**Amended by:** Scott, 16 Dec 2026 ([`rounds/slice-2-line-rules-and-links.md`](../rounds/slice-2-line-rules-and-links.md)): typed markers replace the guesses. See "The cues from 16 Dec" below; the original cues are kept for the record.
**Amended by:** Scott, 16 Dec 2026 (slice 3, [`rounds/slice-3-proposal.md`](../rounds/slice-3-proposal.md)): one table of cues, below; "?" with a date asks to agree.
**Amended by:** Scott, 17 Dec 2026 (slice 3a, issues #33, #34, #35): a line ending ":" is always a Heading, so its row moves up to row 4 (#34); a date with no year is always the next one coming, never the nearest (#35); a dated row hides the date words it read (#33). Folded into the one table below.
**Builds on:** [ADR 0004](0004-project-page-is-lines.md) and principle 19. The reviews are in [`rounds/inference-only-proposal.md`](../rounds/inference-only-proposal.md) and [`rounds/triggers-proposal.md`](../rounds/triggers-proposal.md).

**Decision.** People add a line by typing. There is no kind picker. As they type, plain code infers the kind from two things only:
- the line's own words;
- the section it is being added to.

A label under the box says what will be saved. Tapping the label offers Plain or Tick, to correct a wrong guess. That choice holds for the following lines until Where changes or the box closes, so a list stays a list. The line editor works the same way: the words, the same label and the same escape, with no kind picker. When the line is saved, its kind and fields are **stored**. From then on, nothing works out a line's kind or fields from its words: not display, counts or "for you". Search and Ask read the words as text, and an AI answer is a Suggestion (P6), never a stored field.

**The cues, checked in this order** (plain code, never AI). *Replaced by the one table below (16 Dec 2026); kept for the record.*
0. **List item:** a line starting with "- ", "* " or "• " is always a **list item**: a Plain line with `listItem` set, shown with a bullet. No other cue is tried, so "- Sat 9 Jan van" stays a list item. The marker is removed from the words and stored as the flag, the way "waiting on" is. The label says **List item**; tapping it offers **Tick**, and that choice holds for the following lines as usual. After a list item is added, the box starts the next line with "- "; adding an empty "- " ends the list and clears the box. (Scott, 15 Dec.)
1. **Waiting on:** "waiting on" or "waiting for" at the start, followed by a name. The name stops at to, about, for, re, since, until, a comma, or 4 words. It counts only if it starts with a capital letter, is a Member's name, or is "the …" kept whole. The prefix is removed; the name is stored. This cue comes first, so "waiting on Priya since 12 Dec" stays a Waiting on.
2. **Date.**
   - **What counts:** a day with a month name, or d/m/yyyy written in full, always in UK order. No bare numbers, no relative words, two dates in one line count as none, and so does a range ("12-14 Jan": a day number and a dash right before the date).
   - **No year:** a date with no year means the nearest occurrence, backwards or forwards. *(Replaced 17 Dec 2026, #35: always the next one coming; see the one table.)*
   - **When it stops:** a weekday that doesn't match the date, or a date in the past, keeps the line **Plain**, and no other cue is tried. That way records and questions ("Paid £30 on 12 Dec") don't become dates.
   - **With a verb** *(removed 16 Dec with the verb list; a Tick with a date is now typed "-- ")*: a future date plus a verb (the verb list below, plus book, order and check, which count only alongside a date) makes a **Tick with a date** ("Book a van for Sat 9 Jan"). Without a verb, it's a **Date**.
   - **The words:** kept as typed. The exact date text matched is stored as a field, and Change date (was Move date) rewrites only that text, in the same style.
3. **Someone's to do:** "@Name" anywhere, or "Name to" at the start, both kept in the words. Only Members who can see the page count; with nothing else, it's a Tick.
4. **Heading:** 1–4 words ending in ":" with nothing after it.
5. **Section** *(removed 16 Dec)*: at least 3 open Tick or Plain lines, with a strict majority of them open Ticks, makes a Tick.
   - Done ticks don't count: a section of finished ticks is a record, so what's added there is usually information.
   - Ties, empty sections and the top of the page give no opinion.
   - The label names the section when it decides, but never when the words hold a date-like word the reader couldn't read.
6. **Verb list** *(removed 16 Dec)*: a short, fixed list. It applies only when the section gives no opinion.

**The cues from 16 Dec** (Scott; they replace cues 0, 4, 5 and 6 above, and the held escape). *Folded into the one table below; kept for the record.*
- **Heading:** any line ending in ":", with no word limit; the ":" is removed. Always, even with a date or "@Name" in it (#34, 17 Dec). A tap made on another label never blocks it; a tap on the Heading label keeps the line Plain (Scott, 16 Dec, Q14). In the editor, Save does what the label shows.
- **List item:** "- " at the start (only "- "; "* " and "•" are no longer markers).
- **Tick:** "-- " or a long dash "—" at the start (phones turn "--" into "—").
- **No marker:** follows the line directly above where it lands: a Tick after a Tick, a list item after a list item, otherwise Plain. The label says so ("Tick (like the line above)"). A marker always wins.
- **Blank line:** Enter on an empty box stores a blank line, which resets the next line to Plain.
- **The verb list and the section rule are removed (16 Dec).** The box no longer starts the next line with "- ".
- **A label tap** changes only the line being typed; it's never held.
- **The editor** shows the line's marker in its words and reads them again under these rules on Save.
- **A one-way door, again:** saved lines are never read again; only lines typed after 16 Dec follow these rules.

### The cues now (22 Dec 2026)
Plain code, never AI (P14), run once, on Add. **The first row that applies sets the kind.** The preview shows the line as it will be saved, with a short reason for anything not read, and one tap makes it Plain with every word kept. What comes out of the words is new in slice 3b; the kinds and their order are the line-model reset's (17 Dec) and the list rule of 18 Dec.

| # | What's typed | Kind and fields |
|---|---|---|
| 1 | "-- " or "—" at the start | **Tick**. A date read is its `date`; an "@Name" read makes it For them. |
| 2 | "- " at the start | **List item**. No date or name is read. |
| 3 | "waiting on" or "waiting for" at the start, then a name | **Waiting on**. A date stays words. |
| 4 | Ends in ":" | **Heading**, the ":" removed. Nothing else is read. |
| 5 | One date, in a plain format, today or later | **Date**. An "@Name" stays words, and the preview says so (#98). |
| 6 | "@Name" of a Member who can see the page | **Tick** for them. |
| 7 | Anything else | **Plain**; straight after a list item, a **list item**. |

A marker with nothing after it ("--", "-", "waiting on") can't be added (#96). A web address comes out last, as the line's link.

**What comes out of the words** (#104):
1. **A date that's read, wherever it is**, with one linking word just before it if that word only says "this date": **by, on, due, for**. "Ring the garage on 9 Jan about the MOT" is "Ring the garage about the MOT".
2. **"before", "after", "until" and "from" stay:** they change the meaning. The row shows the day after the text ("Don't book before · Sat 9 Jan").
3. **An "@Name" that's read, whole, at the end** of what's left once the date is out (a web address after it doesn't count: "Book a pitch @Jo https://…" is "Book a pitch"); anywhere else, the start included, only the "@" ("Ask Jo for the key", "Jo and @Kit bring the tent"). A name out of the start left half a sentence ("and @Kit bring the tent"; Scott, 22 Dec). No linking word goes with it: "Get the keys for @Jo" is "Get the keys for", For Jo.
4. **Only what was read.** Anything the preview says stays as words keeps every character.
5. **What's left round a date or name goes with it** (Scott, 22 Dec):
   - a full stop, comma or "!" typed after it ("-- By 12 Jan, pay the deposit" is "pay the deposit"); typed before it, only a comma goes ("etc. @Jo" keeps "etc.");
   - a dash or colon left at the start or end ("-- Van - 9 Jan" is "Van");
   - a pair of brackets left empty, a linking word inside them included ("-- Party (9 Jan)" is "Party", "-- Pay the deposit (by 12 Jan)" is "Pay the deposit").
6. **If nothing would be left** ("-- by 12 Jan"), the words stay as typed. A **Date** that is only its date is the exception: it has no text, and the row shows just the day.

A date in the middle isn't kept in the words, because changing the date later would leave the old day there: words and fields out of step is the fault the line-model reset removed. Lines already saved are never read again.

### The cues from 16 Dec 2026 (slice 3): one table
*Replaced by "The cues now", above; kept for the record. The date rules in the notes under it (no year, a wrong weekday, "today") still hold.*

Scott, 16 Dec ([`rounds/slice-3-proposal.md`](../rounds/slice-3-proposal.md)). Plain code, never AI. Checked top to bottom; **the first row that applies sets the kind.** A row's fields can still come from later rows only where it says so.

| # | What's typed | Kind and fields | Label (before saving) | Tap on the label |
|---|---|---|---|---|
| 1 | "-- " or "—" at the start | **Tick**, whatever else it says (a ":" at the end too). A date that's today or later is its `date`; "@Jo" or "Jo to" makes it For Jo. | "Tick", "Tick · Sat 9 Jan", "Tick · For Jo"; a past date: "Tick (12 Dec is past, kept as words)" | Plain |
| 2 | "- " at the start | **List item** (Plain with `listItem`). No date or name is read. | "List item" | Tick |
| 3 | Nothing, or a marker alone ("-", "--", "—"), on Enter | **Blank line**; the next line starts Plain | (none) | (none) |
| 4 | Ends in ":" | **Heading**, the ":" removed, **always**: a date, "waiting on", "@Jo" or "Jo to" in it doesn't change that ("Ring @Jo:" is a Heading too, so the slice 2 "@Name" exception is gone) ("Sat 9 Jan:" is a Heading). Scott, 17 Dec 2026, #34; it was row 8. | "Heading" | Keeps it Plain (slice 2, Q14) |
| 5 | A future date, and the line ends in "?" (trailing spaces ignored) | **Date**, with a request to agree (3b). Who: "@Jo" or "Jo, …" at the start (with two names, the first), else picked before Add. One person; the label names them. | 3b: "Ask Jo to agree · Tue 12 Jan" or "Ask someone to agree · pick who". 3a: saved as a plain Date, "Date · Tue 12 Jan. Asking to agree comes later" | A plain **Date** (no ask), a **Tick with that date**, or **Plain** |
| 6 | "waiting on" or "waiting for" at the start, then a name (old cue 1's rules: "the plumber" is kept whole) | **Waiting on** (`waitOn`, `since`); any date stays in the words | "Waiting on Dan" | Plain or Tick |
| 7 | A date, unmarked (old cue 2's rules: a day with a month name, or d/m/yyyy in full; no year means the next one coming) that's today or later, with a matching weekday | **Date** (`date`, `dateText`); "@Jo" stays words | "Date · Tue 12 Jan" | A **Tick with that date**, or **Plain** (the date kept as words) |
| 8 | "@Jo" anywhere ("@" starting a word), or "Jo to" at the start, for a Member | **Tick** For Jo (`todo`) | "Tick · For Jo" ("For you" if it's you) | Plain |
| 9 | Anything else | **Like the line above**: a Tick after a Tick, a list item after a list item, otherwise Plain | "Tick (like the line above)", "Plain" | Plain or Tick |

- **No year means the next one coming** (Scott, 17 Dec 2026, #35), today counting as today: "12 Jan" typed on 16 Dec 2026 is 12 Jan 2027, and "12 Dec" typed then is 12 Dec 2027. It replaces "the nearest", which read "12 Dec" typed in June as last December's. A 29 Feb with no year is the next leap year's. **A date is past only when its year is typed** ("12 Dec 2026"). Accepted consequence: "-- Paid Dan 12 Jan" typed in February reads as next January; the label shows it before Add ("Tick · Wed 12 Jan 2028"), and one tap makes it Plain. The weekday is checked against that next one ("Sat 12 Dec" typed on 16 Dec 2026: "12 Dec 2027 is a Sunday, kept as words"). Change date writes the year into the words when the day picked isn't the next one coming, so the words never say another day.
- **On the row, the date isn't said twice** (Scott, 17 Dec 2026, #33): a Date or a dated Tick shows its day in bold, then its words without the date as typed: "**Sat 9 Jan** Book a van", not "Sat 9 Jan Book a van Sat 9 Jan". A line that's only a date shows just the day. The words stay stored as typed: the line's menu shows them whole, and making the line Plain shows them all again. Tidied only where the date was: "on" just before it goes, and a comma or dash left at either end. With "by", "for", "until", "till", "before", "after", "from" or "due" just before the date ("Pay by 12 Jan", "Due by: 9 Jan"), the row keeps the words whole, date and all, as the day alone would lose that meaning. Nothing else in the words changes (`wordsWithoutDate`). The add box and its label are unchanged: the box shows the words as typed and the label the day read, before saving (P19).
- **A past date or a wrong weekday** is never used: the line goes on to the next rows, and the label says why ("12 Dec is past, kept as words"). With "-- " it's still a Tick.
- **A time** ("3pm") stays in the words; no label claims one.
- **"Today"** is the date in the Circle's time zone (Europe/London for Home, stored on the Circle). Today isn't past.
- **The weekday is always shown.** The year shows only for a date more than six months away.
- **A paste** is read exactly as typing would, line by line.
- **Only Members' names count**, whole names only ("@Jo" isn't Joe). Anyone else is just words.
- **The removed rules stay removed:** the verb list and the section rule (16 Dec).

**In the line editor,** the words open with the line's marker ("-- ", "- ", "waiting on ", ":"). The menu opens on the line **as saved**, its kind and fields as they are (P19; consistency re-check, 17 Dec 2026): a Date made Plain opens as Plain, and a line saved under older rules opens as it was saved, so Save without an edit changes nothing. Once the words are edited, or the label is tapped, they're read again with this table, so only a cue in the words changes a saved kind; the line above never does, so fixing a typo can't turn a Tick into Plain. A line's own date is kept once it has passed, while the same day is still in the words (slice 3a). If a change would untick a done line, the label says so before Save.

**Not inferred:**
- ~~asking someone to agree a date, which is a tap on a future Date line~~ *Replaced 16 Dec (slice 3): asking is typed, a date ending in "?" (row 5 above), shown before saving.* A past date never asks, changing a date into the past clears an open ask, and taking someone off a page clears their asks and to-dos there;
- the next step, which is a tap in the line's menu;
- done, dropped and a changed date;
- ~~a paste of several lines, which is all Plain, except list items~~ *Replaced 16 Dec: a paste is read exactly as typing would (slice 2, rule 17).*

**Why.**
- **One metaphor.** Scott (14 Dec): "commit to one metaphor, otherwise you are asking the user to pick one or you are inferring it." Picking a kind for every line is slow on a phone. Round 7's Izzy never found the Date kind at all.
- **No hidden logic.** Budgets, which summed prices found in the words on every render, were removed as "hidden logic [that] will make things fragile". Inference is allowed only once, in front of the person, as principle 19 says.

**Considered options**
- **Kind chips on every add** (rounds 5 to 7). Rejected as too slow, and the kinds were missed.
- **A label plus a panel of kinds** (round 8). Rejected as two ways to do one thing.
- **Wider triggers:** `x` for a tick, `>` for the next step, "?" for agree. Rejected because they misfire on ordinary words ("x-ray", "Did Priya say 18 Dec?") and create obligations on other people.
  - **"?" for agree: reversed by Scott, 16 Dec 2026 (slice 3).** A date ending in "?" is now a request to agree (row 5). The misfire is mitigated by the label shown before saving (P19) and its one tap back to a plain Date. `x` and `>` stay rejected.

**Consequences**
- **A one-way door.** Once lines are saved under "never re-derive", changing the inference rules must never touch existing lines. Changing a rule changes only lines typed after it.
- **The line editor has no kind controls** beyond the Plain/Tick escape (round 10, option b). It suggests a new meaning only when the words change, and only shows it in the label before Save.
- **A hint shows how to start a section or a list:** the empty add box says *"Start with - for a list, end with : for a heading"* until the page has its first heading or list item. There is no fixed Info section; people make their own sections (Scott, 15 Dec).
