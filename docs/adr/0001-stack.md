# 0001: Installable web app on AWS serverless, with Claude for AI

**Status:** accepted (Scott, 2026-12-14)
**Amended by:** [ADR 0006](0006-reconcile-0003-with-lines.md) D7 (15 Dec): AI doesn't structure a page.

## Decision
- **One installable web app (PWA)** serves both phone and desktop, with layouts for each.
- **AWS serverless** hosting in a UK/EU region (London, eu-west-2): static front end, API functions, a managed database, object storage for photos, and encryption at rest throughout.
- **Claude API** for research, answering Asks and Suggestions. A line's meaning is inferred by plain code ([ADR 0005](0005-meaning-inferred-at-entry.md)); wording changed by [ADR 0006](0006-reconcile-0003-with-lines.md) D7.

## Why
- A web app avoids app stores and a second codebase. It installs to the phone home screen, and voice dictation comes from the phone keyboard.
- Serverless costs almost nothing when idle, which fits a single family's usage, and Scott leaned towards AWS.
- Claude handles messy text, photos and web research well.

## Alternatives considered
- **Native phone apps**: better offline use and notifications, but two codebases plus app store overhead. Worth revisiting only if the PWA proves too limited (for example, iOS push notifications).
- **Self-hosting on forge**: free and private, but family members away from home need it to be reliable, and keeping it up becomes Scott's job.

## Consequences
- iOS web push needs the app installed to the home screen. That's acceptable, since push is used only for Date heads-ups.
- Exact AWS services (database choice, auth provider) will be chosen in stage 2, once the prototype has settled the data shape.
