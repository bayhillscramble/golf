// Opening the app with no signal, and putting itself right when its files arrive as a mixed set.
const { suite } = require('./support/app.js');
const { seed } = require('./support/data.js');

suite('offline', async ({ open, ok, browser, url }) => {
  async function noSignal() {
    const page = await open({ docs: seed, serviceWorkers: 'allow' });
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
    });
    await page.reload(); // this visit goes through the worker, which keeps a copy of everything
    await page.waitForSelector('.tiles');
    await page.evaluate(() => caches.open('app-2').then((kept) => kept.match('js/scorecard.js')));
    await page.waitForTimeout(500);
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector('.tiles');
    await page.click('nav >> text=Rounds');
    await page.waitForSelector('#rlist a');
    ok(await page.evaluate(() => !navigator.onLine), 'still offline');
  }

  async function mixedFiles() {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    let first = true;
    await context.route(/js\/format\.js/, (route) => {
      if (!first) return route.continue();
      first = false;
      return route.fulfill({ contentType: 'text/javascript', body: 'export const old = 1;' });
    });
    await page.goto(url);
    await page.waitForSelector('.doors', { timeout: 6000 });
    ok(!first, 'the old file was served once');
  }

  await Promise.all([noSignal(), mixedFiles()]);
});
