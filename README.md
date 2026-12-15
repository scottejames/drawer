# Drawer

A shared family "drawer": capture needs in one sentence, always see the next small step with everything needed to do it, and remember what the family learns.

- Spec: [docs/SPEC.md](docs/SPEC.md)
- Words: [GLOSSARY.md](GLOSSARY.md)
- Design principles: [docs/PRINCIPLES.md](docs/PRINCIPLES.md)
- Simulated-user scenarios: [docs/SCENARIOS.md](docs/SCENARIOS.md)
- Open questions: [docs/OPEN-QUESTIONS.md](docs/OPEN-QUESTIONS.md)
- Parked ideas: [docs/LATER.md](docs/LATER.md)
- Decisions: [docs/adr/](docs/adr/)
- Design rounds: [docs/rounds/](docs/rounds/)
- What changed, round by round: [CHANGELOG.md](CHANGELOG.md)
- How Claude and its agents work here: [CLAUDE.md](CLAUDE.md)

## Status
Stage 1, the clickable prototype (`prototype/`), is frozen. Stage 2, the real app, starts with slice 1 ([proposal](docs/rounds/slice-1-proposal.md)); its rules are in [docs/ENGINEERING.md](docs/ENGINEERING.md).

## Running the app
Needs Node 24 and Google Chrome (the end-to-end tests use the installed Chrome, not a downloaded browser).

```sh
npm install
npm run dev        # the app at http://localhost:5173
npm run check      # every check CI runs, in order
```

The checks one at a time:

| Script | What it checks |
|---|---|
| `npm run lint` | oxlint |
| `npm run typecheck` | strict TypeScript, for the app (`tsconfig.json`) and the config and scripts (`tsconfig.node.json`) |
| `npm run test` | Vitest unit tests; fails if `src/domain/` is below 90% coverage |
| `npm run e2e` | Playwright on a 390x844 phone in Chrome, against the production build |
| `npm run bundle` | builds, then fails if the initial JS is over 200 KB gzipped |

The AI spike and the prototype tests still run from the repo root: `npx tsx spike/ai/run.ts --dry-run`, `node --import tsx --test spike/ai/*.test.ts` and `node prototype/tests/undo.cjs`.

## Licence
MIT. See [LICENSE](LICENSE).
