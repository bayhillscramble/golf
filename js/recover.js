// If the app's files didn't arrive as a set, for example while a new version was going up, get them all again. Once.
// A plain script, loaded before the app, so it works when the app itself doesn't.
(() => {
  const KEY = 'golf.recovered';
  const started = () => !document.querySelector('#main > .wait');
  async function recover() {
    if (started() || !navigator.onLine || sessionStorage[KEY]) return;
    sessionStorage[KEY] = '1';
    for (const name of await caches.keys()) await caches.delete(name);
    location.reload();
  }
  addEventListener('error', (event) => (event.target.tagName === 'SCRIPT' || event.message) && recover(), true);
})();
