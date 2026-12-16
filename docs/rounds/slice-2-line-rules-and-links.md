# Slice 2: the line rules, blank lines and links (Scott, 16 Dec 2026)

Scott tried slice 2 on the test site, building a page called "Write the drawer", and couldn't add a second heading. "Another heading here:" and "These are key features:" were both saved as Plain, for two reasons:
- a tap on the label was held for the following lines, and it overrode the heading cue;
- the heading cue allowed only 1 to 4 words.

He then went through each kind of line with the lead (Q1 to Q13). This file records his answers. They amend [ADR 0005](../adr/0005-meaning-inferred-at-entry.md)'s cues and build round 10's link decision (L1), which had no owner in slice 2.

## Why
- **Finger memory.** A line's kind should come from something you type, the same way every time, not from a guess about the words or the section. Scott: "a simpler more reliable way of describing what each element is … so that finger memory can help build things."
- **The verb list was a guess.** Scott: "remove the verb guess, that's not specific enough." The section-majority rule was a guess too, and hard to predict.
- **One tap, one line.** A label tap held for later lines silently changed lines the person hadn't looked at, and blocked a heading.

## The line rules
1. **Heading:** any line ending in ":".
   - There's no word limit.
   - The ":" is removed when saved.
   - A tap made on another label never blocks it. A tap on the Heading label keeps the line Plain, ":" and all (Q14).
   - A line with "@Name" in it isn't a heading, as before: someone's to do arrives in slice 3, and this costs nothing.
2. **List item:** "- " at the start, and only "- ". "* " and "•" are no longer markers.
3. **Tick:** "-- " at the start, or a long dash "—" at the start, because phones turn "--" into "—". **The verb list is removed.**
4. **Plain:** anything else.
5. **Following the line above:**
   - A line with no marker follows the line directly above where it lands. After a Tick it's a Tick; after a list item it's a list item. After a heading, a Plain line or a blank line, it's Plain.
   - A marker always wins.
   - The label says why, for example "Tick (like the line above)".
   - This replaces the section-majority rule (cue 5), the box starting the next line with "- ", and "an empty '- ' ends the list".
6. **Blank line:** Enter on an empty box adds a real blank line, shown as a small gap. It's stored, so the line after it starts Plain again.
7. **A label tap** changes only the line being typed. It isn't held for later lines.
8. **Lines already saved stay as they are.** The rules are never run on saved lines. Opening a line in the editor reads its words again under the new rules, and Save does what the label then says (Q14); the editor shows a line's marker ("- ", "-- ", ":") so the kind can be kept or changed by typing.

## Links (round 10 L1; Scott, Q9 to Q13)
9. **The name** is the words on the line other than the address, before or after it. With no other words, it's the page's title. Failing that, it's the site name ("pitchup.com").
10. **Any kind of line can have a link.** The address is a field on the line, separate from its kind. "-- Book the campsite https://…" is a Tick whose words can be tapped.
11. **The title:**
    - The line saves at once, showing the site name.
    - The server then fetches the page's title and stores it. If a fetch fails, the next load of the page tries again, up to 3 tries in all; then the site name stays for good (amended after review 6).
    - Safety:
      - public http and https only;
      - no private, loopback or link-local addresses, and no redirect to one;
      - at most 3 seconds, reading only the start of the page;
      - plain code, no AI.
    - The fetch doesn't hold up the save queue.
    - It never overwrites a name someone typed or renamed.
12. **Rename:** the line editor shows the name and the address separately, and changing the name keeps the address.
13. **One link per line:** only the first address becomes the link; any others stay as text.

Links open in a new tab, with a 44 px tap target. Words are kept as typed.

## After review 5 (Scott, 16 Dec, Q14 to Q16)
14. **Save always does what the label shows.** An old Plain "These are key features:" opens in the editor labelled Heading, and Save makes it a heading. To keep it Plain, tap the label first ("Heading · make it Plain"). Kept Plain, the label offers "make it a Heading", so a second tap puts it back (review 6).
15. **A blank line is a small visible gap,** about a third of a line. A tap on it still opens the editor, and the tap area is the whole gap. This is an exception to the 44 px tap target: Scott chose the gap.
16. **"- Things to pack:" is a list item.** The marker at the start wins over the ":" at the end.
17. **A paste is read exactly as typing would** (Scott, from ui test 4 and Q1's "any line"): a line ending in ":" is a heading, a line with no marker follows the line above it, and an empty line is a blank line. This replaces "pasted lines are Plain, except '- ' list items".

## After review 6 (Scott, 16 Dec)
18. **Buttons and words.** Anything that changes something is a button: one filled main action (Add, Save), the rest outlined (Drop, Change, Bring back, Try again, Undo that change), compact on a row. Anything that only takes you somewhere, or away, is a word: "‹ Projects", Close, Cancel, "Go to Ideas". The rule is in ENGINEERING §4.
19. **A title is tried up to 3 times** (amends item 11's "fetched once"), so a site that's briefly down still gets its name; after the third miss the line keeps its site name.
20. **An Idea's Bring back has Undo**, like every other change on the Ideas tab.

## After review 7 (Scott, 16 Dec)
21. **Leaving never asks, and the typed words are kept.** Words typed in the add box, or changed in a line's editor, and not yet added or saved stay on this phone through Close, Cancel, the Projects tab, "‹ Projects" or a reload. Coming back to the page puts them back in their box, open. Adding or saving them, or emptying the box, clears them. Close no longer asks "Discard?". The browser's "Leave site?" warning stays as it was, and Archive still asks.

## Not changed
- Lines saved before this change keep their kinds.
