# Round 2: what the simulated users found (2026-12-14)

Tested: prototype round 2 (For you + What fits now home, privacy, Giving a Step, add-to-existing, correcting Facts, adding Steps and Events, Reopening, the optional "What happened?" box, short Briefings, honest Ask). Testers: simulated Sam (6 scenarios + a bad-day pass), Jo (6), Izzy (4 + "three weeks away") and the principles critic. Full reports are in `.sim-output/round-2/` (not committed). Names are the made-up family.

## 1. Settled by the evidence
| Question | Evidence | Settled |
|---|---|---|
| **Home: For you + What fits now** | Sam: "the Phone chip with a Briefing on each card is the car-park moment done right." Jo: handing over "is clear now". Izzy: "what's mine is clear". | **Keep.** |
| **Optional "What happened?" at Done** | Sam: "helpful, not grit": "thurs 9am" became an Event for free. Critic: P13 holds (not focused, no keyboard, ignorable). | **Keep.** |
| **Privacy (Hide from)** | Izzy hunted for leaks of her 21st through every screen, 14 Ask queries and guessed links: none. Jo's own present was invisible to her everywhere. Both said "I trust it". | **The model works.** Two edge holes, below. |
| **Short Briefing + "More"** | Jo: "right: Sam sees only what the call needs." Done stays visible. | **Keep.** |

## 2. Keep (newly working)
- Since-lines built from real actions, worded per person, calm, with no pings.
- Correcting a wrong number: easy, and it sticks (Sam).
- "Make this the garage to use": a new MOT Project suggested Ridgeway, with its number and the reg (Jo).
- Reopening a Step marked done by mistake works (about 4 taps; could be shorter).
- No-blame wording, and the kind restart on stalled Projects.

## 3. Fix (ranked)
1. **Ideas get lost** (all three, critic). If the "This sounds like…" offer is ignored, the captured sentence vanishes. Fatal for voice capture while driving. *Data loss: the first thing to fix.*
2. **The Brain doesn't listen** (all three). What people write in "What happened?" and the Log isn't used:
   - the next Step asks for what was just written ("Note what it cost");
   - Briefings contradict it (fence: "worth measuring first", just after measuring);
   - Ask can't find £340 or the income figure in the Log, and prefers a Fact to the newer Log note;
   - a new Step's Briefing is empty although the Project's Thing has the number.

   This is the product's core loop: **Log → Suggestions → Briefing**. A canned prototype can't fake it well, so it needs real AI to test.
3. **Matching Ideas to Projects is too literal** (Izzy, Jo):
   - "missed my dentist appointment" → "Add to Bins missed";
   - "Mum" doesn't match "Jo's present";
   - "MOT due" → "Add to Car warning light" eight months later.

   This is meaning, not keywords, and it's AI work (principle 14).
4. **Since-lines that aren't true or readable** (all):
   - "Jo got this ready for you" on a plain give with an empty Briefing;
   - a mis-tapped Done tells others "Sam called the council" at once;
   - Step titles pasted mid-sentence;
   - they come one at a time and newest first. After three weeks away, Izzy's two items were buried under five others. She wants "2 things for you" first, then the rest folded away.
5. **Privacy edge holes** (Jo, Izzy, critic):
   - Merge silently hides a whole shared Project when a hidden one is merged in;
   - you can Give a Step to someone it's hidden from, so it gets stuck.
6. **Taking back** (critic, P16): Dismiss, Snooze (snoozed Ideas never return) and Merge can only be undone from the toast.
7. **Things people couldn't express:**
   - Step order or Blocked by between Steps (passport: "after Jo's form");
   - writing a Briefing by hand;
   - an Event for one person ("Izzy 21 Dec, Theo 29 Dec" became one Event);
   - marking an Event missed or cancelled;
   - a note with a handover;
   - why a Thing was retired.
8. **A guilt-free "not today"** (Sam, bad day): "Give to Jo" feels like dumping it on her. There's no quiet way to say "not today".
9. **Clutter** (critic, P3):
   - "Not right" under every Fact;
   - "Anyone can do this" on every Step;
   - three buttons beside Done;
   - two undo routes after Done;
   - the phone header;
   - the since-line repeating the card below it;
   - the chosen chip remembered between visits ("now" shouldn't persist; Dad's fence showed on Izzy's phone at uni);
   - Add Event's date filled in with today (P5).
10. **Other people's Steps** (Izzy): Done and Give to show on Dad's Step on her phone, so she could finish his job by mistake.

## 4. New questions and possible principles
- **Proposed principle 17: The Brain listens.** Anything someone has written (Log, What happened, a correction) is used. The app never asks for, or contradicts, something it has already been told.
- **For data-model ADR:**
  - order and Blocked by between Steps;
  - who an Event is for;
  - Event status (missed, cancelled);
  - hiding rules on Give and Merge;
  - Snooze that comes back.
- **For the AI spike:**
  - matching an Idea to a Project by meaning;
  - Log → Facts, Steps and Events;
  - Ask over the Log;
  - filling a new Step's Briefing from its Project's Things.

## 5. Disagreements
- None on direction. All three would use it: Sam "daily" once capture loss is fixed and his notes are used; Jo on Sunday evenings; Izzy occasionally, for hiding and seeing what she's on.

## 6. Calls I made without you
- Saved condensed versions of the testers' reports (they can't write files) rather than verbatim copies.
- Anonymised the prototype data after testing (the E13 decision), using `01632` (Ofcom's drama range) for all phone numbers and made-up place names.
- Didn't run a separate synthesiser agent; I wrote this report from the four reports I already had.
