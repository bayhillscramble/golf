// Saving. Every change is kept on the phone first, then sent, so a round survives lost signal.
import * as docs from './cloud/docs.js';
import { load, save, uid } from './cloud/client.js';

const KEY = 'golf.pending.' + uid;
const SLOW = 10000; // how long to wait for the account before opening with what the phone has
const LONGEST_WAIT = 60000;

const data = Object.fromEntries(docs.KINDS.map((kind) => [kind, new Map()]));
const pending = {}; // 'kind/id' -> the new value, or null when it was deleted
const busy = new Set();
const timers = {};
let wait = 2000;

export const Store = {
  state: 'loading', // then 'ready', or 'slow' when the account hasn't answered
  sync: 'saved', // 'saving', or 'stuck' when sending fails
  onchange() {},
  onsync() {},

  /** The account's copy with unsent changes on top. */
  all(kind) {
    const merged = new Map(data[kind]);
    for (const [key, value] of Object.entries(pending)) {
      const [k, id] = key.split('/');
      if (k !== kind) continue;
      if (value === null) merged.delete(id);
      else merged.set(id, value);
    }
    return [...merged.values()];
  },

  put(kind, value) {
    change(`${kind}/${value.id}`, structuredClone(value), 700);
  },

  del(kind, id) {
    change(`${kind}/${id}`, null, 700);
  },

  start() {
    Object.assign(pending, load(KEY, {}));
    settle();
    const late = setTimeout(() => {
      if (Store.state !== 'loading') return;
      Store.state = 'slow';
      Store.onchange();
    }, SLOW);
    const answered = new Set();
    const seen = new Set();
    docs.start((kind, rows, fresh) => {
      data[kind] = rows;
      seen.add(kind);
      if (fresh) answered.add(kind);
      const everything = docs.KINDS.length;
      const openFromPhone = Store.state === 'loading' && seen.size === everything && data.rounds.size;
      if (answered.size === everything || openFromPhone) {
        clearTimeout(late);
        Store.state = 'ready';
      }
      if (Store.state !== 'loading') Store.onchange();
    });
    addEventListener('online', flush);
    addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    flush();
  },
};

const keep = () => save(KEY, Object.keys(pending).length ? pending : null);

function setSync(sync) {
  if (Store.sync === sync) return;
  Store.sync = sync;
  Store.onsync(sync);
}

function settle() {
  if (!Object.keys(pending).length) setSync('saved');
  else if (Store.sync !== 'stuck') setSync('saving');
}

function change(key, value, delay) {
  pending[key] = value;
  keep();
  settle();
  queue(key, delay);
}

function queue(key, delay) {
  clearTimeout(timers[key]);
  timers[key] = setTimeout(() => send(key), delay);
}

function flush() {
  Object.keys(pending).forEach((key) => queue(key, 0));
}

async function send(key) {
  if (busy.has(key) || !(key in pending)) return;
  busy.add(key);
  const value = pending[key];
  const [kind, id] = key.split('/');
  try {
    if (value === null) await docs.remove(kind, id);
    else await docs.set(kind, id, value);
    if (pending[key] === value) {
      if (value === null) data[kind].delete(id);
      else data[kind].set(id, value);
      delete pending[key];
      keep();
    }
    wait = 2000;
    setSync(Object.keys(pending).length ? 'saving' : 'saved');
  } catch {
    setSync('stuck');
    wait = Math.min(wait * 2, LONGEST_WAIT);
    queue(key, wait);
  }
  busy.delete(key);
  if (key in pending && pending[key] !== value) queue(key, 700);
}
