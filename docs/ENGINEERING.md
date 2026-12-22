# Engineering guidelines

Rules for writing Drawer's production code (stage 2 onwards). These are rules to follow, not a history. Adapted from the `CODING_GUIDELINES.md` of an earlier project of Scott's on the same stack. When a real bug or review finding shows a missing rule, add it here in the same change.

The prototype in `prototype/` is exempt; it's throwaway.

## 0. Stack (ADR 0002)
- React 19 + TypeScript (strict) + Vite, installable as a web app.
- AWS Amplify Gen2: Cognito (passwordless email one-time code, sent through SES), Data (AppSync + DynamoDB), Lambda functions, S3 for photos. Region eu-west-2.
- Anthropic SDK, **server-side only** (in a Lambda).
- Vitest + React Testing Library + Playwright. oxlint.
- **Prefer the AWS way (P18).** Before adding a dependency or writing a feature ourselves, use the managed AWS service if one does the job (Cognito, SES, S3, KMS). A deviation needs a stated reason in an ADR.

## 1. Shape of the code
- **Domain core (`src/domain/`)**: pure TypeScript, no React and no AWS imports. It holds every rule that must be exactly right: privacy (Only for), the next step (`pinnedLineId`), the "for you" count, inferring a line's kind, taking back, Combine, Retiring, the AI cost cap. Tested exhaustively.
- **Edges are thin.** React components and Amplify handlers translate between the outside world and the domain core, and contain no business rules.
- **Glossary words everywhere.** Types, functions, files and tests use the words in `GLOSSARY.md` (`Idea` for something captured, `Project`, `Note` for one entry in a Project's Notes, `Member` not `User`, and a line of kind `tick` or `date`: there is no `Step` or `KeyDate` type). Internal terms (Thing, Suggestion, Fact, Activity, Person) are fine in code but never on screen. A new concept gets a glossary entry first.
- **Deep modules.** A small interface over a lot of behaviour. Don't split a module just to make files shorter.
- **Server enforces privacy.** "Only for" is applied in the data access rules and the Lambda layer, never only by hiding things in the UI.

## 2. General principles
- **The smallest thing that solves the named problem.** No speculative options, no config nobody asked for, no abstraction for a second use that doesn't exist yet.
- **Write for the next reader.** Readable top to bottom without a debugger.
- **Comments explain why, never what.**
- **DRY is about knowledge, not text.** Code that looks alike but changes for different reasons stays separate.
- **SOLID, adapted to functions and modules:** one reason to change; extend rather than edit call sites; implementations of a shape must be swappable; depend on the narrowest shape; components depend on hooks, not on `fetch` or the Amplify client.

## 3. Slop rules
Each one is checked by the slop-hunter agent. Breaking one needs a stated reason in the PR.
1. Prototype code is never copied into the real app.
2. Every new dependency has one line of justification in the PR description, including why the AWS service doesn't do it (P18).
3. No `utils`, `helpers` or `common` dumping grounds. Code lives with the concept it serves.
4. No comments that restate the code.
5. No dead code, no commented-out code, and no `TODO` without a matching task.
6. No abstraction until there's a second real use.
7. No defensive checks inside trusted code. Validate at the boundary (handler input, AI output, storage reads), and trust typed internal calls.
8. No test that can't fail. Break the code, watch the test go red, then restore it.
9. Glossary words for every name.
10. No AI where software would do (principle 14). Dates, ordering, permissions and money are plain code.
11. No silently swallowed errors: an empty `catch {}` needs a comment saying why.
12. No `any`, no non-null `!` without a reason, and no relaxing tsconfig to get rid of an error.
13. No two tests in a file that check the same thing. Make them one `test.each`, or cut one.
14. One function for each value worked out from the same source (such as seconds from a server time). Rule 6 covers abstractions; this covers repeated sums.
15. One rule, one function: a business rule (who can undo, what counts as past) is written once and called, never re-worked where it's used.
16. A test lives in the file for the function it can break, so a failure says where to look.
17. Every export has an importer outside its own file (tests aside). Nothing is made public just in case.
18. A placeholder throws an error naming the PR that replaces it.
19. A rule written as a window of days (a "was" or an Undo that lasts till the end of tomorrow) has one function. Don't redo the sum where it's shown.
20. Comments say what the code does, or why in terms of the code. Who decided it, which review or check found it, and dates belong in the ADRs, round files and CHANGELOG, not in source. (Tests may name the real moment they replay.)

*Rules 15–19 adopted by Scott, 17 Dec 2026 (#39), from slop-hunter's proposals; rule 20 by Scott, 18 Dec 2026 (#95).*

## 4. React and TypeScript
- Strict mode, always (`noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`).
- Function components and hooks only.
- Optimistic local update, then reconcile with the server, for writes.
- Guard double-submission with a `useRef` set on the first line of the handler.
- Correct ARIA roles. Query in tests by role and label.
- A context does one job, and its hook throws outside its provider.

### Buttons and words (Scott, 16 Dec)
- **Anything that changes something is a button; anything that navigates or gets you out stays a word** (`.link`: ‹ Projects, Go to Ideas, Invite, Sign out, Use a different email, Not now, Close, Cancel).
- One filled main action per screen (`.btn-primary`: Add, Sign in, Join). Every other action is outlined (`.btn .btn-secondary`): Bring back, Archive, Change, Drop, Undo that change, Add again, Try again (on joining too), and "+ Add a line" full width under the lines. A plain `.btn` with no `.btn-secondary` isn't used. Archive isn't red: it can always be undone.
- An outlined button's edge is #828c84, at least 3:1 against the card, so it shows on a bright phone.
- A compact button (`.btn-compact`) is one row tall (`--row-tap`: 44 px, 32 px with a mouse and no touch screen), narrow, its words on one line and apart from the words before it, so a row doesn't grow; a row keeps 12 px between it and the card's edge. That's every `.btn-compact`, on a row or not: Bring back, Undo, Undo adding it, Change, Plain, No date, Try again, Ideas' Add again and Bring back, and Archive.
- A Project's lines are a compact list: each line is one row tall (`--row-tap`), with no gap between lines, so the row is the tap. 32 px applies only when the main pointer is fine and no pointer is coarse (`pointer: fine`, then `any-pointer: coarse` puts back 44 px); `--tap` (48 px) stays for other buttons.
- One column: 480 px wide on a phone, 760 px from 700 px wide up. One column for now (the round-10 desk view had two panes; not built yet).

## 5. Amplify Gen2
- **No `a.model()` tables** ([MODEL](MODEL.md) §6, option A). All data access goes through the one `drawer-api` Lambda and one CDK table defined in the function's stack; the nightly clean-up's `sweeper` Lambda only finds, reads and erases (MODEL §7). User-pool auth only; no API key, IAM or identity-pool access to the API, table or bucket. Amplify always adds an identity pool and an IAM mode on the API: keep the pool without guest access and its roles without permissions, treat a caller without a user-pool `sub` as nobody, and pin both with CDK assertion tests (`amplify/backend.test.ts`).
- Every custom operation is `allow.authenticated()`; the handler checks Circle membership, then applies the domain visibility filter. The two exceptions are `joinCircle` and `invitedTo`, which are authorised by a working invite for the signed-in, verified email instead (ADR 0003 §4.3, "Joining a Circle"); `invitedTo` returns only each Circle's own item (its id and name), never its Members.
- Writes are one `act` command, validated at the boundary, written in one transaction with conditions on the fields it changes. Arrays change one element at a time.
  - The one exception is `linkTitle` ([MODEL](MODEL.md) §6.1). It writes a server-owned field, a bare link's title, with no activity. It's still one transaction with ConditionChecks: the caller is a Member, the page is live, and the line is unchanged.
  - The other is the nightly clean-up (`sweeper`, [MODEL](MODEL.md) §7), which nobody calls, so there's no Member to check and no activity to write. Each erase is held to what it read instead: the line still has its `dropped` or `ended` mark at the same time, a paste's or a move's `lineIds` still names the line at that place (its `REMOVE #lineIds[i]` changes one element; for a move, `#moved[i]` goes in the same update, so the move's keys stay paired with its lines), and an Idea is gone or still `added`. It writes in turns of 100 items, the line and its conditions first; the actions' deletes come last, with no condition, so writing them again is harmless. Its role is narrowed with IAM conditions: a Scan with `dynamodb:Select` and `dynamodb:Attributes`, the rest with `dynamodb:LeadingKeys`. An Attributes list must name the table's key attributes (`PK` and `SK`) as well as the ones the request names, because DynamoDB counts the keys as read: without `PK`, every Scan is refused. Any failure, including not being able to list the Circles, logs one line starting `clean-up failed` with the error's name only.
- Amplify operations **resolve** with `{ data: null, errors }` on server errors. Every save goes through one save-watcher that surfaces failures: "Not saved yet. Check your connection." with Try again, kept in sight under the tabs, and sent again by itself, under the same id, when the phone comes back online or back to the app (household check, 16 Dec). Test mocks use that shape.
- Client-generated UUIDv7 ids on create ([MODEL](MODEL.md) §2), for optimistic updates and idempotent retries; the command id is the activity id.
- Plain string fields over GraphQL enums for values that may change.
- Secrets only as Amplify secrets, injected into Lambdas. Nothing secret in `import.meta.env`.

## 6. AI
- All AI calls go through **one interface** in the domain core, which the Lambda implements. Tests use a fake.
- AI output is untrusted input: parse and validate it, and render it as plain text.
- AI only ever creates **Suggestions**. Nothing it returns becomes a `Fact` (Info on screen) without a Member accepting it ("Looks right").
- Every call logs its token cost. The cost cap is enforced in code before the call.
- The **eval set** (`evals/`, about 30 cases) is run whenever a prompt changes, not in CI.
- The app must pass its end-to-end tests with the AI switched off.

## 7. Testing
- Test-first: red, green, refactor.
- Test behaviour, not implementation (query by role, label or visible text).
- Use real providers; mock only the network and auth edges.
- A race guard gets a test that reproduces the race.
- Every bug fix comes with a test that fails on the old code.
- Prove each new test can fail.
- **Domain core: ≥90% line and branch coverage.** No coverage target for the UI layers.
- Playwright end-to-end tests cover the phone's actions (spec §5), plus privacy (a private item never reaches a Member it isn't Only for, including one who joined later).

