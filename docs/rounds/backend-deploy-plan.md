# Backend deploy plan: the first Amplify sandbox (for Scott's decision)

**Status:** not deployed. Nothing here has run against AWS. Everything below needs your go-ahead, and you run the commands yourself.
**Builds on:** slice 1 PR 3 (`amplify/`), [ADR 0003 §4.3 and §7](../adr/0003-data-model-and-privacy.md), the [slice 1 proposal](slice-1-proposal.md) (same AWS account, your own domain, SES production access, a £10 budget alert).

**A sandbox is for testing only. No real family data goes into it.** Deleting a sandbox deletes everything in it, including the Cognito user pool, so every sign-in is lost even if the table survives: the data would then belong to nobody who can sign in. Real use comes later, from a permanent branch deployment on your domain. That's a separate decision, with its own plan.

`<DOMAIN>` below is your sending domain, and `sign-in@<DOMAIN>` the From address for sign-in codes. Neither is written in the repo; you pass the address when deploying.

## What a sandbox deploy creates
All in **eu-west-2 (London)**, in one CloudFormation stack named like `amplify-drawer-<you>-sandbox-<hash>`, with nested stacks for auth, data (which has one of its own, for the resolvers) and the function.

| Where | What | Name (Amplify adds a hash) |
|---|---|---|
| auth | Cognito user pool, **Essentials** plan, sign-in by emailed code only, no self-sign-up, codes sent through SES from `sign-in@<DOMAIN>` | `amplifyAuthUserPool…` |
| auth | App client (the choice-based sign-in flow, which offers the emailed code, and refresh; no password flows) | `amplifyAuthUserPoolAppClient…` |
| auth | Identity pool with **no guest access**, and its two IAM roles with **no permissions**. Amplify always makes these; nothing uses them | `amplifyAuthIdentityPool…`, `…authenticatedUserRole…`, `…unauthenticatedUserRole…` |
| data | AppSync GraphQL API: `ideas`, `circles`, `act`, `joinCircle`, signed-in people only | `amplifyData` |
| data | Two small S3 buckets Amplify uses for generated code and schema, with helper Lambdas that empty them on delete, and 4 SSM parameters | `…codegenassets…`, `…modelintrospectionschema…` |
| function | The `drawer-api` Lambda (Node 24, arm64) and its role, which may only get, query, put, update, delete and condition-check items in the one table, and read one person's email or create an invited person in the one user pool | `…drawerapilambda…` |
| function | The DynamoDB table: on-demand, point-in-time recovery on, deletion protection on, TTL on `expiresAt` | `…DrawerTable…` |
| account, once | The CDK bootstrap stack `CDKToolkit` (an S3 bucket, an ECR repository and deploy roles). `ampx` offers to create it on the first deploy | `cdk-hnb659fds-…` |

Done by hand, outside the stack: the SES domain identity, SES production access, your Cognito user, the seed, and the budget alert.

**Deleting the sandbox** (`npx ampx sandbox delete`) removes the user pool and everything else, then stops at the table, because of its deletion protection; the stack is left half-deleted. That's fine for test data: turn deletion protection off in the DynamoDB console and delete again. A branch deploy (later) keeps the table even when its stack goes, but sign-ins would still need the same user pool, which is why real data waits for one.

**Passwords.** People are created with no password; the app can only start Cognito's choice-based sign-in and pick the emailed code; and account recovery is admin-only, so there's no forgot-password route to setting one. What remains, because Cognito insists that PASSWORD stays an allowed first factor: a signed-in person may be able to give themselves a password through Cognito's own ChangePassword call, with their own token, and then use it; and an AWS administrator can set one. Neither reaches anyone else's account.

## What it costs (estimate, five people)
Expected: **under £1 a month, probably pennies.** Nothing charges by the hour while idle except a few MB of storage. Prices are AWS list prices as I understand them in Dec 2026; please check the free tiers on AWS's pricing pages, because those are where I'm least sure.

| Service | Use at family scale | Cost |
|---|---|---|
| Cognito Essentials | 5 monthly active users | £0: the free tier covers 10,000 monthly active users on Lite and Essentials (check it still does) |
| SES | a few hundred sign-in emails | about $0.10 per 1,000 emails, so under 5p. A free tier may cover it in the first year |
| AppSync | about 10,000 requests | $4 per million, about 4p. Free for the first 12 months (250,000 a month) |
| Lambda | about 10,000 calls | £0: always inside the free tier (1M requests a month) |
| DynamoDB on-demand | a few thousand writes, a few MB | pennies. Storage up to 25 GB is free; backups for point-in-time recovery are about $0.20 per GB a month on a few MB |
| S3, CloudWatch Logs, SSM | a few MB | pennies or nothing |
| Route 53 | not used (DNS stays at Cloudflare) | £0 |

The **£10 budget alert** is the safety net for anything I've got wrong.

## DNS records for Cloudflare (SES)
Set every record to **DNS only** (grey cloud), never proxied.

| Type | Name | Value | Why |
|---|---|---|---|
| CNAME | `<token1>._domainkey.<DOMAIN>` | `<token1>.dkim.amazonses.com` | DKIM: proves the mail is from you. SES gives three tokens |
| CNAME | `<token2>._domainkey.<DOMAIN>` | `<token2>.dkim.amazonses.com` | |
| CNAME | `<token3>._domainkey.<DOMAIN>` | `<token3>.dkim.amazonses.com` | |
| MX | `mail.<DOMAIN>` | `feedback-smtp.eu-west-2.amazonses.com`, priority 10 | Custom MAIL FROM, so SPF lines up with your domain |
| TXT | `mail.<DOMAIN>` | `v=spf1 include:amazonses.com ~all` | SPF for that MAIL FROM subdomain; your root SPF isn't touched |
| TXT | `_dmarc.<DOMAIN>` | `v=DMARC1; p=none; rua=mailto:<an address you read>` | Only if the domain has no DMARC record yet; if it has one, keep it |

