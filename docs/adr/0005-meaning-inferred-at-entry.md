# 0005: A line's meaning is inferred at entry, then stored

**Status:** Proposed, 14 Dec 2026. Scott accepts or changes it after trying the round 9 prototype.
**Builds on:** [ADR 0004](0004-project-page-is-lines.md) and principle 19. The reviews are in [`rounds/inference-only-proposal.md`](../rounds/inference-only-proposal.md) and [`rounds/triggers-proposal.md`](../rounds/triggers-proposal.md).

**Decision.** People add a line by typing. There is no kind picker. As they type, plain code infers the kind from two things only:
- the line's own words;
- the section it is being added to.

A label under the box says what will be saved. Tapping the label offers Plain or Tick, to correct a wrong guess. When the line is saved, its kind and fields are **stored**. From then on, nothing re-reads the words to work out what a line means: not display, counts, "for you", search or Ask.

**The cues, checked in this order** (plain code, never AI):
1. **Date.**
   - Counts a day with a month name, or d/m/yyyy written in full, always in UK order.
   - A date with no year means the nearest occurrence, up to about 6 months back.
   - No bare numbers, no relative words, and two dates in one line count as none.
   - A weekday that doesn't match the date is flagged, and the line stays Plain.
   - The words are kept as typed.
2. **Waiting on:** "waiting on" or "waiting for" at the start.
3. **Someone's to do:** "@Name", or "Name to" at the start. Only Members who can see the page count.
4. **Heading:** 1–4 words ending in ":" with nothing after it.
5. **Section:** at least 3 open Tick or Plain lines, with a strict majority of them open Ticks, makes a Tick.
   - Done ticks don't count: a section of finished ticks is a record, so what's added there is usually information.
   - Ties, empty sections and the top of the page give no opinion.
   - The label names the section when it decides.
6. **Verb list:** a short, fixed list. It applies only when the section gives no opinion.

**Not inferred:**
- asking someone to agree a date, which is a tap on the Date line;
- the next step, which is a tap;
- done, dropped and moved;
- a paste of several lines, which is all Plain.

**Why.**
- **One metaphor.** Scott (14 Dec): "commit to one metaphor, otherwise you are asking the user to pick one or you are inferring it." Picking a kind for every line is slow on a phone. Round 7's Izzy never found the Date kind at all.
- **No hidden logic.** Budgets, which summed prices found in the words on every render, were removed as "hidden logic [that] will make things fragile". Inference is allowed only once, in front of the person, as principle 19 says.

**Considered options**
- **Kind chips on every add** (rounds 5 to 7). Rejected as too slow, and the kinds were missed.
- **A label plus a panel of kinds** (round 8). Rejected as two ways to do one thing.
- **Wider triggers:** `x` for a tick, `>` for the next step, "?" for agree. Rejected because they misfire on ordinary words ("x-ray", "Did Priya say 18 Dec?") and create obligations on other people.

**Consequences**
- **A one-way door.** Once lines are saved under "never re-derive", changing the inference rules must never touch existing lines. Changing a rule changes only lines typed after it.
- **The line editor keeps kind controls** for fixing a saved line. It suggests a new meaning only when the words change, and only shows it ("These words look like…").
