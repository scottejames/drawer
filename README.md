# Drawer

A shared family "drawer": capture needs in one sentence, always see the next small step with everything needed to do it, and remember what the family learns.

- Spec: [docs/SPEC.md](docs/SPEC.md)
- Words: [GLOSSARY.md](GLOSSARY.md)
- Design principles: [docs/PRINCIPLES.md](docs/PRINCIPLES.md)
- Simulated-user scenarios: [docs/SCENARIOS.md](docs/SCENARIOS.md)
- Open questions: [docs/OPEN-QUESTIONS.md](docs/OPEN-QUESTIONS.md)
- Open bugs, decisions and parked ideas: [GitHub issues](https://github.com/scottejames/drawer/issues)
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

## The backend
`amplify/` is the AWS Amplify Gen2 backend: Cognito sign-in by emailed code, the AppSync API, the `drawer-api` Lambda (`amplify/functions/drawer-api/`) and its DynamoDB table. Its tests run with the rest in `npm run test`, offline: the handler against an in-memory store, and the CDK templates synthesised locally and checked (`amplify/backend.test.ts`). No test touches AWS.

**Deploying needs Scott's go-ahead, every time.** What a deploy creates, what it costs, the DNS records and the commands are in [docs/rounds/backend-deploy-plan.md](docs/rounds/backend-deploy-plan.md). Deploying needs `DRAWER_MAIL_FROM` set to the From address for sign-in codes ([.env.example](.env.example)).

There's no self-sign-up. After the first deploy, Scott creates his own Cognito user and runs the one-off seed, from the repo root, which makes the Home Circle with him as its first Member. It reads the table from `amplify_outputs.json` and refuses a second run:

```sh
npx tsx amplify/seed-home.ts --sub <your Cognito sub> --name <your name in Home>
```

A sandbox is for testing only; no real family data goes into one (see the deploy plan).

Everyone else joins by invite: any Member taps **Invite**, types the person's email, and sends them the link the app shows (Drawer sends no invite email). Making the invite lets that email sign in; the person opens the link, signs in with that email, and picks their name.

## Try it locally
The app reads the backend's settings from `amplify_outputs.json` in the repo root, which a sandbox deploy writes (git ignores it). With a sandbox deployed and seeded (the deploy plan, steps 5 to 7):

```sh
npm run dev -- --host   # also serves on your network, so a phone on the same Wi-Fi can open it
```

Open the "Network" address Vite prints, on your phone or laptop, and sign in with the email you seeded: a code arrives by email. Anyone signed in without a Circle sees the Circles their email is invited to, or "Ask someone for an invite". A build made without `amplify_outputs.json` (as in CI) only says it can't reach the Drawer.

To try invites, sign in as yourself, tap **Invite**, and invite a second address you can read. Open the link in a private window (or another phone), sign in with that address, pick a name, and check that none of your Ideas show. Or skip the link: sign in as that address on another phone, where "You're invited to Home" offers **Join Home**.

The end-to-end tests never touch AWS: Playwright builds the app with `--mode e2e`, which swaps in an in-memory fake (`src/fake-backend.ts`; sign in as `sam@example.com` or `kit@example.com` with the code `12345678`, or as any address Sam has invited).

## Other code
The AI spike has its own dependencies (`npm install --prefix spike/ai`). It and the prototype tests run from the repo root: `npx tsx spike/ai/run.ts --dry-run`, `node --import tsx --test spike/ai/*.test.ts` and `node prototype/tests/undo.cjs`.

## Licence
MIT. See [LICENSE](LICENSE).
