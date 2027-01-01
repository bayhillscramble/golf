// Scramble, two teams, best ball and alternate shot, scored on one phone from the first tee to the result.
const { suite, setStep, addPlayers } = require('./support/app.js');
const { seed } = require('./support/data.js');

const BAY_HILL = 'cbayhillcc';
const PLAYERS = [
  ['Noah', 11],
  ['Saj', 14],
  ['Laurie', 21],
];

suite('team games', async ({ open, ok, equal, out }) => {
  const game = async (page, name) => {
    await page.click('nav >> text=Play');
    await page.click(`[data-act=game][data-v=${name}]`);
    await page.selectOption('#scourse', BAY_HILL);
  };
  const par = async (page) => +(await page.textContent('.hname p')).match(/Par (\d)/)[1];
  const saved = async (page, kind) => {
    await page.waitForTimeout(900);
    return Object.values(await page.docs()).find((d) => d.game === kind && d.status !== 'done' && d.holes);
  };
  const fits = async (page, what) =>
    equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0, `${what} fits`);

  async function scramble() {
    const page = await open({ docs: seed });
    await game(page, 'scramble');
    await page.click('text=Tee off');
    equal(await page.textContent('#serr'), 'Add who’s on your team.', 'needs a team');
    await addPlayers(page, PLAYERS);
    await page.selectOption('#stee', 'Yellow');
    await page.selectOption('[data-ptee=m-noah]', 'Yellow');
    await page.selectOption('[data-ptee=m-saj]', 'Red');
    await page.selectOption('[data-ptee=m-laurie]', 'White (women)');
    await page.selectOption('#sdrives', '3');
    await page.click('text=Tee off');
    await page.waitForSelector('#hole');
    ok(/360–413 yd/.test(await page.textContent('.hname')), 'yards across the team’s tees');
    equal(await page.locator('.team .from').allTextContents(), '413 yd,413 yd,380 yd,360 yd', 'yards from each tee');

    // Whose shot, one at a time; the last putt can be a gimme
    const by = (n) => page.click(`.team [data-act=by] >> nth=${n}`);
    const question = () => page.textContent('.spick h3');
    await setStep(page, 'score', 4);
    equal(await question(), 'Whose drive did you use?', 'first');
    for (const n of [0, 1, 2]) {
      equal(await page.locator('[data-act=gimme]').count(), 0, `no gimme on shot ${n + 1}`);
      await by(n);
    }
    equal(await question(), 'Who holed it?', 'last');
    await page.click('[data-act=gimme]');
    equal(await question(), 'Every shot is in', 'a gimme finishes the hole');
    await page.screenshot({ path: `${out}/scramble-gimme.png` });
    await page.click('text=Scorecard');
    const split = (await page.textContent('.split')).replace(/\s+/g, ' ');
    ok(/Drives1/.test(split) && /Approaches1/.test(split) && /Putts1/.test(split), `shots by kind: ${split}`);
    ok(/1 gimme, not counted/.test(split), 'the gimme is nobody’s putt');
    await page.click('dialog >> text=Done');
    await page.click('.strack .sh >> nth=3');
    await by(1);
    equal((await saved(page, 'scramble')).holes[0].gimme, null, 'a player replaces the gimme');

    // The rest of the round
    await page.click('[data-k=next]');
    for (let hole = 1; hole < 18; hole++) {
      const p = await par(page);
      await setStep(page, 'score', p - (hole % 3 ? 0 : 1));
      await setStep(page, 'putts', hole % 3 ? 2 : 1);
      const shots = await page.locator('.strack .sh').count();
      for (let k = 0; k < shots; k++) await by((hole * 7 + k * 3) % 4);
      if (hole === 5) {
        await setStep(page, 'score', 9);
        await fits(page, 'a long hole');
      }
      await page.click('[data-k=next]');
      if (await page.locator('#cheer').count()) await page.click('#cheer');
    }
    await page.waitForSelector('.awards');
    await page.screenshot({ path: `${out}/scramble-round.png`, fullPage: true });

    // Next time everyone is back on their own tees
    await game(page, 'scramble');
    await addPlayers(page, PLAYERS);
    const tees = await page.locator('.texp select').evaluateAll((list) => list.map((s) => s.value));
    equal(tees, 'Yellow,Yellow,Red,White (women)', 'tees are remembered');
    await page.selectOption('#scourse', 'cevermoreln');
    equal(await page.inputValue('[data-ptee=m-laurie]'), 'White (women)', 'and carried to another course');
  }

  async function twoTeams() {
    const page = await open({ docs: seed });
    await game(page, 'scramble');
    await page.click('[data-act=vs][data-v="1"]');
    await addPlayers(page, PLAYERS);
    const side = (name) => page.click(`.item:has-text("${name}") .sidebtn`);
    const sideOf = (name) => page.textContent(`.item:has-text("${name}") .sidebtn`);
    for (const [name, want] of [
      ['Noah', 'With you'],
      ['Saj', 'Against you'],
      ['Laurie', 'Against you'],
    ]) {
      if ((await sideOf(name)) !== want) await side(name);
      equal(await sideOf(name), want, `${name}’s team`);
    }
    await page.click('text=Tee off');
    await page.waitForSelector('#hole');
    await setStep(page, 'score', 4);
    await page.click('[data-v=foe]');
    equal(await page.textContent('.step h3'), 'Their score', 'their score');
    await setStep(page, 'score', 5);
    const round = await saved(page, 'scramble');
    equal([round.holes[0].score, round.holes[0].foe], '4,5', 'both scores');
    equal(
      round.foes.map((p) => p.name),
      'Saj,Laurie',
      'the other team',
    );
  }

  async function bestBall() {
    const page = await open({ docs: seed });
    await game(page, 'best');
    await addPlayers(page, PLAYERS);
    await page.click('[data-act=side] >> nth=1');
    await page.click('[data-act=net]');
    await page.click('text=Tee off');
    await page.waitForSelector('.whos');
    equal((await saved(page, 'best')).net, true, 'played with handicaps');
    for (let hole = 0; hole < 18; hole++) {
      const p = await par(page);
      await setStep(page, 'score', p + (hole % 2));
      await setStep(page, 'putts', 2);
      await page.click('.whos button >> nth=1');
      await setStep(page, 'score', p + 1);
      await page.click('[data-k=nextp]');
      if (hole === 2) await page.click('text=Picked up');
      else await setStep(page, 'score', p + 1);
      if (hole === 4) await fits(page, 'a partner’s score');
      await page.click('[data-k=nextp]');
      await setStep(page, 'score', p + 2);
      await page.click('[data-k=next]');
    }
    await page.waitForSelector('text=/You (won|lost)|Match halved/');
    await page.click('nav >> text=Insights');
    await page.click('[data-act=tab][data-v=team]');
    await page.waitForSelector('h2 >> text=Best ball');
  }

  async function alternateShot() {
    const page = await open({ docs: seed });
    await game(page, 'alt');
    await addPlayers(page, PLAYERS.slice(1, 2));
    equal(await page.locator('[data-act=newmate]').count(), 0, 'one partner only');
    await page.click('[data-act=first][data-v=them]');
    await page.click('text=Alternate shot rules');
    await page.click('dialog >> text=Done');
    await page.click('text=Tee off');
    await page.waitForSelector('.spick');
    equal(await page.textContent('.spick h3'), 'Saj tees off', 'odd holes');
    await setStep(page, 'score', 5);
    await setStep(page, 'putts', 1);
    await page.click('[data-act=pens]');
    await page.click('text=Water');
    await page.click('dialog >> text=Done');
    const order = await page.locator('.strack .av').evaluateAll((list) => list.map((e) => e.dataset.i));
    equal(order, 'Sa,Ca,Sa,Ca', 'a penalty doesn’t change whose turn it is');
    await page.click('[data-k=next]');
    equal(await page.textContent('.spick h3'), 'You tee off', 'even holes');
    for (let hole = 1; hole < 18; hole++) {
      await setStep(page, 'score', (await par(page)) + (hole % 2));
      await setStep(page, 'putts', 2);
      await page.click('[data-k=next]');
    }
    await page.waitForSelector('text=Who hit what');
  }

  async function strokePlay() {
    const page = await open({ docs: seed });
    await game(page, 'solo');
    await page.click('[data-act=group][data-v="1"]');
    await addPlayers(page, [...PLAYERS, ['Alexander', '']]);
    equal(await page.locator('[data-act=newmate]').count(), 0, 'up to five players');
    await page.click('text=Tee off');
    await page.waitForSelector('.whos');
    equal(await page.locator('.whos button').count(), 5, 'five on the hole');
    await fits(page, 'five players');
    await page.click('.whos button >> nth=1');
    await page.click('[data-k=scoreset]');
    ok(/^\D*4/.test(await page.textContent('.whos small >> nth=1')), 'the score goes to the right player');
    ok(/–/.test(await page.textContent('.whos small >> nth=0')), 'and not to you');
    // Changing a player and their tees after teeing off
    await page.click('text=Scorecard');
    await page.click('[data-act=editin] >> nth=0');
    await page.fill('#mn', 'Richard');
    await page.click('dialog >> text=Save');
    await page.waitForSelector('#card');
    await page.selectOption('[data-rtee=m-noah]', 'Blue');
    await page.click('dialog >> text=Done');
    const round = await saved(page, 'stroke');
    equal(round.team[1].name, 'Richard', 'renamed mid-round');
    equal([round.team[1].tee, round.team[1].rating], 'Blue,74', 'new tees mid-round');
  }

  // Charger has nine holes: play it once, or twice for eighteen
  async function chargerTwice() {
    const page = await open({ docs: seed });
    await game(page, 'solo');
    await page.click('[data-act=nine][data-v=front]');
    await page.selectOption('#scourse', 'cbayhillch');
    equal(await page.locator('[data-act=nine]').allTextContents(), '9 holes,18 holes', 'two choices');
    equal(await page.getAttribute('[data-act=nine][data-v=all]', 'aria-pressed'), 'true', 'nine unless you say so');
    ok(/par 36/.test(await page.textContent('#setup')), 'par for nine');
    const nine = +(await page.textContent('#hexp'));
    await page.click('[data-act=nine][data-v=twice]');
    ok(/par 72/.test(await page.textContent('#setup')), 'par for eighteen');
    const both = +(await page.textContent('#hexp'));
    ok(Math.abs(both - nine * 2) <= 2, `expected ${nine} for nine, ${both} for eighteen`);
    await page.screenshot({ path: `${out}/charger-setup.png` });
    await page.click('#setup a[href="#expected"]');
    equal(await page.textContent('#exp'), both, 'the same on the expected score page');
    await page.screenshot({ path: `${out}/charger-expected.png` });
    await page.click('[data-act=startfc]');
    equal(await page.getAttribute('[data-act=nine][data-v=twice]', 'aria-pressed'), 'true', 'still eighteen');
    await page.click('text=Tee off');
    await page.waitForSelector('#hole');
    const first = await page.textContent('.hname p');
    for (let hole = 0; hole < 9; hole++) {
      await setStep(page, 'score', 5);
      await page.click('[data-k=next]');
    }
    equal(await page.textContent('.hname h1'), 'Hole 10', 'the tenth');
    const again = await page.textContent('.hname p');
    const yards = (words) => words.match(/Par \d|\d+ yards/g);
    equal(yards(again), yards(first), 'is the first hole again');
    await page.screenshot({ path: `${out}/charger-10.png` });
    for (let hole = 9; hole < 18; hole++) {
      await setStep(page, 'score', 5);
      await page.click('[data-k=next]');
    }
    await page.waitForSelector('[data-act=remove]');
    await page.waitForTimeout(900);
    const docs = Object.values(await page.docs());
    const round = docs.find((d) => d.courseId === 'cbayhillch' && d.holesN === 18);
    equal([round.par, round.status, round.holes.length], '72,done,18', 'saved as eighteen');
    equal(docs.find((d) => d.id === 'cbayhillch').pars.length, 9, 'the course itself is unchanged');
    await page.click('text=Keep them private');
    await game(page, 'solo');
    equal(await page.locator('[data-act=nine]').count(), 3, 'other courses keep their three choices');
  }

  // A corrected scorecard reaches people who already have the course, and they keep their tees
  async function newCard() {
    const old = structuredClone(seed);
    const key = Object.keys(old).find((k) => k.endsWith('courses/cbayhillch'));
    Object.assign(old[key], { tee: 'Red', rating: 32.4, slope: 104, si: [9, 17, 7, 3, 1, 13, 15, 11, 5] });
    delete old[key].edition;
    const page = await open({ docs: old });
    await page.waitForTimeout(700);
    const c = (await page.docs())[key];
    equal([c.edition, c.tee, c.rating, c.slope, c.si], '2,Red,31.9,107,8,3,6,1,4,7,5,2,9', 'the new card');
    await page.click('nav >> text=Play');
    await page.click('[data-act=game][data-v=best]');
    await page.selectOption('#scourse', 'cbayhillch');
    await addPlayers(page, [['Laurie', 21.6]]);
    await page.selectOption('[data-ptee=m-laurie]', 'Yellow/Red (women)');
    await page.screenshot({ path: `${out}/card-setup.png`, fullPage: true });
    await page.click('text=Tee off');
    ok(/276 yards.*Handicap 8/.test(await page.textContent('.hname p')), 'men’s order on the first');
    await page.screenshot({ path: `${out}/card-hole.png` });
    await page.click('.whos >> text=Laurie');
    const hers = await page.textContent('.hname p');
    ok(/288 yards.*Handicap 3/.test(hers), `women’s order for Laurie: ${hers}`);
  }

  await Promise.all([newCard(), chargerTwice(), scramble(), twoTeams(), bestBall(), alternateShot(), strokePlay()]);
});
