// Rounds waiting to start: they show on the front page by themselves, and one tap joins.
const { suite } = require('./support/app.js');
const { seed } = require('./support/data.js');

const round = (host, more) => ({
  ...{ code: 'ABC234', game: 'scramble', course: 'Bay Hill Charger', holes: 9, nine: 'all', host, pic: null },
  ...{ players: null, taken: false, made: new Date().toISOString(), ...more },
});

suite('open rounds', async ({ open, ok, equal, out }) => {
  const page = await open({ docs: seed, inset: [62, 34] });
  const set = (rounds) => page.evaluate((r) => (localStorage.rounds = r), JSON.stringify(rounds));
  const button = (text) => page.waitForSelector(`.joinc:has-text("${text}")`, { timeout: 9000 });
  await button('Join a friend’s round');
  await page.click('.joinc');
  await page.waitForSelector('text=No open rounds right now');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/join-none.png` });

  await set([round('Rich')]);
  await page.waitForSelector('dialog >> text=Rich’s round', { timeout: 9000 });
  await page.click('dialog >> text=Close');
  await button('Join Rich’s round');
  await page.screenshot({ path: `${out}/join-home.png` });

  await set([
    round('Rich', { players: ['Saj', 'Noah'] }),
    round('Caroline', { code: 'DEF567', game: 'stroke', course: 'Bay Hill Challenger/Champion', holes: 18 }),
    round('<b>x</b>', { code: '"><i>', game: 'alt', nine: 'back', taken: true, pic: 'javascript:1' }),
  ]);
  await button('Join a round, 2 open');
  await page.click('.joinc');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/join-some.png` });
  const sheet = await page.textContent('#openrounds');
  ok(/With Saj and Noah/.test(sheet) && /back 9/.test(sheet) && /18 holes/.test(sheet), 'who and what');
  ok(sheet.includes('<b>x</b>’s round'), 'names are only text');
  equal(await page.locator('[data-act=joinround]').count(), 2, 'a full round can’t be joined');

  await page.evaluate(() => (localStorage.offline = 1));
  await page.click('[data-act=joinround] >> nth=0');
  await page.waitForFunction(() => document.querySelector('#jerr').textContent);
  ok(await page.isEnabled('[data-act=joinround] >> nth=0'), 'can try again without a signal');
});
