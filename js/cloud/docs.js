// A person's own rounds, courses and settings: one row each in the docs table, with a copy kept on the phone.
import { fail, load, save, sb, uid } from './client.js';
import { STARTERS } from '../data/starters.js';

export const KINDS = ['rounds', 'courses', 'settings'];

const CACHE_KEY = 'golf.cache.' + uid;
const SETTLE = 8000; // a save from this phone may be newer than an answer that was already on its way
const ECHO = 4000; // our own saves come back through the live connection; ignore them

const cache = load(CACHE_KEY, {});
const savedAt = {}; // 'kind/id' -> when this phone last saved it
let fresh = false; // whether the account itself has answered yet
let onchange = () => {};

const rows = (kind) => new Map(Object.entries(cache[kind] || {}));
const tell = (kind) => onchange(kind, rows(kind), fresh);
const recent = (kind, id, within) => Date.now() - (savedAt[`${kind}/${id}`] || 0) < within;

function remember(kind, id, value) {
  cache[kind] ||= {};
  if (value) cache[kind][id] = value;
  else delete cache[kind][id];
  save(CACHE_KEY, cache);
}

async function readAll() {
  const PAGE = 1000;
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb
      .from('docs')
      .select('kind,id,data')
      .order('kind')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) return null;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

// New accounts get every course; everyone else gets the ones added since they joined
async function addStarterCourses(all) {
  const missing = STARTERS.filter((s) => !all.some((r) => r.kind === 'courses' && r.id === s.id));
  if (!missing.length) return;
  const added = missing.map((course) => ({ kind: 'courses', id: course.id, data: course }));
  const { error } = await sb.from('docs').upsert(added, { onConflict: 'user_id,kind,id', ignoreDuplicates: true });
  if (!error) all.push(...added);
}

export async function pull() {
  const all = await readAll();
  if (!all) {
    if (!fresh) setTimeout(pull, 5000);
    return;
  }
  await addStarterCourses(all);
  for (const kind of KINDS) {
    const next = Object.fromEntries(all.filter((r) => r.kind === kind).map((r) => [r.id, r.data]));
    for (const [id, value] of Object.entries(cache[kind] || {})) if (recent(kind, id, SETTLE)) next[id] = value;
    for (const id of Object.keys(next)) if (!cache[kind]?.[id] && recent(kind, id, SETTLE)) delete next[id];
    cache[kind] = next;
  }
  fresh = true;
  save(CACHE_KEY, cache);
  KINDS.forEach(tell);
}

async function pullOne(kind, id) {
  const { data, error } = await sb.from('docs').select('data').eq('kind', kind).eq('id', id).maybeSingle();
  if (error) return;
  remember(kind, id, data?.data);
  tell(kind);
}

// Your other devices
function watchOthers() {
  const timers = {};
  const filter = 'user_id=eq.' + uid;
  sb.channel('docs')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter }, (e) => {
      const { kind, id } = e.eventType === 'DELETE' ? e.old : e.new;
      if (!id || recent(kind, id, ECHO)) return;
      const key = `${kind}/${id}`;
      clearTimeout(timers[key]);
      timers[key] = setTimeout(() => pullOne(kind, id), 500);
    })
    .subscribe();
}

/** Calls back with (kind, Map of id to value, whether it came from the account) now and after every change. */
export function start(callback) {
  onchange = callback;
  KINDS.filter((kind) => cache[kind]).forEach(tell);
  watchOthers();
  pull();
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pull();
  });
}

export async function set(kind, id, data) {
  const key = `${kind}/${id}`;
  savedAt[key] = Date.now();
  const row = { kind, id, data, updated_at: new Date().toISOString() };
  const { error } = await sb.from('docs').upsert(row, { onConflict: 'user_id,kind,id' });
  if (error) fail(error);
  savedAt[key] = Date.now();
  remember(kind, id, data);
}

export async function remove(kind, id) {
  savedAt[`${kind}/${id}`] = Date.now();
  const { error } = await sb.from('docs').delete().eq('kind', kind).eq('id', id);
  if (error) fail(error);
  remember(kind, id, null);
}
