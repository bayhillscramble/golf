import { $, dialog } from './dom.js';
import { esc } from './draw.js';
import { cardSheet } from './scorecard.js';
import { settings } from './settings.js';
import { state } from './state.js';

export const openSheet = (html, type) => {
  // type: the field to start typing in. That sheet sits at the top, clear of the keyboard, so the phone has no reason to move the page
  dialog.classList.remove('short', 'viewer', 'typing');
  dialog.classList.toggle('typing', !!type);
  dialog.innerHTML = html;
  if (!dialog.open) state.y = scrollY;
  const f = type ? $(type, dialog) : $('h2', dialog);
  if (f) {
    if (!type && !f.id) f.tabIndex = -1;
    f.autofocus = true;
  } // otherwise the title, so the keyboard stays down
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  f?.focus({ preventScroll: true });
  holdPage();
};

// The page behind a sheet stays exactly where it was
export const typingIn = () =>
  dialog.contains(document.activeElement) &&
  /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) &&
  !dialog.classList.contains('typing');

export const holdPage = () => {
  if (dialog.open && state.y != null && Math.abs(scrollY - state.y) > 1 && !typingIn()) scrollTo(0, state.y);
};

export const confirmSheet = (t, b, acts) => {
  openSheet(
    `<h2 class="mid">${esc(t)}</h2><p class="mid mt-10 mb-18">${esc(b)}</p><div class="acts">${acts.map((a, i) => `<button class="btn ${i ? '' : 'go'}" data-i="${i}">${esc(a[0])}</button>`).join('')}<button class="btn" data-act="close">Cancel</button></div>`,
  );
  dialog.querySelectorAll('[data-i]').forEach(
    (b) =>
      (b.onclick = () => {
        dialog.close();
        acts[b.dataset.i][1]();
      }),
  );
};

export const sheetHeader = (left, title, right) => `<header class="bar3">${left}<h2>${title}</h2>${right}</header>`;

export const leaveSheet = () => {
  if (state.back === 'card') {
    state.back = false;
    cardSheet();
    dialog.scrollTop = state.cardY || 0;
  } else if (state.back) {
    state.back = false;
    settings();
  } else dialog.close();
};

export const markPressed = (act, v) =>
  document.querySelectorAll(`[data-act="${act}"]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));

export function startSheets() {
  addEventListener('scroll', holdPage, { passive: true });
  dialog.addEventListener('focusout', () => setTimeout(holdPage, 60));
  dialog.addEventListener('close', () => {
    const y = state.y;
    state.y = null;
    if (y != null && !dialog.open && Math.abs(scrollY - y) > 1) scrollTo(0, y);
  });
  dialog.addEventListener('close', () => {
    state.back = false;
  });
}
