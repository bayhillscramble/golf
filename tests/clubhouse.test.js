// The Clubhouse: reading, liking, reporting, posting by hand and by itself, and not posting.
const { suite, ME } = require('./support/app.js');
const { seed } = require('./support/data.js');

const post = (i, more) => ({
  id: crypto.randomUUID(),
  by: 'golfer' + i,
  name: 'Golfer' + i,
  course: 'Bay Hill Charger',
  score: 80 + i,
  over: 8 + i,
  holes: 18,
  game: null,
  played: '2026-12-30',
  marks: Array.from({ length: 18 }, (_, k) => ((k * 7 + i) % 4) - 1),
  tag: null,
  val: null,
  created_at: new Date(Date.now() - i * 5e6).toISOString(),
  cheers: 0,
  cheered: false,
  more: null,
  ...more,
});
const posts = [
  post(1),
  post(2, { tag: 'best', val: 82, cheers: 12, course: 'Bay Hill Challenger/Champion' }),
  post(3, { tag: 'expected', val: 5.2, game: 'best' }),
  post(4, { tag: 'eagle', holes: 9, marks: [-2, 0, 0, 1, 1, 0, 0, 2, 0], name: '<b>x</b>' }),
  ...Array.from({ length: 40 }, (_, i) => post(i + 5, i === 3 ? { marks: null } : {})),
];
const finished = (id, holes = 18) => {
  const round = structuredClone(seed['rounds/r0']);
  Object.assign(round, { id, status: 'live', created: Date.now(), start: null, notes: '' });
  round.holes.forEach((h, i) => i >= holes && Object.assign(h, { score: null, putts: null }));
  return { ['rounds/' + id]: round };
};

