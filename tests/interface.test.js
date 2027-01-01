// How the app behaves under a thumb: menus, sheets, messages and the birdie moment.
const { suite } = require('./support/app.js');
const { seed, lives } = require('./support/data.js');

suite('interface', async ({ open, ok, equal }) => {
  // Choosing from a menu must not put focus back on it: an iPhone would open it again
  async function menus() {
    const page = await open({ docs: seed });
    await page.addInitScript(() => {
      window.refocused = [];
      const focus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (...options) {
        if (this.tagName === 'SELECT') window.refocused.push(this.id || this.outerHTML.slice(0, 60));
        return focus.apply(this, options);
      };
    });
    const press = (act, value) => `[data-act=${act}][data-v="${value}"]`;
    const pages = [
      ['#play'],
      ['#play', null, press('game', 'best')],
      ['#play', null, press('game', 'scramble')],
      ['#expected'],
      ['#insights'],
      ['#play', 'solo'],
      ['#play', 'stroke', 'text=Scorecard'],
    ];
    let tried = 0;
    for (const [hash, live, press] of pages) {
      await page.restart({ ...seed, ...(live ? { 'rounds/lv': lives(live, 'mid') } : {}) }, hash);
      await page.waitForSelector('main > :not(.wait)');
      if (press) await page.click(press);
      const menus = page.locator('select:visible');
      for (let i = 0; i < (await menus.count()); i++) {
        const menu = menus.nth(i);
        const other = await menu.evaluate((m) => {
          m.focus();
          window.refocused = [];
          return [...m.options].find((o) => o.value !== m.value)?.value;
        });
        if (other == null) continue;
        await menu.selectOption(other);
        await page.waitForTimeout(250);
        const again = await page.evaluate(() => window.refocused.length || document.activeElement.tagName === 'SELECT');
        ok(!again, `menu ${i + 1} on ${hash} ${live || ''} opens again`);
        tried++;
      }
    }
    ok(tried > 15, `only ${tried} menus tried`);
  }

  // The page must not move when a sheet opens or closes, even when the phone tries to scroll it
  async function sheets() {
    const page = await open({ docs: seed, size: [402, 690] });
    const scroll = () => page.evaluate(() => Math.round(scrollY));
    const sheets = [
      ['#home', '[data-act=settings]'],
      ['#home', '[data-act=joincode]'],
      ['#home', '.mypic'],
      ['#expected', '#wxp'],
      ['#round-r0', '.wxline'],
    ];
    for (const [hash, opener] of sheets) {
      for (const from of [0, 90]) {
        await page.restart(null, hash);
        await page.waitForSelector(opener);
        await page.evaluate((y) => {
          document.querySelector('main').style.minHeight = '1600px';
          scrollTo(0, y);
        }, from);
        await page.waitForTimeout(60);
        const before = await scroll();
        await page.evaluate((s) => document.querySelector(s).click(), opener);
        await page.waitForSelector('dialog[open]');
        await page.evaluate(() => scrollTo(0, 9999));
        await page.waitForTimeout(120);
        equal(await scroll(), before, `${hash} ${opener} open`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(120);
        equal(await scroll(), before, `${hash} ${opener} closed`);
      }
    }
  }

  async function messages() {
    const page = await open({ docs: seed, size: [402, 690] });
    const showing = () => page.evaluate(() => document.querySelector('#toast').className === 'on');
    const rounds = async () => Object.keys(await page.docs()).filter((k) => k.startsWith('rounds/')).length;
    const all = await rounds();
    const remove = async (id) => {
      await page.restart(null, '#round-' + id);
      await page.click('[data-act=remove]');
      await page.waitForTimeout(500);
      ok(await showing(), 'a message after deleting');
    };
    await remove('r0');
    const gap = await page.evaluate(
      () =>
        document.querySelector('#nav').getBoundingClientRect().top -
        document.querySelector('#toast').getBoundingClientRect().bottom,
    );
    ok(gap > 0 && gap < 40, `the message sits just above the menu: ${gap}`);
    await page.click('#toast button');
    await page.waitForTimeout(1000);
    equal(await rounds(), all, 'Undo brings the round back');
    ok(!(await showing()), 'gone after Undo');
    await remove('r1');
    await page.click('#nav a[href="#home"]');
    await page.waitForTimeout(1000);
    ok(!(await showing()), 'gone after changing page');
    equal(await rounds(), all - 1, 'still deleted');
    await remove('r4');
    await page.waitForTimeout(5100);
    ok(!(await showing()), 'gone after five seconds');
    await remove('r5');
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 60000;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    ok(!(await showing()), 'gone after the phone wakes');
  }

  // Once per score, for the right player, and it always clears
  async function birdies() {
    const play = async (game, hole7, reducedMotion = 'no-preference') => {
      const round = lives(game, 'mid');
      Object.assign(round.holes[6], hole7);
      const page = await open({ docs: { ...seed, 'rounds/lv': round }, hash: '#play', reducedMotion });
      await page.click('[data-k=prev]');
      await page.click('[data-k=fwd]');
      return page;
    };
    const words = (page) => page.evaluate(() => document.querySelector('#cheer')?.textContent || '');
    const clears = (page) => page.waitForFunction(() => !document.querySelector('#cheer'), null, { timeout: 3000 });

    const birdie = await play('solo', { score: 2, putts: 1 });
    ok(/Birdie/.test(await words(birdie)), 'birdie');
    await clears(birdie);
    equal(await birdie.textContent('.hname h1'), 'Hole 8', 'the next hole is underneath');
    await birdie.click('[data-k=prev]');
    await birdie.click('[data-k=fwd]');
    equal(await words(birdie), '', 'only once');

    const ace = await play('solo', { score: 1, putts: 0 });
    ok(/Hole in one/.test(await words(ace)), 'hole in one');
    await ace.click('#cheer');
    equal(await words(ace), '', 'a tap skips it');
    equal(await words(await play('solo', { score: 3, putts: 2 })), '', 'nothing for par');
    const friend = await play('stroke', { score: 4, o: { saj: 2, lau: 'x', noa: 5 } });
    ok(/Saj/.test(await words(friend)), 'a friend’s birdie');
    await clears(await play('scramble', { score: 2 }, 'reduce'));
  }

  await Promise.all([menus(), sheets(), messages(), birdies()]);
});
