// The public site: accounts, saving and live rounds, through Supabase (see supabase/schema.sql).
// Inside Claude the page already has its own storage, so there this file does nothing.
// The key below is the public one. What each person can reach is decided by the database's rules.
const Cloud = window.claude ? null : (() => {
  const REF = 'vzaesavrikstsxwtarcf', KEY = 'sb_publishable_Wj3izglV-v8JPGrhTddbLQ_48bpo0ad', sb = supabase.createClient(`https://${REF}.supabase.co`, KEY, { auth: { detectSessionInUrl: false } });
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, save = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const user = load(`sb-${REF}-auth-token`, null)?.user || null, uid = user?.id || null; // read directly, so the app opens without a signal
  const fail = e => { throw { code: e.message && /^[a-z_]+$/.test(e.message) ? e.message : e.code || 'offline', status: e.status }; };
  const rpc = async (f, a) => { const { data, error } = await sb.rpc(f, a); if (error) fail(error); return data; };
  const C = { uid, email: user?.email || (user?.phone ? '+' + user.phone.replace(/^1(\d{3})(\d{3})(\d{4})$/, '1 $1-$2-$3') : ''), load, save };

  // ---- Accounts
  const WHY = { invalid_credentials: 'That email and password don’t match.', user_already_exists: 'You already have an account. Sign in instead.', email_exists: 'You already have an account. Sign in instead.', weak_password: 'Choose a longer password.', email_address_invalid: 'Check the email address.', validation_failed: 'Check the email address.', email_not_confirmed: 'Open the link in your confirmation email first, then sign in.', email_address_not_authorized: 'New accounts aren’t open yet. Try again soon.', over_email_send_rate_limit: 'New accounts are busy right now. Try again in an hour.', signup_disabled: 'New accounts aren’t open yet. Try again soon.', over_request_rate_limit: 'Too many tries. Wait a few minutes.' };
  C.enter = async (make, email, password) => { // returns a message, or nothing when it worked
    const { data, error } = await (make ? sb.auth.signUp({ email, password }) : sb.auth.signInWithPassword({ email, password })).catch(error => ({ error }));
    if (error) return WHY[error.code] || (error.status >= 400 ? 'That didn’t work. Try again.' : 'Can’t connect. Check your signal and try again.');
    if (!data.session) return 'Check your email to confirm your account, then sign in.';
  };
  const forget = () => ['golf.cache.', 'golf.lobby.'].forEach(k => save(k + uid, null));
  // Forgotten password: the emailed link comes back here with a short-lived pass, used only once a new password is chosen
  const HELD = 'golf.reset', held = () => { try { return JSON.parse(sessionStorage.getItem(HELD)); } catch { return null; } }, hold = v => { try { v ? sessionStorage.setItem(HELD, JSON.stringify(v)) : sessionStorage.removeItem(HELD); } catch {} C.reset = v; };
  C.reset = held(); C.arrive = () => {
    const q = new URLSearchParams(location.hash.slice(1)), got = q.get('type') === 'recovery' && q.get('access_token') && q.get('refresh_token'), bad = q.get('error_code') || q.get('error'); if (!got && !bad) return false;
    history.replaceState(null, '', location.pathname + '#home'); if (bad) { hold(null); C.stale = true; return true; }
    let email = ''; try { email = JSON.parse(atob(q.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch {} C.stale = false; hold({ a: q.get('access_token'), r: q.get('refresh_token'), email }); return true;
  }; C.arrive();
  C.forgot = async email => { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).catch(error => ({ error })); if (!error) return;
    return { email_address_not_authorized: 'Reset emails aren’t switched on yet. Try again soon.', validation_failed: 'Check the email address.', email_address_invalid: 'Check the email address.' }[error.code] || (error.status === 429 ? 'You just asked for one. Wait a minute, then try again.' : error.status >= 400 ? 'We couldn’t send that email. Try again soon.' : 'Can’t connect. Check your signal and try again.'); };
  C.choose = async password => { // returns a message, or nothing when it worked
    const old = () => { hold(null); C.stale = true; return 'stale'; }, off = 'Can’t connect. Check your signal and try again.'; if (!C.reset) return old();
    const mine = supabase.createClient(`https://${REF}.supabase.co`, KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: HELD } });
    const s = await mine.auth.setSession({ access_token: C.reset.a, refresh_token: C.reset.r }).catch(error => ({ error })); if (s.error) return s.error.status >= 400 ? old() : off;
    const { error } = await mine.auth.updateUser({ password }).catch(error => ({ error }));
    if (error) return error.code === 'same_password' ? 'That’s already your password. Choose a different one.' : WHY[error.code] || ([401, 403].includes(error.status) ? old() : error.status >= 400 ? 'That didn’t work. Try again.' : off);
    const email = C.reset.email || s.data.user.email; hold(null); forget(); return (await C.enter(false, email, password)) ? 'signin' : undefined;
  };
  C.drop = () => { hold(null); C.stale = false; };
  C.texts = load('golf.texts', false); // whether text sign-in is switched on in Supabase; until then the app asks for an email and password
  C.ways = async () => { const r = await fetch(`https://${REF}.supabase.co/auth/v1/settings`, { headers: { apikey: KEY } }).then(r => r.ok ? r.json() : null).catch(() => null); if (r) save('golf.texts', C.texts = !!r.external?.phone); };
  const TEXT = { otp_expired: 'That code isn’t right, or it’s too old. Check it or send a new one.', over_sms_send_rate_limit: 'Wait a minute before asking for another code.', over_request_rate_limit: 'Too many tries. Wait a few minutes.', sms_send_failed: 'We couldn’t text that number. Check it and try again.', validation_failed: 'Check the phone number.', phone_provider_disabled: 'Text sign-in isn’t on yet. Try again soon.' };
  const said = e => TEXT[e.code] || (e.status === 429 ? TEXT.over_sms_send_rate_limit : e.status >= 400 && e.status < 500 ? 'That didn’t work. Check it and try again.' : 'Can’t connect. Check your signal and try again.');
  C.text = async phone => { const { error } = await sb.auth.signInWithOtp({ phone }).catch(error => ({ error })); if (error) return said(error); };
  C.code = async (phone, token) => { const { error } = await sb.auth.verifyOtp({ phone, token, type: 'sms' }).catch(error => ({ error })); if (error) return said(error); };
  C.leave = async () => { forget(); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); };
  C.remove = async () => { await C.photos.clear(); await rpc('delete_me'); save('golf.pending.' + uid, null); save('golf.live.' + uid, null); await C.leave(); };
  if (!uid) return C;
  sb.auth.onAuthStateChange(e => { if (e === 'SIGNED_OUT') { forget(); location.reload(); } });

  // ---- Saving: the same small interface the page has inside Claude, kept on the phone too
  const KINDS = ['rounds', 'courses', 'settings'], cache = load('golf.cache.' + uid, {}), subs = [], wrote = {}; let ready = false;
  const keep = () => save('golf.cache.' + uid, cache);
  const fire = kind => subs.filter(s => !kind || s.kind === kind).forEach(s => s.f({ docs: Object.entries(cache[s.kind] || {}).map(([id, v]) => ({ id, exists: true, data: () => v })), metadata: { fromCache: !ready } }));
  const row = (kind, id, v) => { (cache[kind] ||= {}); v ? cache[kind][id] = v : delete cache[kind][id]; keep(); };
  async function pull() {
    const L = []; for (let i = 0; ; i += 1000) { const { data, error } = await sb.from('docs').select('kind,id,data').order('kind').order('id').range(i, i + 999); if (error) { if (!ready) setTimeout(pull, 5000); return; } L.push(...data); if (data.length < 1000) break; }
    if (!L.length) { const S = STARTERS.map(c => ({ kind: 'courses', id: c.id, data: c })), { error } = await sb.from('docs').upsert(S, { onConflict: 'user_id,kind,id', ignoreDuplicates: true }); if (!error) L.push(...S); }
    const now = Date.now(); KINDS.forEach(k => { const m = Object.fromEntries(L.filter(r => r.kind === k).map(r => [r.id, r.data])); for (const [id, v] of Object.entries(cache[k] || {})) if (now - (wrote[k + '/' + id] || 0) < 8000) m[id] = v; for (const id of Object.keys(m)) if (!cache[k]?.[id] && now - (wrote[k + '/' + id] || 0) < 8000) delete m[id]; cache[k] = m; }); // a save from this phone may be newer than the answer
    ready = true; keep(); fire();
  }
  async function pull1(kind, id) { const { data, error } = await sb.from('docs').select('data').eq('kind', kind).eq('id', id).maybeSingle(); if (!error) { row(kind, id, data?.data); fire(kind); } }
  const db = { collection: p => { const kind = p.split('/').pop(); return { limit() { return this; }, onSnapshot(f) { subs.push({ kind, f }); if (ready || cache[kind]) f({ docs: Object.entries(cache[kind] || {}).map(([id, v]) => ({ id, exists: true, data: () => v })), metadata: { fromCache: !ready } }); },
    doc: id => ({ async set(v) { wrote[kind + '/' + id] = Date.now(); const { error } = await sb.from('docs').upsert({ kind, id, data: v, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kind,id' }); if (error) fail(error); wrote[kind + '/' + id] = Date.now(); row(kind, id, v); }, async delete() { wrote[kind + '/' + id] = Date.now(); const { error } = await sb.from('docs').delete().eq('kind', kind).eq('id', id); if (error) fail(error); row(kind, id, null); } }) }; } };
  window.claude = { use: async n => ({ db, user: { id: async () => uid } })[n] || null };
  const late = {}; sb.channel('docs').on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'user_id=eq.' + uid }, e => { const r = e.eventType === 'DELETE' ? e.old : e.new, k = r.kind + '/' + r.id; if (!r.id || Date.now() - (wrote[k] || 0) < 4000) return; clearTimeout(late[k]); late[k] = setTimeout(() => pull1(r.kind, r.id), 500); }).subscribe(); // another of your devices
  pull();

  // ---- Live rounds
  const L = C.live = { onchange() {} }, PK = 'golf.live.' + uid; let gid = null, chan = null, soon, poll, pend = load(PK, {}), sending = false, retry;
  async function look() {
    clearTimeout(poll); const g = gid; if (!g) return; let wait = 15000;
    if (document.visibilityState !== 'hidden') {
      const [a, b, c] = await Promise.all([sb.from('games').select('*').eq('id', g).maybeSingle(), sb.from('players').select('*').eq('game_id', g).order('joined_at'), sb.from('holes').select('ball,hole,data').eq('game_id', g)]);
      if (g !== gid) return; if (!a.error && !b.error && !c.error) { L.onchange(g, a.data && { ...a.data, players: b.data, holes: c.data }); if (a.data?.status === 'lobby') wait = 4000; }
    }
    clearTimeout(poll); poll = setTimeout(look, wait);
  }
  const nudge = () => { clearTimeout(soon); soon = setTimeout(look, 150); };
  L.watch = g => { if (g === gid) return; gid = g; if (chan) { sb.removeChannel(chan); chan = null; } if (!g) return;
    L.at = {}; chan = sb.channel('game-' + g, { config: { presence: { key: uid } } }); chan.on('presence', { event: 'sync' }, () => { // which hole each phone is on; the last known hole stays when a phone locks
      const S = chan?.presenceState() || {}, was = JSON.stringify(L.at); for (const [u, m] of Object.entries(S)) { const h = m.at(-1)?.hole; if (u !== uid && Number.isInteger(h) && h >= 0 && h < 18) L.at[u] = h; } if (JSON.stringify(L.at) !== was) L.onmove?.(); });
    for (const [table, col] of [['games', 'id'], ['players', 'game_id'], ['holes', 'game_id']]) chan.on('postgres_changes', { event: '*', schema: 'public', table, filter: `${col}=eq.${g}` }, nudge); chan.subscribe(s => { if (s === 'SUBSCRIBED') { nudge(); if (here != null) chan.track({ hole: here }); } }); look(); };
  let here = null; L.at = {}; L.here = h => { if (h === here) return; here = h; if (chan?.state === 'joined') chan.track({ hole: h }); };
  L.look = look;
  L.create = (setup, name, hcp) => rpc('create_game', { setup, name, hcp }); L.join = (code, name, hcp) => rpc('join_game', { code, name, hcp });
  L.side = (game, player, side) => rpc('set_side', { game, player, side }).finally(nudge); L.start = (game, first) => rpc('start_game', { game, first }).finally(nudge); L.leave = game => rpc('leave_game', { game });
  L.waiting = (g, hole) => pend[g + '/' + hole] || {};
  L.send = (g, hole, patch) => { const k = g + '/' + hole; pend[k] = { ...pend[k], ...patch }; save(PK, pend); push(); };
  async function push() {
    if (sending) return; sending = true; clearTimeout(retry);
    for (const k of Object.keys(pend)) { const p = pend[k], [game, hole] = k.split('/');
      try { await rpc('put_hole', { game, hole: +hole, patch: p }); if (pend[k] === p) delete pend[k]; }
      catch (e) { if (['not_allowed', 'bad_patch', '23514'].includes(e.code)) { if (pend[k] === p) delete pend[k]; } else { retry = setTimeout(push, 4000); break; } } }
    save(PK, Object.keys(pend).length ? pend : null); sending = false; if (Object.keys(pend).length) { clearTimeout(retry); retry = setTimeout(push, 1500); }
  }
  push(); addEventListener('online', () => { push(); look(); });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { push(); look(); pull(); } });

  // ---- Photos: a private bucket, with a row in the photos table saying which hole each belongs to
  const shots = sb.storage.from('photos'), file = (u, id) => `${u}/${id}.jpg`;
  C.photos = {
    list: async () => { const { data, error } = await sb.from('photos').select('*').order('created_at'); if (error) fail(error); return data.map(p => ({ id: p.id, user: p.user_id, round: p.round, game: p.game_id, hole: p.hole, at: Date.parse(p.created_at) })); },
    put: async (p, blob) => { const a = await sb.from('photos').insert({ id: p.id, round: p.round, game_id: p.game, hole: p.hole }); if (a.error && a.error.code !== '23505') fail(a.error); const b = await shots.upload(file(p.user, p.id), blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (b.error && !/exists/i.test(b.error.message)) fail(b.error); },
    get: async (u, id) => { const { data } = await shots.download(file(u, id)).catch(() => ({})); return data || null; },
    del: async (u, id) => { const a = await shots.remove([file(u, id)]); if (a.error) fail(a.error); const b = await sb.from('photos').delete().eq('id', id); if (b.error) fail(b.error); },
    clear: async () => { const { data, error } = await sb.from('photos').select('id').eq('user_id', uid); if (error) fail(error); if (data.length) { const a = await shots.remove(data.map(p => file(uid, p.id))); if (a.error) fail(a.error); } save('golf.photos.' + uid, null); indexedDB.deleteDatabase('golf-photos'); }
  };

  // ---- Weather, from Open-Meteo
  const get = async u => { const r = await fetch(u).catch(() => null); if (!r?.ok) throw { code: 'offline' }; return r.json(); }, spots = {};
  async function spot(c) {
    if (c.lat != null) return [c.lat, c.lon]; const [town, region = ''] = (c.loc || '').split(',').map(s => s.trim()); if (!town) throw { code: 'no_place' }; if (spots[c.loc]) return spots[c.loc];
    const R = (await get('https://geocoding-api.open-meteo.com/v1/search?count=20&name=' + encodeURIComponent(town))).results || [], low = region.toLowerCase(), US = Object.fromEntries('al:alabama,ak:alaska,az:arizona,ar:arkansas,ca:california,co:colorado,ct:connecticut,de:delaware,fl:florida,ga:georgia,hi:hawaii,id:idaho,il:illinois,in:indiana,ia:iowa,ks:kansas,ky:kentucky,la:louisiana,me:maine,md:maryland,ma:massachusetts,mi:michigan,mn:minnesota,ms:mississippi,mo:missouri,mt:montana,ne:nebraska,nv:nevada,nh:new hampshire,nj:new jersey,nm:new mexico,ny:new york,nc:north carolina,nd:north dakota,oh:ohio,ok:oklahoma,or:oregon,pa:pennsylvania,ri:rhode island,sc:south carolina,sd:south dakota,tn:tennessee,tx:texas,ut:utah,vt:vermont,va:virginia,wa:washington,wv:west virginia,wi:wisconsin,wy:wyoming'.split(',').map(x => x.split(':')));
    const m = low ? R.find(r => [r.admin1, r.country, r.country_code].some(x => x?.toLowerCase() === (US[low] || low))) : R[0]; if (!m) throw { code: 'no_place' }; return spots[c.loc] = [m.latitude, m.longitude];
  }
  const rain = mm => mm >= 2 ? 'heavy' : mm >= .2 ? 'light' : 'none';
  C.weather = async (c, from, to) => { // now, or averaged over the hours played
    const [lat, lon] = await spot(c), base = `latitude=${lat}&longitude=${lon}&temperature_unit=fahrenheit&wind_speed_unit=mph&timeformat=unixtime&timezone=GMT`, V = 'temperature_2m,wind_speed_10m,precipitation';
    if (!from) { const n = (await get(`https://api.open-meteo.com/v1/forecast?${base}&current=${V}`)).current; return n && { temp: Math.round(n.temperature_2m), wind: Math.round(n.wind_speed_10m), rain: rain(n.precipitation * 3600 / (n.interval || 900)) }; }
    const d = t => new Date(t).toISOString().slice(0, 10), old = Date.now() - from > 80 * 864e5, h = (await get(`https://${old ? 'archive-api.open-meteo.com/v1/archive' : 'api.open-meteo.com/v1/forecast'}?${base}&hourly=${V}&start_date=${d(from)}&end_date=${d(to)}`)).hourly;
    const I = (h?.time || []).map((t, i) => [t * 1000, i]).filter(([t, i]) => t >= from - 18e5 && t <= Math.max(to, from + 36e5) + 18e5 && h.temperature_2m[i] != null).map(x => x[1]), avg = k => I.reduce((s, i) => s + (h[k][i] || 0), 0) / I.length;
    return I.length ? { temp: Math.round(avg('temperature_2m')), wind: Math.round(avg('wind_speed_10m')), rain: rain(avg('precipitation')) } : null;
  };
  return C;
})();