## The commands, in order
Run these in a normal terminal, from the repo root, with your `drawer` AWS profile. Stop at any error and tell me.

1. **Use the right account and region** for every command that follows:
   ```sh
   export AWS_PROFILE=drawer AWS_REGION=eu-west-2
   ```
2. **Budget alert.** In the AWS console: Billing, then Budgets, then a monthly cost budget of £10 (or about $13 if it only offers dollars), emailing you at 80% and 100%.
3. **Verify the domain in SES:**
   ```sh
   aws sesv2 create-email-identity --email-identity <DOMAIN>
   ```
   It prints three DKIM tokens. Add the three CNAMEs above in Cloudflare. Then:
   ```sh
   aws sesv2 put-email-identity-mail-from-attributes --email-identity <DOMAIN> \
     --mail-from-domain mail.<DOMAIN> --behavior-on-mx-failure USE_DEFAULT_VALUE
   ```
   Add the MX and TXT records for `mail.<DOMAIN>` (and DMARC if needed). Repeat this until it says `"VerifiedForSendingStatus": true` (minutes to hours):
   ```sh
   aws sesv2 get-email-identity --email-identity <DOMAIN>
   ```
4. **Ask for SES production access**, so codes reach anyone, not only verified addresses. AWS answers within about a day:
   ```sh
   aws sesv2 put-account-details --production-access-enabled --mail-type TRANSACTIONAL \
     --website-url https://<DOMAIN> --contact-language EN \
     --use-case-description "Sign-in codes for a private family app with about five users, all invited by the owner. No marketing mail."
   ```
   Until it's granted you can still test with your own address: `aws sesv2 create-email-identity --email-identity <your address>` and click the link it sends.
5. **Deploy the sandbox.** The first time, it offers to bootstrap CDK in the account; say yes.
   ```sh
   DRAWER_MAIL_FROM=sign-in@<DOMAIN> npx ampx sandbox --once
   ```
   `--once` deploys and exits rather than watching for changes. It writes `amplify_outputs.json` (git ignores it). Its `auth.user_pool_id` is the pool for the next step.
6. **Create your sign-in, with no password** (AWS's docs say Cognito confirms passwordless users straight away). `SUPPRESS` stops Cognito's welcome email:
   ```sh
   aws cognito-idp admin-create-user --user-pool-id <user_pool_id> --username <your email> \
     --user-attributes Name=email,Value=<your email> Name=email_verified,Value=true --message-action SUPPRESS
   ```
   Note the `sub` attribute in what it prints.
7. **Seed Home** with you as its first Member, test data only. It reads the table's name from `amplify_outputs.json` (written by step 5), so run it from the repo root. It refuses to run a second time, for anyone ("Home is already seeded"):
   ```sh
   npx tsx amplify/seed-home.ts --sub <sub> --name Scott
   ```
8. **Optional check that codes arrive**, before PR 4 adds the sign-in screen:
   ```sh
   aws cognito-idp initiate-auth --auth-flow USER_AUTH --client-id <user_pool_client_id from amplify_outputs.json> \
     --auth-parameters USERNAME=<your email>,PREFERRED_CHALLENGE=EMAIL_OTP
   ```
   An email from `sign-in@<DOMAIN>` with a code should arrive within a minute.

## What I couldn't check without AWS
- That AppSync accepts the schema and the deploy completes (the templates synthesise cleanly offline, in both sandbox and branch mode).
- That Cognito accepts the Essentials plan plus SES on a domain identity (`SourceArn` points at `<DOMAIN>`, not the address), and that the code email arrives.
- That the AppSync request reaches the Lambda in the shape the handler reads (`fieldName`, `arguments`, `identity.sub`). The shape is taken from Amplify's generated resolver, and `act` accepts its command either as JSON text or as an object.
- That the handler's DynamoDB reads and transactions behave as the tests' stand-in client does.
- That a user created by `admin-create-user` without a password is confirmed straight away and can sign in by code. AWS's docs say so; I haven't tried it.
- Whether Cognito's ChangePassword lets a passwordless user set a first password (see Passwords above).
- The prices and free tiers above.

## The test front end on the internet (15 Dec 2026)
So people can try the sandbox on their own phones, anywhere, the built app is served by **Amplify Hosting** at `https://test.drawer.<DOMAIN>`. It's still the sandbox: test data only. It isn't linked to GitHub, so a merge doesn't update it.

- One Amplify app (`drawer-test`, eu-west-2), branch `main`, manual deploys. Amplify issues and renews the certificate (ACM); Cloudflare holds two DNS-only CNAMEs: the certificate's validation record and `test.drawer` → the app's CloudFront name.
- **To update it** after a merge (the build bakes in `amplify_outputs.json`, so it targets whichever sandbox you last deployed):
  ```sh
  npm run build && (cd dist && zip -qr /tmp/drawer-test.zip .)
  read JOB URL <<< $(aws amplify create-deployment --app-id <APP_ID> --branch-name main --query '[jobId,zipUploadUrl]' --output text)
  curl -T /tmp/drawer-test.zip -H "Content-Type: application/zip" "$URL"
  aws amplify start-deployment --app-id <APP_ID> --branch-name main --job-id $JOB
  ```
- Real use needs the permanent branch deploy from `main` (its own user pool, deploys on merge). That's a separate plan.
