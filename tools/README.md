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
