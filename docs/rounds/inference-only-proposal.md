# Proposal: inference only (round 9, for review)

Scott, 14 Dec, after trying the round 8 plan: "commit to one metaphor, otherwise you are asking the user to pick one or you are inferring it. I like the infer from LIMITED context."

So the kinds panel (Guess from the words / Plain / Tick / Next step / …) and the remembered kind go. A line's kind is inferred from two things only: **its own words**, and **the section it is being added under**. The live label under the box still says what was understood before saving (principle 19). Once saved, the kind is stored as fields and nothing re-reads the words.

| Kind | Example | Cue | Label |
|---|---|---|---|
| Plain (info, references) | "Kingfisher Heating: 01632 000 377" | The default | Plain |
| Heading | "Garages:" | 1–4 words ending ":" with nothing after it | Heading: Garages |
| Tick | "Call Smiths Garage", "Buy batteries" | The first word is on a fixed verb list (call, ring, book, buy, order, send, get, collect, pay, email, check, fix, take, ask, fill in…) | Tick |
| Tick, from the section | "Theo: iPad" under Ideas | Most lines in the target section are ticks | Tick (like the rest of Ideas) |
| Next step | "Next: call Priya about the payout" | "Next:" at the start (colon required) | Next step (replaces: …) |
| Waiting on | "waiting on Dan to call back" | "waiting on/for" at the start; the name is stored | Waiting on: Dan |
| Date | "Fri 18 Dec wrapping", "1/1/2027" | The strict round-8 date reader (a day plus a month name, or d/m/yyyy in full; no bare numbers, no relative words, two dates = none) | Date: Fri 18 Dec 2026 |
| Date to agree | "Fri 18 Dec wrapping?" | A strict date in the future plus "?" at the end; asks everyone else on the page, or only @Name | Date: … · Ask Jo to agree |
| Someone's to do | "@Jo get paper", "Jo to get paper" | @Name, or a Member's name plus "to" at the start; only people who can see the page | Tick · Jo to do |

**Not inferred:** done, dropped, agreed, moved. These are actions on an existing line, done with taps.

**A wrong guess:** tapping the label offers only "Keep as plain text". Otherwise, change the words.

**Why "?" is back:** the reviewers' misfires ("x-ray results back Tue?", "Theo's 18th venue?") came from the loose first draft. The strict reader doesn't treat either as a date. A past date never asks anyone ("Bought on 3 Dec?").

## Questions for reviewers
1. Is inference only, with one escape, simpler than round 8's label plus panel? Is it enough?
2. The section rule for ticks: where does it go wrong (mixed sections like the motorbike's "Now", a new project with no sections, the top of the page)?
3. The verb list: misfires ("Order number 4471", "Check-in is at 3pm", "Pay day")? Should it exist at all, given the section rule?
4. "?" after a future date for agree: still too risky?
5. "Jo to …" as well as @Jo: worth it, or a misfire ("Jo to the rescue")?
6. Can someone make every kind without help, on a phone, as Sam, Jo and Izzy?

## UX reviewer (condensed): agree, with changes
- Simpler: yes. One label beats a seven-option panel, but you can't turn a plain line into a tick or a heading without rewording it ("kettle" has to become "Get kettle").
- **Section rule:** it goes wrong through the "Where" picker nobody touches ("At the end" on Christmas is the Also section, so "Order number 4471" becomes a Tick). Info becomes a to-do ("Priya says the excess is £250" under The claim). On a new page the same word gives different results depending on order.
- **Verb list:** keep it short, and never show it. Misfires: "Order number…", "Check-in…", "Pay day…". Misses: bring, pack, chase, text, print.
- **"?" for agree:** still too risky. Dates with no year roll forward, so "Bought on 3 Dec?" means 3 Dec 2027 and asks Jo. "Izzy back on the train 19 Dec?" is just a question.
- **"Jo to":** keep it at the start, for visible Members only.
- **Undiscoverable:** heading by colon, "Next:", "?".
- **Other misfires:**
  - stripping the date mangles the words ("Sam to collect the turkey on");
  - verb plus date has no stated precedence;
  - "Moved to Thu 21 Jan" adds a second date;
  - "Excess:" and "Ref:" become headings;
  - "Waiting for the courtesy bike" treats a thing as a person.
- **Changes asked for:**
  - a date with no year means the nearest one, up to 6 months back;
  - a past date never asks anyone;
  - cut "?" (Ask Jo to agree becomes one tap on a Date's label);
  - don't mangle the words;
  - the section rule only when the section is chosen and it's all open ticks;
  - a date beats a verb;
  - two escapes: Keep as plain text, and Make it a tick;
  - keep the kind controls in the line editor;
  - "Next:" is an optional shortcut.

## Principles critic (condensed): agree, with changes
- **Kept:** P19 (the label names the section reason; kinds are stored), P14 and P3.
- **Strained:**
  - "?" for agree: "Did Priya say 18 Dec?" asks everyone. Also, the proposal's own "Bought on 3 Dec?" claim is wrong, because the year rolls forward.
  - One escape: there's no way from Plain to Tick without rewording. If the editor loses its kind chips, a wrongly saved kind can't be fixed (P16).
  - The section rule is undefined for empty sections, a new project and the top of the page; mixed sections have no majority.
  - The verb list fights the section rule ("Call Priya, 01632…" under References).
  - "Next:" duplicates pinning by tap.
- **Rules for the build:**
  1. Store kind, the words, date, to do, waiting on, agree, pin and position as fields; nothing re-reads the words.
  2. Cue order: date, waiting on, @Name / "Jo to", heading, section, verb list.
  3. Section rule: a strict majority of Ticks, at least 3 lines; ties, empty sections, a new project or the top of the page give no opinion.
  4. Changing Where updates the label; moving a line never changes its kind.
  5. Verb list only when the section has no opinion; drop book, order and check.
  6. "?" narrowed hard, if kept.
  7. The editor re-infers only when the words change, shown before saving.
- **ADR:** yes, a short one, recording the decision, the cue order and the storage contract ("never re-derive" is a one-way door).

## Lead's synthesis (both agree with changes)
1. Two-way escape on the label: **Plain** or **Tick**.
2. Cut "?" for agree; **Ask … to agree** becomes a tap on a Date line.
3. Cut "Next:"; pin by tap, as now.
4. Dates with no year mean the nearest occurrence (up to about 6 months back); a past date never asks anyone; the words are kept as typed.
5. Section rule narrowed (rule 3); the verb list only when the section has no opinion, trimmed.
6. Cue order as in rule 2.
7. The line editor keeps its kind controls (fixing, not entry).
8. ADR 0004: inference at entry, the cue order, the storage contract.
