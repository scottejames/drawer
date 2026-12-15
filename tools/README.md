# Tools

## Driving the prototype with Playwright
Playwright is a dev dependency; it uses the installed Google Chrome (no browser download).

```js
// run with: node .sim-output/<you>/step1.mjs  (from the repo root)
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await page.goto('file://' + process.cwd() + '/prototype/index.html?v=a');
await page.screenshot({ path: '.sim-output/you/01-home.png' });
await page.getByTestId('capture-input').fill('car light thing');
await browser.close();
```

State persists between runs only if you reuse a context with `storageState`. For a multi-step scenario, keep one script per scenario and screenshot after each action.

## Reading a sign-in code (live tests on the hosted sandbox)
Mail to the test mail domain lands in an S3 bucket through SES receiving and is deleted after 7 days. `tools/sign-in-code.sh <address> [wait-seconds]` prints the newest 8-digit code sent to that address in the last 10 minutes. It needs AWS credentials and `DRAWER_TEST_INBOX` set to the bucket name (the lead has it). Use test addresses only (`sam.test@…`, `jo.test@…`), never a real person's.
