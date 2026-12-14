# Round 1: what the simulated users found (2026-12-14)

Tested: prototype round 1, home variants a (One thing), b (Next per Project) and c (What fits now), plus the desk view. Testers: simulated Sam (6 scenarios), Jo (5), Izzy (4) and the principles critic. Full reports are in `.sim-output/round-1/` (not committed).

## 1. Answers to the open questions

| Question | Evidence | Recommendation |
|---|---|---|
| **Home screen shape** | Sam picked **c**: in the 10-minute window, 📞 gave exactly his 4 calls with Briefings inline. Jo and Izzy both picked **b**: it's the only one that shows who's on what ("For Sam", "You're on this"). **a** lost everywhere: "like being handed Dad's to-do list" (Izzy); on a bad day the fence was 6 taps away (Sam). | Drop **a**. Make home a **"For you"** section on top (things assigned to you, waiting on you, and a since-line about you) with **c's "What fits now" chips** under it. Keep **b's** full list one tap away as "Everything". |
| **Context batching** | Sam's strongest positive. But the tagging was wrong: a phone call was filed as "At home" (Jo, Izzy). | Keep it. Context must be right and easy to change; AI suggests it, people can correct it. |
| **Effort / spoons** | Changed nothing for anyone: every Step was "Low". "Jargon" (Izzy). For Sam a phone call is the *hardest* thing, so effort is personal, not a property of the Step. | **Drop spoons.** Park "things that are hard for *me*" on the Later list. |
| **Briefing contents** | The car Briefing had 7 facts and was 1,600px tall, so Done was off-screen (critic). Jo's prep (Log notes, photo code) never reached the Briefing. | Show only what's needed for this action (number, reg, what to say); the rest goes behind "more". Relevant Log notes can feed the Briefing as Suggestions. |

## 2. Keep (it worked)
- One-sentence capture and one-tap Done with Undo.
- The **since you last looked** line: calm, with no pings (Sam).
- The stalled-Project restart, "Here is where this was left on 9 Nov. The next Step is small.": restarting without shame (Sam).
- **Who added each fact** ("Jo, Sun"), and Suggestions with a source and Accept. Both build trust (everyone).
- The retired-Thing page (Hilltop Motors) is clear (Jo).
- `tel:` links in the Briefing.

## 3. Fix (ranked)
0. **Done can't be undone later** (real user, Sam, on his phone). He tapped Done on "Call Smiths Garage" without making the call. The Undo toast lasts a few seconds, then there's no way back. A Step marked done by mistake must be easy to reopen from the Project (e.g. its Log line "Done: Call Smiths Garage · Not done after all"). This fits principle 13: Done is cheap, so undoing it must be cheap too.
1. **Privacy leaks** (Izzy, Jo). Ideas in the Inbox are seen by everyone, so present ideas are spoiled. There's no way to hide a Project from someone, and no "hidden from X" badge. *Trust breaker.*
2. **Information is lost at Done** (all three). The appointment time, the income figures and "garage booked Thursday" never get into the Brain. Conflicts with principle 13: **decision for Sam** (Q29).
3. **Ask answers wrongly and confidently** (critic, all three). "What am I getting for my 21st" returned the car script. Ask must say "not in the Brain yet" when it doesn't know, and should search the Log too.
4. **Handing over is unclear** (Jo). She wants "Give to Sam", a preview of "what Sam will see", and a since-line back when he's done it. Since-lines must be per person (Izzy got Sam's).
5. **Duplicates** (Jo, Sam). Promoting an Idea about the car made a second and then third car Project, and the same Step was repeated after Done. At capture or promote, offer "add to the existing Project".
6. **Can't correct or add** (Sam, Jo). "Not right" deletes the wrong number with nowhere to put the right one. She can't add Steps, Events or Facts, retire the current garage, or add a new one.
7. **Bugs:** Log authorship shows "You" to everyone; Projects with no Next Step can't be opened; "For you" shows next to "Take it"; there's no "who am I" on the phone.
8. **Phone clutter** (critic): Show plan, the Tag chip and the retired Thing on phone Project screens break principle 11. The Inbox has 3 buttons per row.

## 4. New questions and possible principles
- **No blame in the Brain**: "Last time: Sam missed his June appointment" stung (Sam, Izzy). Proposed principle 15.
- **Ask says when it doesn't know**: proposed as part of principle 6 (trust).
- One Step for several people (four dentist check-ups with four times): split, or one Step with per-person Events?
- Shared gifts across Members (Izzy and Ellie's spa voucher): not needed yet.

## 5. Disagreements
- Home: Sam wants "what can I do now"; Jo and Izzy want "what's mine and who's on what". The recommended hybrid gives both.
- Izzy wants to see "things about you" first; Sam wants things he can *do* first. "For you" covers both if it holds Steps for you and news about you.
