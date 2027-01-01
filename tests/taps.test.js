// Presses every kind of button on every screen and in every pop-up: nothing breaks, and there is always a way out.
const { suite } = require('./support/app.js');
const { seed, lives } = require('./support/data.js');

/** Runs in the page: a list of what is wrong with the screen as it is now. */
function inspect() {
  const bad = [];
  const dialog = document.querySelector('dialog[open]');
  const root = dialog || document.body;
  const box = (e) => e.getBoundingClientRect();
  const name = (e) => (e.textContent || e.id).trim().slice(0, 30);
  const visible = (e) => {
    const r = box(e);
    return (
      r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (dialog || !e.closest('dialog'))
    );
  };
  const all = (selector, from = root) => [...from.querySelectorAll(selector)].filter(visible);
  const reachable = (e) => {
    const r = box(e);
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top && (e.contains(top) || top.contains(e));
  };

  if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways');
  if (dialog && dialog.scrollWidth > dialog.clientWidth) bad.push('the pop-up scrolls sideways');
  for (const e of all('button,a,select,input,[role=button]')) {
    const r = box(e);
    if (r.height < 40 && !e.closest('p,label')) bad.push(`small target, ${Math.round(r.height)} high: ${name(e)}`);
    if ((r.right > innerWidth + 1 || r.left < -1) && !e.closest('.scroll,svg,.posts'))
      bad.push(`off the side: ${name(e)}`);
  }
  for (const e of all('h1,h2,h3,p,b,span,small,button,td,th,label')) {
    if (!e.textContent.trim()) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    if (size < 13) bad.push(`tiny text, ${size}px: ${name(e)}`);
    if (/undefined|NaN|null|\[object/.test(e.textContent)) bad.push(`odd text: ${name(e)}`);
  }
  if (dialog) {
    const exits = all('[data-act=close],[data-act=leave],.bar3 [data-act=settings]');
    if (!exits.some(reachable)) bad.push('no way out of the pop-up');
    if (getComputedStyle(document.documentElement).overflowY !== 'hidden') bad.push('the page moves behind the pop-up');
    dialog.scrollTop = 1e6;
    if (!exits.some(reachable)) bad.push('the way out scrolls away');
    dialog.scrollTop = 0;
  } else {
    const exits = all('#nav a,.phead .tbtn,#welf .btn', document);
    if (!exits.length || !exits.every(reachable)) bad.push('no way out of the page');
    scrollTo(0, 1e6);
    const menu = document.querySelector('#nav');
    const last = all('main button,main a,main textarea,main select', document)
      .filter((e) => e.checkVisibility({ contentVisibilityAuto: true }) && !e.closest('details:not([open])'))
      .at(-1);
    if (last && visible(menu) && box(last).bottom > box(menu).top + 1) bad.push(`under the menu: ${name(last)}`);
    scrollTo(0, 0);
  }
  return [...new Set(bad)];
}

const press = (act, value) => `[data-act=${act}][data-v="${value}"]`;
const SCREENS = [
  [['home'], ['expected'], ['home', 'solo'], ['rounds']],
  [
    ['play'],
    ['play', null, press('game', 'scramble')],
    ['play', null, press('game', 'best')],
    ['play', null, press('game', 'alt')],
  ],
  [['play', 'solo'], ['play', 'scramble'], ['club']],
  [
    ['play', 'best'],
    ['play', 'alt'],
    ['play', 'duel'],
  ],
  [['round-r0'], ['round-r1'], ['round-r2'], ['round-gone']],
  [['insights'], ['insights', null, press('tab', 'misses')], ['insights', null, press('tab', 'putting')]],
  [
    ['insights', null, press('tab', 'trend')],
    ['insights', null, press('tab', 'team')],
    ['play', 'stroke'],
  ],
  ['r0', 'r1', 'r2'].map((id) => [`round-${id}`, null, '[data-act=insof]']),
];
const ON_PAGE = 'main button,main a,main [role=button],.top button,.top a';
const IN_DIALOG = 'dialog button,dialog a';
// The same button for another hole, player or number is not pressed twice
const SAME = ['row', 'heat', 'hole', 'by', 'who', 'shot', 'score', 'putts', 'tee', 'app', 'animal', 'post'];

suite('every button', async ({ open, ok }) => {
  const told = new Set();
  const opened = new Set();
  let taps = 0;

  async function check(page, where) {
    await page.waitForLoadState(); // logging out opens the app afresh
    if (await page.evaluate(() => !!document.querySelector('.doors'))) return;
    for (const problem of await page.evaluate(inspect)) {
      const key = where.split(' > ').pop() + problem;
      if (!told.has(key)) ok(false, `${where}: ${problem}`);
      told.add(key);
    }
  }
  const buttons = (page, scope) =>
    page.evaluate(
      (s) =>
        [...document.querySelectorAll(s)]
          .map((e, index) => ({
            index,
            on: e.getBoundingClientRect().width > 0 && !e.disabled && e.target !== '_blank',
            text: (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24),
            act: e.dataset.act || e.getAttribute('href') || '',
          }))
          .filter((b) => b.on),
      scope,
    );
  const tap = (page, scope, index) => {
    taps++;
    return page.evaluate(
      ([s, i]) =>
        document.querySelectorAll(s)[i].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })),
      [scope, index],
    );
  };
  const inDialog = (page) => page.evaluate(() => !!document.querySelector('dialog[open]'));
  async function leave(page, where) {
    for (let i = 0; i < 4 && (await inDialog(page)); i++) {
      await page.evaluate(() => document.querySelector('dialog [data-act=close],dialog [data-act=leave]')?.click());
      await page.waitForTimeout(20);
    }
    ok(!(await inDialog(page)), `${where}: stuck in the pop-up`);
  }

  await Promise.all(
    SCREENS.map(async (screens) => {
      const page = await open({ docs: seed, inset: [62, 34] });
      for (const [hash, live, first] of screens) {
        const load = async () => {
          await page.restart({ ...seed, ...(live ? { 'rounds/lv': lives(live, 'mid') } : {}) }, '#' + hash);
          await page.waitForSelector('main > :not(.wait)');
          if (first) await page.click(first);
          await page.waitForTimeout(50);
        };
        await load();
        const here = [hash, live].filter(Boolean).join(' ');
        await check(page, here);
        const done = new Set();
        for (const b of await buttons(page, ON_PAGE)) {
          const kind = b.act.replace(/^#round-.*/, '#round') + (SAME.includes(b.act) ? '' : b.text);
          if (done.has(kind)) continue;
          done.add(kind);
          await load();
          await tap(page, ON_PAGE, b.index);
          await page.waitForTimeout(300);
          const where = `${here} > ${b.text || b.act}`;
          await check(page, where);
          if ((await inDialog(page)) && !opened.has(b.act)) {
            opened.add(b.act);
            const inside = new Set();
            for (const d of await buttons(page, IN_DIALOG)) {
              if (d.act && inside.has(d.act)) continue;
              inside.add(d.act);
              await load();
              await tap(page, ON_PAGE, b.index);
              await page.waitForTimeout(40);
              await tap(page, IN_DIALOG, d.index);
              await page.waitForTimeout(300);
              await check(page, `${where} > ${d.text}`);
              await leave(page, `${where} > ${d.text}`);
            }
          } else {
            await leave(page, where);
          }
        }
      }
    }),
  );
  ok(taps > 200, `only ${taps} taps`);
});