## 8. Errors and security
- A user-initiated action that fails shows a plain-language error. Never only a console log.
- A screen never says "nothing here" before its data has loaded.
- No `dangerouslySetInnerHTML`.
- Treat AI output, storage, URL params and uploads as untrusted.
- **The repo is public:** no secrets, no real personal data, and no real family details in code, fixtures or docs.

## 8a. Production data (from 18 Dec 2026)
Production holds real family data ([`rounds/prod-deploy-plan.md`](rounds/prod-deploy-plan.md)). A merge to `main` deploys it, so every PR must be safe to deploy onto what's stored.
- **Schema changes are additive:** new optional fields and new item kinds only. Nothing already stored is renamed, removed or reshaped by a deploy.
- **Old items still read:** code that reads an item copes with every shape production has ever stored; a missing field means its old default, and a test shows it.
- **Newer items don't break older code:** after a rollback the table can hold a later version's items and actions. Reads of a whole page, list or Circle leave out kinds they don't know. A PR that adds a kind says what the version before it does with one.
- **Changing stored data is a migration:** a script in the repo, idempotent, with a test, run first on a copy (a point-in-time restore into a scratch table), then on production with the owner's word. The PR title says "migration needed", and the PR merges only after the migration has run, or the code copes with both shapes.
- **Nothing is copied from production to the sandbox or the test site.** Test data stays made up.
- **Only a merge to `main` deploys production.** No sandbox command, manual upload or console edit touches it.
- **`main` is always fit to deploy.** Fixes and features run side by side, by these rules:
  - **A production bug fix** is a small PR straight off `main`, with a test that fails without it. It goes ahead of feature work.
  - **A feature slice** is built on its own branch and worktree, and tried on the sandbox and test site. It merges only when the whole slice is finished and tested; there are no half-built features behind switches. `main` is merged into it as fixes land.
  - **One feature slice in progress at a time.**
  - **A report says which site it came from:** `drawer.<DOMAIN>` (production) or `test.drawer.<DOMAIN>` (the test site).

