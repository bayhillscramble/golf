// Anyone's insights, and rounds that someone else scored for you.
const { suite } = require('./support/app.js');
const { season, docsOf } = require('./support/data.js');

const ME = '11111111-1111-4111-8111-111111111111';
const RICH = '22222222-2222-4222-8222-222222222222';
const SAJ = '33333333-3333-4333-8333-333333333333';
const rounds = season(new Date().toLocaleDateString('en-CA'));

// Nine holes of stroke play kept on one phone: the scorer, someone with an account, and someone without
const PARS = [4, 3, 4, 5, 5, 4, 3, 4, 4];
const card = (me, other, guest, otherName) => ({
  ...{ id: 'shared', created: 5, date: '2026-12-30', courseId: 'cbayhillch', course: 'Bay Hill Charger' },
  ...{ tee: 'Yellow', rating: 33.4, slope: 116, par: 36, holesN: 9, nine: 'all', hcp: 14, game: 'stroke' },
  ...{ status: 'done', notes: 'private', weather: null },
  team: [
    { id: 'me', name: 'Cam', hcp: 14, side: 0 },
    { id: 'm-other', name: otherName, hcp: 10, side: 0, tee: 'White', rating: 31, slope: 105 },
    { id: 'm-claire', name: 'Claire', hcp: 25, side: 0 },
  ],
  holes: PARS.map((par, i) => ({
    par,
    score: me[i],
    putts: 2,
    pen: 0,
    o: { 'm-other': other[i], 'm-claire': guest[i] },
  })),
});
const fives = Array(9).fill(5);
const scores = [5, 5, 4, 5, 5, 4, 4, 4, 3]; // 39, with one birdie

suite('golfers', async ({ open, ok, equal, out }) => {
  async function others() {
    const mine = card(fives, scores, fives, 'Rich');
    const evil = { ...rounds[0], id: 'x', course: '<img src=x onerror=alert(1)>', holes: [{ score: '<b>9</b>' }] };
    const golfers = [
      { id: ME, name: 'Cam', hcp: 14, rounds: [mine] },
      { id: RICH, name: 'Rich', hcp: 10, rounds: [] },
      { id: SAJ, name: 'Saj', hcp: 21, rounds: [...rounds, evil] },
    ];
    const docs = docsOf([mine], { startHcp: 14, goal: 0 });
    const page = await open({ docs, golfers, hash: '#insights', inset: [62, 34] });
    await page.waitForSelector('.who button >> nth=2');
    equal(await page.locator('.who button span').allTextContents(), 'Cam,Saj,Rich', 'only people with accounts');
    await page.click('.who >> text=Rich');
    equal(await page.locator('.who button span').allTextContents(), 'Cam,Saj,Rich', 'you are still first');
    await page.click('[data-act=insby][data-v=round]');
    equal(await page.textContent('.big1 .xl'), 39, 'the score Cam entered is Rich’s');
    ok(/White tees/.test(await page.textContent('.rtop')), 'from Rich’s tees');
    await page.screenshot({ path: `${out}/golfers-rich.png` });
    await page.click('[data-act=insby][data-v=me]');
    ok(/2\.0\s*Birdies/.test(await page.innerText('main')), 'birdies for 18 holes');
    await page.click('.who >> text=Saj');
    await page.waitForSelector('.trendc');
    await page.screenshot({ path: `${out}/golfers-saj.png` });
    const saj = await page.inputValue('#goal');
    ok(+saj > 9, `compared with someone like Saj: ${saj}`);
    await page.selectOption('#goal', '0');
    equal(await page.inputValue('#goal'), 0, 'which can be changed here');
    equal(await page.locator('main img:not(.av img)').count(), 0, 'nothing from another account runs as markup');
    for (const tab of ['misses', 'putting', 'trend']) {
      await page.click(`[data-act=tab][data-v=${tab}]`);
      ok(!/NaN|undefined|null/.test(await page.innerText('main')), `Saj’s ${tab}`);
    }
    await page.click('.who button >> nth=0');
    await page.click('[data-act=tab][data-v=shots]');
    ok(/similar golfer, 1\d handicap/.test(await page.textContent('#goal :checked')), 'you, with someone like you');
    await page.waitForTimeout(900);
    const kept = await page.docs();
    equal(Object.keys(kept).filter((k) => k.startsWith('rounds/')).length, 1, 'nothing of theirs is saved here');
    equal(kept['settings/profile'].goal, 0, 'or changed');
  }

  async function scoredForMe() {
    const theirs = card(fives, scores, fives, 'Cam');
    theirs.team[0].name = 'Rich';
    const golfers = [
      { id: ME, name: 'Cam', hcp: 14, rounds: [] },
      { id: RICH, name: 'Rich', hcp: 10, rounds: [theirs] },
    ];
    const page = await open({ docs: docsOf([], { startHcp: 14, club: true }), golfers, hash: '#rounds' });
    await page.click('main a.row');
    await page.waitForSelector('table.card');
    await page.waitForTimeout(900);
    const key = 'rounds/shared-m-other';
    const mine = (await page.docs())[key];
    equal([mine.from, mine.tee, mine.rating, mine.holes[8].score, mine.holes[0].o[RICH]], 'Rich,White,31,3,5', 'kept');
    ok(!mine.notes, 'without the scorer’s notes');
    const posts = await page.evaluate(() => JSON.parse(localStorage.posts || '[]'));
    equal(
      posts.map((p) => p.score),
      '39',
      'and posted, for someone who posts their rounds',
    );
    await page.click('[data-act=remove]');
    await page.waitForTimeout(900);
    await page.restart(null, '#rounds');
    await page.waitForTimeout(1200);
    ok(!(await page.docs())[key], 'a round you deleted stays deleted');
  }

  // Players are picked from the people with accounts, or typed in
  async function picking() {
    const people = [
      { id: ME, name: 'Cam', hcp: 14, rounds: [] },
      { id: RICH, name: 'Rich', hcp: 10, rounds: [] },
      { id: SAJ, name: 'Saj', hcp: 21, rounds: [] },
    ];
    const page = await open({ docs: docsOf([], { startHcp: 14 }), golfers: people, hash: '#play' });
    await page.click('[data-act=game][data-v=solo]');
    await page.click('[data-act=group][data-v="1"]');
    await page.click('[data-act=newmate]');
    await page.click('#accounts >> text=Rich');
    await page.click('#accounts >> text=Saj');
    await page.click('#accounts >> text=Saj');
    equal(await page.locator('#accounts [aria-checked=true]').count(), 1, 'a second tap takes someone off');
    await page.fill('#mn', 'Laurie');
    await page.click('#mf button.btn');
    equal(await page.locator('.texp .pname').count(), 3, 'you, an account and someone typed in');
    await page.click('text=Tee off');
    await page.waitForSelector('#hole');
    await page.waitForTimeout(1200);
    const round = Object.values(await page.docs()).find((d) => d.team?.length === 3);
    equal(
      round.team.map((p) => p.id),
      `me,${RICH},m-laurie`,
      'an account keeps its own id, so the round counts for them',
    );
  }

  async function byCourse() {
    const page = await open({ docs: docsOf(rounds), hash: '#insights' });
    await page.click('[data-act=insby][data-v=course]');
    await page.waitForSelector('#heat');
    const first = await page.textContent('.rtop h2');
    await page.click('[data-k=insc1]');
    ok((await page.textContent('.rtop h2')) !== first, 'the next course');
    ok(!/NaN|undefined|null/.test(await page.innerText('main')), 'every number makes sense');
  }

  await Promise.all([others(), scoredForMe(), picking(), byCourse()]);
});
