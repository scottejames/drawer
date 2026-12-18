# Later: ideas parked until proven needed

Parked ideas are GitHub issues labelled [`later`](https://github.com/scottejames/drawer/issues?q=is%3Aissue+label%3Alater) (moved there on 17 Dec 2026). Open one to park something new.

## Inference gaps: test cases for the real build (round 10, Scott 15 Dec)
Not fixed in the prototype. Each became a test in slice 3a (`src/domain/inference/cues.test.ts`), fixed or accepted:
- Two Waiting on lines for the same person both show. *Fixed: each is its own Waiting on; nothing merges them.*
- A future date in a question makes a Date ("Did Jo say 18 Dec?"). *Accepted by Scott (16 Dec): it's a Date in 3a, labelled "Asking to agree comes later", and a request to agree in 3b; the label shows it before saving and one tap makes it Plain.*
- Information under a tick-heavy section becomes a Tick ("Theo says no to the shirt" under Ideas). *Gone: every line is read on its own words (line-model reset), so a line under a Tick is a Tick only if it's typed as one.*
- The section rule counts dropped lines. *Fixed in slice 2: dropped lines and dropped headings no longer count (domain decisions 36 and 41), with tests. The section rule was removed on 16 Dec.*
- "Excess:" or "Ref:" on their own become Headings. *Accepted by Scott (16 Dec): any line ending ":" is a heading, and a tap keeps it Plain.*
- The section's guess depends on the order lines were added (a saved line never changes). *Gone with the section rule: a line now follows only the line directly above where it lands, shown in its label.*
- Two open tabs can overwrite each other: a prototype limit only; the real build's per-line commands fix it (ADR 0004).
