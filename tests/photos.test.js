// Photos of a hole: take one, look through them, see them on the round, and delete one.
const { suite } = require('./support/app.js');
const { seed, lives } = require('./support/data.js');

suite('photos', async ({ open, ok, equal, out }) => {
  const page = await open({ docs: { ...seed, 'rounds/lv': lives('solo', 'mid') }, hash: '#play' });
  await page.waitForSelector('#hole');
  const picture = async (color) => {
    const png = await page.evaluate((c) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 300 });
      const paint = canvas.getContext('2d');
      paint.fillStyle = c;
      paint.fillRect(0, 0, 400, 300);
      return canvas.toDataURL('image/png').split(',')[1];
    }, color);
    return { name: 'hole.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  };
  const loaded = (selector) =>
    page.waitForFunction((s) => document.querySelector(s)?.naturalWidth > 0, selector + ' img[data-ph]');

  await page.setInputFiles('label.cam input', await picture('#386'));
  await page.waitForSelector('dialog.viewer[open]');
  await loaded('.vtrack');
  equal(await page.textContent('#vn'), '', 'one photo');
  await page.setInputFiles('.vbot input >> nth=1', await picture('#863'));
  await page.waitForFunction(() => document.querySelector('#vn')?.textContent === '2 of 2');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/photos-viewer.png` });
  await page.click('.vtop >> text=Done');
  equal(await page.textContent('.cam.has i'), '2', 'how many on the hole');
  await loaded('.cam.has');

  await page.click('.phead >> text=Home');
  await page.click('nav >> text=Rounds');
  await page.waitForSelector('.reel button');
  await loaded('.reel');
  equal(await page.locator('.reel button').count(), 2, 'photos on Rounds');
  await page.click('.reel button >> nth=0');
  await page.click('#vdel');
  await page.waitForTimeout(300);
  const sure = page.locator('dialog .btn.red, dialog .item.del, dialog >> text=Delete photo');
  if (await sure.count()) await sure.first().click();
  await page.waitForFunction(() => document.querySelectorAll('.reel button').length === 1);
  ok(await page.locator('.reel').count(), 'the other photo stays');
});
