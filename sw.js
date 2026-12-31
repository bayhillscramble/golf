// Opens the app without a signal: always tries the network first and falls back to the last copy
const NAME = 'app-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), ours = u.origin === location.origin, font = /(^|\.)(googleapis|gstatic)\.com$/.test(u.hostname) && u.hostname.startsWith('fonts.');
  if (e.request.method !== 'GET' || !(ours || font)) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), kept = () => c.match(e.request, { ignoreSearch: ours }), slow = new Promise(r => setTimeout(r, 4000));
    const net = fetch(e.request, ours ? { cache: 'no-cache' } : {}).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; });
    net.catch(() => {});
    return await Promise.race([net.catch(() => null), slow]) || await kept() || net;
  })());
});
