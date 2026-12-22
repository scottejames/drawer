# Decisions (ADRs)

One file per decision. A later ADR can amend an earlier one; the earlier file then says so in its header, and marks superseded text in italics.

| ADR | Status | In one line |
|---|---|---|
| [0001](0001-stack.md) | Accepted 14 Dec 2026; amended by 0006 D7 | An installable web app on AWS serverless (eu-west-2), with Claude for research, Asks and Suggestions. |
| [0002](0002-amplify-gen2.md) | Accepted 14 Dec 2026; refined by 0003 | React, strict TypeScript and Vite on Amplify Gen2, reusing the stack of an earlier project. |
| [0003](0003-data-model-and-privacy.md) | Accepted 14 Dec 2026; amended by 0004 and 0006 | The data model: one table keyed by Circle, Only for as an allow-list enforced in one API Lambda, and an activity record so every action can be taken back. |
| [0004](0004-project-page-is-lines.md) | Accepted 15 Dec 2026; amended by 0006 | A Project page is a list of lines, each with a kind, replacing Steps, the Briefing and KeyDates. |
| [0005](0005-meaning-inferred-at-entry.md) | Accepted 15 Dec 2026; amended by 0006 | A line's kind is inferred by plain code as it's typed, shown in a label, then stored and never re-read. |
| [0006](0006-reconcile-0003-with-lines.md) | Accepted 15 Dec 2026 | Reconciles 0003 with pages of lines: taking someone off, Undo of edited words, removal, the pinned next step, "new", and what is still open for slice 2. |
| [0007](0007-move-lines-by-dragging.md) | Accepted 19 Dec 2026 | Moving lines by dragging: the line itself on a computer, Move in the menu on a phone; a heading takes its section; one `moveLines` command; Undo from a 30-second toast, Ctrl+Z or the line's menu. |

**Where to start:** [`docs/MODEL.md`](../MODEL.md), the current model. 0003, 0004 and 0006 were merged into it on 16 Dec 2026 and are kept as history. A new decision gets a new ADR here and its result goes into MODEL.md.
