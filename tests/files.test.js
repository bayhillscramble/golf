// The files fit together: every module is preloaded, and everything the app points at exists.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { files: listed } = require('../tools/release.js');

const ROOT = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const scripts = fs
  .readdirSync(path.join(ROOT, 'js'), { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => 'js/' + file);
const page = read('index.html');

test('every module is preloaded', () => {
  const listed = [...page.matchAll(/modulepreload" href="([^"]+)/g)].map((m) => m[1]);
  const apart = ['js/main.js', 'js/recover.js'];
  assert.deepEqual(listed.sort(), scripts.filter((file) => !apart.includes(file)).sort());
});

test('every file that is pointed at exists', () => {
  const from = (text, pattern, folder = '') => [...text.matchAll(pattern)].map((m) => path.join(folder, m[1]));
  const files = [
    ...from(page, /(?:href|src)="([\w./-]+\.\w+)"/g),
    ...from(read('css/app.css'), /url\(['"]?(\.\.[^)'"]+)/g, 'css'),
    ...scripts.flatMap((file) => from(read(file), /["'(](img\/[\w.-]+)/g)),
    ...JSON.parse(read('manifest.webmanifest')).icons.map((icon) => icon.src),
  ];
  for (const file of files) assert.ok(fs.existsSync(path.join(ROOT, file)), file);
  const kept = fs.readdirSync(path.join(ROOT, 'img')).filter((file) => !/license/.test(file));
  for (const file of kept)
    assert.ok(files.includes('img/' + file) || page.includes('img/' + file), `${file} is not used`);
});

test('the list phones check a new version against is up to date (npm run release)', () => {
  assert.deepEqual(JSON.parse(read('files.json')).files, listed());
});
