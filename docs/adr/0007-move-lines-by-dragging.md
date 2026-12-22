# 0007: Moving lines by dragging

**Status:** **Accepted** by Scott, 19 Dec 2026, with D7 (undoing an unexpected move) added at his request.
**Date:** 2026-12-19 (proposed and accepted)
**Builds on:** [MODEL](../MODEL.md) §5.1 (position keys: a move changes one record), §7 (Undo), P11, P16, P19, P20.
**Brings forward:** "reorder and move lines between sections" from St5 (SPEC §6, §12).

## Context
Today a line can't be moved once it's added: you drop it and type it again, which loses who added it, its "For Jo" and its history. Scott, 19 Dec 2026: *"I want to be able to reorder the project elements by drag and dropping. A click and drag on any line should allow me to move it."*

The model is ready for it. Every line has a position key, and a key can always be made between two others, so moving a line rewrites only that line (MODEL §5.1). There is no move command yet.

Sam, Jo and Izzy (sim users) discussed four ways to do it on paper, in character: grab the line itself; a grip on every line; a grip only when asked for; "Move" in the line's menu. Their answers are condensed under "Evidence" below.

## Decision

### D1. On a computer: drag the line itself
- Press on any line and drag it. A click that moves less than about 5 pixels is still a click and opens the menu as today, so nothing changes for people who don't drag.
- On hover, a faint ⋮⋮ grip shows at the line's left and the pointer becomes a hand, so the feature can be found (Jo). It isn't shown otherwise (P3).
- The tick box, links and buttons on a line keep their own clicks. A drag can start anywhere else on the row.

### D2. On a phone: "Move" in the line's menu *(Scott, 19 Dec: moving is mostly on a computer; Move in the menu is fine on a phone)*
- The menu gets **Move**. The menu closes, the line lifts with a grip, and it can be dragged with a finger, or nudged with **↑** and **↓**, until **Done** (or a tap elsewhere).
- There's no press-and-hold, and no grip on every line. Scrolling can never start a move, which was all three sim users' first worry. Lines carry no extra clutter, and the gesture can't be forgotten, because the word is in the menu (Izzy rarely uses the app and would forget a gesture).
- This fits P11 ("reorganising lives on the desk"): the desk gets the quick gesture, and the phone gets a deliberate one for the odd fix-up.
- The same Move, with arrow keys, is the keyboard and screen-reader way on a computer.

### D3. A heading takes its section with it
- Dragging a heading moves it and every line under it, down to the next heading. It's shown collapsed while it moves ("Food · 4 lines"). All three sim users expected this: if only the heading moved, its lines would end up under the wrong heading.
- A heading can only be dropped between sections: above another heading, or at the end. It can't land in the middle of a section, where it would take over the lines below it.
- To move a heading on its own, move its lines out first. That is rare, so it gets no special gesture.

### D4. Where a line lands, and what it keeps
- While dragging: the line lifts, a gap opens where it will land, the other lines slide apart, and the page scrolls when the line nears the top or bottom edge. After the drop, the line is highlighted briefly where it landed (P20), and a toast says **"Moved. Undo"**.
- Dropping on a heading puts the line first in that heading's section. Dropping above the first heading makes it a loose line at the top. A drop outside the page puts it back where it was, and nothing is sent.
- **A moved line keeps everything:** its kind, words, who added it, "For Jo", its date, a tick, and being the pinned next step. Nothing is read again because it's in a new section (P19): a list item moved under Ticks stays a list item.
- Ticked lines move like any other. Nothing drifts to the bottom by itself (Jo and Izzy: things that jump feel like the page rearranging itself).

### D5. One command, all or nothing
- **`moveLines`**: the Project, the lines in order (one line, or a heading and its section), and a new position key for each, made between the neighbours where it was dropped. It sends each line's current key, and is refused as `changedSince` if any of them has moved since ("Jo has moved this since"). Neighbours moving meanwhile doesn't refuse it: the lines land between whatever is there.
- One transaction, as for a paste: every line, the Project's `lastActivity` and one action, saved all or nothing. A section has at most 97 lines (DynamoDB's 100 items in a transaction, less the Project, the Member check and the action). A bigger section is refused, with "Too many lines to move at once", and is unlikely on a family page.
- The action is **`line.moved`**, naming the lines (`lineIds`), with each line's old and new key in a `moved` list beside them (one `before`/`after` can't hold a key per line): keys only, no words (MODEL §7). A move that leaves every line where it was is `invalid`. Undo and Redo run the same section and landing checks as the move itself, so a heading never lands mid-section because the page changed meanwhile.
- **Undo** puts every key back, on the usual condition that what the move wrote is still there. It's in the toast, and later in the line's menu as the line's last change (P16). This covers Sam and Jo's point that "a few seconds" is too short.

### D6. Other people's moves
- Someone else's move shows when the page is next read. It's never applied mid-drag, or while a menu is open (P20).
- A move isn't "new", and doesn't make a line "changed by Jo": the line's words and fields didn't change (P3). Undo in the menu still names who moved it.