suite('clubhouse', async ({ open, ok, equal }) => {
  const mine = (page) => page.evaluate((me) => JSON.parse(localStorage.posts || '[]').filter((p) => p.by === me), ME);
  const offline = (page, on) =>
    page.evaluate((v) => (v ? (localStorage.offline = '1') : delete localStorage.offline), on);

  async function reading() {
    const page = await open({ docs: seed, posts });
    await page.waitForSelector('.posts .post');
    equal(await page.locator('.posts .post').count(), 4, 'four on Home');
    ok(/Best round yet/.test(await page.textContent('.posts .post >> nth=0')), 'the highlight comes first');
    equal(await page.locator('.post b b').count(), 0, 'names are shown as plain text');

    const like = page.locator('.posts [data-act=cheer] >> nth=0');
    await like.click();
    await page.waitForSelector('.posts [data-act=cheer][aria-pressed=true]');
    ok(/13/.test(await like.textContent()), 'a like counts');
    await like.click();
    await page.waitForFunction(() => /12/.test(document.querySelector('.posts [data-act=cheer]').textContent));
    await page.waitForFunction(() => JSON.parse(localStorage.posts).every((p) => !p.cheered));
    await offline(page, true);
    await like.click();
    await page.waitForTimeout(900);
    await page.waitForSelector('.posts [data-act=cheer] >> nth=0 >> text=12');
    equal(await like.getAttribute('aria-pressed'), 'false', 'a like that failed goes back');
    await offline(page, false);

    await page.click('#club .all');
    await page.waitForSelector('.feed');
    equal(await page.locator('.feed .post').count(), 30, 'thirty at first');
    await page.click('text=Show more');
    await page.waitForFunction(() => document.querySelectorAll('.feed .post').length === 44);
    await page.click('.feed .pb >> nth=0');
    await page.click('dialog [data-act=report]');
    await page.click('text=Report and hide');
    await page.waitForFunction(() => !/Golfer1</.test(document.querySelector('.feed').innerHTML));
  }

  async function examples() {
    const page = await open({ docs: seed });
    await page.waitForSelector('.posts .post');
    equal(await page.locator('.posts .post small:text-is("Example")').count(), 3, 'examples are marked');
    equal(await page.locator('.posts .cheer').count(), 0, 'and can’t be liked');
    await page.click('.posts .pb >> nth=0');
    equal(await page.locator('dialog .sc9 .c').count(), 18, 'an example opens its card');
    await page.click('dialog >> text=Done');
    // A real post replaces them
    await page.restart(null, '#round-r0');
    await page.click('#postb');
    ok(!(await page.evaluate(() => window.calls)).includes('club_post'), 'nothing goes up before Post');
    await offline(page, true);
    await page.click('dialog [data-act=postgo]');
    await page.waitForSelector('text=Can’t connect');
    await offline(page, false);
    await page.click('dialog [data-act=postgo]');
    await page.waitForSelector('#postb:has-text("Posted")');
    const [sent] = await mine(page);
    equal([sent.score, sent.name], '82,Cam', 'posted');
    ok(!/@|hcp|notes/.test(JSON.stringify(sent)), 'only the card is sent');
    await page.restart(null, '#club');
    await page.waitForFunction(() => document.querySelectorAll('.feed .post').length === 1);
    ok(!/Example/.test(await page.textContent('.feed')), 'examples are gone');
    // Team rounds never name partners
    await page.restart(null, '#round-r1');
    await page.click('#postb');
    await page.click('dialog [data-act=postgo]');
    await page.waitForSelector('#postb:has-text("Posted")');
    ok(!/Saj|Laurie|Noah/.test(JSON.stringify(await mine(page))), 'partners are not named');
    // Deleting the round takes it down, unless Undo
    await page.restart(null, '#round-r0');
    await page.click('[data-act=remove]');
    await page.click('#toast button');
    await page.waitForTimeout(6300);
    equal((await mine(page)).length, 2, 'Undo keeps the post');
    await page.restart(null, '#round-r0');
    await page.click('[data-act=remove]');
    await page.waitForTimeout(6500);
    equal((await mine(page)).length, 1, 'a deleted round comes down');
  }

  const finish = async (page, early) => {
    await page.click('.resume');
    await page.click('text=Scorecard');
    await page.click('dialog >> text=Finish round');
    if (early) await page.click('text=Finish anyway');
    await page.waitForSelector('[data-act=remove]');
  };
  const nextRound = async (page, round) => {
    await page.evaluate((r) => (localStorage.docs = JSON.stringify({ ...JSON.parse(localStorage.docs), ...r })), round);
    await page.restart(null, '#home');
    await page.waitForSelector('.resume');
  };

  async function sharing() {
    const page = await open({ docs: { ...seed, ...finished('a1') } });
    await finish(page);
    await page.waitForSelector('text=Post your rounds?');
    ok(!(await page.evaluate(() => window.calls)).includes('club_post'), 'nothing goes up before yes');
    await page.click('text=Post my rounds');
    await page.waitForSelector('#toast >> text=Posted');
    await page.click('#toast button');
    await page.waitForTimeout(400);
    equal((await mine(page)).length, 0, 'Undo takes it down');
    await nextRound(page, finished('a2'));
    await finish(page);
    await page.waitForSelector('#toast >> text=Posted');
    equal(await page.locator('dialog[open]').count(), 0, 'only asked once');
    await nextRound(page, finished('a3'));
    await offline(page, true);
    await finish(page);
    await page.waitForTimeout(700);
    equal((await mine(page)).length, 1, 'waits for a signal');
    await offline(page, false);
    await page.restart(null, '#home');
    await page.waitForSelector('#toast >> text=Posted');
    await nextRound(page, finished('a4', 12));
    await finish(page, true);
    await page.waitForTimeout(900);
    equal((await mine(page)).length, 2, 'unfinished rounds are not posted');
    await page.click('[data-act=settings]');
    await page.click('dialog [data-act=clubauto]');
    await page.waitForTimeout(1200);
    equal((await page.docs())['settings/profile'].club, false, 'sharing can be turned off');
  }

  async function keepingPrivate() {
    const page = await open({ docs: { ...seed, ...finished('b1') } });
    await finish(page);
    await page.click('text=Don’t post them');
    await page.waitForTimeout(900);
    await nextRound(page, finished('b2'));
    await finish(page);
    await page.waitForTimeout(1000);
    equal((await mine(page)).length, 0, 'nothing is posted');
    equal(await page.locator('dialog[open]').count(), 0, 'and is not asked again');
  }

  // People pick their tees, but courses are ours: no way to add or remove one, and new ones arrive by themselves
  async function courses() {
    const docs = { ...seed };
    delete docs['courses/cseaburyoc'];
    const page = await open({ docs });
    await page.waitForFunction(() => 'courses/cseaburyoc' in JSON.parse(localStorage.docs));
    for (const hash of ['#home', '#play', '#expected', '#rounds']) {
      await page.restart(null, hash);
      await page.waitForSelector('main > :not(.wait)');
      const words = await page.evaluate(() => document.body.textContent);
      ok(!/Add a course|Remove course|Find your course/.test(words), `no course controls on ${hash}`);
    }
  }

  await Promise.all([reading(), examples(), sharing(), keepingPrivate(), courses()]);
});
