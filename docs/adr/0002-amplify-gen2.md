# 0002: Reuse the stack of an earlier project (Amplify Gen2)

**Status:** accepted (Scott, 2026-12-14). Fills in the "exact AWS services" left open in ADR 0001.
**Refined by:** [ADR 0003](0003-data-model-and-privacy.md) §4.2 and §4.3 (option A: one API Lambda, one CDK table, no `a.model()` tables).

## Decision
React 19 + strict TypeScript + Vite on AWS Amplify Gen2 (Cognito passwordless email sign-in, AppSync/DynamoDB, Lambda, S3), with the Anthropic SDK in a Lambda, and Vitest, Testing Library, Playwright and oxlint for verification.

## Why
- It's the stack Scott already runs in an earlier project, so it follows the "consistent across machines" rule. Its guidelines already record Amplify's traps (errors that resolve rather than reject; authMode defaults).
- Cognito's passwordless email sign-in covers the no-passwords decision (Q25). Its native option is an emailed one-time code, not a magic link; Scott chose the code (ADR 0003 question 3, 14 Dec).

## Alternatives considered
- Hand-built CDK (API Gateway + Lambda + DynamoDB): more control, much more plumbing.
- SST or Next.js on AWS: no existing pattern for these in Scott's projects.

## Consequences
- The "Only for" privacy rule (first called "hidden from") needs custom authorization (Lambda resolvers or a filtered access layer), because it's finer-grained than Amplify's owner and group rules. It's designed in the data-model ADR, [ADR 0003](0003-data-model-and-privacy.md) (accepted 14 Dec).
