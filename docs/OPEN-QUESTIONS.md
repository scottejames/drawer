# Open questions

Settled by prototype (rounds 1 and 2; see `docs/rounds/`): the home screen (For you + What fits now + Everything); context batching; spoons dropped; short Briefing with More; the optional "What happened?" at Done; the Hide from privacy model (since made an allow-list, "Only for": ADR 0003, Scott 14 Dec); Giving a Step. UI prototyping stopped after round 2 (R1).

## For the AI spike (R2)
- Can Claude match an Idea to the right Project by meaning ("missed my dentist appointment" → Dentist, not Bins; "Mum" = Jo)?
- Can it turn Log notes and "What happened?" into the right suggested Facts, Steps and Events, without asking for what it's already been told (P17)?
- Can Ask answer from Log text, prefer newer information, and say "not in the Drawer yet" when it doesn't know?
- Can it fill a new Step's Briefing from the Project's Things and Log?
- What does each of these cost per call, against the £20/month cap?

## For the data-model ADR (R4), which Scott approves before slice 1
- Step order, and Blocked by between Steps.
- Who an Event is for; Event status (missed, cancelled).
- Privacy rules on Give (not to someone who can't see it) and Merge (warn before it narrows who can see it).
- Snooze that comes back; "not today" on a Step (R5).
- One Step for several people (four dentist check-ups).
