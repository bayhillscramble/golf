// Every hole starts at par: moving on saves it, looking ahead doesn't.
const { suite, setStep, addPlayers } = require('./support/app.js');
const { docsOf } = require('./support/data.js');

suite('par to start', async ({ open, ok, equal }) => {
  const begin = async (friends) => {
    const page = await open({ docs: docsOf([], { startHcp: 14 }), hash: '#play' });
    await page.click('[data-act=game][data-v=solo]');
    if (friends) {
      await page.click('[data-act=group][data-v="1"]');
      await addPlayers(page, friends);
    }
    await page.click('text=Tee off');
    await page.waitForSelector('#hole');
    return page;
  };
  const holes = async (page) => {
    await page.waitForTimeout(900); // until it's saved
    return Object.values(await page.docs()).find((d) => d.status === 'live').holes;
  };

  async function alone() {
    const page = await begin();
    await page.click('[data-k=next]');
    await page.click('[data-k=fwd]');
    await page.click('[data-k=fwd]');
    equal(
      (await holes(page)).slice(0, 4).map((h) => h.score),
      '4,,,',
      'Next hole saves par; the arrow only looks ahead',
    );
    await page.click('[data-k=prev]');
    await setStep(page, 'putts', 2);
    await page.click('[data-k=fwd]');
    const third = (await holes(page))[2];
    equal([third.score, third.putts], [third.par, 2], 'the arrow saves a hole that was filled in');
  }

  async function together() {
    const page = await begin([['Saj', '21']]);
    await page.click('text=Saj’s score next');
    await setStep(page, 'score', 6);
    await page.click('text=Next hole');
    const [first] = await holes(page);
    equal([first.score, Object.values(first.o)[0]], '4,6', 'par for one, a changed score for the other');
    ok(await page.locator('text=Saj’s score next').count(), 'and the same again on the next hole');
  }

  await Promise.all([alone(), together()]);
});
