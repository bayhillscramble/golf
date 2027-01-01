import { $ } from './dom.js';
import { esc } from './draw.js';

export const hideToast = () => {
  clearTimeout(toast.t);
  $('#toast').className = '';
};

export const toast = (t, undo) => {
  const el = $('#toast');
  const ms = undo ? 5000 : 2000;
  el.innerHTML = `<span>${esc(t)}</span>${undo ? '<button>Undo</button>' : ''}`;
  el.className = 'on';
  clearTimeout(toast.t);
  toast.at = Date.now();
  toast.end = toast.at + ms;
  toast.t = setTimeout(hideToast, ms);
  if (undo)
    $('button', el).onclick = () => {
      hideToast();
      undo();
    };
};

export function startToast() {
  // A message belongs to the page it appeared on, and never outlives its time if the phone was asleep
  addEventListener('hashchange', () => {
    if (Date.now() - (toast.at || 0) > 400) hideToast();
  });
  for (const e of ['visibilitychange', 'pageshow'])
    addEventListener(
      e,
      () => {
        if (Date.now() > (toast.end || 0)) hideToast();
      },
      true,
    );
}
