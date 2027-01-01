// Insights with a season of rounds: every switch works, and the numbers match the scorecards.
const { suite } = require('./support/app.js');
const { season, docsOf } = require('./support/data.js');
const G = require('../js/golf.js');

const rounds = season(new Date().toLocaleDateString('en-CA'));

suite('insights', async ({ open, ok, equal }) => {
  const page = await open({ docs: docsOf(rounds, { startHcp: 14 }), hash: '#insights' });
  await page.waitForSelector('.trendc');
  const sound = async (what) => {
    await page.waitForTimeout(300);
    ok(!/NaN|undefined|null|Infinity/.test(await page.innerText('main')), `${what}: odd text`);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: too wide`);
  };
  for (const metric of ['hcp', 'putts', 'gir', 'fir', 'score']) {
    await page.click(`[data-act=metric][data-v=${metric}]`);
    await page.waitForSelector('#trend .ln');
    ok(!/NaN/.test(await page.innerHTML('#trend')), `trend of ${metric}`);
  }
  await sound('overview');
  for (const tab of ['misses', 'putting', 'trend']) {
    await page.click(`[data-act=tab][data-v=${tab}]`);
    await sound(tab);
  }

  const before = await page.evaluate(() => {
    document.querySelector('#heat').scrollIntoView({ block: 'center' });
    return scrollY;
  });
  await page.click('[data-act=heat][data-v="6"]');
  equal(await page.textContent('.hd1 h3'), 'Hole 7', 'a hole on the heat map');
  equal(await page.evaluate(() => scrollY), before, 'the page stays put');

  const score = () => page.textContent('.big1 .xl');
  const scores = rounds.map((r) => G.totals(r).score);
  await page.click('[data-act=insby][data-v=round]');
  equal(await score(), scores.at(-1), 'latest round');
  const [words, total, parts] = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.ic')].find((c) => /won and lost/.test(c.textContent));
    const number = (e) => parseFloat(e.textContent.replace('−', '-'));
    const sum = [...card.querySelectorAll('.gr b')].reduce((s, e) => s + number(e), 0);
    return [card.querySelector('.big1 p').textContent, number(card.querySelector('.big1 b')), sum];
  });
  ok(Math.abs(Math.abs(parts) - Math.abs(total)) < 0.3, `shots won and lost add up: ${parts} vs ${total} ${words}`);
  await page.click('[data-k="insr-1"]');
  equal(await score(), scores.at(-2), 'the round before');
  await page.click('[data-k=insr1]');
  equal(await score(), scores.at(-1), 'and back');
  ok(await page.isDisabled('[data-k=insr1]'), 'nothing after the latest');
  await page.click('text=See the scorecard');
  await page.waitForSelector('table.card');
  await page.click('text=See round insights');
  await page.waitForSelector('.gauge');
  equal(await score(), scores.at(-1), 'same round after the scorecard');
});
