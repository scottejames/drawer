# Where to find things

For agents building or reviewing code. Read the **core** first, then only the rows your slice touches.

**Core (always):** [`GLOSSARY.md`](../GLOSSARY.md), [`ENGINEERING.md`](ENGINEERING.md), [`MODEL.md`](MODEL.md), this file, and the slice's proposal in [`rounds/`](rounds/).

| If the change touches… | Read |
|---|---|
| What the product does, phone vs desk, what's not in v1 | [SPEC](SPEC.md) §2, §5, §6, §12 |
| Whether a screen element earns its place, or UI behaviour | [PRINCIPLES](PRINCIPLES.md) (cite as P1…P21; P19 for anything reading a line's words) |
| Records, fields, keys, access patterns | [MODEL](MODEL.md) §3, §8 |
| Who may see or change something; "not found" | [MODEL](MODEL.md) §4, [ENGINEERING](ENGINEERING.md) §8 |
| Undo, the activity record, `earlier` | [MODEL](MODEL.md) §7 |
| Commands, the order of checks, retries, conditions | [MODEL](MODEL.md) §6.2, [`src/domain/README.md`](../src/domain/README.md) "How it's used" |
| Invites, sign-in, joining | [MODEL](MODEL.md) §6.1, §6.3 |
| A line's kind, the label, inference cues | [ADR 0005](adr/0005-meaning-inferred-at-entry.md), [GLOSSARY](../GLOSSARY.md) "The page" |
| Position keys, Idea → Project, "new" | [MODEL](MODEL.md) §5 |
| Amplify, AWS, the table and its permissions | [ENGINEERING](ENGINEERING.md) §0, §5; [ADR 0002](adr/0002-amplify-gen2.md); [`rounds/backend-deploy-plan.md`](rounds/backend-deploy-plan.md) |
| AI, Suggestions, the cost cap | [SPEC](SPEC.md) §7, [ENGINEERING](ENGINEERING.md) §6, [ADR 0001](adr/0001-stack.md) |
| Tests, PRs, CI, the live check | [ENGINEERING](ENGINEERING.md) §7, §9, §10 |
| A decision the code already made (numbered 1…) | [`src/domain/README.md`](../src/domain/README.md) "Decisions" |
| How a screen should look | the round-10 prototype ([`prototype/`](../prototype/)) and [`rounds/round-10.md`](rounds/round-10.md), plus any later decision file in `rounds/` |
| Something open or parked for later | [GitHub issues](https://github.com/scottejames/drawer/issues) (label `later` for parked ideas) |

**History, not for building:** ADRs 0003, 0004 and 0006 (merged into MODEL), [`rounds/`](rounds/) other than the current slice and round 10, [`reviews/`](reviews/), [`spikes/`](spikes/), [`OPEN-QUESTIONS.md`](OPEN-QUESTIONS.md), [`SCENARIOS.md`](SCENARIOS.md), [`BUILD-NOTES.md`](BUILD-NOTES.md) and [`CHANGELOG.md`](../CHANGELOG.md). Read them only to find out why something was decided.
