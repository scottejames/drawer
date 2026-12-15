// Regression test (principle 20, nothing moves under the person): a note or a tick must not jump the page.
// Run from the repo root: node prototype/tests/scroll.cjs [folder]   (folder defaults to prototype/)
// Desk view scrolls its right pane; phone view scrolls the window. Both must stay within 50 px.
// Exits 1 on a jump. The note and tick cases fail on .sim-output/r9-snapshot (desk); the add-at-the-end case fails on
// .sim-output/r10a-snapshot; all pass on the current code.
const path = require('path');
const { chromium } = require(process.cwd() + '/node_modules/playwright');
const base = 'file://' + path.resolve(process.argv[2] || 'prototype', 'index.html');
const fails = [];
function check(ok, what) { console.log((ok ? 'pass: ' : 'FAIL: ') + what); if (!ok) fails.push(what); }

// Acts without Playwright's own scrolling: sets the value and submits, or clicks in the page.
const addNote = p => p.evaluate(() => { document.getElementById('note-input').value = 'Kit wants the scarf in blue'; document.querySelector('[data-form="note"]').requestSubmit(); });
const tickOne = p => p.evaluate(() => document.querySelector('.ln-tick:not(.is-done) .tick-btn').click());

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  for (const view of ['desk', 'phone']) {
    const desk = view === 'desk';
    const p = await b.newPage({ viewport: desk ? { width: 1280, height: 800 } : { width: 390, height: 844 } });
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '?as=sam&reset=1' + (desk ? '&view=desk' : '') + '#/projects/p-xmas');
    await p.waitForSelector('[data-project="p-xmas"]');
    const get = () => p.evaluate(d => d ? document.querySelector('.desk-right').scrollTop : window.scrollY, desk);
    const set = y => p.evaluate(([d, y]) => { if (d) document.querySelector('.desk-right').scrollTop = y; else window.scrollTo(0, y); }, [desk, y]);
    for (const [what, act] of [['a note', addNote], ['a tick', tickOne]]) {
      await set(1400); await p.waitForTimeout(100);
      const before = await get();
      await act(p); await p.waitForTimeout(150);
      const after = await get();
      check(before > 300 && Math.abs(after - before) <= 50, view + ': ' + what + ' keeps the scroll (' + before + ' -> ' + after + ')');
    }
    // A new line at the end of long Christmas: it and the add box are both in view after Add.
    await set(0); await p.waitForTimeout(50);
    await p.click('[data-testid="add-line-open"]');
    await p.selectOption('[data-testid="add-under"]', '_end');
    await p.fill('[data-testid="add-line-input"]', 'Mulled wine glasses from the loft');
    await p.click('[data-testid="add-line-submit"]'); await p.waitForTimeout(150);
    const seen = await p.evaluate(d => {
      const lines = [...document.querySelectorAll('[data-testid=page] > li')].filter(l => l.innerText.includes('Mulled wine glasses from the loft'));
      const box = document.querySelector('[data-testid="add-line-input"]');
      const pane = d ? document.querySelector('.desk-right').getBoundingClientRect() : { top: 0, bottom: innerHeight };
      const inView = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= pane.top - 1 && r.bottom <= pane.bottom + 1; };
      return { line: inView(lines[0]), box: inView(box), focus: document.activeElement === box };
    }, desk);
    check(seen.line && seen.box && seen.focus, view + ': after Add at the end, the new line and the add box are in view, with focus ' + JSON.stringify(seen));
    await p.click('[data-testid="add-line-cancel"]');
    if (desk) { // the toast running out redraws the page: the pane must stay put
      await set(1400); await p.waitForTimeout(50);
      const b0 = await get();
      await tickOne(p); await p.waitForTimeout(6400);
      const a0 = await get();
      check(b0 > 300 && Math.abs(a0 - b0) <= 50, 'desk: the toast running out keeps the scroll (' + b0 + ' -> ' + a0 + ')');
    } else { // saving a line as a Date in the editor keeps the window still
      const t = await p.evaluate(() => { const l = [...document.querySelectorAll('.ln-p')].find(x => x.innerText.includes('green jumper idea came from Izzy')); l.scrollIntoView({ block: 'center' }); return l.getAttribute('data-testid'); });
      await p.waitForTimeout(100);
      await p.evaluate(t => document.querySelector('[data-testid="edit-' + t + '"]').click(), t); await p.waitForTimeout(100);
      await p.fill('[data-testid="line-input"]', 'Ellie: the green jumper idea came from Izzy, ask her on Sat 19 Dec');
      const b1 = await get();
      await p.evaluate(() => document.querySelector('[data-testid="line-save"]').click()); await p.waitForTimeout(150);
      const a1 = await get();
      check(Math.abs(a1 - b1) <= 50, 'phone: saving a line as a Date keeps the scroll (' + b1 + ' -> ' + a1 + ')');
    }
    await p.close();
  }
  check(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails.length ? fails.length + ' failed' : 'all passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL: crashed: ' + e.message); process.exit(1); });
