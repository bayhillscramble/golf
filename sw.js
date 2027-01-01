// Opens the app without a signal. The page is always asked for first; if it doesn't come in time,
// that whole visit runs from the last copy kept on the phone, so old and new files never mix.
const CACHE = 'app-2'; // a new name drops everything kept under the old one
const PATIENCE = 4000;
const fromCopy = new Set(); // visits that are running from the copy

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(Promise.all([clients.claim(), forgetOld()])));

async function forgetOld() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
}

const kept = async (request) => (await caches.open(CACHE)).match(request, { ignoreSearch: true });

async function fresh(request) {
  const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

async function openPage(event) {
  const network = fresh(event.request);
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE));
  const page = await Promise.race([network.catch(() => null), late]);
  if (page) return page;
  const copy = await kept(event.request);
  if (!copy) return network;
  fromCopy.add(event.resultingClientId);
  return copy;
}

async function openFile(event) {
  if (fromCopy.has(event.clientId)) return (await kept(event.request)) || fresh(event.request);
  try {
    return await fresh(event.request);
  } catch (error) {
    const copy = await kept(event.request);
    if (copy) return copy;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  if (method !== 'GET' || new URL(url).origin !== location.origin) return;
  event.respondWith(mode === 'navigate' ? openPage(event) : openFile(event));
});
