# 0002: Reuse the stack of an earlier project (Amplify Gen2)

**Status:** accepted (Scott, 2026-12-14). Fills in the "exact AWS services" left open in ADR 0001.

## Decision
React 19 + strict TypeScript + Vite on AWS Amplify Gen2 (Cognito passwordless email sign-in, AppSync/DynamoDB, Lambda, S3), with the Anthropic SDK in a Lambda, and Vitest, Testing Library, Playwright and oxlint for verification.

## Why
- It's the stack Scott already runs in an earlier project, so it follows the "consistent across machines" rule. Its guidelines already record Amplify's traps (errors that resolve rather than reject; authMode defaults).
- Cognito's passwordless email sign-in covers the magic-link decision (Q25).

## Alternatives considered
- Hand-built CDK (API Gateway + Lambda + DynamoDB): more control, much more plumbing.
- SST or Next.js on AWS: no existing pattern for these in Scott's projects.

## Consequences
- The "hidden from" privacy rule needs custom authorization (Lambda resolvers or a filtered access layer), because it's finer-grained than Amplify's owner and group rules. It's designed in the data-model ADR that Scott approves before slice 1.
