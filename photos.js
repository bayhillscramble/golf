// Photos of a hole. Each is shrunk on the phone (which also drops its location), kept there, and sent when there is a signal.
const Photos = (() => {
  const LK = 'golf.photos.' + (Cloud?.uid || 'me'), P = { onchange() {} }, urls = {};
  let list = (() => { try { return JSON.parse(localStorage.getItem(LK)) || []; } catch { return []; } })(), dbp, busy = false, retry, last = 0;
  const keep = () => { try { localStorage.setItem(LK, JSON.stringify(list)); } catch {} };
  const box = (mode, f) => (dbp ||= new Promise((ok, no) => { const q = indexedDB.open('golf-photos', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); })).then(d => new Promise((ok, no) => { const t = d.transaction('p', mode), q = f(t.objectStore('p')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }));
  const small = async file => {
    const src = URL.createObjectURL(file), im = new Image(); im.src = src;
    try { await im.decode(); const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); if (!b) throw 0; return b; } finally { URL.revokeObjectURL(src); }
  };
  P.of = (r, hole) => list.filter(p => !p.gone && (hole == null || p.hole === hole) && (p.round === r.id || r.live && p.game === r.live)).sort((a, b) => a.hole - b.hole || a.at - b.at);
  P.all = () => list.filter(p => !p.gone).sort((a, b) => b.at - a.at);
  P.get = id => list.find(p => p.id === id);
  P.add = async (r, hole, file) => {
    const b = await small(file), p = { id: crypto.randomUUID(), user: Cloud?.uid || 'me', round: r.id, game: r.live || null, hole, at: Date.now(), wait: true };
    await box('readwrite', s => s.put(b, p.id)); list.push(p); keep(); P.onchange(); send(); return p.id;
  };
  P.drop = id => { const p = P.get(id); if (!p || p.user !== (Cloud?.uid || 'me')) return; p.gone = true; keep(); box('readwrite', s => s.delete(id)).catch(() => {}); if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } P.onchange(); send(); };
  P.url = async id => {
    if (urls[id]) return urls[id]; let b = await box('readonly', s => s.get(id)).catch(() => null);
    if (!b && Cloud?.photos) { const p = P.get(id); b = p && await Cloud.photos.get(p.user, id); if (b) box('readwrite', s => s.put(b, id)).catch(() => {}); }
    return b ? urls[id] ||= URL.createObjectURL(b) : null;
  };
  async function send() { // new photos go up, deleted ones come down
    if (busy || !Cloud?.photos) return; busy = true; clearTimeout(retry); let again = false;
    for (const p of list.filter(p => p.wait || p.gone)) try {
      if (p.gone) { await Cloud.photos.del(p.user, p.id); list = list.filter(x => x !== p); }
      else { const b = await box('readonly', s => s.get(p.id)); if (!b) list = list.filter(x => x !== p); else { await Cloud.photos.put(p, b); delete p.wait; } }
      keep();
    } catch { again = true; }
    busy = false; if (again) retry = setTimeout(send, 20000); else if (list.some(p => p.wait || p.gone)) send();
  }
  P.pull = async force => { // photos from your other devices and from the others in a live round
    if (!Cloud?.photos || !force && Date.now() - last < 30000) return; last = Date.now(); const L = await Cloud.photos.list().catch(() => null); if (!L) return;
    const old = JSON.stringify(list), mine = list.filter(p => p.wait || p.gone); list = [...mine, ...L.filter(p => !mine.some(m => m.id === p.id))]; if (JSON.stringify(list) !== old) { keep(); P.onchange(); }
  };
  addEventListener('online', send); addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { send(); P.pull(); } });
  send(); P.pull(); return P;
})();