## 9. Pull requests and CI
- **One vertical slice per PR, at most about 400 changed lines excluding tests.** Bigger means split.
- CI (GitHub Actions) blocks a merge unless all of these pass:
  - oxlint
  - strict typecheck
  - unit tests with domain-core coverage ≥90%
  - Playwright end-to-end tests
  - initial JS bundle ≤200 KB gzipped
- main is protected: PRs only, CI green, signed commits. **Only Scott merges.**

## 10. Agent rules
The order for every PR:
1. **builder** writes it test-first.
2. **reviewer** (read-only) checks it against the spec, this doc and the glossary.
3. **slop-hunter** (read-only) proposes cuts against §3.
4. builder fixes the findings.
5. **Scott** reads the tests and interfaces, then merges.
6. **Live check, before Scott tries anything** (after the sandbox and the test site are updated): the lead runs every live check the reviewer listed as owed, then the `household` agent (two or more people, real sign-in, the twists in its brief) and the `ui-tester`, on the hosted test site. Scott is the backstop, not the tester: nothing goes to him until this passes or its failures are fixed (Scott, 15 Dec 2026).

- No agent merges, pushes to main, deploys or touches AWS without Scott's explicit OK in that round.
- Agents copy the patterns of **slice 1**, which Scott pairs on. If a pattern seems wrong, raise it; don't quietly invent a variation.
- Every round report and PR description includes a **"calls I made without you"** section.
- Every slice proposal lists its **real moments**: the designed path plus the off-path ones (another order, another device, no link, two people at once, an email with no account). The reviewer checks each has a test, and the live check plays them.
