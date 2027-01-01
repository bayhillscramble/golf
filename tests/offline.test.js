// Opening the app with no signal, moving to a new version as a whole, and putting itself right when its files arrive as a mixed set.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { suite } = require('./support/app.js');
const { seed } = require('./support/data.js');
const { files } = require('../tools/release.js');

suite('offline', async ({ open, ok, equal, browser, url, served }) => {
  const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
  const source = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const list = files();
  const release = (made) => (served['/files.json'] = JSON.stringify({ made, files: list }));
  list['vendor/supabase.js'] = sha(source('tests/support/fake-supabase.js'));
  release(1000);

  async function withWorker() {
    const page = await open({ docs: seed, serviceWorkers: 'allow' });
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
    });
    await page.reload(); // from here on the app runs from the copy on the phone
    await page.waitForSelector('.tiles');
    return page;
  }

  // Runs after the test below, because it puts up a new version
  async function newVersion() {
    const page = await withWorker();
    const shown = () =>
      page.evaluate(() =>
        [window.newCode || 'old', getComputedStyle(document.body).getPropertyValue('--new') || 'old'].join(),
      );
    const css = source('css/app.css') + 'body{--new:new}';
    const code = source('js/dom.js') + ';window.newCode = "new";';
    Object.assign(list, { 'css/app.css': sha(css), 'js/dom.js': sha(code) });
    served['/css/app.css'] = css; // the new style is up, the new code isn't yet
    release(2000);
    await page.reload();
    await page.waitForSelector('.tiles');
    equal(await shown(), 'old,old', 'half an update is not used');
    served['/js/dom.js'] = code;
    await page.reload();
    await page.waitForSelector('.tiles');
    equal(await shown(), 'new,new', 'the whole update is, on the next opening');
    release(1500);
    await page.reload();
    await page.waitForSelector('.tiles');
    equal(await page.evaluate(() => caches.keys()), 'app-2000', 'never back to an older one');

    // While the app is open
    await page.click('nav >> text=Play');
    await page.click('text=Tee off');
    await page.waitForSelector('#hole');
    release(3000);
    await page.evaluate(() => ((window.same = true), navigator.serviceWorker.controller.postMessage('check')));
    await page.waitForTimeout(1500);
    ok(await page.evaluate(() => window.same && document.querySelector('#hole')), 'not in the middle of a hole');
    await page.click('.phead >> text=Home');
    await page.waitForFunction(() => !window.same && document.querySelector('.tiles'));
  }

  async function noSignal() {
    const page = await withWorker();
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
  await newVersion();
});