### D7. Undoing an unexpected move *(Scott, 19 Dec: "we need a way to undo an unexpected move"; confirmed the same day)*
- **The toast names what moved and where:** "Moved Pay deposit to Food · Undo". It stays for **30 seconds**, like a Drop's, not 6.
- **Ctrl+Z (⌘Z on a Mac)** on a computer undoes your last move on this page while you're still on it, even after the toast has gone. It only undoes moves, never typing (a text box keeps its own Ctrl+Z).
- **Amended 22 Dec 2026 (Scott, issue #118): Ctrl+Z undoes your newest move or Drop.** A Drop you made on this page counts only while its toast row still offers Undo (30 seconds, or less if it's been taken back already); Ctrl+Z then does exactly what that Undo does, and its row turns to "Undone. Redo" the same way. A Drop past that isn't a candidate at all, so Ctrl+Z goes on to the move before it, as it does past a refused move. A Drop brought back and then Redone counts again while its "Redone." row offers Undo (6 seconds), as a Redone move does (Scott, 22 Dec). Never in a text box, a line's menu or mid-move, as before. Still waiting? No is left out.
- **Later, from the line:** its menu says "Moved by Jo, Sat" with **Undo that move** while the move is the line's last change, so a move someone else made can be taken back too (anyone may take back anything, decision 33).
- **A section moved by mistake comes back in one step:** Undo puts every line of it back.

### Not in this decision
- Moving several chosen lines at once (Jo: wanted, not needed for the first version; Sam and Izzy: skip it). Moving a section covers most of it.
- Moving a line to another Project.
- Done Ticks sinking to the bottom by themselves.

## Evidence (sim users, paper discussion, 19 Dec 2026)
Reports are in `.sim-output/drag-reorder/` (not committed).

| | Sam (phone, low energy) | Jo (desk, evenings) | Izzy (phone, rarely) |
|---|---|---|---|
| When | rarely; a line under the wrong heading after a capture burst | Sunday evening, sorting Sam's lines into sections | rarely; one-handed on a train |
| Phone | grip, plus "Move to…" in the menu | big grip, plus Move in the menu; press-and-hold "will misfire" | press and hold, Move in the menu as back-up |
| Computer | drag the line is fine | drag the line, faint grip on hover | drag the line or a grip |
| Heading | takes its section, shown collapsed | takes its section, shown collapsed; lands only between sections | takes its section |
| Worst fear | starting a drag while scrolling | starting a drag while scrolling; not finding where it landed | starting a drag while scrolling |
| Undo | a few seconds is too short | about 10 seconds | fine if it's there |
| Others' moves | fine if nothing jumps under the thumb | live is fine, never under the finger | update quietly |
| Done ticks | movable; drift only if predictable | movable, no drift | movable, no drift |

**What they agreed on:** a heading carries its section; a lifted line, a clear gap, auto-scroll and a highlight where it lands; a drag must never start by accident while scrolling; the page never moves under your finger; no multi-select yet; ticks don't drift. **Where they split:** how a phone starts a move. D2 takes the safest version of what they asked for (Move in the menu, which all three named as the fallback) and leaves the grip as Q1.

## Considered options
- **A grip on every line, on every screen.** Clear and safe from scrolling, and Sam and Jo asked for one on a phone. But it's a mark on every line for something rarely done (P3), and on a phone it takes width from the words. Kept as Q1's alternative.
- **Press and hold on a phone.** Natural to Izzy, but Sam and Jo expect it to fire while scrolling. It also clashes with selecting text to copy.
- **A Rearrange mode.** Nobody wanted it: one more thing at the top, and one more thing to forget to switch off.
- **Only Move up and Move down.** Safe, but too slow on a page of 20 or more lines.
- **Re-reading a line's kind from its new section.** Against P19: meaning is read once, on Add.

## Consequences
- **Two-way:** a new command and verb, and one additive schema field: a page's actions carry `moved` (older actions read back with none). `position` already exists and is written by Add. The nightly clean-up takes an erased line's keys out of a move with it.
- **Known limits:** a dropped line doesn't travel with its section, so a Drop undone after its section moved comes back where it was; and dropping a line back where it was sends nothing.
- P11's wording stays. D2 is a phone's deliberate way to move, not reorganising on the phone.
- A drag library (or plain pointer events) is chosen at build time, against the slop rules (ENGINEERING §3), and must handle touch, mouse, keyboard and auto-scroll.
- On acceptance: MODEL §5.1 and §7, the glossary (**Move**), SPEC §5 and §6, the domain README, and CHANGELOG.

## Scott's answers (19 Dec 2026)
1. **Phone:** Move in the menu. Moving will mostly happen on a computer.
2. **Computer:** the grip on hover, as well as dragging the line itself: yes.
3. **A heading takes its section**, landing only between sections: yes.
4. **When:** now.
5. *(Scott's own point)* We need a way to undo an unexpected move: D7, confirmed.
