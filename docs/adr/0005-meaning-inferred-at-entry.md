# 0005: A line's meaning is inferred at entry, then stored

**Status:** **Accepted** by Scott, 15 Dec 2026, after round 10, with cue 0 (list items) added the same day.
**Date:** 2026-12-14 (proposed), accepted 2026-12-15
**Amended by:** [ADR 0006](0006-reconcile-0003-with-lines.md) D6 and D10 (accepted 15 Dec): whose "today", the verb list's home, names, and what "never re-read" covers.
**Amended by:** Scott, 16 Dec 2026 ([`rounds/slice-2-line-rules-and-links.md`](../rounds/slice-2-line-rules-and-links.md)): typed markers replace the guesses. See "The cues from 16 Dec" below; the original cues are kept for the record.
**Builds on:** [ADR 0004](0004-project-page-is-lines.md) and principle 19. The reviews are in [`rounds/inference-only-proposal.md`](../rounds/inference-only-proposal.md) and [`rounds/triggers-proposal.md`](../rounds/triggers-proposal.md).

**Decision.** People add a line by typing. There is no kind picker. As they type, plain code infers the kind from two things only:
- the line's own words;
- the section it is being added to.

A label under the box says what will be saved. Tapping the label offers Plain or Tick, to correct a wrong guess. That choice holds for the following lines until Where changes or the box closes, so a list stays a list. The line editor works the same way: the words, the same label and the same escape, with no kind picker. When the line is saved, its kind and fields are **stored**. From then on, nothing works out a line's kind or fields from its words: not display, counts or "for you". Search and Ask read the words as text, and an AI answer is a Suggestion (P6), never a stored field.

**The cues, checked in this order** (plain code, never AI):
0. **List item:** a line starting with "- ", "* " or "• " is always a **list item**: a Plain line with `listItem` set, shown with a bullet. No other cue is tried, so "- Sat 9 Jan van" stays a list item. The marker is removed from the words and stored as the flag, the way "waiting on" is. The label says **List item**; tapping it offers **Tick**, and that choice holds for the following lines as usual. After a list item is added, the box starts the next line with "- "; adding an empty "- " ends the list and clears the box. (Scott, 15 Dec.)
1. **Waiting on:** "waiting on" or "waiting for" at the start, followed by a name. The name stops at to, about, for, re, since, until, a comma, or 4 words. It counts only if it starts with a capital letter, is a Member's name, or is "the …" kept whole. The prefix is removed; the name is stored. This cue comes first, so "waiting on Priya since 12 Dec" stays a Waiting on.
2. **Date.**
   - **What counts:** a day with a month name, or d/m/yyyy written in full, always in UK order. No bare numbers, no relative words, and two dates in one line count as none.
   - **No year:** a date with no year means the nearest occurrence, backwards or forwards.
   - **When it stops:** a weekday that doesn't match the date, or a date in the past, keeps the line **Plain**, and no other cue is tried. That way records and questions ("Paid £30 on 12 Dec") don't become dates.
   - **With a verb:** a future date plus a verb (the verb list below, plus book, order and check, which count only alongside a date) makes a **Tick with a date** ("Book a van for Sat 9 Jan"). Without a verb, it's a **Date**.
   - **The words:** kept as typed. The exact date text matched is stored as a field, and Move date rewrites only that text, in the same style.
3. **Someone's to do:** "@Name" anywhere, or "Name to" at the start, both kept in the words. Only Members who can see the page count; with nothing else, it's a Tick.
4. **Heading:** 1–4 words ending in ":" with nothing after it.
5. **Section:** at least 3 open Tick or Plain lines, with a strict majority of them open Ticks, makes a Tick.
   - Done ticks don't count: a section of finished ticks is a record, so what's added there is usually information.
   - Ties, empty sections and the top of the page give no opinion.
   - The label names the section when it decides, but never when the words hold a date-like word the reader couldn't read.
6. **Verb list:** a short, fixed list. It applies only when the section gives no opinion.

**The cues from 16 Dec** (Scott; they replace cues 0, 4, 5 and 6 above, and the held escape):
- **Heading:** any line ending in ":", with no word limit; the ":" is removed. Not with "@Name" in it (cue 3, slice 3). A tap made on another label never blocks it; a tap on the Heading label keeps the line Plain (Scott, 16 Dec, Q14). In the editor, Save does what the label shows.
- **List item:** "- " at the start (only "- "; "* " and "•" are no longer markers).
- **Tick:** "-- " or a long dash "—" at the start (phones turn "--" into "—").
- **No marker:** follows the line directly above where it lands: a Tick after a Tick, a list item after a list item, otherwise Plain. The label says so ("Tick (like the line above)"). A marker always wins.
- **Blank line:** Enter on an empty box stores a blank line, which resets the next line to Plain.
- **The verb list and the section rule are removed.** The box no longer starts the next line with "- ".
- **A label tap** changes only the line being typed; it's never held.
- **The editor** shows the line's marker in its words and reads them again under these rules on Save.
- **A one-way door, again:** saved lines are never read again; only lines typed after 16 Dec follow these rules.

**In the line editor,** only a cue in the words (a date, Waiting on, @Name or "Name to", "Heading:") can change a saved kind. The section rule and the verb list never change it, so fixing a typo can't turn a Tick into Plain. If a change would untick a done line, the label says so before Save.

**Not inferred:**
- asking someone to agree a date, which is a tap on a future Date line. A past date never asks, moving a date into the past clears an open ask, and taking someone off a page clears their asks and to-dos there;
- the next step, which is a tap;
- done, dropped and moved;
- a paste of several lines, which is all Plain, except that lines starting with "- ", "* " or "• " become list items.

**Why.**
- **One metaphor.** Scott (14 Dec): "commit to one metaphor, otherwise you are asking the user to pick one or you are inferring it." Picking a kind for every line is slow on a phone. Round 7's Izzy never found the Date kind at all.
- **No hidden logic.** Budgets, which summed prices found in the words on every render, were removed as "hidden logic [that] will make things fragile". Inference is allowed only once, in front of the person, as principle 19 says.

**Considered options**
- **Kind chips on every add** (rounds 5 to 7). Rejected as too slow, and the kinds were missed.
- **A label plus a panel of kinds** (round 8). Rejected as two ways to do one thing.
- **Wider triggers:** `x` for a tick, `>` for the next step, "?" for agree. Rejected because they misfire on ordinary words ("x-ray", "Did Priya say 18 Dec?") and create obligations on other people.

**Consequences**
- **A one-way door.** Once lines are saved under "never re-derive", changing the inference rules must never touch existing lines. Changing a rule changes only lines typed after it.
- **The line editor has no kind controls** beyond the Plain/Tick escape (round 10, option b). It suggests a new meaning only when the words change, and only shows it in the label before Save.
- **A hint shows how to start a section or a list:** the empty add box says *"Start with - for a list, end with : for a heading"* until the page has its first heading or list item. There is no fixed Info section; people make their own sections (Scott, 15 Dec).
