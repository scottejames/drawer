# Open questions

Settled by prototype (rounds 1 and 2; see `docs/rounds/`): the home screen (simplified in UX review 1, then replaced after round 3 by three tabs, Ideas | Projects | Ask, with a "for you" marker on Projects); context batching; spoons dropped; short Info with More; the optional "What happened?" at Done; the Hide from privacy model (since made an allow-list, "Only for": ADR 0003, Scott 14 Dec); Giving a Step. UI prototyping stopped after round 2 (R1).

## For the AI spike (R2)
- Can Claude match an Idea to the right Project by meaning ("missed my dentist appointment" → Dentist, not Bins; "Mum" = Jo)?
- Can it turn Notes and "What happened?" into the right suggested Info, Steps and Dates, without asking for what it's already been told (P17)?
- Can Ask answer from Notes, prefer newer information, and say "not in the Drawer yet" when it doesn't know?
- Can it fill in the Info for a new Step from the Project's Things and Notes?
- What does each of these cost per call, against the £20/month cap?

## For the data-model ADR (R4): answered in ADR 0003, accepted by Scott 14 Dec
- Step order, and Blocked by between Steps.
- Who a Date is for; Date status (missed, cancelled).
- Privacy rules on Give (not to someone who can't see it) and Combine (warn before it narrows who can see it).
- Later that comes back; "not today" on a Step (R5; since round 3 this is "back tomorrow" after Not yet).
- One Step for several people (four dentist check-ups).
