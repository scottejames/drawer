# Proposal: slice 1, the walking skeleton's first slice (for Scott's decision)

**Status:** go-ahead from Scott, 15 Dec 2026, with the answers below. PR 1 is merged.
**Builds on:** ADR 0001 to 0006 (all accepted; see the [ADR index](../adr/README.md)), `docs/ENGINEERING.md`, spec §11 stage 2.

## What slice 1 is for
It proves the whole server pattern on the smallest surface, so every later slice copies it (ENGINEERING §10). ADR 0003 §9 already names the scope:

> Lambda, command, activity, take back and privacy filter, with Circle, Member (and its `PERSON#` item), Invite, Idea (visible only to its author), Delete and taking a Delete back.

**What you can do at the end:** sign in with an emailed code, add Ideas on your phone, delete one and undo it, invite Jo, and prove that Jo can't see your Ideas. There's no Undo of capturing an Idea; Delete has Undo (Scott, 15 Dec).

**Not in slice 1:** Projects, lines, Only for, Notes, Ask, AI, photos. Projects with pages of lines (ADRs 0004 and 0005, Just me, list items) are slice 2.

## The PRs (each ≤ about 400 lines excluding tests, ENGINEERING §9)
1. **Scaffold and CI (no AWS):** Vite + React 19 + strict TypeScript, oxlint, Vitest, Playwright, the bundle-size check, GitHub Actions. Removes the spike-only `package.json` setup.
2. **Domain core (pure, no AWS):** the command shape (`{ id, type, … }`), the activity record with before-images, `takeBack`, `visibility` for Ideas, and Circle/Member/Person/Idea types. ≥90% coverage, property test: no view for a Member contains another Member's Idea. **This is the PR Scott pairs on.**
   - It includes ADR 0006 D2's take-back condition (what this activity wrote must still be there) and D4's Idea Delete via `state`.
   - The command and result shape, and who may take an action back (ADR review G2 and G3), are drafted in PR 2 for Scott's pairing review, not settled in an ADR first.
3. **Backend in an Amplify sandbox:** Cognito passwordless email code via SES, the `drawer-api` Lambda, the one CDK table in the function's stack, the membership check (a Member item with no `leftAt`), `act` plus `ideas` query, conditional writes, idempotent retries in the order of ADR 0003 §4.3, CDK assertion that no identity-pool role reaches data. No self-sign-up: Scott's one-off seed creates Home and his Member, and a signed-in person with no membership sees "Ask someone for an invite".
4. **Ideas tab and sign-in UI:** capture one sentence, list your Ideas, Delete with Undo, save-watcher and plain errors.
5. **Invite and second Member:** invite by link (`INVITE#` with TTL, carrying `circleId`; any Member can invite; single-use, and only for the email it was sent to), join with a name unique in the Circle, and the Playwright privacy test: Jo signs in and sees none of Sam's Ideas, by list, guessed id or "not found" difference.

Before PR 1: update ENGINEERING §5 for option A (no `a.model()` tables, all access through `drawer-api`), as ADR 0003 §9 already says. One small docs commit. *Done.* Before PR 2: the ADR clean-up after the ADR review (15 Dec).

## What "pairing on slice 1" means (proposed)
- The builder drafts PR 2's types and the first tests; you read them **before** any implementation is written and change the names or shapes you don't like. That's the pattern every agent copies afterwards.
- For every PR you read the tests and the interfaces, then merge (ENGINEERING §10). You don't need to read the plumbing.

## What it needs from you
| Need | Why | Proposed |
|---|---|---|
| A GitHub repo | CI and protected main (ENGINEERING §9). The repo is local only today. CI only blocks a merge once main's protection requires the `check` job, so that is set up with the repo | Public repo `drawer` under your account (protected branches need public, or GitHub Pro for private); history checked for real names and secrets first; pushed only when you ask |
| An AWS account and profile | Amplify sandbox and later deploys | Your existing account, a `drawer` profile, eu-west-2 |
| An SES sending address | Sign-in codes | A verified address on a domain you own; SES stays in sandbox mode (only verified recipients) for the family trial |
| A budget alert | Catch surprises | AWS Budgets alert at £10/month |

## Cost
- **AWS at family scale:** Lambda, DynamoDB on-demand, SES and S3 should cost pennies a month; Cognito's passwordless sign-in needs its Essentials plan, expected to sit in the free tier at five users (confirm in PR 3). The £10 alert is the safety net.
- **Claude Code tokens:** the main cost. Builder and reviewer run on Opus, slop-hunter on Sonnet (cheaper agent team, 15 Dec).

## Questions for Scott
1. **Scope:** slice 1 as above (Ideas, Invite, activity and Undo; no Projects), as ADR 0003 §9 says?
2. **Pairing:** you review PR 2's types and tests before implementation, then tests and interfaces on every PR?
3. **GitHub:** create a public repo and push the existing history (needs your explicit go, in that turn)?
4. **AWS and SES:** which account, and which sending address and domain?
5. **Timing:** start PRs 1 and 2 (no AWS, no design risk) while you and Jo try round 10, and hold PR 3 onwards until the trial passes?

## Scott's answers (15 Dec 2026)
1. **Scope:** yes, as above.
2. **Pairing:** yes. Scott reviews PR 2's types and tests first, before any implementation.
3. **GitHub:** public repo `scottejames/drawer`; PR 1 is merged.
4. **AWS and SES:** the same AWS account; hosted on a domain Scott owns. SES production access is requested at PR 3 (not sandbox mode).
5. **Timing:** PRs 1 and 2 go ahead during the round 10 trial.

## Calls I made without you
- Split slice 1 into five PRs to stay under the 400-line limit.
- Put Projects and pages of lines in slice 2, not slice 1, because ADR 0003 §9 scoped slice 1 to Ideas.
- Proposed SES sandbox mode for the trial, which avoids a production-access request until more people join. *(Scott chose production access, requested at PR 3.)*
