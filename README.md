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

Each check is also its own script in [package.json](package.json) (`lint`, `typecheck`, `test`, `e2e`, `bundle`); the limits they enforce are in [ENGINEERING §9](docs/ENGINEERING.md#9-pull-requests-and-ci).

The AI spike has its own dependencies (`npm install --prefix spike/ai`). It and the prototype tests run from the repo root: `npx tsx spike/ai/run.ts --dry-run`, `node --import tsx --test spike/ai/*.test.ts` and `node prototype/tests/undo.cjs`.

## Licence
MIT. See [LICENSE](LICENSE).
