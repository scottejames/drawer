# Production plan: Drawer for real use (decided)

**Status:** **Decided by the owner, 18 Dec 2026**: production now, before slice 4 ("I need to use it for real"), with every answer below as recommended.
**Builds on:** [`backend-deploy-plan.md`](backend-deploy-plan.md) (the sandbox and the test site), [ADR 0003 §4.3 and §7](../adr/0003-data-model-and-privacy.md) (the table and sign-in), P18 (the AWS way).
**Order:** the line-model reset (#95) merges first, so production starts on the current model and no saved line ever needs migrating from 3a.

## What gets created
A permanent **Amplify branch deployment of `main`**, separate from the sandbox in every way:
- **Its own Cognito user pool**, so real sign-ins never mix with test ones. Same settings as the sandbox: email code only, no self-sign-up, answers alike for unknown emails.
- **Its own DynamoDB table**: on-demand, point-in-time recovery on (35 days), deletion protection on, kept if the stack is deleted (all already in `amplify/backend.ts`; a branch deploy, unlike a sandbox, honours "kept").
- **Its own AppSync API and Lambda**, the same code as the test site.
- **The web app**, served by Amplify Hosting from the same build, at **`drawer.<DOMAIN>`** (the owner, 18 Dec). To free that name, the test inbox moved to `inbox.drawer.<DOMAIN>` and the test site's certificate to `test.drawer.<DOMAIN>` on its own (done 18 Dec).
- **Sign-in emails** from the already verified SES domain `drawer.<DOMAIN>`; SES production access is already on.
- **The seed:** `amplify/seed-home.ts` run once against the new table, making Home with the owner as its first Member. Everyone else joins by invite, from the app.

## How it's deployed
- The Amplify app is linked to the GitHub repo, **building `main` only**. A merge to `main` is the owner's act, so **merging is the word to deploy**. Nothing else deploys to production: no sandbox command, no manual upload.
- The sandbox and the test site carry on as now, for testing first. Claude may still deploy those freely; never production.

## Defending the data (new rules, from the day it holds real data)
Added to `docs/ENGINEERING.md` and the `reviewer`'s checklist:
1. **Schema changes are additive.** New optional fields and new item kinds only. Nothing already stored is renamed, removed or reshaped by a deploy.
2. **Anything that changes stored data is a migration**: a script in the repo, idempotent, with a test, run first on a copy (restored from point-in-time recovery into a scratch table), then on production with the owner's word. The PR says "migration needed" in its title.
3. **Old items must still read.** Code that reads an item copes with every shape production has ever stored (a field missing means its old default), and a test shows it.
4. **A second copy**: a weekly DynamoDB export to S3 (eu-west-2, versioned, private, 90-day expiry), on top of point-in-time recovery. A scheduled export, not our own code (P18).
   - **How it works:** an EventBridge Scheduler schedule, every Sunday at 03:00 Europe/London, calls DynamoDB's ExportTableToPointInTime directly (no Lambda), writing DynamoDB JSON into a bucket beside the table, under `AWSDynamoDB/<export id>/`. The bucket blocks public access, takes SSL only, is S3-encrypted and versioned, and is kept if the stack is deleted. Each file goes about 91 days after it's written: it expires at 90 days, and versioning keeps it one more day. The schedule's role may only export this table and write files into this bucket.
   - **Production only:** it's made when Amplify deploys a branch (`ampx pipeline-deploy`), never in a sandbox.
   - **Where it is:** for the restore drill, the DynamoDB console's Exports list (or `aws dynamodb list-exports`) shows each export with its bucket and folder. The bucket's name is also the root stack's `DrawerExportBucket` output. It's not in `amplify_outputs.json`, so the web app never carries it.
5. **Restore drill** once, before anyone else joins: restore production's table to a scratch table and read it with the app.
6. **The sandbox's test data stays fake.** Nothing is copied from production to test.

## Using it before slice 4
Slice 4 brings privacy (Just me, Only for). Until then everyone in Home sees every Project, so: the owner and Jo, for things both can see. No presents or surprises until slice 4.

## Cost
At family scale, a few pounds a month at most (DynamoDB on-demand, Lambda, AppSync, Cognito Essentials for a handful of people, Amplify Hosting builds). The existing £10 budget alert covers the account.

## Decided (the owner, 18 Dec 2026)
1. **Address:** `drawer.<DOMAIN>`.
2. **Deploy on merge to `main`:** merging is the word.
3. **Weekly export to S3** as the second copy, kept 90 days.
4. **Who first:** the owner alone for a few days, then Jo, after the restore drill.
