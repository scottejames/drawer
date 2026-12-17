# Later: ideas parked until proven needed

Parked ideas are GitHub issues labelled [`later`](https://github.com/scottejames/drawer/issues?q=is%3Aissue+label%3Alater) (moved there on 17 Dec 2026). Open one to park something new.

## Inference gaps: test cases for the real build (round 10, Scott 15 Dec)
Not fixed in the prototype. Each becomes a failing test in the slice that builds line inference (ADR 0005), then is fixed or accepted there.
- Two Waiting on lines for the same person both show.
- A future date in a question makes a Date ("Did Jo say 18 Dec?").
- Information under a tick-heavy section becomes a Tick ("Theo says no to the shirt" under Ideas).
- The section rule counts dropped lines. *Fixed in slice 2: dropped lines and dropped headings no longer count (domain decisions 36 and 41), with tests.*
- "Excess:" or "Ref:" on their own become Headings.
- The section's guess depends on the order lines were added (a saved line never changes).
- Two open tabs can overwrite each other: a prototype limit only; the real build's per-line commands fix it (ADR 0004).
