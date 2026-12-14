# Riff: separate drawers for different parts of life (14 Dec 2026)

Scott's idea: a separate drawer for work, home and Scout projects, to cut clutter. His worry: does it break the gathered views, such as "all the next Steps that are a phone call"?

Four agents, no browser: Sam, Jo, the principles-critic and the reviewer. Condensed by the lead.

## Where they agree
- **A filter, not walls.** Sam: "a closed drawer is a drawer I forget exists." Jo: "Sam is good at making a tidy box and never opening it again." Both want For you and What fits now to **gather across everything by default**, with a one-tap narrow when they need it. For Sam, a "work only" view is "a mood, not where the thing lives."
- **Different people is the real reason for separate groups, not clutter.** A Scout group shared with other leaders is a real win for Sam. Clutter alone can be solved by filtering your own view (Jo).
- **Capture never asks which group.** It goes to your own Inbox. The AI may suggest a group, but anything heading for a group other people share stays visible only to you until you confirm it (Sam, the critic, the reviewer).
- **Separate groups for work are risky.** Work colleagues: no (Sam, Jo). The reviewer flags GDPR (the household exemption ends at colleagues and other people's children) and employer policy. If a Work group exists at all, only its owner is in it.

## Tension, and how the lead resolved it
- **"The car exists once"** (Sam and Jo) versus **"nothing points across a group boundary"** (the critic and reviewer: a shared Thing leaks home Facts to Scout leaders).
  - Resolution: a Thing lives in **one** group (the car in Home), and nothing in another group points at it. Copy it only if you really need to.
  - What Jo actually needs across groups isn't the car's Facts. It's **"Sam's away Fri–Sun, car with him"**. That is a **busy block**: an Event in one group can show in your other groups as "Sam busy" with no details, like free/busy on a calendar. This is the one thing allowed to cross, and it carries no content.

## Names
"Drawer" is the app ("Not in the Drawer yet"), so a drawer inside Drawer is ambiguous. "Household" doesn't fit Scouts or Work. Proposed: **Circle**, with each one shown by its own name ("Home", "Scouts"). "Space" is the fallback. Keys use a neutral `drawerId` or `circleId`, never "household", because renaming key prefixes later means rewriting data.

## Data model (reviewer)
Three choices that cost almost nothing in slice 1 and are expensive later (one-way):
1. **A global person id.** A Member is a membership of a group. Stored references (`createdBy`, `hiddenFrom`, `for`, `to`) use the person id.
2. **Membership is checked before every read and command.** A group you aren't in looks the same as "not found".
3. **No reference crosses a group's partition.** A group's AI prompts and stored Suggestions use that group's data only.

Everything else can be added after the family trial and is two-way: the switcher, gathered views (one query per group, about 3, no index), cross-group Ask (fan out, each answer labelled), AI-suggested group, moving Ideas, and a per-person AI cap. Moving whole Projects is deferred; if it's ever built, it's copy plus soft-remove.

## Recommendation
**Design for it now, build it after the family trial (P8).** Put the three one-way choices and the naming in ADR 0003 before it's approved. Open questions to test with personas when it's built:
1. Does a gathered For you across 3 groups feel like clutter on a Sunday evening?
2. Does unconfirmed capture lose or leak Ideas?
3. Do Scout leaders trust that their data never reaches the family, and does Sam expect "what's the minibus reg?" to work from Home?

Also found: spec §12 says "more than one Household" is in `LATER.md`, but it isn't.

## Scott's decision (14 Dec, ADR 0003 question 15)
"These constraints are not required, people can solve for this. Do not assume what sort of Circles we will have; this will emerge over time." The Work-owner-only and no-young-people rules above are not adopted. Work and Scouts stay here as the examples that started the riff, not as rules. Private items are now an allow-list, `sharedWith` ("Only for"), not `hiddenFrom` (question 1).
