// Storage: each person's own private area of the artifact database.
// Every change is first kept on the device, then sent, so a round survives lost signal.
const Store = (() => {
  const data = { rounds: new Map(), courses: new Map(), settings: new Map() };
  const s = { state: 'loading', sync: 'saved', onchange() {} };
  let base = null, db = null, uid = 'anon', pend = {}, busy = new Set(), timers = {}, wait = 2000;
  const KEY = () => 'golf.pending.' + uid;
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
  const keep = () => { try { Object.keys(pend).length ? localStorage.setItem(KEY(), JSON.stringify(pend)) : localStorage.removeItem(KEY()); return true; } catch { return false; } };
  const overlay = kind => { // server copy with unsent changes on top
    const m = new Map(data[kind]);
    for (const [k, v] of Object.entries(pend)) { const [c, id] = k.split('/'); if (c === kind) v === null ? m.delete(id) : m.set(id, v); }
    return [...m.values()];
  };
  const status = x => { if (s.sync !== x) { s.sync = x; s.onsync?.(x); } };
  const settle = () => status(!Object.keys(pend).length ? 'saved' : db ? s.sync === 'stuck' ? 'stuck' : 'saving' : 'local');

  async function send(k) {
    if (!db || busy.has(k) || !(k in pend)) return;
    busy.add(k);
    const v = pend[k], [kind, id] = k.split('/'), ref = db.collection(`${base}/lists/${kind}`).doc(id);
    try {
      v === null ? await ref.delete() : await ref.set(v);
      if (pend[k] === v) { v === null ? data[kind].delete(id) : data[kind].set(id, v); delete pend[k]; keep(); }
      wait = 2000; s.sync = 'saving'; settle();
    } catch (e) {
      status('stuck'); s.error = e && e.code;
      wait = Math.min(wait * 2, 60000); clearTimeout(timers[k]); timers[k] = setTimeout(() => send(k), wait);
    }
    busy.delete(k);
    if (k in pend && pend[k] !== v) queue(k);
  }
  const queue = (k, ms = 700) => { clearTimeout(timers[k]); timers[k] = setTimeout(() => send(k), ms); };
  const flush = () => Object.keys(pend).forEach(k => queue(k, 0));
  addEventListener('online', flush);
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());

  s.put = (kind, v) => { const k = kind + '/' + v.id; pend[k] = JSON.parse(JSON.stringify(v)); if (!keep()) s.nolocal = true; settle(); queue(k); };
  s.del = (kind, id) => { pend[kind + '/' + id] = null; keep(); settle(); queue(kind + '/' + id); };
  s.all = overlay;

  s.start = async () => {
    pend = read(KEY());
    const late = setTimeout(() => { if (s.state === 'loading') { s.state = 'slow'; settle(); s.onchange(); } }, 10000);
    const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
    const [d, user] = await Promise.all([use('db'), use('user')]);
    const id = d && user ? await user.id() : null;
    if (!d || !id) { clearTimeout(late); s.state = 'local'; settle(); s.onchange(); return; }
    const anon = pend; uid = id; pend = { ...read(KEY()), ...anon };
    if (keep()) try { localStorage.removeItem('golf.pending.anon'); } catch {}
    db = d; base = 'data/users/' + id; settle();
    const got = new Set(), seen = new Set();
    for (const kind of Object.keys(data)) db.collection(`${base}/lists/${kind}`).limit(1000).onSnapshot(q => {
      data[kind] = new Map(q.docs.map(x => [x.id, x.data()]));
      seen.add(kind); if (!q.metadata.fromCache) got.add(kind);
      if (got.size === 3 || (s.state === 'loading' && seen.size === 3 && data.rounds.size)) { clearTimeout(late); s.state = 'ready'; }
      if (s.state !== 'loading') s.onchange();
    }, () => { clearTimeout(late); s.state = 'lost'; s.onchange(); });
    flush();
  };
  return s;
})();
