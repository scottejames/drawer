// Regression test: Undo is the inverse of one change, so it never loses work done after that change.
// Run from the repo root: node prototype/tests/undo.cjs [folder]   (folder defaults to prototype/)
// Exits 1 if work is lost. Cases 1-2 fail on .sim-output/r9-snapshot; cases 3-4 fail on .sim-output/r10a-snapshot; all pass on the current code.
const path = require('path');
const { chromium } = require(process.cwd() + '/node_modules/playwright');
const base = 'file://' + path.resolve(process.argv[2] || 'prototype', 'index.html');
const tid = t => `[data-testid="${t}"]`;
const fails = [];
function check(ok, what) { console.log((ok ? 'pass: ' : 'FAIL: ') + what); if (!ok) fails.push(what); }

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));

  // 1. The pin card's Undo (the principles critic's steps): Done, add a line, save "What happened?", then Undo on the card.
  await p.goto(base + '?as=sam&reset=1#/projects/p-passport');
  await p.waitForSelector('[data-project="p-passport"]');
  await p.click(tid('pin-done'));
  await p.click(tid('add-line-open'));
  await p.fill(tid('add-line-input'), 'Ask at the post office about the photo');
  await p.click(tid('add-line-submit'));
  await p.fill(tid('happened-input'), 'The booth at Millbrook station was broken');
  await p.click(tid('happened-save'));
  await p.click(tid('pin-undo'));
  check((await p.innerText(tid('page'))).includes('Ask at the post office about the photo'), 'card Undo keeps the line added after Done');
  check((await p.innerText(tid('notes'))).includes('The booth at Millbrook station was broken'), 'card Undo keeps the note saved after Done');
  check((await p.innerText(tid('pin-title')).catch(() => '')) === 'Get a digital passport photo', 'card Undo puts the step back');

  // 2. The toast's Undo reverses only the latest change: tick a line, add a note, then Undo (the note's toast).
  await p.goto(base + '?as=sam&reset=1#/projects/p-xmas');
  await p.waitForSelector('[data-project="p-xmas"]');
  const t = await p.$eval('.ln-tick:not(.is-done) .tick-btn', e => e.getAttribute('data-testid'));
  await p.click(tid(t));
  await p.fill(tid('note-input'), 'Theo says the shirt comes in a youth size too');
  await p.click(tid('note-submit'));
  await p.click(tid('toast-undo'));
  check(!(await p.innerText(tid('notes'))).includes('Theo says the shirt comes in a youth size too'), 'toast Undo takes the note away');
  check((await p.getAttribute(tid(t), 'aria-pressed')) === 'true', 'toast Undo leaves the earlier tick alone');

  // 3. Undo while typing: Undo the last add while the next line is half-typed. The box stays open and keeps the words.
  await p.goto(base + '?as=sam&reset=1#/projects/p-xmas');
  await p.waitForSelector('[data-project="p-xmas"]');
  await p.click(tid('add-line-open'));
  await p.fill(tid('add-line-input'), 'Crackers from the market');
  await p.click(tid('add-line-submit'));
  await p.fill(tid('add-line-input'), 'Mince pi');
  await p.click(tid('toast-undo'));
  check(!(await p.innerText(tid('page'))).includes('Crackers from the market'), 'toast Undo takes the added line away');
  check((await p.locator(tid('add-line-input')).count()) === 1, 'toast Undo leaves the add box open');
  check((await p.locator(tid('add-line-input')).inputValue().catch(() => '')) === 'Mince pi', 'toast Undo keeps the half-typed words');

  // 4. Remove your own note, then bring it back (ADR 0003): it leaves "Note removed" with Bring back.
  const mine = await p.$$eval('[data-testid^=note-n]', ns => ns.filter(n => /^You,/.test((n.querySelector('.note-who') || {}).innerText || '') && !n.querySelector('.note-sys')).map(n => n.getAttribute('data-testid'))[0]);
  const noteText = mine ? (await p.innerText(tid(mine) + ' .note-main > p:not(.note-who)')) : '';
  await p.click(tid(mine + '-remove')).catch(() => {});
  check((await p.innerText(tid(mine)).catch(() => '')).includes('Note removed'), 'a removed note leaves "Note removed"');
  await p.click(tid(mine + '-bring-back'), { timeout: 3000 }).catch(() => {});
  check(!!noteText && (await p.innerText(tid(mine)).catch(() => '')).includes(noteText), 'Bring back restores the note');

  check(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails.length ? fails.length + ' failed' : 'all passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL: crashed: ' + e.message); process.exit(1); });
