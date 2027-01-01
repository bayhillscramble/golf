import { load, save, uid } from './cloud/client.js';
import { pictures } from './cloud/photos.js';
import { $, dialog } from './dom.js';
import { esc } from './draw.js';
import { lobby } from './live-rounds.js';
import { refresh, render } from './screen.js';
import { openSheet, sheetHeader } from './sheets.js';
import { TEAMC, everyone, myName, state } from './state.js';

export const initials = (T, p) => {
  if (p.id === 'me' && p.name === 'You') return 'Me';
  const w = p.name.trim().split(/\s+/);
  const one = w[0][0].toUpperCase();
  return w.length > 1 ? one + w.at(-1)[0].toUpperCase() : p.name.slice(0, 2).replace(/^./, (c) => c.toUpperCase());
};

// Everyone has a picture: their own photo, the animal they picked, or one that goes with their name. No two alike in a round
export const ANIMALS = [
  'Fox',
  'Tiger',
  'Lion',
  'Bear',
  'Panda',
  'Koala',
  'Wolf',
  'Polar bear',
  'Owl',
  'Eagle',
  'Penguin',
  'Flamingo',
  'Duck',
  'Shark',
  'Crocodile',
  'Frog',
  'Monkey',
  'Gorilla',
  'Moose',
  'Boar',
  'Raccoon',
  'Otter',
  'Sloth',
  'Dog',
];

export const pictureCache = Object.assign({ who: {}, at: {}, due: false }, uid ? load('golf.pics.' + uid, {}) : {});

export const savePictureCache = () => save('golf.pics.' + uid, pictureCache);

export const validPicture = (v) =>
  typeof v === 'string' &&
  (/^a:\d{1,2}$/.test(v)
    ? +v.slice(2) < ANIMALS.length
    : v.length <= 3e4 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v))
    ? v
    : null;

export const nameNumber = (n) => [...n.trim().toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

export const myPicture = () => validPicture(pictureCache.who[uid]);

export function picturesFor(T) {
  const L = T.map((p) => (p.id === 'me' ? myPicture() : validPicture(pictureCache.who[p.id])));
  const used = new Set(L);
  const id = (p) => (p.id === 'me' ? uid : String(p.id));
  T.map((p, k) => [id(p), k])
    .filter(([, k]) => !L[k])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .forEach(([, k]) => {
      let n = nameNumber(T[k].name) % ANIMALS.length;
      while (used.has('a:' + n) && used.size < ANIMALS.length) n = (n + 7) % ANIMALS.length;
      used.add((L[k] = 'a:' + n));
    });
  return L;
}

export const pictureBadge = (pic, name, k, color, cls = '') => {
  pic ||= 'a:' + (nameNumber(name) % ANIMALS.length);
  const a = pic[0] === 'a';
  return `<i class="av ${a ? 'ani' : 'pic'} ${cls}" style="--c:${color || TEAMC[k % 5]}${a ? `;--a:${pic.slice(2)}` : ''}" data-i="${esc(initials([], { name }))}">${a ? '' : `<img alt="" src="${pic}">`}</i>`;
};

export const playerFace = (T, k, cls = '') => pictureBadge(picturesFor(T)[k], T[k].name, k, null, cls);

export async function pullPictures(game, ids) {
  // the others in a round; asked again now and then in case someone changed theirs
  if (!game || state.picBusy || ids.every((u) => pictureCache.at[u] && Date.now() - pictureCache.at[u] < 6e5)) return;
  state.picBusy = true;
  try {
    const was = JSON.stringify(pictureCache.who);
    for (const x of await pictures.of(game))
      if (validPicture(x.pic) && x.user_id !== uid) pictureCache.who[x.user_id] = x.pic;
    ids.forEach((u) => {
      pictureCache.at[u] = Date.now();
    });
    savePictureCache();
    if (JSON.stringify(pictureCache.who) !== was) {
      if (dialog.open && $('#lobby')) lobby();
      refresh();
    }
  } catch {
    // the next look will try again
  } finally {
    state.picBusy = false;
  }
}

export async function sendPicture() {
  try {
    await pictures.set(pictureCache.who[uid]);
    pictureCache.due = false;
    savePictureCache();
  } catch {
    // still due; sent the next time the app opens
  }
}

export async function syncMyPicture() {
  // the picture saved to the account, if they picked one
  if (pictureCache.due) return sendPicture();
  let p;
  try {
    p = validPicture(await pictures.mine());
  } catch {
    return;
  }
  const was = pictureCache.who[uid];
  if (pictureCache.due || p === (was || null)) return;
  if (p) pictureCache.who[uid] = p;
  else delete pictureCache.who[uid];
  savePictureCache();
  refresh();
}

export function setPicture(v) {
  pictureCache.who[uid] = v;
  pictureCache.due = true;
  savePictureCache();
  sendPicture();
  render();
  pictureSheet();
}

export function pictureSheet() {
  const T = [{ id: 'me', name: myName() }];
  const y = dialog.open && $('#pics') ? dialog.scrollTop : 0;
  const on = picturesFor(T)[0];
  openSheet(
    `${sheetHeader(state.picBack ? '<button class="tbtn" data-act="settings">Back</button>' : '<span></span>', 'Your picture', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet" id="pics"><div class="mid">${playerFace(T, 0, 'xl')}</div><label class="btn wide pick1">Choose a photo<input type="file" accept="image/*" data-pic aria-label="Choose a photo"></label><p id="picerr" class="foot2 mid" role="alert"></p><div class="anis">${ANIMALS.map((n, k) => `<button data-act="animal" data-v="${k}" data-k="ani${k}" aria-label="${n}" aria-pressed="${on === 'a:' + k}"><i class="av ani" style="--c:${TEAMC[k % 5]};--a:${k}"></i></button>`).join('')}</div><p class="foot2 mid">Shown to people you play with and in the Clubhouse.</p></div>`,
  );
  dialog.scrollTop = y;
}

export async function usePhotoAsPicture(el) {
  // the middle of the photo, small enough to load anywhere
  const f = el.files[0];
  if (!f) return;
  const u = URL.createObjectURL(f);
  try {
    const im = new Image();
    im.src = u;
    await im.decode();
    const n = Math.min(im.naturalWidth, im.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, (im.naturalWidth - n) / 2, (im.naturalHeight - n) / 2, n, n, 0, 0, 192, 192);
    let v;
    for (const q of [0.85, 0.7, 0.5]) if (validPicture((v = c.toDataURL('image/jpeg', q)))) break;
    if (!validPicture(v)) throw 0;
    setPicture(v);
  } catch {
    if ($('#picerr')) $('#picerr').textContent = 'That photo couldn’t be used. Try another one.';
  } finally {
    URL.revokeObjectURL(u);
  }
}

export const avatar = (r, id, cls) => {
  const T = everyone(r);
  const k = T.findIndex((p) => p.id === id);
  return k < 0 ? '' : playerFace(T, k, cls);
};

export const faces = (r, L, cls = '') => `<span class="pair">${L.map((p) => avatar(r, p.id, cls)).join('')}</span>`;
