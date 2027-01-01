// Keeps the whole app on the phone, one complete version at a time, so it opens fast and without a signal.
// The host can serve old and new files side by side for a while after a release. So a new version is fetched
// in full and checked against files.json, and is used only once every file matches; until then the last one stays.
const LIST = 'files.json';
const PATIENCE = 3000; // how long opening the app waits for a newer version
const using = new Map(); // which version each open page started with
let updating = null;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const kept = (name, file) => caches.match(file, { cacheName: name, ignoreSearch: true });

/** The newest version that is all here. The list goes in last, so a version that has it is complete. */
async function current() {
  for (const name of (await caches.keys()).reverse()) if (await kept(name, LIST)) return name;
  return null;
}

async function fingerprint(response) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function getNewer() {
  const list = await fetch(LIST, { cache: 'no-cache' });
  if (!list.ok) return;
  const { made, files } = await list.clone().json();
  const last = await current();
  const had = last ? await (await kept(last, LIST)).json() : { made: 0, files: {} };
  if (made <= had.made) return;
  const name = `app-${made}`;
  const cache = await caches.open(name);
  await Promise.all(
    Object.entries(files).map(async ([file, print]) => {
      if (await kept(name, file)) return;
      const same = had.files[file] === print && (await kept(last, file));
      const response = same || (await fetch(file, { cache: 'no-cache' }));
      if (!same && (await fingerprint(response.clone())) !== print) throw new Error(`${file} is not up to date yet`);
      await cache.put(file, response);
    }),
  );
  await cache.put(LIST, list);
}

/** Looks for a newer version. No signal, or a release that is still going up, leaves things as they are. */
const update = () =>
  (updating ||= getNewer()
    .catch(() => {})
    .finally(() => (updating = null)));

/** Tells a page when something newer than it started with is ready. */
async function tell(page, started) {
  if ((await current()) !== started) page?.postMessage('new version');
}

async function openPage(event) {
  const checked = update();
  await Promise.race([checked, (await current()) ? wait(PATIENCE) : checked]);
  const name = await current();
  if (!name) return fetch(event.request);
  using.set(event.resultingClientId, name);
  const made = (key) => Number(key.slice(4));
  for (const other of await caches.keys()) if (made(other) < made(name)) await caches.delete(other);
  return kept(name, 'index.html');
}

async function openFile(event) {
  const name = using.get(event.clientId) || (await current());
  return (name && (await kept(name, event.request))) || fetch(event.request);
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(update());
});
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));
self.addEventListener('message', (event) => {
  const check = async () => {
    const started = using.get(event.source.id) || (await current());
    await update();
    await tell(event.source, started);
  };
  event.waitUntil(check());
});
self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  if (method !== 'GET' || new URL(url).origin !== location.origin) return;
  if (mode !== 'navigate') return event.respondWith(openFile(event));
  const opened = openPage(event);
  event.respondWith(opened);
  // A version that took longer than the page could wait for
  const after = async () => {
    await opened;
    await update();
    const id = event.resultingClientId;
    if (using.has(id)) await tell(await clients.get(id), using.get(id));
  };
  event.waitUntil(after().catch(() => {}));
});
