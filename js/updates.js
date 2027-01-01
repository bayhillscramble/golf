// Moves to a new version of the app when one is ready, but never in the middle of something.
const worker = navigator.serviceWorker;
let ready = false;

const busy = () =>
  document.querySelector('dialog[open], #hole, form') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
const moveOn = () => ready && !busy() && location.reload();

export function startUpdates() {
  if (!worker) return;
  worker.addEventListener('message', () => {
    ready = true;
    moveOn();
  });
  addEventListener('hashchange', () => setTimeout(moveOn));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) worker.controller?.postMessage('check');
  });
  if (location.protocol === 'https:') worker.register('sw.js').catch(() => {});
}
