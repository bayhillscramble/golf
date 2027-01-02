// A live round on the real server: every player has an account and a phone of their own.
// Makes its own accounts and deletes them when it is done. INVITE=<the invite code> node tests/live.test.js <stroke|scramble|teams|best|alt>
const crypto = require('node:crypto');
const { suite, setStep } = require('./support/app.js');

const GAMES = {
  stroke: { button: 'Stroke play', also: 'text=With friends' },
  scramble: { button: 'Scramble' },
  teams: { button: 'Scramble', also: '[data-act=vs][data-v="1"]', net: true },
  best: { button: 'Best ball', net: true },
  alt: { button: 'Alternate shot', players: 2 },
};
const kind = process.argv[2] || 'scramble';
const game = GAMES[kind];
const PLAYERS = [
  ['Ann', 8],
  ['Ben', 14],
  ['Dana', 20],
  ['Evan', 11],
].slice(0, game.players || 4);
const LATE = { timeout: 20000 };

suite(
  `live ${kind}`,
  async ({ open, ok, equal, out }) => {
    const password = crypto.randomBytes(12).toString('hex');
    const run = crypto.randomBytes(5).toString('hex');
    const phones = [];

    async function join(k, hash = '') {
      const [name, handicap] = PLAYERS[k];
      const page = await open({ hash, signedIn: false, inset: [59, 34], ignoreHTTPSErrors: true });
      page.setDefaultTimeout(15000);
      await page.click('text=Create account');
      await page.fill('#ae', `livecheck${run}-${name.toLowerCase()}@example.com`);
      await page.fill('#ap', password);
      await page.fill('#ai', process.env.INVITE || '');
      await page.click('#ago');
      await page.waitForSelector('#welf');
      phones[k] = page;
      await page.fill('#wn', name);
      await page.fill('#wh', String(handicap));
      await page.click('#welf .btn');
      await page.waitForSelector('.tiles');
      return page;
    }

    /** Waits for something to reach a phone. */
    const reaches = (page, what, test, argument) =>
      page.waitForFunction(test, argument, LATE).catch(() => ok(false, `never arrived: ${what}`));
    const scoreOn = (page, which, value, what) =>
      reaches(page, what, ([w, v]) => document.querySelector(`.step[data-s=${w}]`).dataset.now === v, [
        which,
        String(value),
      ]);
    const playerShows = (page, name, start, what) =>
      reaches(
        page,
        what,
        ([n, s]) =>
          [...document.querySelectorAll('.whos button')].some(
            (b) => b.textContent.includes(n) && b.querySelector('small').textContent.startsWith(s),
          ),
        [name, String(start)],
      );
    const teeIs = (page, box, name, tee, what) =>
      reaches(
        page,
        what,
        ([b, n, t]) =>
          [...document.querySelectorAll(`${b} .item`)].some(
            (e) =>
              e.querySelector('b')?.textContent.replace(/ \(.*/, '') === n && e.querySelector('select')?.value === t,
          ),
        [box, name, tee],
      );
    const yards = async (page) => (await page.textContent('.hname p')).match(/(\d{3}(?:–\d{3})?) y(?:ar)?ds?/)[1];

    async function lobby() {
      const host = await join(0);
      await host.click(`.games >> text=${game.button}`);
      if (game.also) await host.click(game.also);
      await host.selectOption('#scourse', 'cbayhillcc');
      if (game.net && (await host.getAttribute('[data-act=net]', 'aria-checked')) === 'false') {
        await host.click('[data-act=net]');
      }
      await host.click('text=Invite players');
      await host.waitForSelector('#lobby .duo');
      const code = await host.evaluate(async () => (await import('/js/state.js')).state.game.code);
      equal(await host.locator('[data-act=livego]').count(), 0, 'can’t start alone');

      // Ben finds it on the front page; the others open the link
      await Promise.all(PLAYERS.slice(1).map((_, i) => join(i + 1, i ? '#join-' + code : '')));
      const ben = phones[1];
      await ben.click('[data-act=joins]');
      await ben.waitForSelector(`[data-act=joinround][data-v="${code}"]`);
      await ben.waitForTimeout(500);
      await ben.screenshot({ path: `${out}/live-join.png` });
      await host.screenshot({ path: `${out}/live-lobby.png` });
      await ben.click(`[data-act=joinround][data-v="${code}"]`);
      for (const page of phones) {
        await reaches(
          page,
          'everyone in the lobby',
          (n) => document.querySelectorAll('#lobby .duo').length === n,
          phones.length,
        );
      }

      if (kind === 'best' || kind === 'teams') {
        const button = (name) => host.locator(`#lobby .item:has-text("${name}") .sidebtn`);
        for (const [name, side] of [
          ['Ben', 'With'],
          ['Dana', 'Against'],
          ['Evan', 'Against'],
        ]) {
          if ((await button(name).textContent()).includes(side)) continue;
          await button(name).click();
          await button(name).filter({ hasText: side }).waitFor();
        }
      }
      await host.selectOption('#lobby .item:has-text("Ben") select', 'Blue');
      await teeIs(ben, '#lobby', 'Ben', 'Blue', 'the tees the host picked for Ben');
      equal(await host.locator('#lobby small[data-ex]:has-text("Expected")').count(), phones.length, 'expected scores');
      if (kind === 'alt') await host.click('[data-act=lfirst] >> nth=1');
      await host.click('[data-act=livego]');
      for (const page of phones) await page.waitForSelector('#hole');
    }

    // Ben moves to other tees mid-round, without a signal at first
    async function newTees() {
      const [ann, ben] = phones;
      const both = { scramble: '380–436,380–436', teams: '380–436,380–436', alt: '436,436' }[kind] || '380,436';
      equal([await yards(ann), await yards(ben)], both, 'yards from each player’s tees');
      await ben.context().setOffline(true);
      await ben.click('text=Scorecard');
      await ben.selectOption('[data-rtee=me]', 'Red');
      await ben.waitForTimeout(700);
      await ben.context().setOffline(false);
      await ben.click('dialog >> text=Done');
      equal(await yards(ben), '380', 'yards from the new tees');
      await ann.click('text=Scorecard');
      await teeIs(ann, '.teeset', 'Ben', 'Red', 'Ben’s new tees');
      await ann.click('dialog >> text=Done');
    }

    // Anyone can fix anyone's score, and its owner can change it back
    async function fixing() {
      const [ann, ben, dana] = phones;
      await ann.click('.whos button:has-text("Ben")');
      equal(await ann.textContent('.step h3'), 'Ben’s score', 'whose score');
      await setStep(ann, 'score', 9);
      await ben.click('.whos button:has-text("Ben")');
      await scoreOn(ben, 'score', 9, 'Ann’s fix on Ben’s phone');
      await playerShows(dana, 'Ben', 9, 'Ann’s fix on Dana’s phone');
      await setStep(ben, 'score', 5);
      await scoreOn(ann, 'score', 5, 'Ben’s own change');
      await ann.click('.whos button >> nth=0');
    }

    const play = {
      async stroke() {
        const [ann, , dana] = phones;
        await Promise.all(phones.map((p, k) => setStep(p, 'score', [4, 5, 6, 4][k])));
        await setStep(dana, 'putts', 3);
        for (const page of phones) {
          for (const [k, [name]] of PLAYERS.entries())
            await playerShows(page, name, [4, 5, 6, 4][k], `${name}’s score`);
        }
        const heads = await Promise.all(phones.map((p) => p.textContent('.phead .figs')));
        ok(
          heads.every((head, k) => head.startsWith(`${[4, 5, 6, 4][k]}Gross`) && /Net/.test(head)),
          `gross and net on every phone: ${heads}`,
        );
        await ann.click('text=Scorecard');
        const places = await ann.locator('dialog .lead .pl2').allTextContents();
        equal(places, 'T1,T1,3rd,4th', 'places');
        await ann.click('dialog >> text=Done');
        await dana.click('[data-k=next]');
        await dana.evaluate(() => scrollTo(0, 0));
        await dana.waitForTimeout(1500);
        await ann.waitForSelector('.moved');
        equal(await ann.locator('.phead .figs').count(), 1, 'scores stay when others move on');
        await ann.screenshot({ path: `${out}/live-moved.png` });
        await dana.click('[data-k=prev]');
        await ann.click('text=Scorecard');
        await ann.click('.lead .item:has-text("Dana")');
        await reaches(ann, 'Dana’s putts', () => /3Putts/.test(document.querySelector('#pcard').textContent));
        await setStep(dana, 'score', 7);
        await reaches(ann, 'a change on an open card', () =>
          /7Gross \+3/.test(document.querySelector('#pcard').textContent),
        );
        await ann.click('dialog >> text=Back');
        await ann.click('dialog >> text=Done');
        await fixing();
      },

      async best() {
        const [ann, , , evan] = phones;
        await Promise.all(phones.map((p, k) => setStep(p, 'score', [4, 5, 6, 4][k])));
        for (const page of phones) {
          for (const [k, [name]] of PLAYERS.entries())
            await playerShows(page, name, [4, 5, 6, 4][k], `${name}’s score`);
        }
        await fixing();
        // A dead spot on the course loses nothing
        await evan.context().setOffline(true);
        await evan.click('[data-k=fwd]');
        await setStep(evan, 'score', 3);
        await evan.waitForTimeout(1500);
        await evan.context().setOffline(false);
        await ann.click('[data-k=fwd]');
        await playerShows(ann, 'Evan', 3, 'a score entered without a signal');
      },

      // One score for each side; both phones on a side share it
      async teams() {
        const [ann, ben, dana, evan] = phones;
        await Promise.all([setStep(ann, 'score', 4), setStep(dana, 'score', 6)]);
        await scoreOn(ben, 'score', 4, 'the team score on Ben’s phone');
        await scoreOn(evan, 'score', 6, 'the team score on Evan’s phone');
        await reaches(ann, 'the match', () => /^1 up/.test(document.querySelector('.figs').innerText));
        await reaches(dana, 'the match', () => /^1 down/.test(document.querySelector('.figs').innerText));
        await ann.click('[data-v=foe]');
        await setStep(ann, 'score', 3);
        await scoreOn(dana, 'score', 3, 'Ann’s fix on the other side');
        await scoreOn(ben, 'score', 4, 'Ben’s side is untouched');
        await ann.click('[data-v=me]');
        await setStep(ben, 'putts', 1);
        await scoreOn(ann, 'putts', 1, 'putts within the team');
        equal(await dana.evaluate(() => document.querySelector('.step[data-s=putts]').dataset.now), '', 'their putts');
      },

      // Two phones on the same hole at once: score on one, putts on the other
      async shared() {
        const [ann, ben] = phones;
        await setStep(ann, 'score', 5);
        await scoreOn(ben, 'score', 5, 'the score');
        await Promise.all([setStep(ann, 'score', 4), setStep(phones.at(-1), 'putts', 1)]);
        for (const page of phones) {
          await scoreOn(page, 'score', 4, 'a score entered at the same time');
          await scoreOn(page, 'putts', 1, 'putts entered at the same time');
        }
      },

      async scramble() {
        const [ann, ben, dana] = phones;
        await play.shared();
        await dana.click('.team button >> nth=0');
        await reaches(ann, 'whose drive', () => document.querySelector('.strack .sh .av')?.dataset.i === 'Da');
        await ben.click('.strack.close .sh >> nth=-1');
        await ben.click('[data-act=gimme]');
        await reaches(ann, 'the gimme', () => !!document.querySelector('.strack.close .av.given'));
      },

      async alt() {
        await play.shared();
        const turns = await Promise.all(phones.map((p) => p.textContent('.spick h3')));
        equal(turns, 'Ben tees off,You tee off', 'who tees off');
      },
    };

    // A new profile picture reaches the others
    async function picture() {
      const [ann, ben] = phones;
      const png = await ben.evaluate(() => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 200 });
        canvas.getContext('2d').fillRect(0, 0, 300, 200);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await ben.click('.phead >> text=Home');
      await ben.click('.mypic');
      await ben.setInputFiles('[data-pic]', {
        name: 'me.png',
        mimeType: 'image/png',
        buffer: Buffer.from(png, 'base64'),
      });
      await ben.waitForSelector('#pics .av.xl.pic');
      await ben.waitForTimeout(1500);
      await ben.click('dialog >> text=Done');
      await ben.click('.resume');
      await ann.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith('golf.pics.'));
        localStorage[key] = JSON.stringify({ ...JSON.parse(localStorage[key]), at: {} });
      });
      await ann.reload();
      await ann.waitForSelector('.resume, #hole');
      if (await ann.locator('.resume').count()) await ann.click('.resume');
      await reaches(ann, 'Ben’s photo', () => !!document.querySelector('.hole .av.pic'));
    }

    async function finish() {
      const [ann, ben] = phones;
      await ann.click('text=Scorecard');
      await ann.click('dialog >> text=Finish round');
      await ann.click('text=Finish anyway');
      await ann.waitForSelector('[data-act=remove]');
      equal(await ben.locator('#hole').count(), 1, 'the others keep playing');
    }

    const remove = (page) =>
      page.evaluate(async () => {
        const { rpc } = await import('/js/cloud/client.js');
        await rpc('delete_me');
      });

    try {
      await lobby();
      await newTees();
      await play[kind]();
      await picture();
      await finish();
    } finally {
      await Promise.all(
        phones.filter(Boolean).map((p) => remove(p).catch(() => ok(false, 'an account was not deleted'))),
      );
    }
  },
  { fake: false },
);
