# UX review 1: the newcomer's view (14 Dec 2026)

**Reviewer:** the new `ux-reviewer` agent. It used the round-2 prototype cold, at phone and desk sizes, without reading the design docs first. Screenshots are in `.sim-output/ux/` (local only). Condensed by the lead.

## Headline
The top works: "What's on your mind?" and the big "Call Kingfisher Heating" card. After that, the app explains itself in its own words. **A newcomer meets about 10 terms within 3 screens** (Idea, Project, Step, Briefing, Log, Event, Thing, Fact, Suggestion, Inbox). The home screen has **seven routes into the same jobs**.

5-second test: "a shared family to-do list where someone can set up a call for you". That's right, but carried only by the card.

## Tasks (phone)
| Task | Done? | Taps | Stuck on |
|---|---|---|---|
| What is it for | Partly | 0 | "Drawer", "For you" and "What fits now" don't explain themselves |
| Write a to-do | Partly | 3 to save, 6 to make it a job | A wrong match offered as the primary button; Inbox gave no confirmation |
| Do the next thing | Yes | 2 | No single top item: 2 cards plus 4 tiles |
| Look up a number | Mixed | 2 + scroll | Ask sits below the fold; a wrong answer; "not in the Drawer" while the number shows elsewhere |
| Hand a job over | Yes | 4 | Three buttons, then a fourth row |
| Undo | Yes | 1 | Two differently worded undos |

## Top 5 changes (ranked by clutter removed)
1. **Cut "What fits now"** (4 tiles that expand into full job sheets; the page goes from about 2,100 to 6,600 px tall).
2. **Strip the detail on each item:** no "Briefing" or "Facts" headings, one "Fix a detail" link instead of a byline plus "Not right" on every line, and one "not checked" mark instead of a Suggestion badge, source sentence and Accept on each.
3. **One action style in the Inbox:** tap the row, instead of a green primary button on every row. On desk, hide the Inbox column behind a count.
4. **Cut the yellow since-banner.** Put "from Jo" on the card instead.
5. **Plain words:** Idea → note, Project → topic, Step → job, Log → notes, Event → date, Thing → cut, "Not done after all" → Undo, "Take it" → Me. Hide desk project admin (Merge, Hidden from, Add a Thing, Show plan) behind "…".

## The simplest home screen (phone)
1. Capture box; it saves straight away with Undo; no match prompt.
2. Ask, directly under it.
3. "Your jobs": one line each (icon, title, "from Jo", Done).
4. "Everyone's jobs": titles only.
5. "3 notes to sort", shown only when there are some.

## Behaviour that misled the reviewer
- "car tax" was matched to "Car warning light"; a new car tax Project suggested "Call Smiths Garage"; "plumber number" returned the garage. **These come from the prototype's fake keyword AI.** The real-model spike got the equivalent cases right (Match 14/14). They're a reminder that a wrong guess must never be the primary button.

## Lead's notes on tensions
- **"What fits now"** was valued by Sam in the Circles riff ("calls from every drawer, every time"). The reviewer cuts the tiles, not the need: the "I've got 10 minutes for calls" filter could be a single chip on "Your jobs".
- **Plain words versus the glossary:** the glossary terms were chosen deliberately, and ENGINEERING §1 wants the code and the UI to use the same words. Adopting the plain words means changing the glossary itself, not just the labels.
