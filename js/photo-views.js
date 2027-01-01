import { uid } from './cloud/client.js';
import { $, dialog, main } from './dom.js';
import { esc } from './draw.js';
import { formatDay, scoreName, shortCourse } from './format.js';
import { Photos } from './hole-photos.js';
import { render, view } from './screen.js';
import { openSheet } from './sheets.js';
import { absHole, currentRound, rounds, state } from './state.js';
import { Store } from './store.js';
import { toast } from './toast.js';

// Photos: snap one from the hole, then find it on Home, in Rounds and in the round itself
export const CAMERA =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.500h3.200L9 5h6l1.800 2.500H20a1.500 1.500 0 0 1 1.500 1.500v9a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 18V9A1.500 1.500 0 0 1 4 7.500Z"/><circle cx="12" cy="13" r="3.600"/></svg>';

export const holeNo = (r, i) => absHole(r, i) + 1;

export const picker = (i, snap) =>
  `<input type="file" accept="image/*" ${snap ? 'capture="environment"' : 'multiple'} data-photo="${i}" aria-label="${snap ? 'Take a photo of this hole' : 'Choose photos'}">`;

export const camBtn = (r, i) => {
  const L = Photos.of(r, i);
  const n = L.length;
  return n
    ? `<button class="cam has" data-act="photo" data-v="${L.at(-1).id}" data-in="hole" data-k="cam" aria-label="${n} photo${n === 1 ? '' : 's'} of this hole"><img alt="" data-ph="${L.at(-1).id}">${n > 1 ? `<i>${n}</i>` : ''}</button>`
    : `<label class="cam">${CAMERA}${picker(i, true)}</label>`;
};

export const photoRound = (p) => rounds().find((r) => r.id === p.round || (r.live && r.live === p.game));

export const photoWords = (p) => {
  const r = photoRound(p);
  const h = r?.holes?.[p.hole];
  const s = h && (h.score ?? null);
  return (
    r && {
      r,
      no: holeNo(r, p.hole),
      name: h ? scoreName(s, h.par) : '',
      cls: s == null ? '' : s < h.par ? 'under' : s === h.par ? 'even' : 'over',
      who: p.user === uid ? '' : r.team?.find((t) => t.id === p.user)?.name || '',
    }
  );
};

export const reel = (L, scope) => {
  const C = L.map((p) => [p, photoWords(p)]).filter((x) => x[1]);
  return C.length
    ? `<div class="reel ${C.length === 1 ? 'one' : ''}">${C.map(([p, w]) => `<button data-act="photo" data-v="${p.id}" data-in="${scope}" aria-label="Photo of hole ${w.no}, ${esc(w.r.course)}"><img alt="" data-ph="${p.id}"><span><b>Hole ${w.no}</b><small>${scope === 'all' ? `${esc(shortCourse(w.r.course))}, ${formatDay(w.r.date)}` : w.who ? `By ${esc(w.who)}` : ''}</small></span>${w.name ? `<em class="${w.cls}">${w.name}</em>` : ''}</button>`).join('')}</div>`
    : '';
};

export const fillPhotos = () =>
  document.querySelectorAll('img[data-ph]:not([src])').forEach(async (im) => {
    const u = await Photos.url(im.dataset.ph);
    if (u) im.src = u;
    else im.closest('.reel button,figure')?.classList.add('miss');
  });

