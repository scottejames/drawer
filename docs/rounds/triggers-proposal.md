# Proposal: infer a line's kind from the words (for review)

Scott's idea (14 Dec): instead of choosing Plain / Tick / Waiting on with chips, or learning markdown, the person just types, and simple triggers infer the kind. A small "?" pops up the list of triggers. The aim is a balance between the power of markdown and the simplicity of Add a line.

It must follow **principle 19**: meaning is inferred when the text is entered and shown plainly before saving; once accepted, it's stored as the person's choice and never re-read from the text.

## Draft triggers

| Typed | Understood as |
|---|---|
| `x Theo: iPad` | a tick |
| `Fri 18 Dec wrapping?` or `1/1/2027?` (a date with `?`) | a date to agree, with everyone on the project or `@Jo` |
| `Fri 18 Dec dentist` (a date without `?`) | a date |
| `waiting Dan to call back` | waiting on |
| `@Jo` anywhere | for Jo |
| `> Call Smiths Garage` | the next step |
| `Gifts:` (a short line ending in `:`) | a heading |
| anything else | a plain line |

## How it shows
- **A live label under the box** as you type: "Tick · for Jo", or "Date to agree: Fri 1 Jan 2027 · Jo". Tap the label to change the kind before saving.
- **Dates are read by plain code**, never AI. The label always shows the weekday, so "1/1/2027" shows as "Fri 1 Jan 2027", and a weekday that doesn't match the date ("Thursday 1/1") is flagged.
- **After saving**, the line keeps its kind as data. Editing the words later doesn't change the kind unless the person changes it.
- **Help:** a "?" beside the box lists the triggers.

## Questions for reviewers
1. Is this simpler than the chips for Sam on a bad day, for Jo, and for Izzy (who skims)?
2. Which triggers misfire? For example, `x` might read as "done", a line could start "x-ray", a heading colon could collide with "Izzy: hoodie", and `?` is also used in ordinary questions.
3. Is the live label enough for principle 19? What must it say?
4. Which triggers to cut, so it stays at the fewest that earn their place?
5. Does this replace the kind chips in Add a line and the line editor, or sit alongside them?

## UX reviewer (condensed)
- **Simpler only if cut down.** Newcomers type sentences, so symbol triggers (`x`, `>`, trailing `:`, `@`) never fire; word triggers (dates, `?`, "waiting") fire, often by accident. Dates are the real gain.
- **Worst misfires:**
  - `?` plus anything date-like asks people to agree: "x-ray results back Tue?", "Theo's 18th venue?" (risks the surprise), "Can Jo do Fri?" (asks everyone).
  - Numbers read as dates: "size 10/12", "24/7", "9.40".
  - `@Izzy` on a presents page; email addresses.
  - "waiting" mid-sentence; "Waiting on Kit" doubling up.
  - `x` (bought or to buy? "X Factor", "x ray").
- **Keep:**
  - Dates, read by plain code in UK order; only a weekday or month name, or d/m/yyyy in full, counts.
  - "waiting on/for", at the start only and stripped from the words.
  - `@name`, only for people on the page.
- **Cut:** `?` as date-to-agree (make "Ask Jo to agree" one tap on the label instead), `x`, `>` and the trailing `:`.
- **The label:**
  - Always shown, above the keyboard, Plain included, written exactly as it will save, with weekday and year.
  - Flags past dates and mismatched weekdays, and says who will be asked.
  - Tap it to change the kind; once chosen, the kind sticks while typing.
  - In the editor, changing the date in the words updates the label visibly.
- **Chips:** replace the chip row in Add a line with the label (chips behind a tap). Keep the kind visible in the line editor. Remember the last kind chosen, for shopping lists.

## Principles critic (condensed)
- **The live label plus the kind stored as data keeps P19.** It's genuinely different from budgets: worked out once, for one line, in front of the person.
- **Hidden logic already in the prototype:** `waitWho()` re-reads the first capital word on every render (the cause of "Waiting on Waiting on"), and the next-step card matches a phone number by capital words. The build must not carry either over.
- **Strains:**
  - `x` (a cross means no in the UK; "x-ray", "x2 AA");
  - `?` (one punctuation mark creates an obligation on someone; "Bought on 3 Dec?");
  - `@` meaning both who does it and who it's for ("@Theo iPad" would land in Theo's For you);
  - `>` (clashes with the next step being set by a tap; "> £50");
  - the trailing `:` ("Ref:", "Tel:");
  - the "?" help popup (if a trigger needs help, it's markup to learn).
- **Dates (P14):**
  - UK order always.
  - No trigger on numbers without a year ("24/7", "12/11").
  - A date in words without a year takes the next one, with the year always shown.
  - A mismatched weekday is flagged and saves as plain.
  - No relative words ("next Friday").
  - Two dates in one line don't trigger.
- **Rules for the build:**
  1. Kind, date and person are stored as fields. Nothing that displays a line, counts lines, fills For you or answers Ask reads the text.
  2. Trigger words are removed on save.
  3. The editor shows fields, and any change of meaning is shown before saving.
  4. Plain code only.
  5. `@` matches only Members who can see the project.
  6. A multi-line paste is all plain.
  7. The label fits on one line at 390 px.
  8. A wrong inference can always be fixed later.
- **Glossary:** add line, kind, Plain, Tick, Waiting on, Heading and Date to agree. "for Jo" should read "Jo to do".
- **Minimum set:** a date (in words, or d/m/yyyy), "waiting on/for" plus a name, and `@Name` (that Member does it). Cut the rest. The label replaces the chips, and the last kind is remembered.
- **Verdict:** change it first, then build it in the prototype.
