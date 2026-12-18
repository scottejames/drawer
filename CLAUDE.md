# Drawer: notes for Claude and its agents

Drawer is a shared family app for low-friction capture of Ideas, light Projects, collaboration, and long-term memory. AI suggests; people decide. Stage 1, the clickable prototype (`prototype/`, fake data, no backend), is **frozen after round 10** (15 Dec 2026): design decisions now go into the docs and the real build, not new prototype rounds. The real build (stage 2) starts at slice 1 with the `builder`, `reviewer` and `slop-hunter` agents.

Status, open decisions and what's next live in the owner's private project tracker, not in this repo. If you can't reach it, ask the owner what's next.

## Where things live
- `docs/SPEC.md`: what we're building. `GLOSSARY.md`: the words to use, in UI and code.
- `docs/PRINCIPLES.md`: design principles, numbered. Cite them as P1, P2…; P19 (meaning is inferred once, shown, then stored) governs anything that reads a line's words.
- `docs/INDEX.md`: which doc to read for which change; agents read its core, then only the rows they need. `docs/MODEL.md`: the current data model, privacy and history rules (ADRs 0003, 0004 and 0006 merged; those are now history).
- `docs/adr/`: decisions. ADRs with the status **Proposed** aren't settled yet; check with the owner before building on them.
- `docs/rounds/`: one file per design round or proposal, holding the condensed reviews and a "Lead's synthesis". Read the latest round file before changing the prototype.
- `docs/SCENARIOS.md` and `docs/scenarios-nonlinear.md`: what the simulated users work through.
- **GitHub issues** hold everything still open: bugs, decisions for the owner, design questions, nits, live checks owed, and parked ideas (label `later`). Labels say which, and which slice. Don't keep a second list of them in the repo. `docs/LATER.md` keeps only the inference-gap record. `docs/BUILD-NOTES.md`: notes for a blog post about this way of building. Add a section when the process teaches something.
- `.claude/agents/`: the agent team. To save tokens, each agent sets its own model (Opus for builder, reviewer and principles-critic; Sonnet for the rest) and only the tools it needs (no MCP tools; browsers run through Playwright in Bash). Agents write their full report to `report.md` in their folder and hand back a short summary. Give the synthesiser this round's report paths.

## The fictional family
This repo is public. Every person, place and number in it is made up:
- **The family:** Sam, Jo, Izzy, Theo, Ellie and Kit.
- **Places:** Eastwick, Northgate and Millbrook.
- **Phone numbers:** use the 01632 range.

Keep new data inside this cast. Before publishing or committing, grep for any real names the owner has told you about in your own private notes.

## How a design round runs
The lead (the main session) orchestrates; agents do the work.
1. **Propose.** Write the change as `docs/rounds/<name>-proposal.md` with questions for reviewers. Wait for the owner's decision.
2. **Review on paper** with `ux-reviewer` and `principles-critic`. Add their condensed reports and a Lead's synthesis to the same file. Take the changes back to the owner.
3. **Build.** Snapshot first: copy `prototype/*` to `.sim-output/r<N>-snapshot/`. Then brief the `designer` with the exact cases to check, and bump `STORE_KEY` in `prototype/app.js` (`fb-proto-r<N>`).
4. **Check.** Playwright with Chrome (`channel:'chrome'`) at 390x844, as Sam, Jo and Izzy, plus `?view=desk`, with no page errors. Run scripts from the repo root with `require(process.cwd() + '/node_modules/playwright')`. Privacy: Jo never sees "Jo's present", and Izzy never sees Christmas or "Izzy's 21st". Test hooks: `window.FB_readDate`, `window.FB_infer`.
5. **Publish** the prototype for the owner (the lead holds the artifact details privately). Read every changed file in full first.
6. **Try it:** run `ui-tester` (checks every principle the screen can show, as pass/fail), then hands-on reviews or `sim-user` runs. Every brief follows the "No happy paths" rule in the agent files: several sittings, 20 or more lines, real moments, two people. Before passing a failure on to a builder or the owner, the lead opens its screenshot and checks the quoted words and the step log match; a finding that doesn't match is dropped, and one that didn't repeat stays "Unconfirmed" (Scott, 16 Dec 2026). Condense the results into `docs/rounds/round-<N>.md`, and file every checked finding that isn't fixed in the same change as a GitHub issue (no real names, addresses or domains: the repo is public). A PR that fixes one says "Fixes #N" (Scott, 17 Dec 2026).
7. **Commit locally** at the end of each round, so git keeps every prototype version. Push only when the owner asks in that turn.

## Working rules
- Plan first; build only after the owner's explicit go-ahead. When the owner's choice differs from the simulated users' views, the owner's choice wins.
- Dates, times and money are plain code, never AI (P14). Keep a line's text as typed, minus the cue parts read on Add (line-model reset, #95).
- Keep docs current: the prototype README, the glossary, the round file and `CHANGELOG.md` are part of finishing a change.
- **When a review misses something, fix how we review.** If a later check (Copilot, the owner, a sim-user, real use) finds a problem one of our agents should have caught, add it to that agent's checklist and its "Missed findings" list in `.claude/agents/`, in the same change as the fix (Scott, 15 Dec 2026).
