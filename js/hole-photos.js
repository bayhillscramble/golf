// Photos of a hole. Each is shrunk on the phone (which also drops its location), kept there, and sent when there is a signal.
import { load, save, uid } from './cloud/client.js';
import { deletePhoto, getPhoto, listPhotos, putPhoto } from './cloud/photos.js';

const LIST_KEY = 'golf.photos.' + uid;
const LONGEST_SIDE = 1600;
const REFRESH_EVERY = 30000;
const TRY_AGAIN = 20000;

// { id, user, round, game, hole, at } plus wait (not sent yet) or gone (deleted, not yet on the server)
let list = load(LIST_KEY, []);
let sending = false;
let retry;
let pulledAt = 0;
const urls = {};

const keep = () => save(LIST_KEY, list);

// ---- The pictures themselves live in the phone's own database
let database;
const openDatabase = () =>
  (database ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('golf-photos', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('p');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));

async function inStore(mode, action) {
  const transaction = (await openDatabase()).transaction('p', mode);
  const request = action(transaction.objectStore('p'));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}
const readBlob = (id) => inStore('readonly', (store) => store.get(id));
const writeBlob = (id, blob) => inStore('readwrite', (store) => store.put(blob, id));
const eraseBlob = (id) => inStore('readwrite', (store) => store.delete(id));

async function shrink(file) {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('This photo could not be read');
    return blob;
  } finally {
    URL.revokeObjectURL(source);
  }
}

// New photos go up, deleted ones come down
async function send() {
  if (sending) return;
  sending = true;
  clearTimeout(retry);
  let failed = false;
  for (const photo of list.filter((p) => p.wait || p.gone)) {
    try {
      if (photo.gone) {
        await deletePhoto(photo.user, photo.id);
        list = list.filter((p) => p !== photo);
      } else {
        const blob = await readBlob(photo.id);
        if (blob) {
          await putPhoto(photo, blob);
          delete photo.wait;
        } else {
          list = list.filter((p) => p !== photo);
        }
      }
      keep();
    } catch {
      failed = true;
    }
  }
  sending = false;
  if (failed) retry = setTimeout(send, TRY_AGAIN);
  else if (list.some((p) => p.wait || p.gone)) send();
}

export const Photos = {
  onchange() {},

  /** Photos of a round, or of one hole of it. */
  of: (round, hole) =>
    list
      .filter((p) => !p.gone && (hole == null || p.hole === hole))
      .filter((p) => p.round === round.id || (round.live && p.game === round.live))
      .sort((a, b) => a.hole - b.hole || a.at - b.at),

  all: () => list.filter((p) => !p.gone).sort((a, b) => b.at - a.at),

  get: (id) => list.find((p) => p.id === id),

  async add(round, hole, file) {
    const blob = await shrink(file);
    const id = crypto.randomUUID();
    await writeBlob(id, blob);
    list.push({ id, user: uid, round: round.id, game: round.live || null, hole, at: Date.now(), wait: true });
    keep();
    Photos.onchange();
    send();
    return id;
  },

  /** Only your own photos. */
  drop(id) {
    const photo = Photos.get(id);
    if (!photo || photo.user !== uid) return;
    photo.gone = true;
    keep();
    eraseBlob(id).catch(() => {});
    if (urls[id]) URL.revokeObjectURL(urls[id]);
    delete urls[id];
    Photos.onchange();
    send();
  },

  async url(id) {
    if (urls[id]) return urls[id];
    let blob = await readBlob(id).catch(() => null);
    const photo = Photos.get(id);
    if (!blob && photo) {
      blob = await getPhoto(photo.user, id);
      if (blob) writeBlob(id, blob).catch(() => {});
    }
    return blob ? (urls[id] ||= URL.createObjectURL(blob)) : null;
  },

  /** Photos from your other devices, and from the others in a live round. */
  async pull(now) {
    if (!now && Date.now() - pulledAt < REFRESH_EVERY) return;
    pulledAt = Date.now();
    const answer = await listPhotos().catch(() => null);
    if (!answer) return;
    const before = JSON.stringify(list);
    const unsent = list.filter((p) => p.wait || p.gone);
    list = [...unsent, ...answer.filter((p) => !unsent.some((mine) => mine.id === p.id))];
    if (JSON.stringify(list) === before) return;
    keep();
    Photos.onchange();
  },

  start() {
    const refresh = () => {
      send();
      Photos.pull();
    };
    refresh();
    addEventListener('online', send);
    addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
  },
};
