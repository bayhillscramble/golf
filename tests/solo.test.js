// A new golfer: welcome, a full round hole by hole, a past round, the weather and settings.
const { suite, setStep } = require('./support/app.js');
const { season, docsOf } = require('./support/data.js');

suite('solo golfer', async ({ open, ok, equal, out }) => {
  const page = await open({ inset: [62, 34] });
  const shot = (name) => page.screenshot({ path: `${out}/solo-${name}.png` });
  const text = (selector) => page.textContent(selector);

  // Welcome
  await page.waitForSelector('#welf');
  await page.click('#welf .btn');
  await page.waitForSelector('text=Add your first name');
  await page.fill('#wn', 'Ann');
  await page.fill('#wh', 'x');
  await page.click('#welf .btn');
  await page.waitForSelector('text=up to 54');
  await page.fill('#wh', '');
  await page.click('#welf .btn');
  await page.waitForSelector('text=/Good .*, Ann/');
  await page.waitForTimeout(900);
  equal(Object.keys(await page.docs()).filter((k) => k.startsWith('courses/')).length, 5, 'courses for a new account');
  equal(await page.locator('text=/example round|sample/i').count(), 0, 'no made-up rounds');

  // A full round
  await page.click('.games >> text=Stroke play');
  await page.selectOption('#scourse', 'cbayhillcc');
  await page.click('text=Tee off');
  await page.waitForSelector('#hole');
  ok(!/weather|mph/i.test(await text('#hole')), 'weather stays out of the way while playing');
  ok((await text('.hname')).includes('380 yards'), 'yards on the first hole');
  ok(!/Expected score/.test(await text('#hole')), 'no expected score without a handicap');
  equal(await page.locator('text=Tap where your ball finished').count(), 1, 'first-time hint');
  for (let hole = 0; hole < 18; hole++) {
    const par = +(await text('.hname p')).match(/Par (\d)/)[1];
    await setStep(page, 'score', par + 1);
    await setStep(page, 'putts', 2);
    if (par > 3) await page.click('[data-k=teeright]');
    await page.click('[data-k=appshort]');
    if (hole === 0) {
      await page.click('[data-k=teelong]');
      await page.selectOption('#psand', 'missed');
      equal(await page.locator('#psand option:disabled').count(), 1, 'two putts is not up and down');
      equal(await page.locator('.phead .figs p').allTextContents(), '5Gross +1,–Net', 'gross and net');
    }
    if (hole === 1) {
      await setStep(page, 'putts', 1);
      await page.selectOption('#psand', 'saved');
      await setStep(page, 'putts', 2);
      equal(await page.inputValue('#psand'), 'missed', 'a second putt means it was not saved');
      await page.waitForTimeout(900);
      await page.click('[data-act=pens]');
      await page.click('text=Water');
      equal(await page.locator('dialog .pm:disabled').count(), 5, 'only as many penalties as fit the score');
      await page.click('dialog >> text=Done');
      equal(await text('[data-act=pens] b'), 'Water', 'penalty shown on the hole');
      await page.click('[data-act=pens]');
      await page.click('[aria-label="Remove one Water"]');
      await page.click('text=Out of bounds');
      await page.click('dialog >> text=Done');
      equal(await text('[data-act=pens] b'), 'OB', 'penalty changed');
      await page.click('text=Scorecard');
      await page.click('dialog >> text=Finish round');
      await page.click('dialog >> text=Cancel');
      await page.click('text=Scorecard');
      await page.click('dialog .sc9 button >> nth=0');
      equal(await text('.hname h1'), 'Hole 1', 'jump to a hole from the card');
      await page.click('.phead >> text=Home');
      await page.waitForSelector('.resume >> text=Hole 3');
      await page.click('text=Continue round');
      await page.reload();
      await page.waitForSelector('#hole');
      equal(await text('.hname h1'), 'Hole 3', 'opens at the next hole after closing the app');
      await page.click('[data-k=prev]');
    }
    await page.click('[data-k=next]');
  }
  await page.waitForSelector('text=58°F, 17 mph wind, light rain');
  await shot('round');
  equal(
    await page.evaluate(() => [...document.querySelectorAll('.scroll')].some((e) => e.scrollWidth > e.clientWidth)),
    false,
    'the card fits across',
  );

  // A past round from totals, with its weather
  await page.click('nav >> text=Rounds');
  await page.click('text=Add a past round');
  if (await page.locator('[data-act=mode][data-v=totals]').count()) await page.click('[data-act=mode][data-v=totals]');
  await page.click('text=Save round');
  await page.waitForSelector('text=Enter your total score');
  await page.fill('#qscore', '88');
  await page.click('text=Save round');
  await page.waitForSelector('.num');
  equal(await text('.num'), '88', 'totals-only round');

  // Settings save by themselves
  await page.click('[data-act=settings]');
  await page.fill('#shcp', '13');
  await page.click('dialog [data-act=course1] >> nth=0');
  await page.click('dialog [data-act=mytee] >> nth=2');
  await page.click('dialog >> text=Back');
  equal(await page.inputValue('#shcp'), '13', 'handicap is kept');
  await page.click('dialog >> text=Done');

  // The weather sheet: live, then set by hand, then no signal
  await page.click('nav >> text=Play');
  await page.click('#setup a[href="#expected"]');
  await page.waitForSelector('#wxp >> text=61°F, 8 mph wind');
  await page.click('#wxp');
  await page.waitForSelector('text=Live, checked');
  await page.fill('#fcwind', '25');
  await page.waitForSelector('text=Set by you');
  page.weatherDown = true;
  await page.click('#wxnow');
  await page.waitForSelector('text=Can’t connect');
  page.weatherDown = false;
  await page.click('#wxnow');
  await page.waitForSelector('text=Live, checked');
  await page.click('dialog >> text=Done');
  await shot('expected');

  // No signal: the round is kept on the phone, and sent later
  const before = Object.keys(await page.docs()).length;
  await page.evaluate(() => (localStorage.offline = '1'));
  await page.click('nav >> text=Rounds');
  await page.click('#rlist a >> nth=0');
  await page.click('text=Edit round');
  await page.fill('#eqputts', '31');
  await page.click('dialog >> text=Save');
  await page.waitForFunction(() => document.querySelector('#sync').textContent === 'Offline');
  await page.evaluate(() => {
    delete localStorage.offline;
    dispatchEvent(new Event('online'));
  });
  await page.waitForFunction(() => document.querySelector('#sync').textContent === '');
  const docs = await page.docs();
  equal(Object.keys(docs).length, before, 'nothing added or lost');
  ok(
    Object.values(docs).some((d) => d.quick?.putts === 31),
    'the change arrives once there is a signal',
  );

  // A season of rounds on the largest iPhone
  const large = await open({
    docs: docsOf(season(new Date().toLocaleDateString('en-CA'))),
    size: [440, 956],
    inset: [62, 34],
  });
  await large.click('nav >> text=Play');
  await large.click('#setup a[href="#expected"]');
  await large.click('text=Start a round');
  await large.click('text=Tee off');
  await large.waitForSelector('#hole');
  equal(
    await large.evaluate(() => document.documentElement.scrollHeight - innerHeight),
    0,
    'a hole fits the large phone',
  );
});