// One photo at a time, full screen; swipe for the next
export function viewer(id, scope, fresh) {
  const p = Photos.get(id);
  const r = p && photoRound(p);
  if (!r) return;
  const L = scope === 'all' ? Photos.all().filter(photoRound) : Photos.of(r, scope === 'hole' ? p.hole : null);
  const at = Math.max(
    0,
    L.findIndex((x) => x.id === id),
  );
  state.view = { L, at, scope };
  openSheet(`<header class="vtop"><button class="tbtn" data-act="close">Done</button><span id="vn"></span><button class="tbtn" data-act="sharephoto" id="vshare">Share</button></header><div class="vtrack" tabindex="0" aria-label="Photos">${L.map(
    (x) => {
      const w = photoWords(x);
      return `<figure class="${fresh && x.id === id ? 'fresh' : ''}"><img alt="Hole ${w.no}, ${esc(w.r.course)}" data-ph="${x.id}"><figcaption><div><b>Hole ${w.no}</b><small>${esc(w.r.course)}, ${formatDay(w.r.date)}${w.who ? `<br>By ${esc(w.who)}` : ''}</small></div>${w.name ? `<em class="${w.cls}">${w.name}</em>` : ''}</figcaption></figure>`;
    },
  ).join('')}</div>
  <footer class="vbot">${scope === 'hole' ? `<label>${CAMERA}<span>Take another</span>${picker(p.hole, true)}</label><label><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.500" width="18" height="15" rx="2"/><path d="M3 16l5-5 4.500 4.500L15 13l6 5"/><circle cx="15.500" cy="9" r="1.400"/></svg><span>Library</span>${picker(p.hole)}</label>` : ''}<button data-act="delphoto" id="vdel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.500h6V7M6 7l1 13h10l1-13M10 11v5.500M14 11v5.500"/></svg><span>Delete</span></button></footer>`);
  dialog.classList.add('viewer');
  const T = $('.vtrack');
  T.scrollLeft = at * T.clientWidth;
  T.onscroll = () => {
    const k = Math.round(T.scrollLeft / T.clientWidth);
    if (k !== state.view.at && L[k]) {
      state.view.at = k;
      seen();
    }
  };
  T.onkeydown = (e) => {
    const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (m) {
      e.preventDefault();
      T.scrollTo({ left: (state.view.at + m) * T.clientWidth, behavior: 'smooth' });
    }
  };
  const seen = () => {
    const x = L[state.view.at];
    $('#vn').textContent = L.length > 1 ? `${state.view.at + 1} of ${L.length}` : '';
    $('#vdel').hidden = x.user !== uid;
    state.card = null;
    const mine = (state.card = { id: x.id });
    shareCard(x)
      .then((f) => (mine.file = f))
      .catch(() => (mine.bad = true));
  };
  fillPhotos();
  seen();
}

export async function shareCard(p) {
  // the photo with the hole and score on it, ready to send
  const w = photoWords(p);
  const u = await Photos.url(p.id);
  const im = new Image();
  im.src = u;
  await im.decode();
  await document.fonts?.load('700 80px Franklin').catch(() => {});
  const W = im.naturalWidth;
  const H = im.naturalHeight;
  const k = Math.min(W, H) / 1000;
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  c.width = W;
  c.height = H;
  x.drawImage(im, 0, 0);
  const g = x.createLinearGradient(0, H - 420 * k, 0, H);
  g.addColorStop(0, '#0b0d0e00');
  g.addColorStop(1, '#0b0d0ee6');
  x.fillStyle = g;
  x.fillRect(0, H - 420 * k, W, 420 * k);
  x.fillStyle = '#fff';
  x.font = `700 ${110 * k}px Franklin,-apple-system,sans-serif`;
  x.fillText(`Hole ${w.no}`, 50 * k, H - 112 * k);
  const tw = x.measureText(`Hole ${w.no}`).width;
  x.font = `500 ${40 * k}px Franklin,-apple-system,sans-serif`;
  x.fillText(
    `${w.r.course}, ${formatDay(w.r.date, { month: 'long', day: 'numeric', year: 'numeric' })}`,
    50 * k,
    H - 50 * k,
    W - 100 * k,
  );
  if (w.name) {
    x.font = `600 ${48 * k}px Franklin,-apple-system,sans-serif`;
    const n = x.measureText(w.name).width + 56 * k;
    const X = 50 * k + tw + 34 * k;
    const Y = H - 190 * k;
    x.fillStyle = w.cls === 'under' ? '#c22f24' : '#fff';
    x.beginPath();
    x.roundRect(X, Y, n, 78 * k, 39 * k);
    x.fill();
    x.fillStyle = w.cls === 'under' ? '#fff' : '#0b0d0e';
    x.fillText(w.name, X + 28 * k, Y + 55 * k);
  }
  const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  return new File([b], `hole-${w.no}.jpg`, { type: 'image/jpeg' });
}

export async function sharePhoto() {
  const c = state.card;
  if (!c || c.bad) return toast('This photo can’t be shared yet');
  if (!c.file) {
    for (let i = 0; i < 30 && !c.file && !c.bad; i++) await new Promise((r) => setTimeout(r, 100));
    if (!c.file) return toast('This photo can’t be shared yet');
  }
  if (navigator.canShare?.({ files: [c.file] })) return navigator.share({ files: [c.file] }).catch(() => {});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(c.file);
  a.download = c.file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function addPhotos(el) {
  const r = currentRound();
  const i = +el.dataset.photo;
  const F = [...el.files].slice(0, 6);
  if (!r || !F.length) return;
  el.value = '';
  let id;
  let bad = 0;
  for (const f of F)
    try {
      id = await Photos.add(r, i, f);
    } catch {
      bad++;
    }
  if (bad) toast('That photo couldn’t be added. Try another one.');
  if (id) {
    render();
    viewer(id, 'hole', true);
  }
}

export function startPhotoViews() {
  Photos.onchange = () => {
    if (dialog.open || main.contains(document.activeElement?.closest('input,textarea,select')))
      return void (state.stale = true);
    if (Store.state !== 'loading' && (view() !== 'play' || !state.forceSetup)) render();
  };
}
