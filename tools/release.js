// Lists every file of the app with its fingerprint, in files.json. Run before publishing: npm run release
// Phones switch to a new version only when they hold every file on this list, exactly as listed (see sw.js).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LIST = path.join(ROOT, 'files.json');
const apart = /license|share\.jpg/i; // for people and for link previews, not for the app

function files() {
  const inside = (folder) =>
    fs
      .readdirSync(path.join(ROOT, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(ROOT, path.join(entry.parentPath, entry.name)));
  const names = ['index.html', 'manifest.webmanifest', ...['css', 'fonts', 'img', 'js', 'vendor'].flatMap(inside)];
  const print = (name) =>
    crypto
      .createHash('sha256')
      .update(fs.readFileSync(path.join(ROOT, name)))
      .digest('hex');
  return Object.fromEntries(
    names
      .filter((name) => !apart.test(name))
      .sort()
      .map((name) => [name, print(name)]),
  );
}

if (require.main === module) {
  const now = files();
  const last = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : {};
  if (JSON.stringify(last.files) !== JSON.stringify(now))
    fs.writeFileSync(LIST, JSON.stringify({ made: Date.now(), files: now }, null, 1) + '\n');
}

module.exports = { files };
