{
const $ = (q, el = document) => el.querySelector(q), main = $('#main'), dlg = $('#dlg');
const G = Golf, today = () => G.iso(new Date()), uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const S = { hole: null, setup: null, metric: 'score', range: '10', fCourse: 'all', fWx: 'all', q: '', tab: 'shots', find: null, fc: { cid: null, nine: 'all', temp: 70, wind: 6, rain: 'none' }, downloads: null, ask: null, web: false, wxBusy: {}, wxTried: {} };

// ---- Data
const list = k => Store.all(k), put = (k, v) => Store.put(k, v), del = (k, id) => Store.del(k, id);
const profile = () => list('settings').find(x => x.id === 'profile') || {};
const setProfile = p => put('settings', { ...profile(), ...p, id: 'profile' });
const rounds = () => list('rounds'), courses = () => [...list('courses')].filter(c => c.name).sort((a, b) => a.name.localeCompare(b.name));
const oneBall = r => r.game === 'scramble' || r.game === 'alt', ownBall = r => r.game === 'best' || r.game === 'stroke', mine = r => !oneBall(r) && !(ownBall(r) && r.status === 'done' && !G.played(r).length), hist = () => { const h = G.history(rounds().filter(mine), profile()), g = profile().startHcp; return g == null ? h : { ...h, est: h.official ? h.hcp : null, hcp: g }; }; // the handicap you enter is always the one used
const everyRow = h => [...h.rows, ...rounds().filter(r => !mine(r) && r.status === 'done').map(r => ({ r, t: G.totals(r) }))].sort((a, b) => a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : (a.r.created || 0) - (b.r.created || 0));
const round = id => { const r = rounds().find(r => r.id === id); return r && JSON.parse(JSON.stringify(r)); };
const live = () => rounds().find(r => r.status === 'live');
const goal = h => profile().goal ?? (h.hcp == null ? 15 : Math.max(0, Math.floor((h.hcp - 1) / 5) * 5));

// ---- Words
const day = (d, o = { month: 'short', day: 'numeric' }) => new Date(d + 'T12:00').toLocaleDateString(undefined, o);
const sgn = (x, d = 0) => { const r = +x.toFixed(d); return r === 0 ? (d ? (0).toFixed(d) : 'E') : (r > 0 ? '+' : '−') + Math.abs(r).toFixed(d); };
const pct = x => x == null ? '–' : Math.round(x * 100) + '%', f1 = x => x == null ? '–' : x.toFixed(1);
const metric = () => profile().units === 'metric';
const temp = t => metric() ? Math.round((t - 32) / 1.8) + '°C' : Math.round(t) + '°F', wind = w => metric() ? Math.round(w * 1.609) + ' km/h' : Math.round(w) + ' mph';
const wxText = w => w ? `${temp(w.temp ?? 70)}, ${(w.wind ?? 0) < 3 ? 'calm' : wind(w.wind) + ' wind'}${w.rain === 'light' ? ', light rain' : w.rain === 'heavy' ? ', heavy rain' : ''}` : '';
const versus = x => x.vs == null ? '' : Math.abs(x.vs) < .5 ? 'As expected' : `<span class="${x.vs < 0 ? 'up' : 'dn'}">${Math.abs(x.vs).toFixed(1)} ${x.vs < 0 ? 'better' : 'worse'}</span>`;
const seg = (act, opts, cur, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" data-k="${act}${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;
const hush = () => { clearTimeout(toast.t); $('#toast').className = ''; };
const toast = (t, undo) => { const el = $('#toast'), ms = undo ? 5000 : 2000; el.innerHTML = `<span>${esc(t)}</span>${undo ? '<button>Undo</button>' : ''}`; el.className = 'on'; clearTimeout(toast.t); toast.at = Date.now(); toast.end = toast.at + ms; toast.t = setTimeout(hush, ms); if (undo) $('button', el).onclick = () => { hush(); undo(); }; };
// A message belongs to the page it appeared on, and never outlives its time if the phone was asleep
addEventListener('hashchange', () => { if (Date.now() - (toast.at || 0) > 400) hush(); }); for (const e of ['visibilitychange', 'pageshow']) addEventListener(e, () => { if (Date.now() > (toast.end || 0)) hush(); }, true);

// ---- Weather controls shared by the forecast and round setup
const wxCtl = (p, w) => `<div><span class="lab"><label for="${p}wind">Wind</label><output id="${p}windo">${wind(w.wind)}</output></span><input type="range" id="${p}wind" data-wx="${p}" min="0" max="35" value="${w.wind}"></div>
  <div><span class="lab"><label for="${p}temp">Temperature</label><output id="${p}tempo">${temp(w.temp)}</output></span><input type="range" id="${p}temp" data-wx="${p}" min="30" max="105" value="${w.temp}"></div>
  <div><span class="lab">Rain</span>${seg(p + 'rain', [['none', 'Dry'], ['light', 'Light rain'], ['heavy', 'Heavy rain']], w.rain, 'Rain')}</div>`;

// ---- Home
const fcCourse = () => courses().find(c => c.id === S.fc.cid) || courses().find(c => c.id === [...rounds()].sort((a, b) => a.date < b.date ? 1 : -1)[0]?.courseId) || courses()[0] || { name: 'A typical course', rating: 71, slope: 120, pars: null };
const courseN = c => c.pars?.length || 18, fcHalf = c => courseN(c) === 18 && !!S.fc.nine && S.fc.nine !== 'all', halfR = v => Math.round(v * 5) / 10;
// What any player should shoot from the tees they're playing, before the round starts
const expFor = (c, nine, tee, hcp, me) => { const h = me ? hist() : hcp == null ? { base: null } : G.history([], { startHcp: hcp }), t = teesOf(c).find(t => same(t.name, tee)) || c, half = courseN(c) === 18 && nine !== 'all', w = c.id === fcCourse().id ? S.fc : wxFresh(c, 45)?.w || { temp: 70, wind: 6, rain: 'none' }; return G.forecast(h, { rating: half ? halfR(t.rating) : t.rating, slope: t.slope, holesN: half ? 9 : courseN(c) }, w); };
const exSay = (tee, hcp, me) => { const f = S.ex && expFor(S.ex.c, S.ex.nine, tee, hcp, me); return f ? `Expected ${Math.round(f.exp)}` : 'No handicap'; };
const exTag = (tee, hcp, me) => `<small data-ex="${esc(JSON.stringify([tee, hcp ?? null, !!me]))}">${exSay(tee, hcp, me)}</small>`;
function forecast() {
  document.querySelectorAll('[data-ex]').forEach(e => { e.textContent = exSay(...JSON.parse(e.dataset.ex)); });
  const tile = $('#hexp'); if (!tile && !$('#exp')) return;
  const h = hist(), k = fcCourse(), t = tile && S.setup?.tee && k.tees?.find(t => same(t.name, S.setup.tee)), c = t ? { ...k, tee: t.name, rating: t.rating, slope: t.slope } : k, f = G.forecast(h, fcHalf(c) ? { ...c, rating: halfR(c.rating), holesN: 9 } : { ...c, holesN: courseN(c) }, S.fc); if (tile) return void (tile.textContent = Math.round(f.exp));
  $('#exp').textContent = Math.round(f.exp);
  if ($('#wexp')) $('#wexp').textContent = Math.round(f.exp); if ($('#wxp')) $('#wxp').innerHTML = wxPill(c);
  $('#rng').textContent = `Most likely ${Math.round(f.exp - f.sd)} to ${Math.round(f.exp + f.sd)}`;
}
const nav = h => h.rows.filter(x => x.t.complete);
function figs(h) {
  const a = nav(h), last = a.slice(-5), prev = a.slice(-10, -5), st = L => G.stats(L.map(x => x.r)), A = st(last), B = prev.length >= 3 ? st(prev) : null;
  const s18 = L => G.mean(L.filter(x => x.r.holesN === 18).map(x => x.t.score));
  const d = (x, y, low, f) => { if (x == null || y == null) return 'Last 5 rounds'; const v = x - y; return Math.abs(v) < (f === pct ? .005 : .05) ? 'Same as the 5 before' : `<span class="${v < 0 === low ? 'up' : 'dn'}">${f === pct ? Math.round(Math.abs(v) * 100) + ' pts' : Math.abs(v).toFixed(1)} ${v < 0 ? 'lower' : 'higher'}</span>`; };
  const hp = a.length > 5 ? a[a.length - 6].hcp : null;
  return `<div class="figs">${[['Handicap', h.hcp == null ? '–' : f1(h.hcp), profile().startHcp != null ? (h.est == null ? 'The one you entered' : `From your rounds ${f1(h.est)}`) : h.official ? (h.hcp == null || hp == null ? 'From your best rounds' : d(h.hcp, hp, true, f1)) : h.hcp == null ? 'After 3 rounds' : ''],
    ['Average score', f1(s18(last)), d(s18(last), B && s18(prev), true, f1)], ['Putts a round', f1(A.putts), d(A.putts, B?.putts, true, f1)], ['Greens hit', pct(A.gir), d(A.gir, B?.gir, false, pct)]]
    .map(([l, v, s]) => `<div><span class="small">${l}</span><b>${v}</b><span class="small mut">${s}</span></div>`).join('')}</div>`;
}
const noOwn = r => ownBall(r) && !G.played(r).length;
const shortC = n => n.replace(/^Bay Hill (?=Ch)/, '');
const rowHtml = x => { if (noOwn(x.r) && x.r.game === 'best') { const o = teamOver(x.r); x = { ...x, t: { ...x.t, score: o.sum || null, over: o.over, n: o.n, complete: o.n === x.r.holesN } }; } return `<li><a class="row" href="#round-${esc(x.r.id)}"><span class="sc ${x.vs == null || Math.abs(x.vs) < .5 ? '' : x.vs < 0 ? 'gs' : 'bs'}">${x.t.score ?? '–'}</span><span><span class="nm">${esc(shortC(x.r.course))}</span><br><span class="small mut">${x.r.game ? GAMES[x.r.game] + ', ' : ''}${day(x.r.date)}${x.t.complete ? `, ${sgn(x.t.over)}` : `, ${x.t.n} ${x.t.n === 1 ? 'hole' : 'holes'} played`}${x.r.holesN === 9 && x.t.complete ? ', 9 holes' : ''}${(n => n ? `, ${n} photo${n === 1 ? '' : 's'}` : '')(Photos.of(x.r).length)}</span></span><span class="vs">${versus(x)}</span></a></li>`; };
// The weather at the chosen course, kept for 45 minutes so flipping between courses doesn't look it up again
const wxKey = c => c.loc || c.name, wxKept = () => { try { return JSON.parse(localStorage.getItem('golf.wx') || '{}'); } catch { return {}; } };
const wxFresh = (c, min) => { const x = wxKept()[wxKey(c)]; return x && Date.now() - x.t < min * 6e4 ? x : null; };
const wxNow = c => `What is the weather at this golf course right now? It is ${when(Date.now())}.`;
function wxApply(c) { // called before each home draw and after a course change
  const k = wxKey(c); if (!c.id || S.fc.mine === k) return; const x = wxFresh(c, 45);
  if (x) Object.assign(S.fc, { temp: G.clamp(x.w.temp, 30, 105), wind: G.clamp(x.w.wind, 0, 35), rain: x.w.rain, key: k, src: x, mine: null }); else if (S.fc.key !== k || S.fc.src) Object.assign(S.fc, { temp: 70, wind: 6, rain: 'none', key: k, src: null, mine: null });
}
async function wxFetch(c, force) {
  const k = wxKey(c); S.wxT ||= {}; S.wxGet ||= {}; if (!c.id || S.wxGet[k] || !force && (wxFresh(c, 45) || S.fc.mine === k || Date.now() - (S.wxT[k] || 0) < 6e5)) return;
  S.wxT[k] = Date.now(); S.wxGet[k] = true; forecast(); wxNote(); let w = null, bad = '';
  try { w = await askWx(place({ course: c.name, loc: c.loc, courseId: c.id }), wxNow(c), Date.now(), c); } catch (e) { bad = why(e); }
  delete S.wxGet[k]; if (w) { try { localStorage.setItem('golf.wx', JSON.stringify({ ...wxKept(), [k]: { t: Date.now(), w } })); } catch {} if (S.fc.mine === k && force) S.fc.mine = null; }
  wxApply(fcCourse()); forecast(); wxNote(w ? '' : bad || 'That didn’t go through. Try again.');
}
const wxPill = c => S.wxGet?.[wxKey(c)] ? '<i class="spin"></i>Getting the weather' : `${wxText(S.fc)}${chev}`;
function wxNote(msg) { // the open weather sheet
  const n = $('#wxnote'), c = fcCourse(); if (!n) return; const busy = S.wxGet?.[wxKey(c)], x = S.fc.src;
  n.textContent = busy ? 'Checking' : msg || (S.fc.mine ? 'Set by you' : !x ? 'Not checked yet' : `${x.w.typ ? 'Typical for today' : x.w.fc ? 'Today’s forecast' : 'Live'}, checked at ${clock(x.t)}`);
  $('#wxnow').textContent = busy ? 'Checking live weather' : 'Check live weather'; $('#wxnow').disabled = !!busy;
  for (const [k, f] of [['wind', wind], ['temp', temp]]) { $('#fc' + k).value = S.fc[k]; $('#fc' + k + 'o').textContent = f(S.fc[k]); } press('fcrain', S.fc.rain);
}
function wxSheet() {
  const c = fcCourse(); open(`${bar3('<span></span>', 'Weather', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><div class="wexp"><b id="wexp"></b><span>Expected score</span></div><div class="wx">${wxCtl('fc', S.fc)}</div><button class="btn go wide" id="wxnow" data-act="wxnow">Check live weather</button><p class="foot2 mid" id="wxnote"></p></div>`); dlg.classList.add('short'); forecast(); wxNote();
}
// Shots you get at a course: handicap adjusted for its slope and rating
const courseHcp = (hcp, x, n, par) => hcp == null || !x.rating || !x.slope ? null : Math.round(hcp * n / 18 * x.slope / 113 + x.rating - par);
const fresh = () => { const p = profile(); return !p.seen && !p.name && p.startHcp == null && !rounds().length; };
function welcome() {
  return `<section class="auth"><h1 class="mid">Your details</h1><form id="welf" novalidate><p>Your handicap shows how each round compares.</p><div class="group soft"><label class="item" for="wn">First name<input id="wn" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="Required"></label><label class="item" for="wh">Handicap<input id="wh" inputmode="decimal" maxlength="5" autocomplete="off" placeholder="Optional"></label></div><p id="welerr" role="alert"></p><button class="btn go">Continue</button></form></section>`;
}
function startUp() {
  const v = $('#wh').value.trim().replace(',', '.').replace(/^\+/, '-'), n = v === '' ? null : Number(v); if (n != null && !(n >= -10 && n <= 54)) return void ($('#welerr').textContent = 'A handicap is a number up to 54.');
  if (!$('#wn').value.trim()) return void ($('#welerr').textContent = 'Add your first name.');
  setProfile({ seen: true, name: $('#wn').value.trim(), ...(n == null ? {} : { startHcp: n }) }); render(true);
}
function home() { // the front page: start, continue, or go anywhere
  const h = hist(), L = live(), c = fcCourse(), all = everyRow(h), last = all.at(-1), best = nav(h).filter(x => x.r.holesN === 18).reduce((a, x) => !a || x.t.score <= a.t.score ? x : a, null), hr = new Date().getHours(); wxApply(c);
  const at = L && Math.max(0, L.holes.findIndex(q => ownBall(L) ? !L.team.some(p => ballAt(q, p.id) != null) : q.score == null)), n = L && L.holes.filter(q => ownBall(L) ? L.team.some(p => ballAt(q, p.id) != null) : q.score != null).length;
  const tile = (href, l, v, sub, id = '') => `<a class="tile" ${href[0] === '#' ? `href="${href}"` : `href="#home" data-act="${href}"`}><span>${l}</span><b ${id}>${v}</b><small>${sub}</small></a>`, ls = last && (noOwn(last.r) ? teamOver(last.r).sum : last.t.score);
  return `<section class="hello"><div><h1>Good ${hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening'}${profile().name ? ', ' + esc(profile().name) : ''}</h1><p>${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div><button class="mypic" data-act="pics" data-k="mypic" aria-label="Your picture">${face([{ id: 'me', name: myName() }], 0)}</button></section>
  <section class="dash">${L ? `<a class="resume gloss" href="#play" data-k="resume"><span><b>Continue round</b><small>${esc(L.course)}<br>${L.game ? GAMES[L.game] : 'Solo'}, ${n ? `${n} of ${L.holesN} holes played` : 'not started yet'}</small></span><i>Hole ${at + 1 + (L.nine === 'back' ? 9 : 0)}</i></a>`
    : S.lobby ? `<a class="resume gloss" href="#home" data-act="lobby"><span><b>Round waiting</b><small>See who’s joined</small></span><i>Open</i></a>` : `<div class="play1 gloss"><h2>Start a round</h2><div class="games">${Object.entries(MODES).map(([k, l]) => `<button data-act="start" data-v="${k}">${icon(GAMEICON[k])}<b>${l}</b><small>${{ solo: 'Solo or with friends', scramble: 'Play the best shot', best: 'Best score counts', alt: 'Take turns hitting' }[k]}</small></button>`).join('')}</div>${Cloud ? `<button class="joinc" data-act="joincode">Join a friend’s round${chev}</button>` : ''}</div>`}
  <div class="tiles">${tile('#insights', 'Handicap', h.hcp == null ? '–' : f1(h.hcp), 'View stats')}${tile(last ? '#round-' + esc(last.r.id) : '#rounds', 'Last round', ls || '–', last ? last.t && !last.t.complete ? `${last.t.n} hole${last.t.n === 1 ? '' : 's'}, ${day(last.r.date)}` : day(last.r.date) : 'None yet')}${tile(best ? '#round-' + esc(best.r.id) : '#rounds', 'Best round', best ? best.t.score : '–', best ? day(best.r.date) : last ? '18 holes' : 'None yet')}</div>
  ${clubStrip()}
  ${(m => m ? `<div><div class="hd"><h2>Photos</h2></div>${m}</div>` : '')(reel(Photos.all().slice(0, 12), 'all'))}
  ${all.length ? `<div><div class="hd"><h2>Recent rounds</h2><a class="all" href="#rounds" aria-label="See all rounds">See all${chev}</a></div><ul class="rows">${all.slice(-3).reverse().map(rowHtml).join('')}</ul></div>` : ''}</section>`;
}
function expected() {
  const h = hist(), done = nav(h), L = live(), resume = L && `Continue ${L.game ? GAMES[L.game].toLowerCase() : 'round'}, hole ${Math.max(0, L.holes.findIndex(q => q.score == null)) + 1 + (L.nine === 'back' ? 9 : 0)}`;
  if (h.base == null) return `<section class="auth"><form id="hcpf" novalidate><h1>Your expected score</h1><div class="wf"><label for="hh">Handicap<input id="hh" inputmode="decimal" maxlength="5" autocomplete="off" placeholder="14.2"></label></div><p id="hherr" role="alert"></p><button class="btn go">Show my expected score</button><a class="swap link ctr" href="#play">${resume || 'No handicap? Start a round'}</a></form></section>`;
  const c = fcCourse(), cs = courses(), tee = c.tees?.find(t => same(t.name, c.tee)), nine = fcHalf(c), cut = L => !nine ? L : S.fc.nine === 'front' ? L.slice(0, 9) : L.slice(9), par = c.pars && G.sum(cut(c.pars)), ch = par && courseHcp(h.hcp, nine ? { ...c, rating: halfR(c.rating) } : c, nine ? 9 : courseN(c), par), facts = [['Par', par], ['Yards', (nine ? tee?.holes?.length === 18 ? G.sum(cut(tee.holes)) : null : tee?.yards)?.toLocaleString()], ['Your shots', ch == null ? null : ch < 0 ? '+' + -ch : ch]].filter(f => f[1] != null); wxApply(c);
  return `<div class="fit"><section class="say gloss"><h1><label for="fccourse">Your expected score</label></h1><select id="fccourse">${(cs.length ? cs : [c]).map(x => `<option value="${esc(x.id || '')}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}${x.tee ? ', ' + esc(x.tee) : ''}</option>`).join('')}${Cloud ? '' : '<option value="+">Add a course</option>'}</select>${courseN(c) === 18 && c.pars ? seg('fcnine', [['all', '18 holes'], ['front', 'Front 9'], ['back', 'Back 9']], S.fc.nine || 'all', 'Holes') : ''}<div class="num" id="exp"></div><p id="rng"></p>${c.id ? '<button class="wxpill" id="wxp" data-act="wxsheet" aria-label="Weather"></button>' : ''}</section>
  <section>${facts.length ? `<div class="facts">${facts.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>` : ''}<button class="btn go" data-act="startfc">${resume || 'Start a round'}</button></section></div>
  ${done.length ? `<section class="band">${figs(h)}</section>` : ''}`;
}

// ---- Clubhouse: rounds golfers chose to post, and what made them worth a look
const CLUB = S.club = { L: [], mine: [], at: 0, got: false, more: false, ...(Cloud?.uid ? Cloud.load('golf.club.' + Cloud.uid, {}) : {}), busy: false };
const clubKeep = () => Cloud.save('golf.club.' + Cloud.uid, { L: CLUB.L.slice(0, 30), mine: CLUB.mine, got: true }), posted = id => CLUB.mine.includes(id);
const canPost = x => !!(Cloud?.uid && x && x.r.status === 'done' && !noOwn(x.r) && x.t.complete && x.t.score && [9, 18].includes(x.r.holesN));
const ago = t => { const m = (Date.now() - Date.parse(t)) / 6e4; return m < 2 ? 'Just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : m < 2880 ? 'Yesterday' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
const TAGS = { ace: () => 'Hole in one', eagle: () => 'Made an eagle', best: () => 'Best round yet', expected: v => `${(+v).toFixed(1)} better than expected`, birdies: v => `${Math.round(v)} birdies` };
function callout(x) { // the one thing worth calling out, if there is one
  const { r, t } = x, one = oneBall(r), H = r.holes ? G.played(r) : [], b = H.filter(h => h.score < h.par).length; if (H.some(h => h.score === 1)) return ['ace', null]; if (H.some(h => h.score - h.par <= -2)) return ['eagle', null];
  if (!one && r.holesN === 18) { const old = nav(hist()).filter(y => y.r.id !== r.id && y.r.holesN === 18 && y.r.date <= r.date); if (old.length >= 3 && old.every(y => y.t.score > t.score)) return ['best', t.score]; }
  return !one && x.vs <= -4 ? ['expected', Math.min(99, -x.vs)] : b >= (one ? 6 : 3) ? ['birdies', b] : [null, null];
}
const postOf = x => { const { r, t } = x, [tag, val] = callout(x), H = r.holes; return { round: r.id, name: (profile().name || 'Golfer').slice(0, 24), course: r.course.slice(0, 60), score: t.score, over: t.over, holes: r.holesN, game: oneBall(r) || r.game === 'best' ? r.game : null, played: r.date, marks: H ? H.map(h => h.score - h.par) : null, tag, val: val == null ? null : Math.round(val * 10) / 10,
  more: { ...(H ? { pars: H.map(h => h.par) } : {}), ...(r.nine === 'back' ? { from: 10 } : {}), tee: (r.tee || '').slice(0, 30), putts: t.putts, gir: t.gir == null ? null : [t.gir, t.girOf], fw: t.fw == null || oneBall(r) ? null : [t.fw, t.fwOf], pen: t.pen, wx: r.weather ? { temp: r.weather.temp, wind: r.weather.wind, rain: r.weather.rain } : null } }; };
const thumb = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-7.500c1.600 0 2.600 1.200 2.300 2.800L12.800 10H18c1.400 0 2.300 1.200 2 2.500l-1.300 5.700c-.3 1.100-1.100 1.800-2.200 1.800H7"/></svg>';
const tagOf = p => p.tag && TAGS[p.tag] ? `<em>${TAGS[p.tag](p.val)}</em>` : '', postBy = p => p.mine ? 'You' : esc(p.name);
const cheerBtn = p => `<button class="cheer" data-act="cheer" data-v="${esc(p.id)}" data-k="cheer${esc(p.id)}" aria-pressed="${!!p.cheered}">${thumb}Nice round${p.cheers ? `<b>${p.cheers}</b>` : ''}</button>`;
const faceOf = p => badge(p.mine ? myPic() : okPic(p.pic), p.name || 'Golfer', 0, TEAMC[nameNo(p.name || 'Golfer') % 5]);
function postCard(p) { // the whole card opens the round
  const M = p.marks;
  return `<article class="post"><button class="pb" data-act="seepost" data-v="${esc(p.id)}" data-k="post${esc(p.id)}"><span class="ph">${faceOf(p)}<span><b>${postBy(p)}</b><small>${p.eg ? 'Example' : ago(p.created_at)}</small></span><span class="ps"><b>${p.score}</b><small>${p.over ? sgn(p.over) : 'Even'}</small></span></span>
  <span class="pt">${tagOf(p)}<span>${p.game ? GAMES[p.game] + ', ' : ''}${esc(p.course)}${p.holes === 9 ? ', 9 holes' : ''}</span></span>
  ${M ? `<span class="pm18" aria-hidden="true">${M.map(m => `<i style="background:${m < 0 ? C4[0] : m === 0 ? '#ccd5df' : m === 1 ? C4[2] : C4[3]}"></i>`).join('')}</span>` : ''}</button>${p.eg || p.mine && !p.cheers ? '' : `<footer>${p.mine ? `<span class="cheer">${thumb}<b>${p.cheers}</b></span>` : cheerBtn(p)}</footer>`}</article>`;
}
function postFull(p) { // everything a post shares, and nothing else
  const m = p.more && typeof p.more === 'object' ? p.more : {}, M = p.marks, P = Array.isArray(m.pars) && M && m.pars.length === M.length ? m.pars.map(Number) : null, of = a => Array.isArray(a) ? `${+a[0]} of ${+a[1]}` : null, n = f => M.filter(f).length, off = m.from === 10 ? 9 : 0;
  const half = (a, b, t) => { const H = P.slice(a, b); return H.length ? `<h3>${t}<span>${G.sum(H) + G.sum(M.slice(a, b))}</span></h3><div class="group sc9" style="--k:${H.length}"><div class="lb" aria-hidden="true"><small>Hole</small><small>Par</small><b>Score</b></div>${H.map((x, i) => `<div class="lb c" role="img" aria-label="Hole ${a + i + 1 + off}, par ${x}, scored ${x + M[a + i]}"><small>${a + i + 1 + off}</small><small>${x}</small><b>${mark(x + M[a + i], x)}</b></div>`).join('')}</div>` : ''; };
  const facts = [['Putts', m.putts == null ? null : +m.putts], ['Greens hit', of(m.gir)], ['Fairways hit', of(m.fw)], ['Penalties', m.pen == null ? null : +m.pen]].filter(f => f[1] != null), wx = m.wx && typeof m.wx === 'object' ? wxText({ temp: +m.wx.temp, wind: +m.wx.wind, rain: m.wx.rain }) : '';
  return `<div class="pf"><div class="num">${p.score}</div><p class="pov">${p.over ? `${Math.abs(p.over)} ${p.over < 0 ? 'under' : 'over'} par` : 'Even with par'}</p>${tagOf(p)}<h2 class="pfc">${esc(p.course)}</h2><p>${[p.game ? GAMES[p.game] : '', m.tee ? esc(m.tee) + ' tees' : '', p.played ? day(p.played) : ''].filter(Boolean).join(', ')}${wx ? `<br>${esc(wx)}` : ''}</p></div>
  ${M ? `<div class="group mixrow">${[['Under par', n(d => d < 0)], ['Pars', n(d => !d)], ['Bogeys', n(d => d === 1)], ['Doubles+', n(d => d > 1)]].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>` : ''}${P ? half(0, 9, off ? 'In' : 'Out') + half(9, 18, 'In') : ''}${facts.length ? `<div class="group pfx">${trio(facts)}</div>` : ''}`;
}
function postOpen(id) {
  const p = [...CLUB.L, ...EG].find(p => p.id === id); if (!p) return;
  open(`${bar3('<span></span>', p.mine ? 'Your round' : `${esc(p.name)}’s round`, '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet">${p.eg ? '<p class="foot2 mid">Example round</p>' : ''}${postFull(p)}${p.eg ? '' : p.mine ? `<button class="btn wide" data-act="unpost" data-v="${esc(p.round)}">Take it down</button>` : `<div class="pact">${cheerBtn(p)}<button class="more" data-act="report" data-v="${esc(p.id)}">Report</button></div>`}</div>`);
}
// Shown, and marked as examples, only while nobody has posted
const EG = [{ name: 'Alex', at: 'cbayhillcc', tag: 'best', marks: [0, 0, 1, -1, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0, 1, 0, 0], more: { tee: 'Blue', putts: 31, gir: [12, 18], fw: [9, 14], pen: 0, wx: { temp: 74, wind: 8, rain: 'none' } } },
  { name: 'Jordan', at: 'cseaburyoc', tag: 'eagle', marks: [1, 0, 1, 0, -2, 1, 0, 2, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0], more: { tee: 'White', putts: 33, gir: [7, 18], fw: [8, 14], pen: 2, wx: { temp: 66, wind: 15, rain: 'none' } } },
  { name: 'Riley', at: 'cseaburydu', game: 'scramble', tag: 'birdies', val: 7, marks: [-1, 0, 0, -1, 0, -1, 0, 0, -1, 0, 1, -1, 0, 0, -1, 0, -1, 0], more: { tee: 'Blue', putts: 28, gir: [16, 18], pen: 0, wx: { temp: 71, wind: 6, rain: 'none' } } }]
  .map((p, i) => { const c = STARTERS.find(c => c.id === p.at), over = G.sum(p.marks); return { ...p, id: 'eg' + i, eg: true, holes: 18, course: c.name, score: G.sum(c.pars) + over, over, more: { ...p.more, pars: c.pars } }; });
function clubPicks() { // highlights first; recent rounds fill in when there are only a few
  const hot = CLUB.L.filter(p => p.tag || p.cheers >= 3).slice(0, 8), rest = CLUB.L.filter(p => !hot.includes(p)).slice(0, Math.max(0, 4 - hot.length)); return [...hot, ...rest];
}
function clubStrip() {
  if (!Cloud?.uid) return ''; const real = clubPicks(), L = real.length ? real : CLUB.got ? EG : [];
  return `<div id="club"><div class="hd"><h2>Clubhouse</h2><a class="all" href="#club" aria-label="See all of the Clubhouse">See all${chev}</a></div>${L.length ? `<div class="posts ${L.length === 1 ? 'one' : ''}">${L.map(p => postCard(p)).join('')}</div>` : ''}</div>`;
}
function clubView() {
  const L = CLUB.L; return `<section class="band" id="clubv"><h1 class="mid">Clubhouse</h1>${L.length ? `<div class="feed">${L.map(p => postCard(p)).join('')}</div>${CLUB.more ? '<button class="btn wide" data-act="clubmore" style="margin-top:14px">Show more</button>' : ''}` : CLUB.got ? `<div class="feed">${EG.map(p => postCard(p)).join('')}</div>` : `<div class="none"><p>${CLUB.bad ? 'Can’t connect. Check your signal and try again.' : 'Opening the Clubhouse'}</p></div>`}</section>`;
}
function clubShow() { // swap in new posts without moving anything else
  const a = $('#club'), b = $('#clubv'), k = document.activeElement?.dataset?.k, put = (el, html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const x = $('.posts', el)?.scrollLeft; if (t.content.firstElementChild.outerHTML === el.outerHTML) return; el.replaceWith(t.content.firstElementChild); if (x) $('.posts').scrollLeft = x; };
  if (a) put(a, clubStrip()); if (b) put(b, clubView()); if (/^(cheer|post)/.test(k || '') && !dlg.open) $(`[data-k="${k}"]`)?.focus({ preventScroll: true });
}
async function clubPull(force) {
  if (!Cloud?.uid || !force && Date.now() - CLUB.at < 20000) return; if (CLUB.busy) { CLUB.again ||= !!force; return; } CLUB.busy = true; CLUB.at = Date.now();
  try { await clubTidy(); const [L, M] = await Promise.all([Cloud.club.feed(), Cloud.club.mine()]); Object.assign(CLUB, { L, mine: M, got: true, more: L.length === 30, bad: false }); clubKeep(); } catch { CLUB.bad = true; }
  CLUB.busy = false; clubShow(); const b = $('#postb'); if (b) b.outerHTML = postBtn(b.dataset.v); if (CLUB.again) { CLUB.again = false; clubPull(true); }
}
const postBtn = id => `<button class="btn wide" id="postb" data-act="post" data-v="${esc(id)}">${posted(id) ? 'Posted to the Clubhouse' : 'Post to the Clubhouse'}</button>`;
function postSheet(id) {
  const x = everyRow(hist()).find(x => x.r.id === id); if (!canPost(x)) return; const on = posted(id);
  open(`${bar3('<button class="tbtn" data-act="close">Close</button>', on ? 'Your post' : 'Post this round', '<span></span>')}<div class="sheet"><p class="foot2 mid">${on ? 'Everyone who uses the app can see this.' : 'Everyone who uses the app will see this and your first name. Your notes, photos and other rounds stay private.'}</p>${postFull(postOf(x))}<p class="foot2 mid" id="posterr" role="alert"></p>${on ? `<button class="btn wide" data-act="unpost" data-v="${esc(id)}">Take it down</button>` : `<button class="btn go wide" data-act="postgo" data-v="${esc(id)}">Post</button>`}</div>`);
}
// A posted round that is changed is posted again; one that is deleted is taken down once Undo has gone
function repost(id) { if (Cloud?.uid && posted(id)) { const x = everyRow(hist()).find(x => x.r.id === id); (canPost(x) ? Cloud.club.post(postOf(x)) : Cloud.club.unpost(id)).then(() => clubPull(true)).catch(() => {}); } }
const goneKey = () => 'golf.unpost.' + Cloud.uid;
function dropPost(id) { if (!Cloud?.uid || !posted(id)) return; Cloud.save(goneKey(), [...Cloud.load(goneKey(), []), id]); setTimeout(() => clubPull(true), 6000); }
// Finished rounds post by themselves once someone has said yes. Without a signal they wait here and go up later
const dueKey = () => 'golf.topost.' + Cloud.uid;
function autoPost(id) {
  if (!Cloud?.uid || !canPost(everyRow(hist()).find(x => x.r.id === id))) return; const on = profile().club; if (on === false) return;
  const send = () => { Cloud.save(dueKey(), [...new Set([...Cloud.load(dueKey(), []), id])]); clubPull(true); }; if (on) return send();
  setTimeout(() => { if (dlg.open || view() !== 'round-' + id) return; open(`<h2 class="mid">Share your rounds?</h2><p class="mid" style="margin:10px 0 18px">Rounds you finish will show in the Clubhouse. Everyone who uses the app can see your first name and scorecard. You can change this in Settings.</p><div class="acts"><button class="btn go" data-i="1">Share my rounds</button><button class="btn" data-i="0">Keep them private</button></div>`); dlg.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const yes = b.dataset.i === '1'; dlg.close(); setProfile({ club: yes }); if (yes) send(); }); }, $('#cheer') ? 2100 : 500); // after a birdie on the last hole has had its moment
}
async function clubPost() {
  const L = Cloud.load(dueKey(), []); if (!L.length || Store.state === 'loading') return; const find = id => everyRow(hist()).find(x => x.r.id === id);
  for (const id of L) { try { for (let sent = '', x; canPost(x = find(id)) && sent !== JSON.stringify(postOf(x)) && Cloud.load(dueKey(), []).includes(id);) { const p = postOf(x); sent = JSON.stringify(p); await Cloud.club.post(p); if (!posted(id)) CLUB.mine.push(id); } // again if the weather came in meanwhile
      if (posted(id) && round(id)) toast('Posted to the Clubhouse', async () => { try { await Cloud.club.unpost(id); clubPull(true); } catch (e) { toast(why(e)); } }); } catch (e) { if (!e?.code || e.code === 'offline') throw e; }
    Cloud.save(dueKey(), Cloud.load(dueKey(), []).filter(x => x !== id)); }
}
async function clubTidy() { await clubPost(); const L = Cloud.load(goneKey(), []); if (!L.length || Store.state === 'loading') return; for (const id of L) if (!round(id)) await Cloud.club.unpost(id); Cloud.save(goneKey(), null); }

// ---- Trends
const METRICS = {
  score: ['Score', x => x.r.holesN === 18 ? x.t.score : null, v => v.toFixed(0)], hcp: ['Handicap', x => x.hcp, v => v.toFixed(v % 1 ? 1 : 0)],
  putts: ['Putts', x => x.t.putts == null ? null : x.t.putts * 18 / x.t.n, v => v.toFixed(0)], gir: ['Greens', x => x.t.gir == null || !x.t.girOf ? null : x.t.gir / x.t.girOf * 100, v => v.toFixed(0) + '%'],
  fir: ['Fairways', x => x.t.fw == null || !x.t.fwOf ? null : x.t.fw / x.t.fwOf * 100, v => v.toFixed(0) + '%']
};
function trendPts(rows, m) {
  const [name, get, fmt] = METRICS[m], L = rows.map(x => ({ x, v: get(x) })).filter(p => p.v != null);
  return L.map((p, i) => { const r = p.x.r, sc = m === 'score', ref = sc ? p.x.exp : m === 'hcp' ? null : G.mean(L.slice(Math.max(0, i - 4), i + 1).map(q => q.v));
    return { x: day(r.date), v: p.v, ref, lo: sc && p.x.exp != null ? p.x.exp - p.x.sd : null, hi: sc && p.x.exp != null ? p.x.exp + p.x.sd : null, r, fmt,
      tip: `<b>${name} ${fmt(p.v)}</b>${ref != null ? `<br>${sc ? 'Expected' : '5-round average'} ${sc ? ref.toFixed(1) : fmt(ref)}` : ''}<br>${esc(r.course)}, ${day(r.date)}<br>${wxText(r.weather)}` }; });
}
const TYP = { putts: 'putts', gir: 'gir', fir: 'fir' };
function trendHtml(rows, m, T, go) {
  const p = trendPts(rows, m).slice(-30), s = m === 'score', hc = m === 'hcp', low = s || hc || m === 'putts', fmt = METRICS[m][2], V = p.map(q => q.v), n = V.length, in1 = p.filter(q => q.ref != null && s), beat = in1.filter(q => q.v < q.ref).length;
  const pick = seg('metric', Object.entries(METRICS).map(([k, v]) => [k, v[0]]), m, 'Measure'); if (!n) return `<section class="ic"><h2>Your trend</h2>${pick}<p class="none1">${s ? 'Your 18-hole scores show up here.' : 'No rounds with this recorded yet.'}</p></section>`;
  const one = v => m === 'gir' || m === 'fir' ? Math.round(v) + '%' : v.toFixed(1), k = Math.min(5, Math.floor(n / 2)), d = hc ? n > 1 ? V[n - 1] - V[0] : null : k > 1 ? G.mean(V.slice(-k)) - G.mean(V.slice(-2 * k, -k)) : null, dt = d == null ? '' : one(Math.abs(d)), flat = d == null || parseFloat(dt) === 0, good = d < 0 === low;
  const best = (low ? Math.min : Math.max)(...V), tv = TYP[m] && T[TYP[m]] * (m === 'putts' ? 1 : 100), three = hc ? [['Lowest', one(best)], ['Highest', one(Math.max(...V))], ['Rounds', n]] : [['Best', fmt(best)], ['Latest', fmt(V[n - 1])], s ? in1.length ? ['Beat expected', `${beat} of ${in1.length}`] : ['Rounds', n] : [go ? `${go} handicap` : 'Scratch', one(tv)]];
  return `<section class="ic trendc deep">${pick}<div class="big1"><span>${{ score: 'Average score', hcp: 'Handicap now', putts: 'Putts a round', gir: 'Greens hit', fir: 'Fairways hit' }[m]}</span><b>${hc ? one(V[n - 1]) : one(G.mean(V))}</b>${d == null ? '' : `<p>${flat ? '<em>No change</em>,' : `<em class="${good ? 'gd' : 'bd'}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d < 0 ? 'M1 2.500h8L5 8.500z' : 'M1 7.500h8L5 1.500z'}"/></svg>${dt}</em>`} ${hc ? `since ${day(p[0].r.date)}` : `last ${k} rounds vs the ${k} before`}</p>`}</div>
  <svg class="chart" id="trend" data-m="${m}" tabindex="0" role="img" aria-label="${METRICS[m][0]} by round. Use left and right arrow keys to read each round."></svg>
  ${hc ? '' : `<div class="key">${s ? in1.length ? '<span>Your score</span><span class="l">Expected</span><span class="a">Likely range</span>' : '' : '<span>Each round</span><span class="l">5-round average</span>'}</div>`}
  ${trio(three)}
  <details><summary>Every round</summary><div class="scroll"><table><thead><tr><th>Round</th><th>${METRICS[m][0]}</th>${hc ? '' : `<th>${s ? 'Expected' : 'Average'}</th>`}</tr></thead><tbody>${p.slice().reverse().map(q => `<tr><td>${day(q.r.date)}, ${esc(q.r.course)}</td><td>${q.fmt(q.v)}</td>${hc ? '' : `<td>${q.ref == null ? '–' : s ? q.ref.toFixed(1) : q.fmt(q.ref)}</td>`}</tr>`).join('')}</tbody></table></div></details></section>`;
}
const trio = L => `<div class="trio" style="--n:${L.length}">${L.map(([l, v, sub]) => `<div><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;
let trendRows = [];
function drawTrend() { const el = $('#trend'); if (el) { const p = trendPts(trendRows, el.dataset.m).slice(-30); trend(el, p, { fmt: METRICS[el.dataset.m][2], min0: true }); } }
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; drawTrend(); } });

// ---- Rounds
function roundsView() {
  const h = hist(), q = S.q.toLowerCase();
  return `<section class="band"><h1 class="mid">Rounds</h1>
  ${everyRow(h).length ? `<button class="btn wide" data-act="past" style="margin:16px 0 8px">Add a past round</button><input id="q" type="search" aria-label="Find a course or month" placeholder="Find a course, player or month" value="${esc(S.q)}" autocomplete="off">${reel(Photos.all(), 'all')}<ul class="rows" id="rlist" style="margin-top:10px">${roundRows(h, q)}</ul>
  <button class="link ctr" data-act="csv">${S.downloads ? 'Download all rounds as CSV' : 'Copy all rounds as CSV'}</button>` : `<div class="none"><p>Your finished rounds will be here.</p><div class="two"><button class="btn" data-act="past">Add a past round</button><a class="btn go" href="#play">Start a round</a></div></div>`}</section>`;
}
const roundRows = (h, q) => { const L = everyRow(h).reverse().filter(x => !q || (x.r.course + ' ' + (GAMES[x.r.game] || '') + ' ' + everyone(x.r).map(p => p.name).join(' ') + ' ' + day(x.r.date, { month: 'long', year: 'numeric' })).toLowerCase().includes(q)); return L.map(rowHtml).join('') || '<li style="padding:20px 0">No rounds match that.</li>'; };
function csv() {
  const c = v => { v = v ?? ''; return /[",\n]/.test(v) || /^[=+\-@]/.test(v) && isNaN(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : '') + String(v).replace(/"/g, '""')}"` : v; };
  return [['Date', 'Course', 'Tees', 'Holes', 'Par', 'Score', 'Expected', 'Putts', 'Greens hit', 'Fairways hit', 'Fairways', 'Penalties', 'Temp F', 'Wind mph', 'Rain', 'Hole scores', 'Hole putts', 'Notes', 'Game', 'Players'],
    ...everyRow(hist()).map(({ r, t, exp }) => [r.date, r.course, r.tee, r.holesN, t.par, t.score, exp?.toFixed(1), t.putts, t.gir, t.fw, t.fwOf, t.pen, r.weather?.temp, r.weather?.wind, r.weather?.rain, (r.holes || []).map(h => h.score ?? '').join(' '), (r.holes || []).map(h => h.putts ?? '').join(' '), r.notes, GAMES[r.game] || 'Solo', (r.team || []).slice(1).map(p => p.name).join(' ')])].map(l => l.map(c).join(',')).join('\n');
}
const clock = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const mix = r => { const P = G.played(r), n = f => P.filter(h => f(h.score - h.par)).length; return [['Under par', n(d => d < 0)], ['Pars', n(d => d === 0)], ['Bogeys', n(d => d === 1)], ['Doubles+', n(d => d > 1)]].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join(''); };
const penBy = H => Object.entries(PENS).map(([k, [, n]]) => [n, G.sum(H.map(h => pensOf(h)[k] || 0))]).filter(e => e[1]).sort((a, b) => b[1] - a[1]);
// GHIN has no open way in, so this gets the numbers ready to enter there. Each hole is capped at net double bogey
const canGhin = x => !!x && x.r.status === 'done' && !oneBall(x.r) && !noOwn(x.r) && !!x.r.holes && x.t.complete && [9, 18].includes(x.r.holesN);
function adjGross(r) {
  const n = courseHcp(r.hcp ?? hist().hcp, r, r.holesN, r.par), si = roundSi(r); return G.sum(r.holes.map((h, i) => Math.min(h.score, h.par + (n == null ? 5 : 2 + (si ? G.strokesOn(n, si, i) : Math.ceil(n / r.holesN))))));
}
function ghinSheet(id) {
  const r = round(id), row = (l, v) => v ? `<div class="item"><span class="grow">${l}</span><span class="val">${esc(v)}</span></div>` : '';
  open(`${bar3('<span></span>', 'Post to GHIN', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><div class="wexp"><b>${adjGross(r)}</b><span>Adjusted gross score</span></div><div class="group">${row('Course', r.course)}${row('Tees', r.tee)}${row('Rating and slope', r.rating && r.slope ? `${r.rating.toFixed(1)} / ${r.slope}` : '')}${row('Date', day(r.date, { month: 'long', day: 'numeric', year: 'numeric' }))}${row('Holes', r.holesN === 18 ? '18' : r.nine === 'back' ? 'Back 9' : 'Front 9')}</div><a class="btn go wide gap2" href="https://www.ghin.com/" target="_blank" rel="noopener">Open GHIN</a></div>`); dlg.classList.add('short');
}
function detail(id) {
  const h = hist(), x = everyRow(h).find(x => x.r.id === id); if (!x) return `<section class="band"><h1>That round isn’t here</h1><p><a class="link" href="#rounds">All rounds</a></p></section>`;
  const { r, t } = x, offs = r.nine === 'back' ? 9 : 0, nine = (a, b, name) => { const H = r.holes.slice(a, b); if (!H.length) return ''; const s = k => H.some(q => q[k] != null) ? G.sum(H.map(q => q[k] || 0)) : '–', T = Object.fromEntries([['hit', '✓'], ['left', '←'], ['right', '→'], ['short', '↓'], ['long', '↑']].map(([k, g]) => [k, `<span role="img" aria-label="${k}">${g}\ufe0e</span>`]));
    return `<div class="scroll" style="margin-bottom:18px"><table class="card"><thead><tr><th>Hole</th>${H.map((_, i) => `<th>${a + i + 1 + offs}</th>`).join('')}<th class="tot">${name}</th></tr></thead><tbody>
    <tr><td>Par</td>${H.map(q => `<td>${q.par}</td>`).join('')}<td class="tot">${s('par')}</td></tr><tr><td>Score</td>${H.map(q => `<td>${q.score == null ? '–' : mark(q.score, q.par)}</td>`).join('')}<td class="tot">${s('score')}</td></tr>
    <tr><td>Putts</td>${H.map(q => `<td>${q.putts ?? '–'}</td>`).join('')}<td class="tot">${s('putts')}</td></tr>${oneBall(r) ? `<tr class="small"><td>Drive</td>${H.map(q => `<td>${q.by?.[0] ? av(r, q.by[0], 'xs') : '–'}</td>`).join('')}<td class="tot"></td></tr><tr class="small"><td>Holed</td>${H.map(q => { const k = q.score == null ? -1 : G.strokeKinds(q).length - 1; return `<td>${q.by?.[k] ? av(r, q.by[k], 'xs') : '–'}</td>`; }).join('')}<td class="tot"></td></tr>` : `<tr class="small"><td>Tee</td>${H.map(q => `<td>${q.par > 3 ? T[q.tee] || '–' : ''}</td>`).join('')}<td class="tot"></td></tr>
    <tr class="small"><td>Green</td>${H.map(q => `<td>${G.isGir(q) ? T.hit : q.app ? T[q.app] : G.known(q) ? '✕' : '–'}</td>`).join('')}<td class="tot"></td></tr>`}</tbody></table></div>`; };
  const scr = oneBall(r), facts = [['Putts', t.putts], ['Greens hit', t.gir == null ? null : `${t.gir} of ${t.girOf}`], ...(scr ? [] : [['Fairways hit', t.fw == null ? null : `${t.fw} of ${t.fwOf}`]]), ['Penalties', t.pen]];
  const topd = r.game === 'best' || duel(r); return `${duel(r) ? duelResult(r) : r.game === 'best' ? bestResult(r) : ''}<section class="band mid"><div class="grid2"><div>${topd ? '<h2>' : '<h1>'}${esc(r.course)}${topd ? '</h2>' : '</h1>'}${/^cbayhill/.test(r.courseId || '') ? '<div class="cph" role="img" aria-label="Bay Hill from above"></div>' : ''}<p class="mut" style="margin-top:6px">${day(r.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}. ${esc(r.tee ? r.tee + ' tees.' : '')}${r.game ? `<br>${GAMES[r.game]} with ${esc(names(r.team.slice(1).map(p => p.name)))}` : ''}</p><button class="wxline" data-act="wx" data-v="${esc(r.id)}">${r.weather ? wxText(r.weather) : S.wxBusy[r.id] ? '<i class="spin"></i>Getting the weather' : 'Add the weather'}</button>
  ${noOwn(r) ? '</div></div></section>' : `${r.game === 'best' ? '<p class="mut" style="margin-top:14px">Your own ball</p>' : ''}<div class="num">${t.score ?? '–'}</div><p class="sum">${t.complete ? t.over ? `${sgn(t.over)} against par` : 'Even with par' : `${t.n} of ${r.holesN} holes played`}${x.exp != null ? `, <b>${Math.abs(x.vs) < .5 ? 'right on your expected score' : Math.abs(x.vs).toFixed(1) + (x.vs < 0 ? ' better' : ' worse') + ' than expected'}</b>` : ''}</p>${r.holes ? `<div class="mixrow">${mix(r)}</div>` : ''}</div>
  <div class="figs" style="grid-template-columns:repeat(${scr ? 3 : 2},minmax(0,1fr))">${facts.map(([l, v, sub]) => `<div><span class="small">${l}</span><b class="fact">${v ?? '–'}</b>${sub ? `<span class="small mut">${sub}</span>` : ''}</div>`).join('')}</div></div></section>`}
  ${canPost(x) || canGhin(x) ? `<section class="band postband">${canPost(x) ? postBtn(r.id) : ''}${canGhin(x) ? `<button class="btn wide" data-act="ghin" data-v="${esc(r.id)}">Post to GHIN</button>` : ''}</section>` : ''}
  ${scr ? carried(r) : ''}
  ${r.game === 'stroke' ? `<section class="band board2"><h2>Leaderboard</h2>${leaders(r)}</section>` : ''}
  ${r.holes && !(r.game && !t.n) ? `<section class="band">${nine(0, 9, r.nine === 'back' ? 'In' : 'Out')}${nine(9, 18, 'In')}<p class="small mut">Circles are under par, squares are over.${scr ? '' : ' Arrows show which way you missed: ↓ is short, ↑ is long.'}</p><button class="btn wide" style="margin-top:16px" data-act="insof" data-v="${esc(r.id)}">See round insights</button></section>` : ''}
  ${(L => L.length ? `<section class="band"><h2>Photos</h2>${reel(L, 'round')}</section>` : '')(Photos.of(r))}
  <section class="band"><label for="notes">Notes</label><textarea id="notes" data-id="${esc(id)}" rows="3" maxlength="1000" placeholder="What worked, what didn’t">${esc(r.notes)}</textarea><div class="two" style="margin-top:12px"><button class="btn" data-act="edit" data-v="${esc(id)}">Edit round</button><button class="btn" data-act="remove" data-v="${esc(id)}">Delete round</button></div></section>`;
}

// ---- Insights
const gapRow = (l, v, m, sub = '') => `<div class="gr"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><b>${v == null ? '–' : sgn(v, 1).replace('E', '0.0')}</b><div class="gt"><span>${v < 0 ? `<i style="width:${Math.abs(v) / m * 100}%"></i>` : ''}</span><span>${v > 0 ? `<i style="width:${v / m * 100}%"></i>` : ''}</span></div></div>`;
const gapBars = g => { const m = Math.max(1, ...g.map(x => Math.abs(x.gap))); return `<div class="gaps"><div class="gk"><span>Better</span><span>Worse</span></div>${[...g].sort((a, b) => b.gap - a.gap).map(x => gapRow(x.name, x.gap, m)).join('')}</div>`; };
const bar = (l, v, max, txt, ref) => `<div class="bar"><span>${l}</span><span class="m">${!v ? '' : `<i style="width:${Math.max(0, v) / max * 100}%"></i>`}${ref != null ? `<u style="left:${ref / max * 100}%"></u>` : ''}</span><b>${txt}</b></div>`;
const C4 = ['#2a7d6c', '#b3bfcc', '#e3b29d', '#b9543e']; // better, par, a shot worse, two or more worse
const insTop = (by, rest) => `<section class="ihead"><h1>Insights</h1><div class="isw" role="group" aria-label="Show">${[['me', 'Your game'], ['round', 'By round']].map(([v, t]) => `<button data-act="insby" data-v="${v}" data-k="insby${v}" aria-pressed="${v === by}">${t}</button>`).join('')}</div>${rest}</section>`;
function insights() {
  if (S.insBy === 'round') { const o = roundInsights(); if (o) return o; }
  const h = hist(), all = h.rows, TR = rounds().filter(r => r.game && r.game !== 'stroke' && r.status === 'done');
  if (!all.length && !TR.length) return `<section class="band"><h1 class="mid">Insights</h1><div class="none"><p>Finish a round to see your misses, putting and trends.</p><a class="btn go" href="#play">Start a round</a></div></section>`;
  const T1 = [...(all.length ? [['shots', 'Overview'], ['misses', 'Misses'], ['putting', 'Putting'], ['trend', 'Scoring']] : []), ...(TR.length ? [['team', 'Team']] : [])], tab = T1.some(t => t[0] === S.tab) ? S.tab : T1[0][0];
  const opt = (o, c) => o.map(([v, t]) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(t)}</option>`).join(''), names = [...new Set(all.map(x => x.r.course))].sort();
  const top = insTop('me', `${tab === 'team' ? '' : `<div class="ifil"><select id="frange" aria-label="Rounds">${opt([['5', 'Last 5 rounds'], ['10', 'Last 10 rounds'], ['20', 'Last 20 rounds'], ['all', 'All rounds']], S.range)}</select><select id="fcourse" aria-label="Course">${opt([['all', 'All courses'], ...names.map(n => [n, n])], S.fCourse)}</select></div>`}`) + `<div class="ins">${T1.length > 1 ? seg('tab', T1, tab, 'Section') : ''}`;
  if (tab === 'team') return top + teamInsights(TR) + '</div>';
  let L = all.filter(x => S.fCourse === 'all' || x.r.course === S.fCourse); if (S.range !== 'all') L = L.slice(-S.range);
  if (!L.length) return top + '<section class="ic"><p class="none1">No rounds match those choices.</p></section></div>';
  const go = goal(h), s = G.stats(L.map(x => x.r)), T = G.typical(go), who = go ? `${go} handicap` : 'scratch golfer', H = L.flatMap(x => x.r.holes ? G.played(x.r) : []), K = H.filter(G.known); trendRows = L.filter(x => x.t.complete); S.insL = L;
  const card = (t, b, sub = '') => `<section class="ic"><h2>${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${b}</section>`, need = '<p class="none1">Score a round hole by hole, with putts, to see this.</p>';
  const body = { shots() {
    const g = G.gaps(s, go), tot = g && G.sum(g.map(x => x.gap));
    return trendHtml(trendRows, S.metric, T, go) + `<label class="vs1" for="goal"><span>Compare with</span><select id="goal">${opt([0, 5, 10, 15, 20, 25, 30].concat([0, 5, 10, 15, 20, 25, 30].includes(go) ? [] : [go]).sort((a, b) => a - b).map(v => [String(v), v ? `${v} handicap` : 'Scratch golfer']), String(go))}</select></label>`
      + card('Your game', `<div class="rings">${ring(s.fir, T.fir, 'Fairways', 'Typical ' + pct(T.fir))}${ring(s.gir, T.gir, 'Greens', 'Typical ' + pct(T.gir))}${ring(s.ud, T.ud, 'Par saves', 'Typical ' + pct(T.ud))}</div><hr>${trio([['Putts', f1(s.putts), 'Typical ' + f1(T.putts)], ['Three-putts', s.three == null ? '–' : f1(s.three * 18), 'Typical ' + f1(T.three)], ['Penalties', f1(s.pen), 'Typical ' + f1(T.pen)]])}<p class="foot1">The mark on each ring is a typical ${who}.</p>`)
      + card('Where your shots go', g ? `<div class="big1"><b>${Math.abs(tot).toFixed(1)}</b><p>shots a round ${tot > 0 ? 'more' : 'fewer'} than a ${who}</p></div>${gapBars(g)}` : need); },
  misses() {
    const tp = Object.fromEntries(['left', 'hit', 'right', 'short'].map(k => [k, s.teeN ? (s.tee[k] || 0) / s.teeN : 0])), mr = s.girN ? 1 - s.app.hit / s.girN : 0, ap = { hit: s.girN ? s.app.hit / s.girN : 0 }; ['left', 'right', 'short', 'long'].forEach(k => ap[k] = s.appMiss ? (s.app[k] || 0) / s.appMiss * mr : 0);
    const pb = penBy(L.flatMap(x => x.r.holes || [])), gp = [3, 4, 5].map(p => { const M = K.filter(q => q.par === p); return [p, M.length ? M.filter(G.isGir).length / M.length : null]; });
    return card('Off the tee', s.teeN ? missPad('tee', tp) + trio([['Fairways hit', pct(s.fir), 'Typical ' + pct(T.fir)], ['Cost of a miss', s.fwCost == null ? '–' : sgn(s.fwCost, 1), 'shots'], ['Tee shots', s.teeN, 'recorded']]) : need)
      + card('Into the green', s.girN ? missPad('app', ap) + trio([['Greens hit', pct(s.gir), 'Typical ' + pct(T.gir)], ['Cost of a miss', s.girCost == null ? '–' : sgn(s.girCost, 1), 'shots'], ['Par saves', pct(s.ud), 'after a miss']]) : need)
      + (K.length ? card('Greens hit by hole', `<div class="rings">${gp.map(([p, v]) => ring(v, null, `Par ${p}s`, v == null ? 'None yet' : `${Math.round(v * 10)} in 10`)).join('')}</div>`) : '')
      + (pb.length ? card('Penalty strokes', `<div class="big1"><b>${f1(s.pen)}</b><p>a round, typical ${who} ${f1(T.pen)}</p></div><div class="bars">${pb.map(([n, v]) => bar(n, v, pb[0][1], v)).join('')}</div>`) : ''); },
  putting() {
    if (s.putts == null) return card('Putting', need); const on = K.filter(G.isGir), D = Object.entries(G.DIST).map(([k, [n, t]]) => { const M = K.filter(q => q.dist === k), z = f => M.filter(f).length / M.length; return M.length ? { n, t, c: M.length, a: G.mean(M.map(q => q.putts)), p: [z(q => q.putts <= 1), z(q => q.putts === 2), z(q => q.putts > 2)] } : null; }).filter(Boolean), c3 = [C4[0], C4[1], C4[3]], nm = ['One or none', 'Two putts', 'Three or more'];
    return card('Putts per hole', (K.length ? donut(nm.map((n, i) => [n, s.puttDist[i] || 0, c3[i]]), f1(s.putts), 'a round') + '<hr>' : '') + trio([['Typical', f1(T.putts), 'a round'], ['Three-putts', s.three == null ? '–' : f1(s.three * 18), 'Typical ' + f1(T.three)], ['On greens hit', on.length ? G.mean(on.map(q => q.putts)).toFixed(2) : '–', 'per hole']]))
      + card('By length of first putt', D.length ? `<div class="key k3">${nm.map((n, i) => `<span style="--k:${c3[i]}">${n}</span>`).join('')}</div><div class="dists">${D.map(d => `<div><p><b>${d.n}</b><span>${d.a.toFixed(2)} putts</span></p><div class="sbar" role="img" aria-label="${nm.map((n, i) => `${n} ${pct(d.p[i])}`).join(', ')}">${d.p.map((v, i) => v ? `<i style="flex:${v};background:${c3[i]};color:${i === 1 ? '#14294a' : '#fff'}">${v >= .14 ? pct(v) : ''}</i>` : '').join('')}</div><small>Typical ${d.t.toFixed(2)}, from ${d.c} hole${d.c === 1 ? '' : 's'}</small></div>`).join('')}</div>` : '<p class="none1">Tap a first-putt length while scoring and this fills in.</p>'); },
  trend() {
    const over = H.map(q => q.score - q.par), rate = f => H.length ? over.filter(f).length / H.length * 18 : 0, kinds = [['Birdie', x => x < 0, C4[0]], ['Par', x => x === 0, C4[1]], ['Bogey', x => x === 1, C4[2]], ['Double', x => x === 2, C4[3]], ['Worse', x => x > 2, '#7f3a2b']];
    const full = L.map(x => x.r).filter(r => r.holes && r.holesN === 18 && G.totals(r).complete), st = full.length ? [0, 3, 6, 9, 12, 15].map(a => [`${a + 1}–${a + 3}`, G.mean(full.map(r => G.sum(r.holes.slice(a, a + 3).map(q => q.score - q.par))))]) : null, we = G.weatherEffect(all), wm = Math.max(2, ...we.flatMap(b => b.rows.map(r => Math.abs(r.v || 0)))), par = v => v == null ? '–' : sgn(v, 2).replace('E', '0');
    return card('Your scores on 18 holes', H.length ? columns(kinds.map(([l, f, c]) => { const v = rate(f); return { l, v, t: v.toFixed(1), c }; })) + '<hr>' + trio(s.byPar.map(b => [`Par ${b.p}s`, par(b.avg), 'per hole'])) : need, H.length ? 'How many of each you make in a typical round' : '')
      + heatCard() + card('Through the round', st ? columns(st.map(([l, v]) => ({ l, v, t: sgn(v, 1).replace('E', '0'), c: '#34557f' }))) : '<p class="none1">Needs a full 18-hole scorecard.</p>', st ? 'Shots over par on every three holes' : '')
      + card('What weather costs you', we.map(b => `<h3>${b.name}</h3><div class="gaps">${b.rows.filter(r => r.n).map(r => gapRow(r.l, r.v, wm, `${r.n} round${r.n === 1 ? '' : 's'}`)).join('')}</div>`).join(''), 'Shots against your usual level, from all your rounds')
      + `<section class="ic how"><details><summary>How these numbers are worked out</summary><div class="form" style="margin:8px 0 0">${HOW}</div></details></section>`; } };
  return top + body[tab]() + '</div>';
}
// One round on its own, measured against your other rounds of the same kind
function roundInsights() {
  const h = hist(), all = everyRow(h); if (!all.length) return ''; const at = Math.max(0, S.insR ? all.findIndex(x => x.r.id === S.insR) : all.length - 1) , x = all[S.insR && !all.some(q => q.r.id === S.insR) ? all.length - 1 : at], { r, t } = x, one = oneBall(r), none = noOwn(r), P = G.played(r), n = t.n, f = n / 18;
  const step = (d, l) => { const y = all[all.indexOf(x) + d]; return `<button data-act="insr" data-v="${y ? esc(y.r.id) : ''}" data-k="insr${d}" ${y ? '' : 'disabled'} aria-label="${l}"><svg viewBox="0 0 8 14" aria-hidden="true"><path d="${d < 0 ? 'M7 1L1 7l6 6' : 'M1 1l6 6-6 6'}"/></svg></button>`; };
  const top = insTop('round', `<div class="ipick">${step(-1, 'Earlier round')}<select id="insr" aria-label="Round">${[...all].reverse().map(y => `<option value="${esc(y.r.id)}" ${y === x ? 'selected' : ''}>${day(y.r.date)}, ${esc(shortC(y.r.course).replace(/^New Seabury (?=\S)/, '').split('/')[0])}</option>`).join('')}</select>${step(1, 'Later round')}</div>`);
  const card = (t, b, sub = '') => `<section class="ic"><h2>${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${b}</section>`, o = r.game === 'stroke' ? { n: 0 } : none || r.game === 'best' ? teamOver(r) : null, sc = none ? o.sum : t.score, ov = none ? o.over : t.over, par = none ? null : t.par;
  const rest = (one ? rounds().filter(q => q.status === 'done' && q.game === r.game && q.team.length === r.team.length) : rounds().filter(q => q.status === 'done' && mine(q))).filter(q => q.id !== r.id), s = G.stats([r]), u = G.stats(rest), has = u.holes >= 18, us = v => has && v !== '–' ? 'Usual ' + v : 'This round', who = one ? 'team’s' : 'your';
  const kind = r.game ? GAMES[r.game] : 'Solo', w = r.weather ? wxText(r.weather) : '', facts = [['Against par', sc ? sgn(ov) : '–'], ...(x.exp != null ? [['Expected', x.exp.toFixed(1)], ['Weather cost', x.wx >= .05 ? '+' + x.wx.toFixed(1) : '0']] : [['Holes', none ? o.n : n], ...(!none && t.putts != null ? [['Putts', t.putts]] : [])])];
  let out = `<section class="ic deep"><div class="rtop"><h2>${esc(r.course)}</h2><p>${kind}${r.tee ? `, ${esc(r.tee)} tees` : ''}${w ? `<br>${w}` : ''}</p></div><div class="big1"><span>${none && r.game === 'best' ? 'Team score' : one ? 'Team score' : 'Score'}</span><b class="xl">${sc || '–'}</b>${x.exp != null ? `<p>${Math.abs(x.vs) < .5 ? '<em>Right on</em> your expected score' : `<em class="${x.vs < 0 ? 'gd' : 'bd'}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="${x.vs < 0 ? 'M1 2.500h8L5 8.500z' : 'M1 7.500h8L5 1.500z'}"/></svg>${Math.abs(x.vs).toFixed(1)}</em> ${x.vs < 0 ? 'better' : 'worse'} than expected`}</p>` : ''}</div>${x.exp != null ? gauge(sc, x.exp, x.sd) + `<div class="key gk2"><span class="d">You</span><span class="l">Expected</span><span class="a">Likely ${Math.round(x.exp - x.sd)}–${Math.round(x.exp + x.sd)}</span></div>` : ''}${trio(facts)}<a class="btn" href="#round-${esc(r.id)}">See the scorecard</a></section>`;
  if (r.game === 'best') { const m = versusTeam(r) ? G.match(r, offOf(r)) : null, c = counts(r, 'me'), mates2 = r.team.filter(p => !p.side).length > 1; if (m?.thru || !none && mates2 && o.n) out += card(m?.thru ? m.up > 0 ? `You won ${m.text}` : m.up < 0 ? `You lost ${m.text.replace(' down', ' up')}` : 'Match halved' : 'Your team', `<div class="rings one">${!none && mates2 && o.n ? ring(c / o.n, null, 'Your ball counted', `${c} of ${o.n} holes`) : ''}</div>`.replace('<div class="rings one"></div>', `<p class="none1">After ${m?.thru} holes</p>`), m?.thru ? 'Against ' + esc(names(r.team.filter(p => p.side).map(p => p.name))) : 'With ' + esc(names(r.team.slice(1).map(p => p.name)))); }
  if (duel(r) && matchOf(r).thru) out += card(matchSays(matchOf(r)), duelTable(r), 'Against ' + esc(theirs(r)));
  if (none) return top + `<div class="ins">${out}</div>`;
  if (one && Object.keys(G.shotsUsed([r])).length) out += card(r.game === 'alt' ? 'Who hit what' : 'Whose shots you used', shotSplit(r));
  if (r.holes && P.length > 2) { let c = 0; const V = P.map(q => c += q.score - q.par); out += card('How it unfolded', runLine(V, x.exp != null ? x.exp - t.par : null, r.nine === 'back' ? 9 : 0) + (x.exp != null ? '<div class="key"><span class="d">You</span><span class="l">Expected pace</span></div>' : ''), 'Shots against par after each hole'); }
  const num = v => v == null ? '–' : (v * f).toFixed(1);
  if (s.gir != null || s.putts != null) out += card(`Against ${who === 'your' ? 'your' : 'your team’s'} usual`, `<div class="rings ${one ? 'two' : ''}">${one ? '' : ring(s.fir, has ? u.fir : null, 'Fairways', us(pct(u.fir)))}${ring(s.gir, has ? u.gir : null, 'Greens', us(pct(u.gir)))}${ring(s.ud, has ? u.ud : null, 'Par saves', us(pct(u.ud)))}</div><hr>${trio([['Putts', t.putts ?? '–', us(num(u.putts))], ['Three-putts', P.filter(q => q.putts >= 3).length, us(u.three == null ? '–' : num(u.three * 18))], ['Penalties', t.pen ?? '–', us(num(u.pen))]])}${has ? `<p class="foot1">The marks show ${one ? 'your other ' + GAMES[r.game].toLowerCase() + ' rounds' : 'your other rounds'}.</p>` : ''}`);
  if (s.known >= 9 && u.known >= 18) { const g = Object.keys(G.PARTS).map(k => ({ name: G.PARTS[k], gap: (s.split[k] - u.split[k]) * s.known / 18 })), d = G.sum(g.map(q => q.gap)); out += card('Where it was won and lost', `<div class="big1"><b>${Math.abs(d).toFixed(1)}</b><p>shots ${d <= 0 ? 'better' : 'worse'} than ${one ? 'your team’s' : 'your'} usual${s.known < 18 ? ` ${s.known} holes` : ' round'}</p></div>${gapBars(g)}`); }
  if (P.length) out += card(one ? 'Team scores by hole' : 'Your scores by hole', columns([['Birdie', d => d < 0, C4[0]], ['Par', d => d === 0, C4[1]], ['Bogey', d => d === 1, C4[2]], ['Double', d => d === 2, C4[3]], ['Worse', d => d > 2, '#7f3a2b']].map(([l, z, c]) => { const v = P.filter(q => z(q.score - q.par)).length; return { l, v, t: v, c }; })) + '<hr>' + trio([3, 4, 5].map(p => { const M = P.filter(q => q.par === p); return [`Par ${p}s`, M.length ? sgn(G.sum(M.map(q => q.score - q.par))) : '–', `${M.length} hole${M.length === 1 ? '' : 's'}`]; })));
  return top + `<div class="ins">${out}</div>`;
}
// Every hole of one course, shaded by how hard it plays for you. Tap one for more.
function heatCard() {
  const by = {}; (S.insL || []).forEach(x => { if (x.r.holes) (by[x.r.courseId] ||= []).push(x.r); }); const R = Object.values(by).sort((a, b) => b.length - a.length)[0]; if (!R) return '';
  const H = {}; R.forEach(r => r.holes.forEach((q, i) => { if (q.score != null) (H[absHole(r, i)] ||= []).push(q); })); const N = Math.max(9, ...Object.keys(H).map(k => +k + 1)) > 9 ? 18 : 9, avg = i => H[i] ? G.mean(H[i].map(q => q.score - q.par)) : null;
  const A = Array.from({ length: N }, (_, i) => avg(i)), hard = A.reduce((b, v, i) => v != null && (b < 0 || v > A[b]) ? i : b, -1); if (hard < 0) return ''; const at = A[S.heat] != null ? S.heat : hard, Q = H[at], k = Q.filter(G.known), P = k.length ? G.mean(k.map(q => q.putts)).toFixed(1) : '–';
  return `<section class="ic" id="heat"><h2>Hole by hole</h2><p class="sub">${esc(R[0].course)}, average against par</p><div class="heat">${A.map((v, i) => { const o = v == null ? 0 : Math.min(1, Math.abs(v) / 1.6); return `<button data-act="heat" data-v="${i}" data-k="heat${i}" aria-pressed="${i === at}" ${v == null ? 'disabled' : ''} aria-label="Hole ${i + 1}${v == null ? ', not played' : `, ${sgn(v, 1)}`}" style="background:color-mix(in srgb,${v < 0 ? '#2a7d6c' : '#b04a34'} ${Math.round(o > .7 ? 82 + (o - .7) * 60 : o * 72)}%,#f6f8fa);color:${o > .7 ? '#fff' : '#15181a'}"><small>${i + 1}</small><b>${v == null ? '–' : sgn(v, 1)}</b></button>`; }).join('')}</div>
  <div class="hd1"><h3>Hole ${at + 1}</h3><span>Par ${Q[0].par}, played ${Q.length === 1 ? 'once' : Q.length + ' times'}</span></div>${trio([['Average', G.mean(Q.map(q => q.score)).toFixed(1)], ['Best', Math.min(...Q.map(q => q.score))], ['Putts', P], ['Greens', k.length ? pct(k.filter(G.isGir).length / k.length) : '–']])}</section>`;
}
const HOW = `<p><b>Expected score</b> starts with the course rating, adds your recent form scaled by the slope, then adds shots for the weather. Your form is the average of your last 12 rounds with the newest counting most, after taking out what the weather cost. Each round’s expected score uses only the rounds before it. The likely range should hold about two rounds in three.</p>
  <p><b>Weather</b> is looked up for you, including again after you finish for the hours you played.${Cloud ? ' It comes from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>.' : ''} Its effect starts from rules of thumb: about 0.13 shots for each mph of wind above 6, 0.03 for each degree below 70°F (double below 50), 0.05 for each degree above 90, 0.9 for light rain and 2.2 for heavy. After eight 18-hole rounds it scales to your own results.</p>
  <p><b>Animals</b> are from Microsoft’s <a href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noopener">Fluent set</a>. <b>Hole maps</b> use data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.</p>
  <p><b>Team games</b>: in best ball, and in stroke play with friends, you play your own ball, so it counts toward your handicap and stats like any round. Scrambles and alternate shot are team scores, so they only count toward your team stats. After two rounds of the same game with the same size team, the average you see on each hole comes from those rounds.</p>
  <p><b>Net scores</b> take off the shots each player gets on the holes played so far, worked out from the tees that player is on. Team games use the USGA’s recommended share of each handicap. In a best ball match, shots count from the lowest handicap.</p>
  <p><b>Handicap</b> is the one you enter in Settings. If you leave it blank, it is estimated from your rounds, and the handicap chart in Insights always is. The estimate uses the World Handicap System table, the best 8 of your last 20 rounds. It is not an official index: big holes are capped without your course’s stroke index, and 9-hole rounds are filled out with your expected score for the other nine.</p>
  <p><b>Where your shots go</b> splits each hole’s score to par exactly: putts beyond two, penalties, one shot for a missed green, and anything else it took to reach the green. The last group is called extra recovery shots. The typical-golfer figures are approximate averages for each handicap. <b>By round</b> makes the same split against your own other rounds, or your team’s other rounds of the same game.</p>`;

// ---- Playing
const teesOf = c => (c?.tees || []).filter(t => t.rating && t.slope);
const teeFit = (c, r, name) => { const t = teesOf(c).find(t => same(t.name, name)) || { name: c.tee, rating: c.rating, slope: c.slope }; return { tee: t.name, rating: r.holesN < courseN(c) && t.rating ? Math.round(t.rating * 5) / 10 : t.rating, slope: t.slope }; }; // what a player needs to remember about the tees they play
const teeOpts = (T, on) => T.map(t => `<option value="${esc(t.name)}" ${same(t.name, on) ? 'selected' : ''}>${esc(t.name)}${t.yards ? `, ${t.yards.toLocaleString()} yd` : ''}</option>`).join('');
const pickTee = (s, c, id) => { // what a player teed off from last: here, or else the same color on another course
  const T = teesOf(c), kept = profile().tees || {}, elsewhere = Object.keys(kept).filter(k => k !== c.id).map(k => kept[k][id]);
  return [s.tees?.[id], kept[c.id]?.[id], ...elsewhere, s.tee, c.tee].find(n => n && T.some(t => same(t.name, n))) || c.tee;
};
const teeOf = (r, id) => id !== 'me' && everyone(r).find(p => p.id === id)?.tee || r.tee, mixed = r => !!r.team?.some(p => !same(teeOf(r, p.id), r.tee));
const holeYards = (r, id, i) => courses().find(c => c.id === r.courseId)?.tees?.find(t => same(t.name, teeOf(r, id)))?.holes?.[absHole(r, i)];
const teamYards = (r, i) => r.team.map(p => holeYards(r, p.id, i)).filter(Boolean).sort((a, b) => a - b);
const teeWords = r => !r.tee ? '' : mixed(r) ? r.team.map(p => `${esc(p.name)} ${esc(teeOf(r, p.id))}`).join(', ') : `${esc(r.tee)} tees`;
const setup0 = (mode = 'holes') => { const c = courses(), f = fcCourse(); return { mode, cid: c.length ? f.id : 'new', name: '', tee: '', rating: '', slope: '', nine: 'all', date: today(), q: {}, game: profile().game || 'solo', picks: Cloud ? {} : { ...profile().picks }, people: [], mate: profile().mate, first: profile().first, drives: profile().drives || 0, net: !!profile().net, vs: !!profile().vs, group: !!profile().group, phones: Cloud ? profile().phones || 'all' : 'one' }; };
const DEF = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];
const gameOf = s => s.past ? 'solo' : s.game === 'solo' && s.group ? 'stroke' : s.game; // stroke play on your own, or with others
function setupView() {
  const s = S.setup ||= setup0(), cs = courses(), c = cs.find(x => x.id === s.cid), T = teesOf(c), full = !c || courseN(c) === 18, qf = (k, l, max) => `<label for="q${k}">${l}<input id="q${k}" data-set="q.${k}" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${esc(s.q[k])}"></label>`;
  const game = gameOf(s), expects = c && !s.past && (game === 'solo' || s.phones === 'all'); if (c && !s.past) { S.fc.cid = c.id; S.fc.nine = s.nine; wxApply(c); S.ex = { c, nine: courseN(c) === 18 ? s.nine : 'all' }; }
  return `<form class="play" id="setup" novalidate><h1 class="mid">${s.past ? 'Add a past round' : 'New round'}</h1>${s.past ? seg('mode', [['holes', 'Hole by hole'], ['totals', 'Totals only']], s.mode, 'How to score') : seg('game', Object.entries({ ...MODES, alt: 'Alt shot' }), s.game, 'Game')}
  ${cs.length ? `<div class="group soft"><label class="item" for="scourse">${icon(ROWICON.course)}Course<select id="scourse">${cs.map(x => `<option value="${esc(x.id)}" ${s.cid === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}${Cloud ? '' : '<option value="+">Add a course</option>'}</select></label>
  ${T.length > 1 && (game === 'solo' || s.phones === 'all') ? `<label class="item" for="stee"><span class="gi">${dot(s.tee || c.tee)}</span>${game === 'solo' ? 'Tees' : 'Your tees'}<select id="stee">${teeOpts(T, s.tee || c.tee)}</select></label>` : ''}${expects ? `<a class="item" href="#expected">${icon(ROWICON.target)}<span class="grow">Expected score</span>${hist().base == null ? '<span class="val">Add handicap</span>' : '<b class="val xs" id="hexp"></b>'}${chev}</a>` : ''}</div>` : Cloud ? '' : '<button type="button" class="btn wide" id="addc" data-act="find">Find your course</button>'}
  ${full ? seg('nine', [['all', '18 holes'], ['front', 'Front 9'], ['back', 'Back 9']], s.nine, 'Holes') : ''}
  ${s.game === 'solo' && !s.past ? seg('group', [['', 'Just me'], ['1', 'With friends']], s.group ? '1' : '', 'Who’s playing') : ''}
  ${game === 'scramble' ? seg('vs', [['', 'One team'], ['1', 'Two teams']], s.vs ? '1' : '', 'Teams') : ''}
  ${game === 'solo' ? '' : Cloud ? `<h3 class="mid">Who keeps score?</h3>` + seg('phones', [['all', 'Everyone, live'], ['one', 'Only me']], s.phones, 'Where scores are entered') + (s.phones === 'all' ? liveBlock({ ...s, game }, c) : playersBlock({ ...s, game }, c)) : playersBlock({ ...s, game }, c)}
  ${s.mode === 'totals' ? `<div><h3 style="margin-bottom:8px">Totals</h3><div class="two">${qf('score', 'Score')}${qf('putts', 'Putts')}${qf('gir', 'Greens hit')}${qf('fw', 'Fairways hit')}${qf('fwOf', 'Fairways on the course')}${qf('pen', 'Penalties')}</div><p class="small mut" style="margin-top:8px">Only the score is needed.</p></div>` : ''}
  ${s.past ? `<label for="sdate">Date<input type="date" id="sdate" data-set="date" value="${esc(s.date)}" max="${today()}"></label>` : ''}
  <div class="sfoot"><p id="serr" role="alert"></p><button class="btn go">${s.mode === 'totals' ? 'Save round' : game !== 'solo' && s.phones === 'all' ? 'Invite players' : 'Tee off'}</button></div></form>`;
}
const newHole = par => ({ par, score: null, putts: null, tee: null, app: null, pen: 0, dist: null });
function newRound(c, nine, date) {
  const half = courseN(c) === 18 && nine !== 'all', pars = half ? nine === 'front' ? c.pars.slice(0, 9) : c.pars.slice(9) : c.pars;
  return { id: uid('r'), created: Date.now(), date, courseId: c.id, course: c.name, tee: c.tee, rating: half ? Math.round(c.rating * 5) / 10 : c.rating, slope: c.slope, holesN: pars.length, nine: half ? nine : 'all', par: G.sum(pars), weather: null, loc: c.loc || '', pars };
}
function begin() {
  const s = S.setup, bad = (t, id) => { $('#serr').textContent = t; $('#' + id)?.focus(); }, num = v => String(v ?? '').trim() === '' ? null : Number(String(v).replace(',', '.'));
  let c = courses().find(x => x.id === s.cid);
  if (!c) return bad('Pick a course first.', 'addc');
  const pick = teesOf(c).find(t => same(t.name, s.tee)); if (pick && !same(pick.name, c.tee)) put('courses', c = { ...c, tee: pick.name, rating: pick.rating, slope: pick.slope, guessed: false }); // becomes the usual tee
  if (!s.past) s.date = today();
  if (!/^\d{4}-\d\d-\d\d$/.test(s.date) || s.date > today()) return bad('Pick a date up to today.', 'sdate');
  const game = gameOf(s), picks = chosen({ ...s, game }); if (game !== 'solo' && s.phones === 'all') return invite(s, c, game); if (game !== 'solo' && !picks.length) return bad(game === 'best' ? 'Add who you’re playing with or against.' : game === 'alt' ? 'Pick your partner.' : game === 'stroke' ? 'Add who you’re playing with.' : 'Add who’s on your team.');
  const r = newRound(c, s.nine, s.date), pars = r.pars; delete r.pars;
  if (s.mode === 'totals') {
    const q = {}; for (const k of ['score', 'putts', 'gir', 'fw', 'fwOf', 'pen']) { q[k] = num(s.q[k]); if (q[k] != null && !(Number.isInteger(q[k]) && q[k] >= 0)) return bad('Totals need to be whole numbers.', 'q' + k); }
    if (q.score == null || q.score < r.holesN * 2 || q.score > r.holesN * 12) return bad(`Enter your total score for ${r.holesN} holes.`, 'qscore');
    if (q.putts != null && q.putts >= q.score) return bad('Putts can’t be more than your score.', 'qputts');
    if (q.gir > r.holesN) return bad(`Greens hit can’t be more than ${r.holesN}.`, 'qgir');
    if (q.fw != null) q.fwOf ??= pars.filter(p => p > 3).length; if (q.fwOf > r.holesN) return bad('That is more fairways than holes.', 'qfwOf'); if (q.fw > q.fwOf) return bad(`Fairways hit can’t be more than ${q.fwOf}.`, 'qfw');
    Object.assign(r, { status: 'done', quick: q });
  } else {
    if (live()) return resolveLive();
    if (game !== 'solo') Object.assign(r, { game, team: [{ id: 'me', name: myName(), hcp: hist().hcp, side: 0 }, ...picks.map(m => ({ id: m.id, name: m.name, hcp: m.hcp, side: game === 'best' || game === 'scramble' && s.vs ? s.picks[m.id] || 0 : 0, ...teeFit(c, r, pickTee(s, c, m.id)) })).sort((a, b) => a.side - b.side)], ...(game === 'alt' ? { first: s.first === 'them' ? picks[0].id : 'me' } : game === 'scramble' ? { drives: s.drives } : { net: game === 'best' && s.net && canNet(s, c) }) });
    if (game === 'scramble' && s.vs) { r.foes = r.team.filter(p => p.side); r.team = r.team.filter(p => !p.side); r.net = !!s.net && canNet(s, c); if (!r.foes.length || r.team.length < 2) return bad(r.foes.length ? 'Put someone on your team.' : 'Put someone on the other team.'); }
    if (game === 'solo' || game === 'stroke') r.hcp = hist().hcp;
    if (!s.past) setProfile({ game: s.game, group: !!s.group, ...(game === 'scramble' ? { vs: !!s.vs } : {}), ...(game === 'solo' ? {} : { tees: { ...profile().tees, [c.id]: { ...profile().tees?.[c.id], ...Object.fromEntries(picks.map(m => [m.id, pickTee(s, c, m.id)])) } } }), ...(game === 'alt' ? { ...(Cloud ? {} : { mate: s.mate }), first: s.first || 'me' } : game !== 'solo' ? { picks: Cloud ? null : Object.fromEntries(picks.map(m => [m.id, s.picks[m.id]])), drives: s.drives, net: s.net } : {}) });
    Object.assign(r, { status: 'live', holes: pars.map(newHole) });
  }
  if (s.mode !== 'totals' && !s.past) r.start = r.last = r.created;
  teeOff(r, c);
}
function teeOff(r, c) {
  put('rounds', r); S.setup = null; S.hole = 0; S.who = S.shot = null; const kept = r.start && wxFresh(c, 20); if (kept && !kept.w.typ) put('rounds', { ...r, weather: { ...kept.w, src: 'start' }, wxStart: kept.w }); else checkWx(r.id, r.start ? 'start' : 'day'); enrich(c.id);
  S.forceSetup = false; if (r.quick) { go('round-' + r.id); } else { S.editing = r.id; go('play'); }
}
const resolveLive = () => { S.forceSetup = false; S.editing = live().id; toast('You already have a round in progress. Finish or discard it first.'); go('play'); };
const cur = () => S.editing && round(S.editing) || live() && round(live().id);
// What the card and your own rounds say about a hole
const absHole = (r, i) => i + (r.nine === 'back' ? 9 : 0);
const roundSi = r => { const c = courses().find(c => c.id === r.courseId), si = c?.si && r.holes.map((_, j) => c.si[absHole(r, j)]); return si && si.every(Boolean) ? si : null; };
function shotsOn(r, i) { // strokes received on this hole, or null
  const n = courseHcp(hist().hcp, r, r.holesN, r.par), si = roundSi(r); return n == null || !si ? null : G.strokesOn(n, si, i);
}
const pastOn = (r, i) => { const a = absHole(r, i), par = r.holes[i].par; return rounds().filter(x => x.id !== r.id && x.courseId === r.courseId && x.holes && mine(x) && x.status === 'done' && x.date <= r.date).sort((x, y) => x.date < y.date ? -1 : 1).map(x => x.holes[a - (x.nine === 'back' ? 9 : 0)]).filter(h => h?.score != null && h.par === par); };
function holePlan(r) { // expected score on each hole, or null without a handicap
  if (oneBall(r)) { const g = teamTarget(r), si = roundSi(r); return g == null ? null : G.plan(g, r.holes.map((h, i) => ({ par: h.par, si: si?.[i] }))); }
  const f = G.forecast(hist(), r, r.weather || {}), si = courses().find(c => c.id === r.courseId)?.si; return f && G.plan(f.exp, r.holes.map((h, i) => ({ par: h.par, si: si?.[absHole(r, i)], past: pastOn(r, i).map(q => q.score) })));
}
function holeNote(r, i) {
  if (oneBall(r)) return r.game === 'alt' ? '' : driveNote(r);
  const P = pastOn(r, i), often = k => { const m = {}; P.forEach(h => { if (h[k] && h[k] !== 'hit') m[h[k]] = (m[h[k]] || 0) + 1; }); const t = Object.entries(m).sort((x, y) => y[1] - x[1])[0]; return t && t[1] >= 3 && t[1] / P.length >= .5 ? t[0] : null; };
  const t = often('tee'), g = often('app'); if (t) return `You often miss the fairway ${t}`; if (g) return `You often miss the green ${g}`;
  if (P.length) return P.length > 1 ? `Best ${Math.min(...P.map(h => h.score))}, last time ${P.at(-1).score}` : `Last time you made ${P[0].score}`;
  const s = shotsOn(r, i); return s == null ? '' : s > 0 ? `You get ${s === 1 ? 'a shot' : s + ' shots'} here` : s === 0 ? 'No shot here' : 'You give a shot here';
}
const pace = (r, plan) => plan && r.status === 'live' ? Math.round(G.sum(r.holes.map((h, i) => h.score ?? plan[i]))) : null;
const arrow = d => `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="${d < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'}"/></svg>`;
function playView() {
  const r = cur(); if (!r || !r.holes) return setupView();
  S.editing = r.id; if (S.hole == null) S.hole = r.status === 'live' ? Math.max(0, r.holes.findIndex(q => ownBall(r) ? !r.team.some(p => ballAt(q, p.id) != null) : q.score == null)) : 0; const i = S.hole = G.clamp(S.hole, 0, r.holesN - 1), h = r.holes[i], a = absHole(r, i), t = G.totals(r), last = i === r.holesN - 1, gir = G.isGir(h), done = r.status === 'done', plan = holePlan(r), p = pace(r, plan);
  const best = ownBall(r), scr = oneBall(r), vs = duel(r), who = vs ? S.who === 'foe' ? 'foe' : 'me' : best ? S.who && r.team.some(p => p.id === S.who) ? S.who : r.live ? 'me' : (r.team.find(p => ballAt(h, p.id) == null) || r.team[0]).id : 'me', other = who !== 'me', sc = vs && other ? h.foe : other ? h.o?.[who] : h.score;
  const scr0 = r.game === 'scramble' && mixed(r), c = courses().find(c => c.id === r.courseId), yd = c?.tees?.find(x => same(x.name, teeOf(r, other && !vs ? who : r.game === 'alt' ? r.team[altTee(r, i)].id : 'me')))?.holes?.[a], si = c?.si?.[a], far = scr0 ? teamYards(r, i) : [], note = holeNote(r, i), hm = mapOf(r.courseId, a, h.par);
  const names = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };
  const word = v => v === 1 ? 'Ace' : names[v - h.par] || `${v - h.par} over`;
  const step = (act, label, v, def, min, max, sub) => { const at = v ?? def, b = (n, k, name, sign) => `<button data-act="${act}" data-v="${n}" data-k="${act}${k}" aria-label="${label}, ${name}" ${n > max || n !== '' && n < min ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14${sign}"/></svg></button>`; return `<div class="step ${v == null ? 'un' : ''}" data-s="${act}" data-now="${v ?? ''}" data-def="${def}"><h3>${label}</h3><div>${b(v === min ? '' : at - 1, 'less', 'one less', '')}<button class="sv" ${v == null ? `data-act="${act}" data-v="${def}"` : 'aria-disabled="true"'} data-k="${act}set" aria-label="${label} ${v ?? `not set. Tap for ${def}`}">${at}</button>${b(at + 1, 'more', 'one more', 'M12 5v14')}</div><small>${sub}</small></div>`; };
  const nextP = vs ? !r.live && sc != null && (other ? h.score : h.foe) == null ? { id: other ? 'me' : 'foe', name: 'Them' } : null : best && (!r.live || other) && sc != null ? [...r.team.slice(r.team.findIndex(p => p.id === who) + 1), ...r.team].find(p => ballAt(h, p.id) == null) : null;
  const mv = r.live && !done && movedOn(r, i, best); if (r.live && !done) Cloud?.live.here(i);
  const html = `<div class="hole ${r.game === 'stroke' ? 'best stroke' : vs ? other ? 'best duel' : 'scramble duel' : r.game || ''} ${other ? 'oth' : ''}" id="hole"><div class="ptop"><header class="phead">${done ? '<button class="tbtn" data-act="finish">Done</button>' : '<a class="tbtn" href="#home">Home</a>'}${mv ? `<button class="moved ${S.moved === mv.top + mv.sub ? '' : 'new'}" data-act="hole" data-v="${mv.to}" data-k="moved" aria-label="${mv.top}. ${mv.sub}. Go to hole ${mv.no}"><b>${mv.top}</b><span>${mv.sub}</span><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg></button>` : scoreHead(r, p)}<button class="tbtn" data-act="card">Scorecard</button></header>
  <div class="prog" aria-hidden="true">${r.holes.map((q, j) => [q, r.game === 'best' ? G.bestOn(r, j, 0, offOf(r))?.v : q.score, j]).map(([q, v, j]) => `<i class="${v == null ? '' : v < q.par ? 'u' : v === q.par ? 'p' : v === q.par + 1 ? 'o' : 'd'} ${j === i ? 'at' : ''}"></i>`).join('')}</div>
  <div class="hname"><button data-act="hole" data-v="${i - 1}" data-k="prev" aria-label="Previous hole" ${i ? '' : 'disabled'}>${arrow(-1)}</button><div><h1>Hole ${a + 1}</h1><p>${[`Par ${h.par}`, far.length > 1 && far[0] < far.at(-1) ? `${far[0]}–${far.at(-1)} yd` : yd && `${yd} yards`, si && `Handicap ${si}`].filter(Boolean).join('<i></i>')}</p></div><button data-act="hole" data-v="${i + 1}" data-k="fwd" aria-label="Next hole" ${last ? 'disabled' : ''}>${arrow(1)}</button></div></div>
  ${best || vs ? whoRow(r, i, who) : ''}<p class="hnote">${!other && scr && !i && !plan && !profile().dragged ? '<b>Drag any ball to where it was</b>' : !other && !scr && !profile().tapped && !r.holes.some(q => q.tee || q.app) ? '<b>Tap the picture where your ball finished</b>' : other ? shotsNote(r, i, who) : plan ? `<b>${scr ? 'Your average' : 'Expected score'} ${plan[i].toFixed(1)}</b>` : ''}${note && !other && !(scr && !i && !plan && !profile().dragged) && (scr || profile().tapped || r.holes.some(q => q.tee || q.app)) ? `<span>${note}</span>` : ''}</p>
  <div class="steps ${other ? 'one' : ''}">${step('score', vs && other ? 'Their score' : other ? `${esc(nameOf(r, who))}’s score` : best ? 'Your score' : scr ? 'Team score' : 'Score', typeof sc === 'number' ? sc : null, h.par, 1, 20, typeof sc === 'number' ? word(sc) : 'Tap for par')}${other ? '' : step('putts', 'Putts', h.putts, h.score == null ? 2 : Math.min(2, h.score - 1), 0, h.score == null ? 9 : h.score - 1, h.putts == null ? 'Tap to set' : h.putts === 0 ? 'Holed out' : h.putts === 1 ? 'One putt' : `${['', '', 'Two', 'Three', 'Four'][h.putts] || h.putts} putts`)}</div>
  ${other ? otherBall(r, i, who) : `  ${scr ? r.game === 'alt' ? altStrip(r, i) : shotPicker(r, h) : `<div class="pads ${h.par > 3 ? '' : 'one'}">${h.par > 3 ? `<div><h3>Tee shot</h3>${shotPad('tee', h.tee, best ? .92 : .98, hm, penAt(h) === 'tee' ? pensOf(h) : null, S.fly === 'tee')}</div>` : ''}<div><h3>${gir === false && !h.app ? 'Missed green' : h.par > 3 ? 'Approach' : 'Tee shot'}</h3>${shotPad('app', gir ? 'hit' : h.app, best ? .92 : .98, hm, penAt(h) === 'app' ? pensOf(h) : null, S.fly === 'app')}</div></div>`}
  <div class="extras ${scr ? 'solo' : ''}">${scr ? '' : `<label class="${h.dist ? 'on' : ''}">First putt<select id="pdist" ${h.putts === 0 ? 'disabled' : ''}><option value="">Not set</option>${Object.entries(G.DIST).map(([k, v]) => `<option value="${k}" ${h.dist === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>`}<button class="${h.pen ? 'on' : ''}" data-act="pens" data-k="pens">Penalties<span>${penText(h)}</span></button>${camBtn(r, i)}</div>`}
  <div class="hfoot">${nextP ? `<button class="btn go" data-act="who" data-v="${esc(nextP.id)}" data-k="nextp">${nextP.id === 'me' ? 'Your score next' : nextP.id === 'foe' ? 'Their score next' : `${esc(nextP.name)}’s score next`}</button>` : last ? `<button class="btn go" data-act="finish" data-k="next">${done ? 'Save changes' : 'Finish round'}</button>` : `<button class="btn go" data-act="hole" data-v="${i + 1}" data-k="next">Next hole</button>`}</div></div>`;
  S.moved = mv ? mv.top + mv.sub : null; return html;
}
// A birdie or better gets a moment of its own on the way to the next hole
const cheered = new Set();
function bestBall(r, i) { // the lowest ball this phone scored on the hole, as [name, score]
  const h = r.holes[i], balls = ownBall(r) && !r.live ? r.team.map(p => [p.id === 'me' ? '' : p.name, ballAt(h, p.id)]) : [['', h.score]];
  return balls.filter(b => typeof b[1] === 'number').sort((a, b) => a[1] - b[1])[0];
}
function cheer(r, i) {
  const h = r?.holes?.[i], ball = h && bestBall(r, i); if (!ball || ball[1] >= h.par) return;
  const [name, score] = ball, key = [r.id, i, name, score].join(); if (cheered.has(key)) return; cheered.add(key);
  const rings = score - h.par === -1 ? [50] : [46, 54], el = document.createElement('div');
  el.id = 'cheer'; el.setAttribute('role', 'status');
  el.innerHTML = `<svg viewBox="0 0 240 200" aria-hidden="true"><clipPath id="horizon"><path d="M0 0H240V150H0Z"/></clipPath><g clip-path="url(#horizon)"><circle class="disc" cx="120" cy="92" r="84"/></g><path class="water" d="M30 160H210M58 174H182M86 188H154"/><text x="120" y="92">${score}</text>${rings.map(q => `<circle class="ring1" cx="120" cy="92" r="${q}" pathLength="100"/>`).join('')}</svg><b>${scoreName(score, h.par)}</b><span>${name ? `${esc(name)}, h` : 'H'}ole ${holeNo(r, i)}</span>`;
  el.addEventListener('click', () => el.remove()); setTimeout(() => el.remove(), 1860);
  $('#cheer')?.remove(); document.body.append(el);
}
const PENS = { water: ['Water', 'Water'], ob: ['Out of bounds', 'OB'], lost: ['Lost ball', 'Lost ball'], unplay: ['Unplayable lie', 'Unplayable'], other: ['Other', 'Other'] };
const pensOf = h => h.pen ? h.pens || { other: h.pen } : {}; // holes scored before penalties had a type
const penAt = h => h.par === 3 ? 'app' : h.penAt || (h.tee && h.tee !== 'hit' ? 'tee' : h.app && h.app !== 'hit' ? 'app' : 'tee'); // which shot the penalty came from
const penText = h => { const L = Object.entries(pensOf(h)).filter(e => e[1]); return !L.length ? 'None' : L.length === 1 ? PENS[L[0][0]][1] + (L[0][1] > 1 ? ` ×${L[0][1]}` : '') : L.length === 2 && L.every(e => e[1] === 1) && L.some(e => e[0] === 'ob') && L.some(e => e[0] === 'water') ? 'Water, OB' : `${h.pen} strokes`; };
const penRoom = h => h.score == null ? 9 : Math.max(0, h.score - (h.putts ?? 0) - 1);
// Photos: snap one from the hole, then find it on Home, in Rounds and in the round itself
const CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.500h3.200L9 5h6l1.800 2.500H20a1.500 1.500 0 0 1 1.500 1.500v9a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 18V9A1.500 1.500 0 0 1 4 7.500Z"/><circle cx="12" cy="13" r="3.600"/></svg>';
const meId = () => Cloud?.uid || 'me', holeNo = (r, i) => absHole(r, i) + 1;
const picker = (i, snap) => `<input type="file" accept="image/*" ${snap ? 'capture="environment"' : 'multiple'} data-photo="${i}" aria-label="${snap ? 'Take a photo of this hole' : 'Choose photos'}">`;
const camBtn = (r, i) => { const L = Photos.of(r, i), n = L.length; return n ? `<button class="cam has" data-act="photo" data-v="${L.at(-1).id}" data-in="hole" data-k="cam" aria-label="${n} photo${n === 1 ? '' : 's'} of this hole"><img alt="" data-ph="${L.at(-1).id}">${n > 1 ? `<i>${n}</i>` : ''}</button>` : `<label class="cam">${CAM}${picker(i, true)}</label>`; };
const photoRound = p => rounds().find(r => r.id === p.round || r.live && r.live === p.game);
const scoreName = (s, par) => s == null ? '' : s === 1 ? 'Hole in one' : { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' }[s - par] || `${s - par} over`;
const photoWords = p => { const r = photoRound(p), h = r?.holes?.[p.hole], s = h && (h.score ?? null); return r && { r, no: holeNo(r, p.hole), name: h ? scoreName(s, h.par) : '', cls: s == null ? '' : s < h.par ? 'under' : s === h.par ? 'even' : 'over', who: p.user === meId() ? '' : r.team?.find(t => t.id === p.user)?.name || '' }; };
const reel = (L, scope) => { const C = L.map(p => [p, photoWords(p)]).filter(x => x[1]); return C.length ? `<div class="reel ${C.length === 1 ? 'one' : ''}">${C.map(([p, w]) => `<button data-act="photo" data-v="${p.id}" data-in="${scope}" aria-label="Photo of hole ${w.no}, ${esc(w.r.course)}"><img alt="" data-ph="${p.id}"><span><b>Hole ${w.no}</b><small>${scope === 'all' ? `${esc(shortC(w.r.course))}, ${day(w.r.date)}` : w.who ? `By ${esc(w.who)}` : ''}</small></span>${w.name ? `<em class="${w.cls}">${w.name}</em>` : ''}</button>`).join('')}</div>` : ''; };
const fillPhotos = () => document.querySelectorAll('img[data-ph]:not([src])').forEach(async im => { const u = await Photos.url(im.dataset.ph); if (u) im.src = u; else im.closest('.reel button,figure')?.classList.add('miss'); });
// One photo at a time, full screen; swipe for the next
function viewer(id, scope, fresh) {
  const p = Photos.get(id), r = p && photoRound(p); if (!r) return; const L = (scope === 'all' ? Photos.all().filter(photoRound) : Photos.of(r, scope === 'hole' ? p.hole : null)), at = Math.max(0, L.findIndex(x => x.id === id)); S.view = { L, at, scope };
  open(`<header class="vtop"><button class="tbtn" data-act="close">Done</button><span id="vn"></span><button class="tbtn" data-act="sharephoto" id="vshare">Share</button></header><div class="vtrack" tabindex="0" aria-label="Photos">${L.map(x => { const w = photoWords(x); return `<figure class="${fresh && x.id === id ? 'fresh' : ''}"><img alt="Hole ${w.no}, ${esc(w.r.course)}" data-ph="${x.id}"><figcaption><div><b>Hole ${w.no}</b><small>${esc(w.r.course)}, ${day(w.r.date)}${w.who ? `<br>By ${esc(w.who)}` : ''}</small></div>${w.name ? `<em class="${w.cls}">${w.name}</em>` : ''}</figcaption></figure>`; }).join('')}</div>
  <footer class="vbot">${scope === 'hole' ? `<label>${CAM}<span>Take another</span>${picker(p.hole, true)}</label><label><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.500" width="18" height="15" rx="2"/><path d="M3 16l5-5 4.500 4.500L15 13l6 5"/><circle cx="15.500" cy="9" r="1.400"/></svg><span>Library</span>${picker(p.hole)}</label>` : ''}<button data-act="delphoto" id="vdel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.500h6V7M6 7l1 13h10l1-13M10 11v5.500M14 11v5.500"/></svg><span>Delete</span></button></footer>`);
  dlg.classList.add('viewer'); const T = $('.vtrack'); T.scrollLeft = at * T.clientWidth; T.onscroll = () => { const k = Math.round(T.scrollLeft / T.clientWidth); if (k !== S.view.at && L[k]) { S.view.at = k; seen(); } };
  T.onkeydown = e => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); T.scrollTo({ left: (S.view.at + m) * T.clientWidth, behavior: 'smooth' }); } };
  const seen = () => { const x = L[S.view.at]; $('#vn').textContent = L.length > 1 ? `${S.view.at + 1} of ${L.length}` : ''; $('#vdel').hidden = x.user !== meId(); S.card = null; const mine = S.card = { id: x.id }; shareCard(x).then(f => mine.file = f).catch(() => mine.bad = true); };
  fillPhotos(); seen();
}
async function shareCard(p) { // the photo with the hole and score on it, ready to send
  const w = photoWords(p), u = await Photos.url(p.id), im = new Image(); im.src = u; await im.decode(); await document.fonts?.load('700 80px Franklin').catch(() => {});
  const W = im.naturalWidth, H = im.naturalHeight, k = Math.min(W, H) / 1000, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; x.drawImage(im, 0, 0);
  const g = x.createLinearGradient(0, H - 420 * k, 0, H); g.addColorStop(0, '#0b0d0e00'); g.addColorStop(1, '#0b0d0ee6'); x.fillStyle = g; x.fillRect(0, H - 420 * k, W, 420 * k);
  x.fillStyle = '#fff'; x.font = `700 ${110 * k}px Franklin,-apple-system,sans-serif`; x.fillText(`Hole ${w.no}`, 50 * k, H - 112 * k); const tw = x.measureText(`Hole ${w.no}`).width; x.font = `500 ${40 * k}px Franklin,-apple-system,sans-serif`; x.fillText(`${w.r.course}, ${day(w.r.date, { month: 'long', day: 'numeric', year: 'numeric' })}`, 50 * k, H - 50 * k, W - 100 * k);
  if (w.name) { x.font = `600 ${48 * k}px Franklin,-apple-system,sans-serif`; const n = x.measureText(w.name).width + 56 * k, X = 50 * k + tw + 34 * k, Y = H - 190 * k; x.fillStyle = w.cls === 'under' ? '#c22f24' : '#fff'; x.beginPath(); x.roundRect(X, Y, n, 78 * k, 39 * k); x.fill(); x.fillStyle = w.cls === 'under' ? '#fff' : '#0b0d0e'; x.fillText(w.name, X + 28 * k, Y + 55 * k); }
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); return new File([b], `hole-${w.no}.jpg`, { type: 'image/jpeg' });
}
async function sharePhoto() {
  const c = S.card; if (!c || c.bad) return toast('This photo can’t be shared yet'); if (!c.file) { for (let i = 0; i < 30 && !c.file && !c.bad; i++) await new Promise(r => setTimeout(r, 100)); if (!c.file) return toast('This photo can’t be shared yet'); }
  if (navigator.canShare?.({ files: [c.file] })) return navigator.share({ files: [c.file] }).catch(() => {}); const a = document.createElement('a'); a.href = URL.createObjectURL(c.file); a.download = c.file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function addPhotos(el) {
  const r = cur(), i = +el.dataset.photo, F = [...el.files].slice(0, 6); if (!r || !F.length) return; el.value = ''; let id, bad = 0;
  for (const f of F) try { id = await Photos.add(r, i, f); } catch { bad++; }
  if (bad) toast('That photo couldn’t be added. Try another one.'); if (id) { render(); viewer(id, 'hole', true); }
}
Photos.onchange = () => { if (dlg.open || main.contains(document.activeElement?.closest('input,textarea,select'))) return void (S.stale = true); if (Store.state !== 'loading' && (view() !== 'play' || !S.forceSetup)) render(); };
function penSheet() {
  const h = cur().holes[S.hole], P = pensOf(h), full = (h.pen || 0) >= penRoom(h);
  open(`${bar3('<span></span>', 'Penalties', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><div class="group">${Object.entries(PENS).map(([k, [n]]) => `<div class="item penr"><button class="grow" data-act="pen" data-v="${k}.1" ${full ? 'disabled' : ''} aria-label="Add ${n}"><b>${n}</b></button>${P[k] ? `<button class="pm" data-act="pen" data-v="${k}.-1" aria-label="Remove one ${n}">−</button><span class="cnt">${P[k]}</span>` : ''}<button class="pm" data-act="pen" data-v="${k}.1" ${full ? 'disabled' : ''} aria-label="Add one ${n}">+</button></div>`).join('')}</div>
  ${h.pen && h.par > 3 && !oneBall(cur()) ? `<h3 class="mid gap2">Which shot?</h3>${seg('penat', [['tee', 'Tee shot'], ['app', 'Approach']], penAt(h), 'Which shot')}` : ''}
  <p class="foot2 mid">${full && h.score != null ? `That’s the most that fits a score of ${h.score}${h.putts != null ? ` with ${h.putts} putt${h.putts === 1 ? '' : 's'}` : ''}.` : 'Penalty strokes only. Your score should already include them.'}</p></div>`); dlg.classList.add('short');
}
// Tees can change at any time, by anyone in the round
function teeRows(r) {
  const T = teesOf(courses().find(c => c.id === r.courseId)), P = r.team ? everyone(r) : [{ id: 'me' }]; if (T.length < 2) return '';
  return `${r.team ? `<h3>${r.live ? 'Tees' : 'Players and tees'}</h3>` : ''}<div class="group teeset ${r.team ? '' : 'gap'}">${P.map(p => { const on = teeOf(r, p.id), who = r.team ? `${av(r, p.id)}<span class="grow"><b>${esc(p.name)}</b></span>` : 'Tees', pen = r.team && !r.live && p.id !== 'me'; return `<${pen ? 'div' : 'label'} class="item">${pen ? `<button type="button" class="pl" data-act="editin" data-v="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">${av(r, p.id)}<b>${esc(p.name)}</b>${PEN}</button>` : who}<select data-rtee="${esc(p.id)}" aria-label="${r.team ? esc(p.name) + '’s tees' : 'Tees'}">${T.some(t => same(t.name, on)) ? '' : `<option selected>${esc(on)}</option>`}${teeOpts(T, on)}</select></${pen ? 'div' : 'label'}>`; }).join('')}</div>`;
}
function putTee(r, id, name) { // true when it changed something
  const c = courses().find(c => c.id === r.courseId); if (!teesOf(c).some(t => same(t.name, name)) || same(teeOf(r, id), name)) return false;
  const f = teeFit(c, r, name), p = everyone(r).find(p => p.id === id); if (id === 'me') Object.assign(r, f); if (p && (id !== 'me' || p.tee)) Object.assign(p, f); return true;
}
function changeTee(id, name) {
  const r = cur(); if (!r || !putTee(r, id, name)) return; if (r.live) r.teeSend = { ...r.teeSend, [id]: name }; put('rounds', r); if (r.live) sendTee(r.id); document.activeElement?.blur(); render(); recard();
}
function recard() { const y = dlg.scrollTop; cardSheet(); dlg.scrollTop = y; } // the open scorecard, drawn again where it was
function sendTee(id) { // kept and sent again later if there is no signal
  const r = round(id); for (const [who, tee] of Object.entries(r?.teeSend || {})) Cloud.live.tee(r.live, tee, who === 'me' ? null : who).then(() => { const q = round(id); if (q?.teeSend?.[who] !== tee) return; delete q.teeSend[who]; if (!Object.keys(q.teeSend).length) delete q.teeSend; put('rounds', q); }).catch(() => {});
}
function cardSheet() {
  const r = cur(), t = G.totals(r), k = tally(r), plan = holePlan(r), pc = k.n ? pace(r, plan) : null, half = (x, y, name) => { const H = r.holes.slice(x, y); if (!H.length) return ''; const V = H.map((h, j) => cardCell(r, x + j)), n = V.filter(v => v.s != null); const W = V.some(v => v.who); return `<h3>${name}</h3><div class="group sc9" style="--k:${H.length + 1}"><div class="lb" aria-hidden="true"><small>Hole</small><small>Par</small><b>Score</b>${W ? '<span>Who</span>' : ''}</div>${H.map((h, j) => `<button data-act="hole" data-v="${x + j}" ${x + j === S.hole ? 'aria-current="true"' : ''} aria-label="Hole ${absHole(r, x + j) + 1}, par ${h.par}${V[j].s ? ', scored ' + V[j].s : ''}"><small>${absHole(r, x + j) + 1}</small><small>${h.par}</small><b>${V[j].s != null ? mark(V[j].s, h.par) : plan && r.game !== 'best' ? `<em>${plan[x + j].toFixed(1)}</em>` : '–'}</b>${W ? `<span>${V[j].who ? av(r, V[j].who, 'xs') : ''}</span>` : ''}</button>`).join('')}<div class="c9 tt"><small>${name === 'Back nine' ? 'In' : 'Out'}</small><small>${G.sum(H.map(h => h.par))}</small><b>${n.length ? G.sum(n.map(v => v.s)) : '–'}</b>${W ? '<span></span>' : ''}</div></div>`; };
  open(`${bar3('<span></span>', 'Scorecard', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet" id="card"><p class="foot2 mid">${esc(r.course)}${r.tee && !mixed(r) ? `, ${teeWords(r)}` : ''}${r.game ? `. ${GAMES[r.game]}` : ''}</p>${k.n ? `<div class="group"><div class="tot4">${[[`${ownBall(r) ? 'Your gross' : k.net == null ? 'Score' : 'Gross'} ${sgn(k.over)}`, k.gross], k.net != null && [`Net ${sgn(k.netOver)}`, k.net], pc && ['On pace for', pc]].filter(Boolean).map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div></div>` : ''}${r.game === 'stroke' ? `<h3>Leaderboard</h3>${leaders(r)}` : ''}${half(0, 9, r.nine === 'back' ? 'Back nine' : 'Front nine')}${half(9, 18, 'Back nine')}${plan && r.game !== 'best' && r.holes.some(h => h.score == null) ? `<p class="foot2 mid">Lighter numbers are your ${oneBall(r) ? 'average' : 'expected scores'}.</p>` : ''}
  ${duel(r) ? `<h3>Match</h3>${duelTable(r)}${duelGrid(r)}<h3>Your team</h3>` : ''}${r.game && r.game !== 'stroke' ? teamTable(r) : ''}<div class="group gap"><div class="tot4">${[['Putts', t.putts], ['Greens', t.gir == null ? null : `${t.gir}/${t.girOf}`], oneBall(r) ? ['Birdies', G.played(r).filter(h => h.score < h.par).length] : ['Fairways', t.fw == null ? null : `${t.fw}/${t.fwOf}`]].map(([l, v]) => `<div><b>${v ?? '–'}</b><span>${l}</span></div>`).join('')}</div></div>
  ${teeRows(r)}<div class="group gap"><button class="item add" data-act="finish">${r.status === 'done' ? 'Save and close' : 'Finish round'}</button>${r.status === 'live' ? '<button class="item del" data-act="discard">Discard round</button>' : ''}</div></div>`);
}
const tidy = h => { if (h.putts != null && h.score != null && h.putts >= h.score) h.putts = null;
  if (G.known(h)) { h.pen = Math.min(h.pen || 0, Math.max(0, h.score - h.putts - 1)); if (G.isGir(h)) h.app = null; else if (h.app === 'hit') h.app = null; } if (h.pens) { let x = G.sum(Object.values(h.pens)) - (h.pen || 0); for (const k of Object.keys(h.pens).reverse()) { const y = Math.min(x, h.pens[k]); if (y > 0) { h.pens[k] -= y; x -= y; } } } if (h.putts === 0) h.dist = null; if (h.gimme && !G.isGimme(h)) h.gimme = null; if (h.by && h.score != null) h.by = h.by.slice(0, G.strokeKinds(h).length); }; // putts and penalties always fit inside the score
const setHole = f => { const r = cur(), h = r.holes[S.hole], was = r.live && JSON.stringify(h); f(h, r); tidy(h); if (r.game === 'alt') h.by = h.score == null ? null : altBy(r, S.hole); if (r.status === 'live') r.last = Date.now(); if (was) sendHole(r, S.hole, JSON.parse(was)); put('rounds', r); render(); };
function finish(force) {
  if (dlg.open && !force) dlg.close();
  const r = cur(), P = r.holes.map((h, i) => ownBall(r) ? r.team.some(p => ballAt(h, p.id) != null) : h.score != null), n = P.filter(Boolean).length;
  if (!n) return toast('Score at least one hole first');
  const f = P.slice(0, 9).every(Boolean), b = P.slice(9).every(Boolean);
  if (n < r.holesN && r.holesN === 18 && n === 9 && (f || b)) Object.assign(r, { holes: f ? r.holes.slice(0, 9) : r.holes.slice(9), nine: f ? 'front' : 'back', holesN: 9, rating: Math.round(r.rating * 5) / 10 });
  else if (n < r.holesN && !force) { const m = P.indexOf(false); return ask(`${r.holesN - n} hole${r.holesN - n === 1 ? ' has' : 's have'} no score`, oneBall(r) ? 'You can still finish. Your team’s stats will cover the holes you played.' : 'You can still finish. The holes you played count toward your stats, but the round won’t count toward your handicap or expected score.', [['Finish anyway', () => finish(true)], [`Go to hole ${m + 1 + (r.nine === 'back' ? 9 : 0)}`, () => { S.hole = m; render(); }]]); }
  r.par = G.sum(r.holes.map(h => h.par)); const was = r.status, after = was === 'live' && r.start && r.weather?.src !== 'you'; r.status = 'done'; if (after) r.wxDue = true; put('rounds', r); if (after) checkWx(r.id, 'after');
  if (was === 'live') cheer(r, S.hole);
  S.editing = null; S.hole = 0; S.who = S.shot = null; go('round-' + r.id); if (was === 'done') { toast('Changes saved'); repost(r.id); } else autoPost(r.id);
}

// ---- Team games: scramble and best ball
const GAMES = { scramble: 'Scramble', best: 'Best ball', alt: 'Alternate shot', stroke: 'Stroke play' }, MODES = { solo: 'Stroke play', scramble: 'Scramble', best: 'Best ball', alt: 'Alternate shot' }, TEAMC = ['#1f7a55', '#2b66b1', '#b3541e', '#6d4aa0', '#a12f58'];
const icon = d => `<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const GAMEICON = { solo: '<path d="M8 21V4l9 3.500-9 3.500M5 21h7"/>', scramble: '<circle cx="6.500" cy="6.500" r="2.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="17" cy="12" r="4"/><path d="M9 8l3.500 2M9 16l3.500-2"/>', best: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5c0 2.500 1 4 3.300 4.300M16 6h3c0 2.500-1 4-3.300 4.300M12 13v6M8.500 20h7"/>', alt: '<path d="M4 8.500h15l-4-4M20 15.500H5l4 4"/>' };
const ROWICON = { course: '<path d="M12 21c4.500-5 6.500-8.300 6.500-11.200a6.500 6.500 0 0 0-13 0C5.500 12.700 7.500 16 12 21z"/><circle cx="12" cy="9.800" r="2.300"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>' };
const myName = () => profile().name || 'You';
const mates = () => Cloud ? S.setup?.people || [] : profile().mates || [], keepMates = L => Cloud ? void (S.setup && (S.setup.people = L)) : setProfile({ mates: L }), PEN = '<svg class="pen" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.500 16.500l.8-3.600L13.200 4a1.700 1.700 0 0 1 2.400 0l.4.4a1.700 1.700 0 0 1 0 2.400L7.100 15.700z"/></svg>', // players you type in belong to the round being set up
  names = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L.at(-1);
// Alternate shot: one partner tees off on odd holes, the other on even, and they take turns. Penalty strokes don't change the turn.
const altTee = (r, i) => (absHole(r, i) % 2 === 0) === (r.first !== r.team[1].id) ? 0 : 1;
const altBy = (r, i) => G.strokeKinds(r.holes[i]).map((_, j) => r.team[(altTee(r, i) + j) % 2].id);
const RULES = {
  stroke: ['Everyone plays their own ball and counts every stroke, penalties included.', 'Finish every hole. There are no pick-ups.', 'The lowest total wins. Net takes off each player’s handicap shots.'],
  scramble: ['Everyone tees off.', 'Pick the best shot. Everyone plays the next one from that spot.', 'Repeat until the ball is in. The team has one score.', 'With two teams, the lower team score wins the hole. With handicaps, the higher team gets the difference.', 'Your event decides how you may place the ball and how many drives each player must supply.'],
  best: ['Everyone plays their own ball for the whole hole.', 'The lowest score on each side counts for that hole. If yours can’t help, pick up.', 'In a match, the lower side wins the hole. It’s over when one side leads by more holes than are left.', 'With handicaps in a match, the lowest player gets no shots and everyone else gets 90% of the difference. Without opponents, each player gets 85% of their course handicap.'],
  alt: ['Two partners share one ball and take turns hitting it until it’s in.', 'One partner tees off on every odd hole, the other on every even hole, no matter who putted last.', 'A penalty stroke counts in the score but doesn’t change whose turn it is.', 'If the wrong partner hits, you lose the hole in match play. In stroke play it’s two penalty strokes, and the right partner plays again from the same spot.']
};
const rulesSheet = g => { open(`${bar3('<span></span>', GAMES[g], '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet how"><ol>${RULES[g].map(t => `<li>${t}</li>`).join('')}</ol></div>`); dlg.classList.add('short'); };
const nameOf = (r, id) => everyone(r).find(p => p.id === id)?.name || 'Someone', ballAt = (h, id) => id === 'me' ? h.score : h.o?.[id] ?? null;
const initials = (T, p) => { if (p.id === 'me' && p.name === 'You') return 'Me'; const w = p.name.trim().split(/\s+/), one = w[0][0].toUpperCase(); return w.length > 1 ? one + w.at(-1)[0].toUpperCase() : p.name.slice(0, 2).replace(/^./, c => c.toUpperCase()); };
// Everyone has a picture: their own photo, the animal they picked, or one that goes with their name. No two alike in a round
const ANIMALS = ['Fox', 'Tiger', 'Lion', 'Bear', 'Panda', 'Koala', 'Wolf', 'Polar bear', 'Owl', 'Eagle', 'Penguin', 'Flamingo', 'Duck', 'Shark', 'Crocodile', 'Frog', 'Monkey', 'Gorilla', 'Moose', 'Boar', 'Raccoon', 'Otter', 'Sloth', 'Dog'];
const PICS = Object.assign({ who: {}, at: {}, due: false }, Cloud?.uid ? Cloud.load('golf.pics.' + Cloud.uid, {}) : {}), keepPics = () => Cloud?.uid && Cloud.save('golf.pics.' + Cloud.uid, PICS);
const okPic = v => typeof v === 'string' && (/^a:\d{1,2}$/.test(v) ? +v.slice(2) < ANIMALS.length : v.length <= 3e4 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)) ? v : null;
const nameNo = n => [...n.trim().toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7), myPic = () => okPic(Cloud?.uid ? PICS.who[Cloud.uid] : profile().pic);
function looks(T) {
  const L = T.map(p => p.id === 'me' ? myPic() : okPic(PICS.who[p.id])), used = new Set(L), id = p => p.id === 'me' ? Cloud?.uid || 'me' : String(p.id);
  T.map((p, k) => [id(p), k]).filter(([, k]) => !L[k]).sort((a, b) => a[0] < b[0] ? -1 : 1).forEach(([, k]) => { let n = nameNo(T[k].name) % ANIMALS.length; while (used.has('a:' + n) && used.size < ANIMALS.length) n = (n + 7) % ANIMALS.length; used.add(L[k] = 'a:' + n); }); return L;
}
const badge = (pic, name, k, color, cls = '') => { pic ||= 'a:' + nameNo(name) % ANIMALS.length; const a = pic[0] === 'a'; return `<i class="av ${a ? 'ani' : 'pic'} ${cls}" style="--c:${color || TEAMC[k % 5]}${a ? `;--a:${pic.slice(2)}` : ''}" data-i="${esc(initials([], { name }))}">${a ? '' : `<img alt="" src="${pic}">`}</i>`; };
const face = (T, k, cls = '') => badge(looks(T)[k], T[k].name, k, null, cls);
async function pullPics(game, ids) { // the others in a round; asked again now and then in case someone changed theirs
  if (!Cloud?.uid || !game || S.picBusy || ids.every(u => PICS.at[u] && Date.now() - PICS.at[u] < 6e5)) return; S.picBusy = true;
  try { const was = JSON.stringify(PICS.who); for (const x of await Cloud.pics.of(game)) if (okPic(x.pic) && x.user_id !== Cloud.uid) PICS.who[x.user_id] = x.pic; ids.forEach(u => { PICS.at[u] = Date.now(); }); keepPics(); if (JSON.stringify(PICS.who) !== was) { if (dlg.open && $('#lobby')) lobby(); refresh(); } } catch {} finally { S.picBusy = false; }
}
async function sendPic() { try { await Cloud.pics.set(PICS.who[Cloud.uid]); PICS.due = false; keepPics(); } catch {} }
async function startPic() { // the picture saved to the account, if they picked one
  if (PICS.due) return sendPic(); let p; try { p = okPic(await Cloud.pics.mine()); } catch { return; } const was = PICS.who[Cloud.uid]; if (PICS.due || p === (was || null)) return; if (p) PICS.who[Cloud.uid] = p; else delete PICS.who[Cloud.uid]; keepPics(); refresh();
}
function setPic(v) { if (Cloud?.uid) { PICS.who[Cloud.uid] = v; PICS.due = true; keepPics(); sendPic(); } else setProfile({ pic: v }); render(); picSheet(); }
function picSheet() {
  const now = myPic(), T = [{ id: 'me', name: myName() }], y = dlg.open && $('#pics') ? dlg.scrollTop : 0, on = looks(T)[0];
  open(`${bar3(S.picBack ? '<button class="tbtn" data-act="settings">Back</button>' : '<span></span>', 'Your picture', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet" id="pics"><div class="mid">${face(T, 0, 'xl')}</div><label class="btn wide pick1">Choose a photo<input type="file" accept="image/*" data-pic aria-label="Choose a photo"></label><p id="picerr" class="foot2 mid" role="alert"></p><div class="anis">${ANIMALS.map((n, k) => `<button data-act="animal" data-v="${k}" data-k="ani${k}" aria-label="${n}" aria-pressed="${on === 'a:' + k}"><i class="av ani" style="--c:${TEAMC[k % 5]};--a:${k}"></i></button>`).join('')}</div>${Cloud ? '<p class="foot2 mid">Shown to people you play with and in the Clubhouse.</p>' : ''}</div>`); dlg.scrollTop = y;
}
async function photoPic(el) { // the middle of the photo, small enough to load anywhere
  const f = el.files[0]; if (!f) return; const u = URL.createObjectURL(f);
  try { const im = new Image(); im.src = u; await im.decode(); const n = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.naturalWidth - n) / 2, (im.naturalHeight - n) / 2, n, n, 0, 0, 192, 192); let v; for (const q of [.85, .7, .5]) if (okPic(v = c.toDataURL('image/jpeg', q))) break; if (!okPic(v)) throw 0; setPic(v); }
  catch { if ($('#picerr')) $('#picerr').textContent = 'That photo couldn’t be used. Try another one.'; } finally { URL.revokeObjectURL(u); }
}
const av = (r, id, cls) => { const T = everyone(r), k = T.findIndex(p => p.id === id); return k < 0 ? '' : face(T, k, cls); };
const setupPar = (s, c) => { const p = c.pars; return s.nine === 'all' || p.length === 9 ? p : s.nine === 'front' ? p.slice(0, 9) : p.slice(9); };
const canNet = (s, c) => !!c?.si && hist().hcp != null && chosen(s).every(m => m.hcp != null);
const chosen = s => Cloud ? mates().slice(0, s.game === 'alt' ? 1 : 4) : mates().filter(m => s.game === 'alt' ? m.id === s.mate : s.picks[m.id] != null).slice(0, 4);
function playersBlock(s, c) {
  const alt = s.game === 'alt', vs = s.game === 'scramble' && !!s.vs, on = chosen(s), T = [{ id: 'me', name: myName(), hcp: hist().hcp }, ...on], tees = teesOf(c);
  const title = alt ? 'You and your partner' : s.game === 'stroke' ? 'Players' : s.game === 'best' || vs ? 'Who’s playing' : 'Your team';
  const player = (p, k) => {
    const tee = k ? pickTee(s, c, p.id) : s.tee || c.tee, info = `<small>${p.hcp == null ? '' : `Handicap ${f1(p.hcp)}`}</small>${exTag(tee, p.hcp, !k)}`;
    return `<div class="item duo">${face(T, k)}${k ? `<button type="button" class="pname" data-act="editmate" data-v="${esc(p.id)}" data-k="m${esc(p.id)}" aria-label="Edit ${esc(p.name)}"><b>${esc(p.name)}${PEN}</b>${info}</button>` : `<span class="pname"><b>${esc(p.name)}</b>${info}</span>`}${tees.length > 1 ? `<select ${k ? `data-ptee="${esc(p.id)}"` : 'id="stee"'} aria-label="${esc(p.name)}’s tees">${teeOpts(tees, tee)}</select>` : ''}</div>`;
  };
  const sides = (s.game === 'best' || vs) && on.length ? `<h3 class="mid gap2">Teams</h3><div class="group soft">${on.map((m, k) => `<div class="item"><span class="grow pl">${face(T, k + 1)}<b>${esc(m.name)}</b></span><button type="button" class="sidebtn" data-act="side" data-v="${esc(m.id)}" data-k="s${esc(m.id)}">${s.picks[m.id] ? 'Against you' : 'With you'}</button></div>`).join('')}</div>` : '';
  const net = canNet(s, c) ? `<button type="button" class="item" data-act="net" data-k="net" role="switch" aria-checked="${!!s.net}"><span class="grow">Use handicaps</span><i class="sw"></i></button>` : '';
  const drives = `<label class="item" for="sdrives">Drives needed from each player<select id="sdrives">${[0, 1, 2, 3, 4].map(n => `<option value="${n}" ${s.drives === n ? 'selected' : ''}>${n || 'None'}</option>`).join('')}</select></label>`;
  const noNet = `<p class="item mut">${c?.si ? 'Add everyone’s handicap to play with shots.' : 'Scores count without handicaps on this course.'}</p>`;
  const options = !on.length || s.game === 'stroke' ? '' : alt ? `<h3 class="mid gap2">Tees off on odd holes</h3>${seg('first', [['me', myName()], ['them', on[0].name]], s.first || 'me', 'Tees off on odd holes')}` : `<div class="group soft gap">${s.game === 'scramble' ? drives + (vs ? net : '') : net || noNet}</div>`;
  return `<div><h3 class="mid">${title}</h3><div class="group soft texp">${T.map(player).join('')}${on.length >= (alt ? 1 : 4) ? '' : `<button type="button" class="item add" data-act="newmate">${alt ? 'Add your partner' : 'Add a player'}</button>`}</div>${sides}${options}<button type="button" class="link ctr" data-act="rules" data-v="${s.game}">${GAMES[s.game]} rules</button></div>`;
}
function mateSheet(m) {
  open(`<form id="mf" data-id="${esc(m?.id || '')}">${bar3('<button type="button" class="tbtn" data-act="leave">Cancel</button>', m ? 'Player' : 'Add a player', '<button class="tbtn strong">Save</button>')}<div class="sheet"><p id="merr" role="alert" class="foot2"></p><div class="group"><label class="item" for="mn"><span class="grow"><b>Name</b></span><input id="mn" class="inl" style="width:190px" maxlength="24" autocomplete="off" autocapitalize="words" placeholder="First name" value="${esc(m?.name)}"></label><label class="item" for="mh"><span class="grow"><b>Handicap</b></span><input id="mh" class="inl" inputmode="decimal" maxlength="5" placeholder="Optional" value="${esc(m?.hcp)}"></label></div>${m && S.back !== 'card' ? `<div class="group gap"><button type="button" class="item del" data-act="delmate" data-v="${esc(m.id)}">Remove player</button></div>` : ''}</div></form>`, m ? null : '#mn'); if (m) dlg.classList.add('short');
}
function saveMate() {
  const id = $('#mf').dataset.id, name = $('#mn').value.trim(), v = $('#mh').value.trim().replace(',', '.'), hcp = v === '' ? null : Number(v), bad = t => { $('#merr').textContent = t; };
  if (!name) return bad('Add a name.'); if (hcp != null && !(hcp >= -10 && hcp <= 54)) return bad('A handicap is a number up to 54.'); if ((S.back === 'card' ? everyone(cur() || {}) : mates()).some(m => m.id !== id && same(m.name, name))) return bad('You already have a player with that name.');
  if (S.back === 'card') { const r = cur(), p = r && everyone(r).find(p => p.id === id); if (p) { Object.assign(p, { name, hcp }); put('rounds', r); } render(); return leave(); }
  const m = { id: id || (Cloud ? 'm-' + name.toLowerCase().replace(/[|\s]+/g, '-') : uid('m')), name, hcp }; if (mates().some(x => x.id === m.id && x.id !== id)) m.id = uid('m'); keepMates(id ? mates().map(x => x.id === id ? m : x) : [...mates(), m]); if (!id && S.setup?.game === 'alt') S.setup.mate = m.id; else if (!id && S.setup && !S.back && Object.keys(S.setup.picks).filter(k => mates().some(x => x.id === k)).length < 4) S.setup.picks[m.id] = S.setup.game === 'scramble' && S.setup.vs && chosen({ ...S.setup, game: 'scramble' }).filter(p => p.id !== m.id).length ? 1 : 0; leave(); render();
}
// Scramble
const activeShot = h => { const n = G.strokeKinds(h).length; if (S.shot != null && S.shot < n) return S.shot; return Array.from({ length: n }, (_, j) => h.by?.[j]).findIndex((x, j) => !x && !(j === n - 1 && G.isGimme(h))); };
const KIND = { tee: 'Drive', mid: 'Second', app: 'Approach', chip: 'Chip', putt: 'Putt' };
function teamTarget(r) { // your average in finished rounds of this game with a team this size, once there are two
  const L = rounds().filter(x => x.game === r.game && x.status === 'done' && x.id !== r.id && x.team.length === r.team.length && G.played(x).length >= 9 && x.date <= r.date); if (L.length < 2) return null;
  const T = L.map(G.totals); return r.par + G.sum(T.map(t => t.over)) / G.sum(T.map(t => t.n)) * r.holesN;
}
function driveNote(r) {
  if (!r.drives) return ''; const u = G.shotsUsed([r]), need = r.team.map(p => [p, Math.max(0, r.drives - (u[p.id]?.tee || 0))]).filter(x => x[1]), left = r.holes.filter(h => !h.by?.[0]).length, sum = G.sum(need.map(x => x[1]));
  if (!need.length) return 'Everyone’s drives are in'; if (sum > left) return 'Too few holes left'; if (sum === left) return `Must use a drive from ${esc(names(need.map(x => x[0].id === 'me' ? 'you' : x[0].name)))}`;
  return `${sum} required drive${sum === 1 ? '' : 's'} to go`;
}
// The hole from tee to flag with a face on every shot
// Two pictures, both in true proportion: the whole hole for full shots, the green close up for chips and putts. Any ball can be dragged
const SURVEYED = ['cbayhillcc', 'cseaburydu', 'cseaburyoc', 'cevermoreln'], NEAR = { putt: [[-27, 20], [24, 20], [30, -24], [-4, -34], [-42, -8], [44, 2]], chip: [[-43, -30], [-43, 32], [-4, -38], [42, 34]] };
const notch = () => { const e = document.createElement('i'); e.style.cssText = 'position:absolute;visibility:hidden;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)'; document.body.append(e); const h = e.offsetHeight; e.remove(); return h; };
const shotKeys = K => { const n = {}; return K.map(k => k + (n[k] = (n[k] ?? -1) + 1)); }; // tee0, app0, putt0, putt1: a moved ball stays put when the score changes
function strip(r, h, by, on) {
  const H = Math.round(G.clamp(innerHeight - notch() - (innerHeight > 790 ? 630 : 578), 104, 200)), o = mapOf(r.courseId, absHole(r, r.holes.indexOf(h)), h.par), K = G.strokeKinds(h), N = shotKeys(K), tap = on != null, near = k => k === 'chip' || k === 'putt', m = K.filter(k => !near(k)).length, pin = o.p.at(-1);
  const pane = (green, W) => {
    const v = green ? viewClose(o, W, H) : viewSide(o, W, H), I = K.map((_, j) => j).filter(j => near(K[j]) === green), small = I.length > 4, end = v.f(pin), low = green || small ? 23 : 42;
    const P = I.map((j, q) => { const at = h.at?.[N[j]], k = K[j], d = NEAR[k]?.[+N[j].slice(k.length) % NEAR[k].length], [x, y] = at ? v.f(at) : green ? [end[0] + d[0], end[1] + d[1]] : v.f(along(o.p, m === 2 ? j * .58 : m === 3 ? j * .37 : j / m)); return [G.clamp(x, 23, W - 23), G.clamp(y, 23, H - low)]; });
    const M = green ? [] : penMarks(pensOf(h), [W / 2, H / 2], 0, W, H, [...P.map(p => [p[0], p[1] + (small ? 0 : 10), small ? 34 : 56, small ? 34 : 64]), [end[0] + 4, end[1] - 10, 20, 28]], shore(o, v, W, H)), pc = (x, y) => `left:${(x / W * 100).toFixed(2)}%;top:${(y / H * 100).toFixed(2)}%`;
    return `<div class="strack ${green ? 'close' : ''} ${small ? 'many' : ''}" style="aspect-ratio:${W}/${H}" data-w="${W}" data-h="${H}" data-low="${low}" data-m="${v.m.join()}" data-end="${end.join()}" data-pin="${pin.join()}" data-real="${SURVEYED.includes(r.courseId) ? 1 : ''}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><rect width="${W}" height="${H}" class="lbg"/><g transform="${v.t}">${land(o, green ? 1 : 1.300)}</g><rect width="${W}" height="${H}" fill="url(#sheen)"/><path d="M${[...P, end].map(p => p.join(' ')).join('L')}" class="line"/>${green ? `<ellipse class="cup" cx="${end[0]}" cy="${end[1]}" rx="3.500" ry="2"/>` : ''}<path class="lpin" d="M${end.join(' ')}v-${green ? 26 : 18}l${green ? 15 : 11} ${green ? 6 : 5}-${green ? 15 : 11} ${green ? 6 : 5}"/></svg>${I.map((j, q) => { const k = K[j]; return `<${tap ? 'button' : 'div'} class="sh" data-ball="${N[j]}" data-j="${j}" ${tap ? `data-act="shot" data-v="${j}" data-k="shot${j}"` : 'role="img"'} style="${pc(...P[q])};--in:${G.clamp(P[q][0], 36, W - 36) - P[q][0]}px" ${j === on ? 'aria-current="true"' : ''} aria-label="Shot ${j + 1}, ${KIND[k]}${by?.[j] ? ', ' + esc(nameOf(r, by[j])) : ''}">${by?.[j] ? av(r, by[j]) : j === K.length - 1 && G.isGimme(h) ? `<i class="av given">${CHECK}</i>` : `<i class="av empty">${j + 1}</i>`}<small>${h.par === 3 && k === 'tee' ? 'Tee shot' : KIND[k]}</small></${tap ? 'button' : 'div'}>`; }).join('')}${M.map(m => `<span class="pmt" style="${pc(m.x, m.y)}">${m.name}</span>`).join('')}</div>`;
  };
  return `<div class="shots">${pane(false, 230)}${pane(true, 132)}</div>`;
}
{ // dragging a ball to where it was hit from
  let b = null; const put = (p, x, y) => { p.x = G.clamp(x, 23, p.W - 23); p.y = G.clamp(y, 23, p.H - p.low); p.el.style.left = p.x / p.W * 100 + '%'; p.el.style.top = p.y / p.H * 100 + '%'; p.el.style.setProperty('--in', G.clamp(p.x, 36, p.W - 36) - p.x + 'px'); };
  const map = p => [(p.x - p.m[1]) / p.m[0], (p.y - p.m[2]) / p.m[0]];
  main.addEventListener('pointerdown', e => { const el = e.target.closest('.sh'); if (!el || !e.isPrimary || e.button) return; const pane = el.closest('.strack'), d = pane.dataset, k = pane.getBoundingClientRect(); b = { el, pane, id: e.pointerId, W: +d.w, H: +d.h, low: +d.low, m: d.m.split(',').map(Number), pin: d.pin.split(',').map(Number), k: d.w / k.width, sx: e.clientX, sy: e.clientY, x0: parseFloat(el.style.left) / 100 * d.w, y0: parseFloat(el.style.top) / 100 * d.h, on: false }; });
  addEventListener('pointermove', e => {
    if (!b || e.pointerId !== b.id) return; const dx = e.clientX - b.sx, dy = e.clientY - b.sy; if (!b.on) { if (Math.hypot(dx, dy) < 6) return; b.on = S.drag = true; b.el.classList.add('moving'); b.el.setPointerCapture?.(b.id); }
    put(b, b.x0 + dx * b.k, b.y0 + dy * b.k); const pts = [...b.pane.querySelectorAll('.sh')].map(s => [parseFloat(s.style.left) / 100 * b.W, parseFloat(s.style.top) / 100 * b.H]); $('.line', b.pane).setAttribute('d', 'M' + [...pts.map(p => p.join(' ')), b.pane.dataset.end.replace(',', ' ')].join('L'));
    if (b.pane.dataset.real) { const [x, y] = map(b), far = Math.hypot(x - b.pin[0], y - b.pin[1]); $('small', b.el).textContent = b.pane.classList.contains('close') ? `${Math.round(far * 1.5)} ft` : `${Math.round(far / 2)} yd`; }
  });
  const drop = e => { if (!b || e.pointerId !== b.id) return; const p = b; b = null; if (!p.on) return; S.drag = false; if (e.type === 'pointercancel') return render(); S.dropped = Date.now(); const at = map(p).map(Math.round), key = p.el.dataset.ball; if (!profile().dragged) setProfile({ dragged: true }); if (p.el.dataset.act) S.shot = +p.el.dataset.j; setHole(h => { h.at = { ...h.at, [key]: at }; }); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
}
function altStrip(r, i) {
  const h = r.holes[i], t = altTee(r, i), by = altBy(r, i);
  return `<div class="spick"><h3>${r.team[t].id === 'me' ? 'You tee off' : `${esc(r.team[t].name)} tees off`}</h3>${strip(r, h, by)}
  <div class="team duo2" style="--n:2">${r.team.map((p, k) => `<div class="pc ${k === t ? 'on' : ''}">${av(r, p.id, 'lg')}<b>${esc(p.name)}</b><small>Tees off on ${(r.first === p.id) || (r.first === 'me' && p.id === 'me') ? 'odd' : 'even'} holes</small></div>`).join('')}</div></div>`;
}
const SHOT_COUNT = { tee: ['drive', 'drives'], app: ['approach', 'approaches'], chip: ['chip', 'chips'], putt: ['putt', 'putts'], n: ['shot', 'shots'] };
const shotCount = (n, k) => `${n} ${SHOT_COUNT[k][n === 1 ? 0 : 1]}`;
function shotPicker(r, h) {
  const K = G.strokeKinds(h), on = activeShot(h), used = G.shotsUsed([r]), final = on === K.length - 1, kind = on < 0 ? 'n' : K[on] === 'mid' ? 'app' : K[on];
  const q = on < 0 ? 'Every shot is in' : final && h.score != null ? 'Who holed it?' : `Whose ${h.par === 3 && kind === 'tee' ? 'tee shot' : K[on] === 'mid' ? 'second shot' : KIND[kind].toLowerCase()} did you use?`;
  const yards = p => holeYards(r, p.id, r.holes.indexOf(h)), given = final && kind === 'putt', note = p => { const n = used[p.id]?.[kind] || 0; return kind === 'tee' && r.drives && n <= r.drives ? `${n} of ${r.drives}` : shotCount(n, kind); };
  return `<div class="spick"><h3>${q}</h3>${strip(r, h, h.by, on)}
  <div class="team" style="--n:${r.team.length + (given ? 1 : 0)}">${r.team.map(p => `<button data-act="by" data-v="${esc(p.id)}" data-k="by${esc(p.id)}" aria-pressed="${on >= 0 && h.by?.[on] === p.id}">${av(r, p.id, 'lg')}<b>${esc(p.name.split(' ')[0])}</b><span class="notes"><small>${note(p)}</small>${mixed(r) ? `<small class="from">${dot(teeOf(r, p.id))}${yards(p) ? `${yards(p)} yd` : esc(teeOf(r, p.id))}</small>` : ''}</span></button>`).join('')}${given ? `<button data-act="gimme" data-k="gimme" aria-pressed="${G.isGimme(h)}"><i class="av lg given">${CHECK}</i><b>Gimme</b><small>Inside 5 ft</small></button>` : ''}</div></div>`;
}
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 12.500l4.300 4.300 8.700-9.300"/></svg>';
// Whose shots a team used, one bar for each kind of shot
function shotSplit(r) {
  const used = G.shotsUsed([r]), gimmes = G.played(r).filter(G.isGimme).length;
  const row = ([k, l]) => { const P = r.team.map((p, i) => ({ p, i, n: used[p.id]?.[k] || 0 })).filter(x => x.n); return P.length ? `<div><p><b>${l}</b><span>${G.sum(P.map(x => x.n))}</span></p><div class="share" role="img" aria-label="${P.map(x => `${esc(x.p.name)} ${x.n}`).join(', ')}">${P.map(x => `<i style="flex:${x.n};background:${TEAMC[x.i]}">${x.n}</i>`).join('')}</div></div>` : ''; };
  return `<div class="split"><div class="who">${r.team.map(p => `<span>${av(r, p.id, 'sm')}${esc(p.name.split(' ')[0])}</span>`).join('')}</div>${[['tee', 'Drives'], ['app', 'Approaches'], ['chip', 'Chips'], ['putt', 'Putts']].map(row).join('')}${gimmes ? `<p class="mut">${gimmes === 1 ? '1 gimme' : gimmes + ' gimmes'}, not counted as anyone’s putt</p>` : ''}</div>`;
}
function carried(r) { // the round's shots, by player
  const used = G.shotsUsed([r]); if (!Object.keys(used).length) return '';
  const T = r.team.map((p, k) => ({ p, k, x: used[p.id] || {} })), top = f => { const m = Math.max(...T.map(t => t.x[f] || 0)); return m ? { L: T.filter(t => t.x[f] === m), m } : null; };
  const you = L => names(L.map((t, i) => t.p.id === 'me' ? i ? 'you' : 'You' : esc(t.p.name)));
  const award = ([f, l, count]) => { const a = top(f); return a ? `<div><span class="faces">${a.L.slice(0, 3).map(t => face(r.team, t.k)).join('')}</span><b>${you(a.L)}</b><small>${l}, ${count(a.m)}${a.L.length > 1 ? ' each' : ''}</small></div>` : ''; };
  return `<section class="band soft mid"><h2>${r.game === 'alt' ? 'Who hit what' : 'Whose shots you used'}</h2>${shotSplit(r)}${r.game === 'alt' ? '' : `<div class="awards">${[['tee', 'Off the tee', n => shotCount(n, 'tee')], ['app', 'Into the green', n => shotCount(n, 'app')], ['chip', 'Short game', n => shotCount(n, 'chip')], ['holed', 'Holed it', n => `${n} hole${n === 1 ? '' : 's'}`]].map(award).join('')}</div>`}</section>`;
}
// Best ball
const playHcp = (r, p) => courseHcp(p.hcp, p.id === 'me' || !p.rating ? r : p, r.holesN, r.par); // from the tees that player is on
function teamHcp(r, P) { // USGA allowances, lowest handicap first
  const C = P.map(p => playHcp(r, p)).sort((a, b) => a - b), W = r.game === 'alt' ? [.5, .5] : { 2: [.35, .15], 3: [.3, .2, .1], 4: [.25, .2, .15, .1] }[C.length]; return W && C.every(c => c != null) ? Math.round(G.sum(C.map((c, k) => c * W[k]))) : null;
}
function netOf(r) { // shots received on each hole by the ball you are scoring, or null when there is no net score
  const si = roundSi(r); if (!si) return null; if (r.game === 'best') { const off = offOf(r); return off && (i => off('me', i)); }
  let n; if (!oneBall(r)) n = courseHcp(r.hcp ?? (r.status === 'live' ? hist().hcp : null), r, r.holesN, r.par);
  else n = teamHcp(r, r.team);
  return n == null ? null : i => G.strokesOn(n, si, i);
}
function tally(r) { // gross and net so far
  const L = r.holes.map((h, i) => [h, i]).filter(([h]) => h.score != null), off = netOf(r), gross = G.sum(L.map(([h]) => h.score)), par = G.sum(L.map(([h]) => h.par)), net = off ? gross - G.sum(L.map(([, i]) => off(i))) : null;
  return { n: L.length, gross, over: gross - par, net, netOver: net == null ? null : net - par };
}
function scoreHead(r, p) { // the running score at the top of every hole
  const best = r.game === 'best', k = tally(r), dm = duel(r) ? matchOf(r) : null, o = best ? bestHead(r) : dm?.thru ? matchHead(dm) : null, F = [...(o?.[2] ? [[o[0], o[1]]] : []), ...(k.n ? [[k.gross, `${k.net == null && !o?.[2] ? 'Score' : 'Gross'} ${sgn(k.over)}`], ...(k.net == null ? [] : [[k.net, `Net ${sgn(k.netOver)}`]])] : [])];
  if (r.game === 'stroke') { const L = ranked(r), at = L.find(x => x.p.id === 'me'); if (k.n && L.filter(x => x.k.n).length > 1) F.unshift([at.place, netLead(r) ? 'Net place' : 'Place']); }
  if (!F.length) return o ? `<div><b>${o[0]}</b><span>${o[1]}</span></div>` : `<div><b>${p || 'First tee'}</b><span>${p ? oneBall(r) ? 'Your average' : 'Expected score' : ''}</span></div>`;
  return `<div class="figs">${F.map(f => `<p><b>${f[0]}</b><span>${f[1]}</span></p>`).join('')}</div>`;
}
// Stroke play with others: everyone's own ball, side by side
function tallyOf(r, p) {
  if (p.id === 'me') return tally(r); const si = roundSi(r), n = playHcp(r, p), L = r.holes.map((h, i) => [h, i]).filter(([h]) => typeof ballAt(h, p.id) === 'number'), gross = G.sum(L.map(([h]) => ballAt(h, p.id))), par = G.sum(L.map(([h]) => h.par)), net = n == null || !si ? null : gross - G.sum(L.map(([, i]) => G.strokesOn(n, si, i)));
  return { n: L.length, gross, over: gross - par, net, netOver: net == null ? null : net - par };
}
const canNetLead = r => !!roundSi(r) && r.team.every(p => playHcp(r, p) != null), netLead = r => S.lead === 'net' && canNetLead(r);
function ranked(r) { // against par on the holes each has played, so players on different holes compare fairly
  const net = netLead(r), L = r.team.map(p => { const k = tallyOf(r, p); return { p, k, v: net ? k.netOver : k.over }; }).sort((a, b) => !b.k.n - !a.k.n ? !a.k.n - !b.k.n : a.v - b.v || b.k.n - a.k.n), on = L.filter(x => x.k.n);
  L.forEach(x => { const at = on.findIndex(y => y.v === x.v) + 1, tie = on.filter(y => y.v === x.v).length > 1; x.at = at; x.place = !x.k.n ? '–' : tie ? 'T' + at : at + (['st', 'nd', 'rd'][at - 1] || 'th'); }); return L;
}
function leaders(r, bare) {
  const net = netLead(r); return `${canNetLead(r) && !bare ? seg('lead', [['gross', 'Gross'], ['net', 'Net']], net ? 'net' : 'gross', 'Leaderboard') : ''}<div class="group lead"><p class="lbh" aria-hidden="true"><span>Pos</span><span>Player</span><span>${net ? 'Net' : 'To par'}</span></p>${ranked(r).map(({ p, k, v, place }) => `<button type="button" class="item" data-act="pcard" data-v="${esc(r.id)}|${esc(p.id)}"><i class="pl2">${place}</i>${av(r, p.id)}<span class="grow"><b>${esc(p.name)}</b><small>${k.n ? `${net ? k.net + ' net' : k.gross}, ${k.n === r.holesN ? 'finished' : `after ${k.n}`}` : 'Not started'}</small></span><span class="val big ${k.n && v < 0 ? 'rd' : ''}">${k.n ? sgn(v) : '–'}</span></button>`).join('')}</div>`;
}
function playerCard(rid, id) { // one player's whole card
  const r = round(rid), p = r?.team?.find(p => p.id === id); if (!p) return; const k = tallyOf(r, p), T = r.holes.map(h => id === 'me' ? h : h.ox?.[id] || {}), known = f => T.some(h => h[f] != null) ? G.sum(T.map(h => h[f] || 0)) : null, back = $('#card') || dlg.open && S.pcBack; S.pcBack = !!back;
  const half = (x, y, name) => { const H = r.holes.slice(x, y); if (!H.length) return ''; const V = H.map(h => ballAt(h, id)), n = V.filter(v => typeof v === 'number'); return `<h3>${name}<span>${n.length ? G.sum(n) : ''}</span></h3><div class="group sc9" style="--k:${H.length}"><div class="lb" aria-hidden="true"><small>Hole</small><small>Par</small><b>Score</b></div>${H.map((h, j) => `<div class="c9" role="img" aria-label="Hole ${absHole(r, x + j) + 1}, par ${h.par}${typeof V[j] === 'number' ? ', scored ' + V[j] : ''}"><small>${absHole(r, x + j) + 1}</small><small>${h.par}</small><b>${typeof V[j] === 'number' ? mark(V[j], h.par) : V[j] === 'x' ? '×' : '–'}</b></div>`).join('')}</div>`; };
  const facts = [[`Gross${k.n ? ' ' + sgn(k.over) : ''}`, k.n ? k.gross : null], k.net != null && [`Net${k.n ? ' ' + sgn(k.netOver) : ''}`, k.n ? k.net : null], known('putts') != null && ['Putts', known('putts')], known('putts') != null && ['Penalties', known('pen') || 0]].filter(Boolean);
  open(`${bar3(back ? '<button class="tbtn" data-act="card">Back</button>' : '<span></span>', esc(p.name), '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet" id="pcard" data-v="${esc(rid)}|${esc(id)}"><p class="foot2 mid">${[teeOf(r, id) ? esc(teeOf(r, id)) + ' tees' : '', p.hcp == null ? '' : 'handicap ' + f1(p.hcp)].filter(Boolean).join(', ')}</p><div class="group"><div class="tot4">${facts.map(([l, v]) => `<div><b>${v ?? '–'}</b><span>${l}</span></div>`).join('')}</div></div>${half(0, 9, r.nine === 'back' ? 'Back nine' : 'Front nine')}${half(9, 18, 'Back nine')}</div>`);
}
function offOf(r) { // shots each player gets, or null when playing without handicaps
  const si = r.net && roundSi(r); if (!si) return null; const C = Object.fromEntries(r.team.map(p => [p.id, playHcp(r, p) || 0])), low = r.team.some(p => p.side) ? Math.min(...Object.values(C)) : 0;
  const vs = r.team.some(p => p.side), N = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, vs ? Math.round(.9 * (c - low)) : Math.round(.85 * c)])); // USGA allowances for four-ball
  return (id, i) => G.strokesOn(N[id], si, i);
}
const shotsNote = (r, i, id) => { if (duel(r)) { const g = duelOff(r)?.('foe', i); return `<span>${g > 0 ? `They get ${g} shot${g === 1 ? '' : 's'} here` : '&nbsp;'}</span>`; } const st = r.game === 'stroke', n = st && roundSi(r) ? playHcp(r, r.team.find(p => p.id === id)) : null, g = st ? n == null ? 0 : G.strokesOn(n, roundSi(r), i) : offOf(r)?.(id, i); return `<span>${g > 0 ? `${esc(nameOf(r, id))} gets ${g} shot${g === 1 ? '' : 's'} here` : g < 0 ? `${esc(nameOf(r, id))} gives ${-g} here` : r.net || n != null ? 'No shots on this hole' : '&nbsp;'}</span>`; };
const versusTeam = r => r.team.some(p => p.side);
// Two teams in a scramble: r.team is yours, r.foes is theirs, and h.foe is what they made
const duel = r => r.game === 'scramble' && !!r.foes?.length, everyone = r => [...(r.team || []), ...(r.foes || [])], ours = r => names(r.team.map(p => p.id === 'me' ? p.name : p.name)), theirs = r => names(r.foes.map(p => p.name));
function duelOff(r) { // with handicaps, the higher team gets the difference
  const si = r.net && roundSi(r), a = si ? teamHcp(r, r.team) : null, b = si ? teamHcp(r, r.foes) : null; if (a == null || b == null) return null; return (id, i) => id === 'me' ? G.strokesOn(Math.max(0, a - b), si, i) : G.strokesOn(Math.max(0, b - a), si, i);
}
const duelAs = r => ({ holesN: r.holesN, team: [{ id: 'me', side: 0 }, { id: 'foe', side: 1 }], holes: r.holes.map(h => ({ score: h.score, o: { foe: h.foe ?? null } })) });
const matchOf = r => duel(r) ? G.match(duelAs(r), duelOff(r)) : r.game === 'best' && versusTeam(r) ? G.match(r, offOf(r)) : null;
const duelSum = (r, id) => { const L = r.holes.map(h => [id === 'me' ? h.score : h.foe, h.par]).filter(x => x[0] != null); return { n: L.length, sum: G.sum(L.map(x => x[0])), over: G.sum(L.map(x => x[0] - x[1])) }; };
const faces = (r, L, cls = '') => `<span class="pair">${L.map(p => av(r, p.id, cls)).join('')}</span>`;
const duelTable = r => `<div class="group gap duelt">${[['me', r.team, ours(r)], ['foe', r.foes, theirs(r)]].map(([id, L, n]) => { const t = duelSum(r, id); return `<div class="item">${faces(r, L)}<span class="grow"><b>${esc(n)}</b>${t.n ? `<small>${t.sum}, ${t.n === r.holesN ? 'finished' : `after ${t.n}`}</small>` : ''}</span><span class="val big ${t.n && t.over < 0 ? 'rd' : ''}">${t.n ? sgn(t.over) : '–'}</span></div>`; }).join('')}</div>`;
const matchHead = m => m.up === 0 ? ['Tied', 'Match', true] : m.over ? [m.text.replace(' & ', '&'), m.up > 0 ? 'Won' : 'Lost', true] : [`${Math.abs(m.up)} ${m.up > 0 ? 'up' : 'down'}`, 'Match', true];
const matchSays = m => m.up === 0 ? 'Match halved' : m.up > 0 ? `You won ${m.text}` : `You lost ${m.text.replace(' down', ' up')}`;
const duelGrid = r => { const off = duelOff(r), half = (x, y) => { const H = r.holes.slice(x, y); return !H.length ? '' : `<table class="card duelc" style="margin-top:14px"><thead><tr><th>Hole</th>${H.map((_, j) => `<th>${absHole(r, x + j) + 1}</th>`).join('')}</tr></thead><tbody>${[['me', 'You'], ['foe', 'Them']].map(([id, n]) => `<tr><td>${n}</td>${H.map((h, j) => { const A = h.score == null || h.foe == null ? null : (h.foe - (off?.('foe', x + j) || 0)) - (h.score - (off?.('me', x + j) || 0)), w = A && (id === 'me' ? A > 0 : A < 0); return `<td class="${w ? 'ct' : ''}">${(id === 'me' ? h.score : h.foe) ?? '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`; }; return half(0, 9) + half(9, 18); };
function duelResult(r) {
  const m = matchOf(r), a = duelSum(r, 'me'), b = duelSum(r, 'foe');
  return `<section class="band soft mid"><h1>${m.thru ? matchSays(m) : 'No match'}</h1><p style="font-size:18px;margin-top:6px">Against ${esc(theirs(r))}${a.n && a.n === b.n ? `. ${a.sum} to ${b.sum}` : ''}${r.net ? ', with handicaps' : ''}.</p><div style="text-align:left">${duelTable(r)}</div>${duelGrid(r)}<p class="small mut" style="margin-top:12px">Shaded holes are the ones each team won.</p></section>`;
}
function teamOver(r, side = 0) { const off = offOf(r), L = r.holes.map((h, i) => [G.bestOn(r, i, side, off)?.v, h.par]).filter(x => x[0] != null); return { n: L.length, over: G.sum(L.map(x => x[0] - x[1])), sum: G.sum(L.map(x => x[0])) }; }
function bestHead(r) { // [figure, label, whether any hole counts yet]
  const o = teamOver(r); if (!o.n) return ['First tee', 'Best ball' + (r.net ? ', with handicaps' : '')]; const m = versusTeam(r) && G.match(r, offOf(r)); if (!m || !m.thru) return [sgn(o.over), 'Team', true];
  return matchHead(m);
}
function whoRow(r, i, who) {
  if (duel(r)) { const h = r.holes[i], off = duelOff(r), v = (id, s) => s == null ? null : s - (off?.(id, i) || 0), A = v('me', h.score), B = v('foe', h.foe), chip = (id, L, s, win, g) => `<button data-act="who" data-v="${id}" data-k="who${id}" aria-pressed="${who === id}" class="${win ? 'win' : ''}" aria-label="${esc(names(L.map(p => p.name)))}, ${s ?? 'no score'}">${faces(r, L)}<span><b>${esc(L.map(p => p.name.split(' ')[0]).join(', '))}</b><small>${s ?? '–'}${g > 0 ? ' ' + '•'.repeat(g) : ''}</small></span></button>`; return `<div class="whos two">${chip('me', r.team, h.score, A != null && B != null && A < B, off?.('me', i))}<i class="vs2">v</i>${chip('foe', r.foes, h.foe, A != null && B != null && B < A, off?.('foe', i))}</div>`; }
  if (r.game === 'stroke') return `<div class="whos">${r.team.map(p => { const s = ballAt(r.holes[i], p.id), k = tallyOf(r, p); return `<button data-act="who" data-v="${esc(p.id)}" data-k="who${esc(p.id)}" aria-pressed="${p.id === who}" aria-label="${esc(p.name)}, ${s === 'x' ? 'picked up' : s ?? 'no score'} here, ${k.n ? sgn(k.over) + ' in all' : 'not started'}">${av(r, p.id)}<span><b>${esc(p.name.split(' ')[0])}</b><small>${s === 'x' ? 'Out' : s ?? '–'}${k.n ? `<em>${sgn(k.over)}</em>` : ''}</small></span></button>`; }).join('')}</div>`;
  const h = r.holes[i], off = offOf(r), A = G.bestOn(r, i, 0, off), B = G.bestOn(r, i, 1, off), one = p => { const s = ballAt(h, p.id), win = (p.side ? B : A)?.who.includes(p.id), g = off?.(p.id, i); return `<button data-act="who" data-v="${esc(p.id)}" data-k="who${esc(p.id)}" aria-pressed="${p.id === who}" class="${win ? 'win' : ''}">${av(r, p.id)}<span><b>${esc(p.name.split(' ')[0])}</b><small>${s === 'x' ? 'Out' : s ?? '–'}${g > 0 ? ' ' + '•'.repeat(g) : ''}</small></span></button>`; };
  const us = r.team.filter(p => !p.side), them = r.team.filter(p => p.side); return `<div class="whos">${us.map(one).join('')}${them.length ? `<i class="vs2">v</i>${them.map(one).join('')}` : ''}</div>`;
}
function otherBall(r, i, who) {
  if (duel(r)) return `<div class="board">${duelTable(r)}</div>`;
  if (r.game === 'stroke') return `<div class="board">${leaders(r, true)}</div>`;
  return `${r.live ? `<button class="btn out" data-act="pcard" data-v="${esc(r.id)}|${esc(who)}">${esc(nameOf(r, who))}’s scorecard</button>` : `<button class="btn out" data-act="score" data-v="x" data-k="scorex" aria-pressed="${r.holes[i].o?.[who] === 'x'}">Picked up</button>`}<div class="board">${teamTable(r)}</div>`;
}
const counts = (r, id) => { const p = r.team.find(p => p.id === id), off = offOf(r); return r.holes.filter((_, i) => G.bestOn(r, i, p.side || 0, off)?.who.includes(id)).length; };
function teamTable(r) {
  if (oneBall(r)) return Object.keys(G.shotsUsed([r])).length ? `<h3>${r.game === 'alt' ? 'Who hit what' : 'Whose shots you used'}</h3>${shotSplit(r)}` : '';
  const off = offOf(r); return `<div class="group gap">${r.team.map(p => { const L = r.holes.filter(h => typeof ballAt(h, p.id) === 'number'), c = r.team.filter(x => (x.side || 0) === (p.side || 0)).length > 1 ? counts(r, p.id) : null, sub = c == null ? p.side ? 'Against you' : '' : c ? `Counted on ${c} hole${c === 1 ? '' : 's'}` : r.status === 'done' ? 'Didn’t count on a hole' : 'Not counted yet', net = off && L.length ? `Net ${sgn(G.sum(r.holes.map((h, i) => typeof ballAt(h, p.id) === 'number' ? ballAt(h, p.id) - h.par - off(p.id, i) : 0)))}` : ''; return `<div class="item">${av(r, p.id)}<span class="grow"><b>${esc(p.name)}</b>${sub || net ? `<small>${[net, net ? sub[0]?.toLowerCase() + sub.slice(1) : sub].filter(x => x && x !== 'undefined').join(', ')}</small>` : ''}</span><span class="val big">${L.length ? sgn(G.sum(L.map(h => ballAt(h, p.id) - h.par))) : '–'}</span></div>`; }).join('')}</div>`;
}
const cardCell = (r, i) => { const h = r.holes[i]; if (r.game === 'best') { const b = G.bestOn(r, i, 0, offOf(r)); return { s: b?.v, who: b?.who[0] }; } return { s: h.score, who: h.by?.[0] }; };
function bestResult(r) {
  const o = teamOver(r), m = versusTeam(r) && G.match(r, offOf(r)), vs = m && m.thru, them = r.team.filter(p => p.side).map(p => p.name), us = r.team.filter(p => !p.side);
  const top = us.map(p => [p, counts(r, p.id)]).sort((a, b) => b[1] - a[1])[0], half = (x, y) => { const H = r.holes.slice(x, y); return !H.length ? '' : `<table class="card" style="margin-top:14px"><thead><tr><th>Hole</th>${H.map((_, j) => `<th>${absHole(r, x + j) + 1}</th>`).join('')}</tr></thead><tbody>${r.team.map(p => `<tr><td>${av(r, p.id, 'xs')}</td>${H.map((h, j) => { const s = ballAt(h, p.id), w = G.bestOn(r, x + j, p.side || 0, offOf(r))?.who.includes(p.id); return `<td class="${w ? 'ct' : ''}">${s === 'x' ? '×' : s ?? '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`; };
  return `<section class="band soft mid"><h1>${vs ? m.up === 0 ? 'Match halved' : m.up > 0 ? `You won ${m.text}` : `You lost ${m.text}` : `Team ${o.sum || '–'}`}</h1><p style="font-size:18px;margin-top:6px">${vs ? `Against ${esc(names(them))}${us.length > 1 ? `. Best ball ${o.sum}, ${sgn(o.over)}` : ''}` : `${o.over ? sgn(o.over) + " against par" : "Even with par"}${o.n < r.holesN ? ` after ${o.n} holes` : ''}`}${r.net ? ', with handicaps' : ''}.${us.length > 1 && top[1] ? ` ${top[0].id === 'me' ? 'Your ball' : esc(top[0].name) + '’s ball'} counted most, on ${top[1]} holes.` : ''}</p>
  <div style="text-align:left">${teamTable(r)}</div>${half(0, 9)}${half(9, 18)}<p class="small mut" style="margin-top:12px">Shaded scores are the ones that counted.</p></section>`;
}
function teamInsights(L) {
  const X = L.filter(r => r.game === 'scramble' && G.played(r).length), B = L.filter(r => r.game === 'best'), per18 = R => { const t = R.map(G.totals); return G.sum(t.map(x => x.over)) / G.sum(t.map(x => x.n)) * 18; }, holes = R => G.sum(R.map(r => G.totals(r).n)), enough = R => holes(R) >= 9, avg = R => enough(R) ? sgn(per18(R), 1) : '–',
    played = R => enough(R) ? `${R.length} round${R.length === 1 ? '' : 's'}` : `${holes(R)} hole${holes(R) === 1 ? '' : 's'} so far`, mates = by => `<ul class="rows">${Object.values(by).sort((a, b) => enough(b.R) - enough(a.R) || per18(a.R) - per18(b.R)).map(b => `<li class="prow"><span><b>${esc(b.name)}</b><small>${played(b.R)}</small></span><span class="vs">${avg(b.R)}</span></li>`).join('')}</ul>`; let out = '';
  if (X.length) { const u = G.shotsUsed(X), all = Object.values(u), me = u.me || {}, kinds = [['tee', 'Drives'], ['app', 'Approaches'], ['chip', 'Chips'], ['putt', 'Putts'], ['holed', 'Holed it']], share = f => { const n = G.sum(all.map(x => x[f])); return n ? (me[f] || 0) / n : null; }, even = G.mean(X.map(r => 1 / r.team.length)), by = {};
    X.forEach(r => r.team.slice(1).forEach(p => { const b = by[p.id] ||= { name: p.name, R: [] }; b.name = p.name; b.R.push(r); }));
    out += `<section class="ic"><h2>Scrambles</h2><div class="duo3"><div class="big1"><span>Average for 18 holes</span><b>${avg(X)}</b><p>${enough(X) ? played(X) : 'Shows after 9 holes'}</p></div>${ring(share('n'), even, 'Your shots used', `Even share ${pct(even)}`)}</div>
    ${all.length ? `<hr><h3>Where your team uses you</h3><div class="bars">${kinds.filter(k => share(k[0]) != null).map(([f, n]) => bar(n, share(f), 1, pct(share(f)), even)).join('')}</div><p class="foot1">The marks show an even share.</p>` : ''}</section>
    <section class="ic"><h2>Your scramble partners</h2>${mates(by)}</section>`; }
  const A = L.filter(r => r.game === 'alt' && G.played(r).length);
  if (A.length) { const by = {}; A.forEach(r => { const p = r.team[1], b = by[p.id] ||= { name: p.name, R: [] }; b.name = p.name; b.R.push(r); });
    out += `<section class="ic"><h2>Alternate shot</h2><div class="big1"><span>Average for 18 holes</span><b>${avg(A)}</b><p>${enough(A) ? played(A) : 'Shows after 9 holes'}</p></div><hr><h3>Your partners</h3>${mates(by)}</section>`; }
  if (B.length) { const V = B.filter(versusTeam).map(r => G.match(r, offOf(r))).filter(m => m.thru), P = B.filter(r => r.team.filter(p => !p.side).length > 1), ho = P.map(r => [counts(r, 'me'), teamOver(r).n]).filter(x => x[1]), rec = [['Won', V.filter(m => m.up > 0).length, C4[0]], ['Halved', V.filter(m => !m.up).length, C4[1]], ['Lost', V.filter(m => m.up < 0).length, C4[3]]];
    if (V.length || ho.length) out += `<section class="ic"><h2>Best ball</h2>${V.length ? `<div class="sbar" aria-hidden="true">${rec.map(([, n, c]) => n ? `<i style="flex:${n};background:${c}"></i>` : '').join('')}</div>${trio(rec.map(([l, n, c]) => [`<u style="background:${c}"></u>${l}`, n]))}` : ''}${ho.length ? `${V.length ? '<hr>' : ''}<div class="rings one">${ring(G.sum(ho.map(x => x[0])) / G.sum(ho.map(x => x[1])), null, 'Your ball counted', 'of holes with a partner')}</div>` : ''}</section>`; }
  return out;
}

// ---- Live rounds: everyone scores on their own phone
// Each phone keeps its own copy of the round, so stats stay private. Only what the others need is shared.
const bare = f => { if (profile().name) return f(); S.named = f; open(`<form id="nmf">${bar3('<button type="button" class="tbtn" data-act="close">Cancel</button>', 'Your name', '<button class="tbtn strong">Next</button>')}<div class="sheet"><div class="group"><label class="item" for="nm"><span class="grow"><b>Name</b></span><input id="nm" class="inl" style="width:190px" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="First name"></label></div><p id="nmerr" class="foot2" role="alert">The other players will see this.</p></div></form>`, '#nm'); };
const myHcp = () => { const h = hist().hcp; return h == null ? null : Math.round(h * 10) / 10; };
const liveBlock = (s, c) => `<div>${s.game === 'scramble' ? `<div class="group soft"><label class="item" for="sdrives">Drives needed from each player<select id="sdrives">${[0, 1, 2, 3, 4].map(n => `<option value="${n}" ${s.drives === n ? 'selected' : ''}>${n || 'None'}</option>`).join('')}</select></label>${s.vs && c?.si ? `<button type="button" class="item" data-act="net" data-k="net" role="switch" aria-checked="${!!s.net}"><span class="grow">Use handicaps</span><i class="sw"></i></button>` : ''}</div>` : s.game === 'best' && c?.si ? `<div class="group soft"><button type="button" class="item" data-act="net" data-k="net" role="switch" aria-checked="${!!s.net}"><span class="grow">Use handicaps</span><i class="sw"></i></button></div>` : ''}<button type="button" class="link ctr" data-act="rules" data-v="${s.game}">${GAMES[s.game]} rules</button></div>`;
const setLobby = id => { S.lobby = id; S.game = null; Cloud.save('golf.lobby.' + Cloud.uid, id); Cloud.live.watch(id || tracked()); };
const tracked = () => S.lobby || rounds().filter(r => r.live && (r.status === 'live' || Date.now() - r.created < 432e5)).sort((a, b) => b.created - a.created)[0]?.live || null;
function invite(s, c, game) {
  if (live()) return resolveLive();
  bare(async () => {
    if (dlg.open) dlg.close(); const b = $('#setup .btn.go'); if (b) { b.disabled = true; b.textContent = 'Setting up'; }
    try { const { hx, ...course } = c, g = await Cloud.live.create({ game, course, nine: courseN(c) === 18 ? s.nine : 'all', vs: game === 'scramble' && !!s.vs, net: !!((game === 'best' || game === 'scramble' && s.vs) && s.net && c.si), drives: game === 'scramble' ? s.drives : 0 }, profile().name, myHcp());
      setProfile({ game: s.game, group: !!s.group, vs: !!s.vs, phones: 'all', drives: s.drives, net: s.net }); S.setup = null; setLobby(g.id); toLobby();
    } catch (e) { const el = $('#serr'); if (el) el.textContent = why(e); if (b?.isConnected) { b.disabled = false; b.textContent = 'Invite players'; } }
  });
}
function joinSheet(msg = '') {
  open(`<form id="jf">${bar3('<button type="button" class="tbtn" data-act="close">Cancel</button>', 'Join a round', '<span></span>')}<div class="sheet"><div class="group"><label class="item" for="jc"><input id="jc" class="full codein" maxlength="7" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Round code" placeholder="Round code"></label></div><p id="jerr" class="foot2 mid" role="alert">${esc(msg)}</p><button class="btn go wide" id="jgo">Join</button></div></form>`, '#jc');
}
function join(code) {
  code = String(code).replace(/[^a-z0-9]/gi, '').toUpperCase(); if (code.length !== 6) return $('#jerr') ? void ($('#jerr').textContent = 'The code has six letters and numbers.') : joinSheet();
  bare(async () => {
    const say = t => { if ($('#jerr')) { $('#jerr').textContent = t; $('#jgo').disabled = false; } else joinSheet(t); }; if ($('#jgo')) $('#jgo').disabled = true;
    try { const g = await Cloud.live.join(code, profile().name, myHcp()); if (round('g' + g.id)) { S.editing = 'g' + g.id; return go('play'); } if (live()) { if (g.status === 'lobby') Cloud.live.leave(g.id).catch(() => {}); if (dlg.open) dlg.close(); return resolveLive(); }
      const c = g.setup.course, last = courses().find(x => x.id === c.id)?.tee || rounds().filter(x => x.courseId === c.id && x.tee).sort((a, b) => b.created - a.created)[0]?.tee; if (g.status === 'lobby' && last && !same(last, c.tee) && teesOf(c).some(t => same(t.name, last))) await Cloud.live.tee(g.id, last).catch(() => {}); // the tees you played here last time
      setLobby(g.id); toLobby();
    } catch (e) { say(why(e)); }
  });
}
const toLobby = () => { if (location.hash === '#home') { render(true); return lobby(); } addEventListener('hashchange', () => setTimeout(lobby), { once: true }); location.hash = 'home'; }; // changing page closes any open sheet
const inviteUrl = () => location.origin + location.pathname + '#join-' + S.game.code;
function lobbyTee(id, tee) {
  const d = S.game, me = d?.players.find(p => p.user_id === id); if (!me) return; const was = me.tee; me.tee = tee; document.activeElement?.blur(); lobby();
  Cloud.live.tee(d.id, tee, id).catch(e => { me.tee = was; lobby(); if ($('#lerr')) $('#lerr').textContent = why(e); });
}
function lobby() { // who's in, before the first tee
  const d = S.game, me = Cloud.uid; if (!d) return open(`${bar3('<span></span>', 'Your round', '<button class="tbtn strong" data-act="close">Close</button>')}<div class="sheet" id="lobby"><p class="state"><i class="spin"></i>Loading</p></div>`), dlg.classList.add('short'), Cloud.live.look();
  S.ex = { c: d.setup.course, nine: d.setup.nine || 'all' }; wxFetch(d.setup.course); const LT = teesOf(d.setup.course), lt = p => p.tee && LT.find(t => same(t.name, p.tee))?.name || d.setup.course.tee, host = d.host === me, P = [...d.players].sort((a, b) => (b.user_id === me) - (a.user_id === me)), T = P.map(p => ({ id: p.user_id === me ? 'me' : p.user_id, name: p.name })), my = P[0]?.side || 0, boss = P.find(p => p.user_id === d.host), alt = d.setup.game === 'alt', first = S.firstId && P.some(p => p.user_id === S.firstId) ? S.firstId : d.host, kept = dlg.open && $('#lobby') ? document.activeElement?.dataset?.k : null;
  const html = `${bar3('<button class="tbtn" data-act="lvlobby">Leave</button>', GAMES[d.setup.game], '<button class="tbtn strong" data-act="close">Close</button>')}<div class="sheet" id="lobby"><p class="foot2 mid">${esc(d.setup.course.name)}</p><div class="code"><span>Round code</span><b aria-label="Round code ${d.code.split('').join(' ')}">${d.code.slice(0, 3)}<i></i>${d.code.slice(3)}</b><button class="btn wide ${P.length < 2 ? 'go' : ''}" data-act="share" data-k="share">Send invite link</button></div>
  <div class="group gap texp">${P.map((p, k) => `<label class="item duo">${face(T, k)}<span><b>${esc(p.name)}</b>${p.hcp == null ? '' : `<small>Handicap ${f1(p.hcp)}</small>`}${exTag(lt(p), p.hcp, p.user_id === me)}</span>${LT.length > 1 ? `<select data-ltee="${esc(p.user_id)}" data-k="lt${esc(p.user_id)}" aria-label="${esc(p.name)}’s tees">${teeOpts(LT, lt(p))}</select>` : ''}</label>`).join('')}</div>
  ${(d.setup.game === 'best' || d.setup.vs === true) && P.length > 1 ? `<h3 class="mid gap2">Teams</h3><div class="group">${P.slice(1).map((p, k) => `<div class="item"><span class="grow pl">${face(T, k + 1)}<b>${esc(p.name)}</b></span>${host ? `<button class="sidebtn" data-act="lside" data-v="${esc(p.user_id)}" data-k="ls${esc(p.user_id)}">${p.side !== my ? 'Against you' : 'With you'}</button>` : `<span class="val">${p.side !== my ? 'Against you' : 'With you'}</span>`}</div>`).join('')}</div>` : ''}
  ${host && alt && P.length > 1 ? `<h3 class="mid gap2">Tees off on odd holes</h3>${seg('lfirst', P.map(p => [esc(p.user_id), esc(p.name)]), first, 'Tees off on odd holes')}` : ''}
  ${host ? P.length < 2 ? '<p class="state" role="status">Players show up here as they join</p>' : '<button class="btn go wide gap2" data-act="livego" data-k="livego">Tee off</button>' : `<p class="state" role="status">Waiting for ${esc(boss?.name || 'the host')} to tee off</p>`}<p id="lerr" class="foot2 mid" role="alert"></p></div>`;
  if (dlg.open && $('#lobby')) { if (S.lobbyHtml === html || document.activeElement?.dataset?.ltee) return; dlg.innerHTML = html; if (kept) $(`[data-k="${CSS.escape(kept)}"]`, dlg)?.focus({ preventScroll: true }); } else open(html); dlg.classList.add('short'); S.lobbyHtml = html;
}
// In a live round you stay on your hole when the others go ahead; the top bar says so and takes you there
function movedOn(r, i, best) {
  const h = r.holes[i], T = r.team.filter(p => p.id !== 'me'), over = best ? r.team.every(p => ballAt(h, p.id) != null) : h.score != null, seen = Cloud?.live.at || {};
  const on = p => seen[p.id] ?? (best ? r.holes.findLastIndex(q => ballAt(q, p.id) != null) : -1), ahead = T.filter(p => on(p) > i); let to = -1, who = '';
  if (ahead.length) { const n = {}; ahead.forEach(p => { n[on(p)] = (n[on(p)] || 0) + 1; }); to = +Object.entries(n).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; const L = ahead.filter(p => on(p) === to).map(p => esc(p.name)); who = L.length === 1 ? `${L[0]} is` : L.length === T.length && L.length > 2 ? 'Everyone else is' : L.length === 2 && L.join('').length < 13 ? `${L[0]} and ${L[1]} are` : `${L.length} players are`; }
  else if (!best) { to = r.holes.findLastIndex(q => q.score != null); if (to > i) who = 'Your group is'; }
  if (!who || to <= i || !over && !(best && h.score == null)) return null; const no = holeNo(r, to), at = `${who} on hole ${no}`;
  return over ? { to, no, top: `Hole ${holeNo(r, i)} is done`, sub: at } : { to, no, top: at, sub: 'Add your score here first' };
}
// What other phones send is checked before it is used
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : null, SHARED = ['score', 'putts', 'pen', 'pens', 'at', 'gimme', 'by'];
function cleanShared(d, ids) {
  const o = {}; for (const k of ['score', 'putts']) if (k in d) o[k] = int(d[k], k === 'score' ? 1 : 0, 20); if ('pen' in d) o.pen = int(d.pen, 0, 20) || 0;
  if ('pens' in d) o.pens = d.pens && typeof d.pens === 'object' ? Object.fromEntries(Object.keys(PENS).filter(k => int(d.pens[k], 1, 20)).map(k => [k, d.pens[k]])) : null;
  if ('at' in d) o.at = d.at && typeof d.at === 'object' ? Object.fromEntries(Object.entries(d.at).filter(([k, v]) => /^(tee|mid|app|chip|putt)\d$/.test(k) && Array.isArray(v) && v.length === 2 && v.every(n => int(n, -2000, 3000) != null)).slice(0, 20)) : null;
  if ('gimme' in d) o.gimme = d.gimme === true || null; if ('by' in d) o.by = Array.isArray(d.by) ? d.by.slice(0, 20).map(x => x === Cloud.uid ? 'me' : ids.has(x) ? x : null) : null; return o;
}
function cleanSetup(s) {
  const x = s?.course || {}, c = cleanCourse({ ...x, location: x.loc, source: x.src, holes: x.pars?.length }); if (!c?.pars || !GAMES[s.game]) return null; const n = c.n, L = (a, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => int(v, lo, hi) != null) ? a : null;
  c.tees.forEach(t => { const h = L(x.tees.find(q => q?.name === t.name)?.holes, 50, 750); if (h) t.holes = h; });
  return { game: s.game, vs: s.game === 'scramble' && s.vs === true, nine: n === 18 && ['front', 'back'].includes(s.nine) ? s.nine : 'all', net: s.net === true, drives: int(s.drives, 0, 4) || 0, first: s.first, course: { id: /^[\w-]{1,40}$/.test(x.id) ? x.id : uid('c'), name: c.name, loc: c.loc, src: c.src, pars: c.pars, tees: c.tees, tee: txt(x.tee, 30), rating: rate(x.rating, 25, 85) || G.sum(c.pars), slope: Math.round(rate(x.slope, 55, 155) || 113), guessed: !!x.guessed, ...(L(x.si, 1, 18) ? { si: x.si } : {}), ...(rate(x.lat, -90, 90) != null && rate(x.lon, -180, 180) != null ? { lat: +x.lat, lon: +x.lon } : {}) } };
}
function startLive(d) { // the host teed off: make this phone's copy of the round
  const s = cleanSetup(d.setup), me = d.players.find(p => p.user_id === Cloud.uid); setLobby(null); if (dlg.open) dlg.close(); if (!s || !me) return toast('That round couldn’t be opened');
  if (!courses().some(c => c.id === s.course.id)) put('courses', s.course);
  const own = teesOf(s.course).find(t => same(t.name, me.tee)), r = newRound(own ? { ...s.course, tee: own.name, rating: own.rating, slope: own.slope } : s.course, s.nine, today()), holes = r.pars.map(newHole); delete r.pars; const N = p => ({ id: p.user_id, name: txt(p.name, 24) || 'Player', hcp: rate(p.hcp ?? NaN, -10, 54), side: p.side === me.side ? 0 : 1, ...teeFit(s.course, r, p.tee) });
  const team = [{ ...N(me), id: 'me', side: 0 }, ...d.players.filter(p => p !== me).map(N).sort((a, b) => a.side - b.side)];
  Object.assign(r, { id: 'g' + d.id, live: d.id, game: s.game, team, status: 'live', holes, start: r.created, last: r.created }, s.game === 'alt' ? { first: s.first === Cloud.uid ? 'me' : team[1].id } : s.game === 'scramble' ? { drives: s.drives, ...(s.vs ? { side: me.side ? 1 : 0, net: s.net, foes: team.filter(p => p.side), team: team.filter(p => !p.side) } : {}) } : { net: s.net });
  setProfile({ ...(s.game === 'stroke' ? { game: 'solo', group: true } : { game: s.game }), phones: 'all' }); if (s.game === 'stroke') r.hcp = team[0].hcp; S.editing = null; teeOff(r, s.course); Cloud.live.watch(d.id); mergeLive(d);
}
function scoreFor(r, h, id, n) { // another player's score, entered here; their putts and penalties still have to fit inside it
  const p = { score: n }, x = h.ox?.[id]; if (x && n != null) { if (x.putts != null && x.putts >= n) p.putts = null; if (x.pen) p.pen = Math.min(x.pen, Math.max(0, n - (p.putts === null ? 0 : x.putts || 0) - 1)); h.ox = { ...h.ox, [id]: { ...x, ...('putts' in p ? { putts: null } : {}), ...('pen' in p ? { pen: p.pen } : {}) } }; }
  Cloud.live.send(r.live, absHole(r, S.hole), p, id);
}
function sendHole(r, i, was) {
  const h = r.holes[i], p = {}; for (const k of r.game === 'stroke' ? ['score', 'putts', 'pen'] : r.game === 'best' ? ['score'] : r.game === 'alt' ? SHARED.slice(0, -1) : SHARED) if (JSON.stringify(h[k] ?? null) !== JSON.stringify(was[k] ?? null)) p[k] = k === 'by' ? h.by?.map(x => x === 'me' ? Cloud.uid : x) ?? null : h[k] ?? null;
  if (Object.keys(p).length) Cloud.live.send(r.live, absHole(r, i), p);
}
function mergeLive(d) { // other phones' scores into this one, leaving alone anything still on its way out
  const r = round('g' + d.id); if (!r) return; const was = JSON.stringify(r), ids = new Set(r.team.map(p => p.id));
  for (const q of d.holes) { const i = q.hole - (r.nine === 'back' ? 9 : 0), h = r.holes[i]; if (!h || !q.data) continue;
    if (ownBall(r)) {
      const me = q.ball === Cloud.uid; if (!me && !ids.has(q.ball)) continue; const out = Cloud.live.waiting(r.live, q.hole, me ? null : q.ball), got = {}; for (const k of r.game === 'stroke' ? ['score', 'putts', 'pen'] : ['score']) if (k in q.data && !(k in out)) got[k] = int(q.data[k], k === 'score' ? 1 : 0, 20);
      if (me) { if ('pen' in got) got.pen ||= 0; if (Object.keys(got).some(k => (h[k] ?? null) !== got[k])) { Object.assign(h, got); tidy(h); } } // someone else may have entered it
      else { const { score, ...x } = got; if ('score' in got) h.o = { ...h.o, [q.ball]: score }; if (r.game === 'stroke') h.ox = { ...h.ox, [q.ball]: { putts: null, pen: null, ...h.ox?.[q.ball], ...x } }; } continue;
    }
    if (r.side != null && q.ball !== 'team' + r.side) { if (r.foes?.length && 'score' in q.data && !('score' in Cloud.live.waiting(r.live, q.hole, r.foes[0].id))) h.foe = int(q.data.score, 1, 20); continue; }
    const mineToo = Cloud.live.waiting(r.live, q.hole), o = cleanShared(q.data, ids); for (const k of Object.keys(o)) if (!(k in mineToo)) h[k] = o[k]; if (r.game === 'alt') h.by = h.score == null ? null : altBy(r, i);
  }
  for (const q of d.players) { const me = q.user_id === Cloud.uid, id = me ? 'me' : q.user_id; if (r.teeSend?.[id] || !me && !everyone(r).some(p => p.id === id)) continue; putTee(r, id, q.tee || d.setup.course?.tee); }
  if (r.teeSend) sendTee(r.id);
  if (JSON.stringify(r) !== was) { put('rounds', r); refresh(); if (dlg.open && $('#card') && cur()?.id === r.id && document.activeElement?.tagName !== 'SELECT') recard(); const pc = dlg.open ? $('#pcard')?.dataset.v : null; if (pc?.startsWith(r.id + '|')) { const y = dlg.scrollTop; playerCard(...pc.split('|')); dlg.scrollTop = y; } }
}
if (Cloud?.uid) {
  S.lobby = Cloud.load('golf.lobby.' + Cloud.uid, null);
  Cloud.live.onmove = () => { if (view() === 'play' && !S.forceSetup) refresh(); };
  startPic(); addEventListener('online', () => PICS.due && sendPic());
  Cloud.live.onchange = (id, d) => {
    if (d) pullPics(id, d.players.map(p => p.user_id));
    if (id === S.lobby) { if (!d || !d.players.some(p => p.user_id === Cloud.uid)) { setLobby(null); if ($('#lobby')) dlg.close(); render(); return toast('That round was called off'); }
      if (Store.state === 'loading') return; if (d.status === 'live') return round('g' + d.id) ? setLobby(null) : startLive(d); S.game = d; if (dlg.open && $('#lobby')) lobby(); return; }
    if (d) mergeLive(d);
  };
}
const CODE = /^#join-([A-Za-z0-9]{6})$/;
const linkIn = () => { const m = Cloud && location.hash.match(CODE); if (m) { Cloud.save('golf.join', m[1].toUpperCase()); history.replaceState(null, '', location.pathname + '#home'); } };
linkIn(); addEventListener('hashchange', linkIn); // before the page's own listener, so an invite opens on the front page
function liveTick() { // after each draw
  if (!Cloud?.uid || Store.state === 'loading') return; Cloud.live.watch(tracked()); if (Store.state === 'ready' && profile().mates) setProfile({ mates: null, picks: null, mate: null });
  const code = Cloud.load('golf.join', null); if (code && Store.state === 'ready' && !fresh()) { Cloud.save('golf.join', null); setTimeout(() => join(code)); }
}
// Signing in
const phoneOf = v => { const d = v.replace(/\D/g, ''); return v.trim()[0] === '+' ? d.length >= 8 && d.length <= 15 ? '+' + d : null : d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : null; }; // US and Canada unless it starts with +
const niceNo = p => p.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');
function signIn() {
  const page = (id, h, p, body, go, swap) => `<section class="auth"><div class="shot"></div><form id="${id}" novalidate><h1 class="mark"><img src="mark.svg" alt="" width="108" height="108"><span>Bay Hill<br>Scramble</span></h1><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}<div class="wf">${body}</div><p id="welerr" role="alert"></p><button class="btn go" id="ago">${go}</button>${swap}</form></section>`;
  if (Cloud.texts) return S.texted ? page('codef', 'Enter your code', `Sent to ${esc(niceNo(S.texted))}`, '<label for="ac">Code<input id="ac" class="otp" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code"></label>', 'Sign in', '<button type="button" class="swap" data-act="resend">Send a new code</button><button type="button" class="swap" data-act="renumber">Use a different number</button>')
    : page('phonef', 'Sign in', Cloud.load('golf.join', null) ? 'Then you’ll join the round.' : '', `<label for="at">Mobile number<input id="at" type="tel" inputmode="tel" maxlength="24" autocomplete="tel" value="${esc(S.typed)}"></label>`, 'Text me a code', '');
  const inv = Cloud.load('golf.join', null), make = S.door === 'new';
  if (!S.door) return `<section class="auth"><div class="shot"></div><div class="doors"><h1 class="mark"><img src="mark.svg" alt="" width="108" height="108"><span>Bay Hill<br>Scramble</span></h1>${inv ? '<p>You’re invited to a round.</p>' : ''}<button class="btn go" data-act="door" data-v="new">Create account</button><button class="btn glass" data-act="door" data-v="in">Log in</button></div></section>`;
  return `<section class="auth in"><div class="shot"></div><button type="button" class="doorback" data-act="door" data-v=""><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>Back</button><form id="authf" novalidate><h1>${make ? 'Create account' : 'Log in'}</h1><div class="wf"><label for="ae">Email<input id="ae" type="email" inputmode="email" maxlength="200" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(S.typedE || '')}"></label><label for="ap">Password<input id="ap" type="password" maxlength="72" ${make ? 'placeholder="At least 8 characters" ' : ''}autocomplete="${make ? 'new-password' : 'current-password'}"></label></div><p id="welerr" role="alert"></p><button class="btn go" id="ago">${make ? 'Create account' : 'Log in'}</button></form></section>`;
}
const working = async (label, f) => { const b = $('#ago'), t = b.textContent; $('#welerr').textContent = ''; b.disabled = true; b.textContent = label; const bad = await f(); if (b.isConnected) { b.disabled = false; b.textContent = t; } if (bad && $('#welerr')) $('#welerr').textContent = bad; return !bad; };
async function sendCode() {
  const n = phoneOf($('#at').value); S.typed = $('#at').value; if (!n) return void ($('#welerr').textContent = 'Enter your mobile number, area code first.');
  if (await working('Sending', () => Cloud.text(n))) { S.texted = n; render(); $('#ac').focus(); }
}
async function useCode() {
  const v = $('#ac').value.replace(/\D/g, ''); if (v.length !== 6) return void ($('#welerr').textContent = 'The code has six numbers.'); if ($('#ago').disabled) return;
  if (await working('One moment', () => Cloud.code(S.texted, v))) location.reload();
}
async function enter() {
  const e = $('#ae').value.trim(), p = $('#ap').value, say = t => { $('#welerr').textContent = t; }, b = $('#ago'), t = b.textContent;
  if (!/^\S+@\S+\.\S+$/.test(e)) return say('Enter your email address.'); const make = S.door === 'new'; if (make ? p.length < 8 : !p) return say(make ? 'Use at least 8 characters for your password.' : 'Enter your password.');
  say(''); b.disabled = true; b.textContent = 'One moment'; const bad = await Cloud.enter(make, e, p); if (!bad) { Cloud.save('golf.known', true); return location.reload(); } b.disabled = false; b.textContent = t; say(bad);
}

// ---- Dialogs
const open = (html, type) => { // type: the field to start typing in. That sheet sits at the top, clear of the keyboard, so the phone has no reason to move the page
  S.ctl?.abort(); dlg.classList.remove('short', 'viewer', 'typing'); dlg.classList.toggle('typing', !!type); dlg.innerHTML = html; if (!dlg.open) S.y = scrollY;
  const f = type ? $(type, dlg) : $('#fq', dlg) || $('h2', dlg); if (f) { if (!type && !f.id) f.tabIndex = -1; f.autofocus = true; } // otherwise the title, so the keyboard stays down
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; f?.focus({ preventScroll: true }); hold();
};
// The page behind a sheet stays exactly where it was
const typingIn = () => dlg.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !dlg.classList.contains('typing');
const hold = () => { if (dlg.open && S.y != null && Math.abs(scrollY - S.y) > 1 && !typingIn()) scrollTo(0, S.y); };
addEventListener('scroll', hold, { passive: true }); dlg.addEventListener('focusout', () => setTimeout(hold, 60));
dlg.addEventListener('close', () => { const y = S.y; S.y = null; if (y != null && !dlg.open && Math.abs(scrollY - y) > 1) scrollTo(0, y); });
const ask = (t, b, acts) => { open(`<h2 class="mid">${esc(t)}</h2><p class="mid" style="margin:10px 0 18px">${esc(b)}</p><div class="acts">${acts.map((a, i) => `<button class="btn ${i ? '' : 'go'}" data-i="${i}">${esc(a[0])}</button>`).join('')}<button class="btn" data-act="close">Cancel</button></div>`); dlg.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { dlg.close(); acts[b.dataset.i][1](); }); };
const chev = '<svg class="chev" viewBox="0 0 8 14" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';
const bar3 = (left, title, right) => `<header class="bar3">${left}<h2>${title}</h2>${right}</header>`;
const DOT = { black: '#1d2321', blue: '#2b66b1', white: '#fff', yellow: '#e8bf3f', gold: '#d6a93a', red: '#cf352a', green: '#2f8a4a', silver: '#b4bdc1', orange: '#e07b2c', purple: '#6d4aa0', bronze: '#a5713c', gray: '#8b9490', grey: '#8b9490', copper: '#b06a3b' };
const dot = n => { const c = (String(n).toLowerCase().match(/[a-z]+/g) || []).map(w => DOT[w]).filter(Boolean); return `<i class="dotc" style="background:${c.length > 1 ? `linear-gradient(90deg,${c[0]} 50%,${c[1]} 50%)` : c[0] || '#9fb0a6'}"></i>`; };
const teeRow = (t, a, on) => `<button type="button" class="item" ${a} ${on == null ? '' : `aria-pressed="${on}"`}>${dot(t.name)}<span class="grow"><b>${esc(t.name)}</b>${t.yards ? `<small>${t.yards.toLocaleString()} yards</small>` : ''}</span><span class="val">${t.rating ? t.rating.toFixed(1) : '–'} / ${t.slope ?? '–'}</span>${on == null ? '' : `<svg class="tick" viewBox="0 0 16 12" aria-hidden="true"><path d="M1.500 6l4.500 4.500L14.500 1.500"/></svg>`}</button>`;
const leave = () => { if (S.back === 'card') { S.back = false; cardSheet(); dlg.scrollTop = S.cardY || 0; } else if (S.back) { S.back = false; settings(); } else dlg.close(); };
const courseItems = () => `<div class="group">${courses().map(c => `<button class="item" data-act="course1" data-v="${esc(c.id)}">${dot(c.tee)}<span class="grow"><b>${esc(c.name)}</b><small>${c.tee ? esc(c.tee) + ' tees' : 'No tees set'}${c.guessed ? ', needs a rating' : ''}</small></span>${chev}</button>`).join('')}${Cloud ? '' : '<button class="item add" data-act="find" data-v="s">Add a course</button>'}</div>`;
// The published app keeps the course list itself (starters.js); people only choose their tees
function teeSheet(id) { const c = courses().find(c => c.id === id); if (!c) return; open(`${bar3('<button class="tbtn" data-act="settings">Back</button>', 'Your tees', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><h3>${esc(c.name)}</h3><div class="group">${teesOf(c).map(t => teeRow(t, `data-act="mytee" data-v="${esc(c.id)}|${esc(t.name)}"`, same(t.name, c.tee))).join('')}</div></div>`); }
function settings() {
  const p = profile(), cs = courses();
  open(`${bar3('<span></span>', 'Settings', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet">
  <div class="group"><button class="item" data-act="pics" data-v="s">${face([{ id: 'me', name: myName() }], 0)}<span class="grow"><b>Your picture</b></span>${chev}</button><label class="item" for="sname"><span class="grow"><b>Name</b></span><input id="sname" class="inl" style="width:180px" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="Add" value="${esc(p.name)}"></label><label class="item" for="shcp"><span class="grow"><b>GHIN handicap</b></span><input id="shcp" class="inl" inputmode="decimal" maxlength="5" placeholder="Add" value="${esc(p.startHcp)}"></label></div><p id="seterr" class="foot2" role="alert"></p>
  <h3>Courses</h3>${courseItems()}
  ${Cloud ? '' : `<h3>Players</h3><div class="group">${mates().map(m => `<button class="item" data-act="editmate" data-v="${esc(m.id)}"><span class="grow"><b>${esc(m.name)}</b></span><span class="val">${m.hcp ?? ''}</span>${chev}</button>`).join('')}<button class="item add" data-act="newmate" data-v="s">Add someone else</button></div>`}
  <h3>Weather</h3>${seg('units', [['us', '°F and mph'], ['metric', '°C and km/h']], p.units || 'us', 'Units')}
  ${Cloud ? `<h3>Clubhouse</h3><div class="group"><button class="item" data-act="clubauto" role="switch" aria-checked="${!!p.club}"><span class="grow">Share rounds I finish</span><i class="sw"></i></button></div><p class="foot2">Everyone who uses the app can see them.</p>
  <h3>Account</h3><div class="group"><div class="item"><span class="grow">${esc(Cloud.email)}</span></div><button class="item add" data-act="signout">Log out</button><button class="item del" data-act="delme">Delete account</button></div>` : ''}
  <h3>More</h3><div class="group"><button class="item" data-act="how"><span class="grow">How the numbers work</span>${chev}</button></div></div>`);
}
function saveHcp(el) {
  const v = el.value.trim().replace(',', '.'), n = v === '' ? null : Number(v);
  if (n != null && !(n >= -10 && n <= 54)) { $('#seterr').textContent = 'A handicap is a number up to 54.'; return; }
  $('#seterr').textContent = n == null ? 'We’ll work it out from your rounds.' : 'Saved'; setProfile({ startHcp: n }); render();
}

// ---- Courses, looked up by Claude
const rate = (v, lo, hi) => (v = Number(v), v >= lo && v <= hi ? v : null), txt = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
function cleanCourse(c) { // answers come from the web: keep only what makes sense
  if (!c || !txt(c.name, 80)) return null;
  const p = Array.isArray(c.pars) ? c.pars.map(Number) : [], good = (p.length === 9 || p.length === 18) && p.every(x => x >= 3 && x <= 5), n = good ? p.length : Number(c.holes) === 9 ? 9 : 18;
  const tees = (Array.isArray(c.tees) ? c.tees : []).slice(0, 14).map(t => { let r = rate(t?.rating, 25, 85); if (r && n === 9 && r > 45) r = Math.round(r * 5) / 10; if (r && n === 18 && r < 50) r = null;
    const s = rate(t?.slope, 55, 155); return { name: txt(t?.name, 30), rating: r, slope: s && Math.round(s), yards: rate(t?.yards, 500, 9000) }; }).filter(t => t.name);
  return { name: txt(c.name, 80), loc: txt(c.location, 80), n, pars: good ? p : null, tees, src: /^https:\/\/[^\s"'<>]+$/.test(c.source) ? c.source : '' };
}
const ERR = { rate_limited: 'Search is busy, or you’ve reached your usage limit. Try again in a little while.', session_expired: 'Sign in again, then retry your search.', refused: 'That search didn’t work. Try just the course name and town.', web_search_unavailable: 'Search isn’t available right now.', no_place: 'Add the course’s town to get its weather.', no_game: 'That code didn’t work. Check it with whoever sent it.', started: 'That round has already started.', full: 'That round is full.', too_many: 'That’s a lot of rounds for one day. Try again tomorrow.', need_players: 'Someone needs to join first.' };
const OFF = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
async function lookup(q, now, status) {
  const ctl = S.ctl = new AbortController(), t0 = Date.now();
  const tick = setInterval(() => { const n = (Date.now() - t0) / 1000; status(n < 8 ? 'Searching' : n < 25 ? 'Reading the scorecard' : 'Still looking. This can take up to a minute.'); }, 1000);
  const shape = '{"courses":[{"name":"","location":"town, region","holes":18,"pars":[18 numbers in hole order, or null],"tees":[{"name":"Blue","rating":71.2,"slope":128,"yards":6500}],"source":"https url you used, or null"}]}';
  const prompt = (now ? `Here is a golf course saved in a scoring app: ${JSON.stringify(now)}\nThe golfer asks: ${JSON.stringify(q)}\nApply that request, looking up current scorecard facts as needed, and return this one course complete with all its tees. If they name the tees they play, put those tees first.`
    : `A golfer typed this to find a golf course: ${JSON.stringify(q)}\nFind the real course or courses it could mean, best match first, at most 4. If a club has several courses, list each one.`)
    + `\nFor each, give the par of every hole in order and every set of tees with its USGA or WHS course rating and slope. Where men's and women's ratings differ for the same tees, list them separately, such as "Red (women)". For a 9-hole course give the 9-hole rating.\nNever guess: use null for any number you can't find${S.web ? ' in a source' : ' or are not sure of'}. If nothing matches, return an empty list.\nReply with only JSON in this shape: ${shape}`;
  try { const d = await S.ask.json(prompt, { signal: ctl.signal, ...(S.web ? { webSearch: true } : {}) }); return (Array.isArray(d?.courses) ? d.courses : []).map(cleanCourse).filter(Boolean).slice(0, 4); }
  finally { clearInterval(tick); if (S.ctl === ctl) S.ctl = null; }
}
const why = e => { if (Cloud) return ERR[e?.code] || 'Can’t connect. Check your signal and try again.'; if (OFF.includes(e?.code)) S.ask = null; return ERR[e?.code] || (S.ask ? 'That search didn’t work. Try again.' : 'Search isn’t available right now.'); };
const anyway = q => `<div class="group"><button class="item add" data-act="manual">Add “${esc(q)}” anyway</button></div>`;
function finder() {
  if (Cloud) return;
  S.found = null;
  open(`${bar3('<button class="tbtn" data-act="leave">Cancel</button>', 'Add a course', '<span></span>')}<div class="sheet"><form id="findf" class="search" role="search"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.500" cy="8.500" r="6"/><path d="M13 13l5 5"/></svg><input id="fq" type="search" enterkeyhint="search" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Course name or town" placeholder="Course name or town"><button id="fgo">Search</button></form><div id="fout"></div></div>`);
}
async function find() {
  if (S.ctl) return S.ctl.abort();
  const q = $('#fq').value.trim(), out = $('#fout'), b = $('#fgo'); if (!q) return $('#fq').focus();
  $('#fq').blur(); b.textContent = 'Stop'; out.innerHTML = `<p class="state" role="status">Searching</p>${'<div class="group ghost"><i></i><i></i><i></i></div>'.repeat(2)}`;
  try { S.ask ||= await S.asking; if (!S.ask) throw { code: 'not_granted' }; const L = S.found = await lookup(q, null, t => { const e = $('.state', out); if (e && e.textContent !== t) e.textContent = t; }); if (!out.isConnected) return;
    out.innerHTML = L.length ? '<p class="state" role="status">Tap the tees you play</p>' + L.map((c, i) => `<section class="course"><h3>${esc(c.name)}</h3><p>${[esc(c.loc), `${c.n} holes`, c.pars ? `par ${G.sum(c.pars)}` : ''].filter(Boolean).join(' · ')}</p><div class="group">${c.tees.map((t, j) => teeRow(t, `data-act="tees" data-v="${i}.${j}"`)).join('') || `<button class="item add" data-act="tees" data-v="${i}.-1">Add this course</button>`}</div></section>`).join('') + (S.web ? '' : '<p class="foot2">These weren’t checked online. Compare them with your scorecard.</p>') : `<p class="state" role="status">No courses found. Try adding the town or state.</p>${anyway(q)}`;
  } catch (e) { if (out.isConnected) out.innerHTML = `<p class="state" role="status">${e?.code === 'cancelled' ? 'Search stopped' : why(e)}</p>${e?.code === 'cancelled' ? '' : anyway(q)}`; }
  if (b.isConnected) b.textContent = 'Search';
}
const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
function editCourse(c) { // c is a draft; nothing is stored until Save
  S.draft = c = JSON.parse(JSON.stringify(c)); const saved = courses().some(x => x.id === c.id);
  open(`<form id="cf">${bar3('<button type="button" class="tbtn" data-act="leave">Cancel</button>', saved ? 'Course' : 'New course', '<button class="tbtn strong">Save</button>')}<div class="sheet"><p id="cerr" role="alert"></p>
  <div class="group"><label class="item" for="cn"><input id="cn" class="full" maxlength="80" autocomplete="off" aria-label="Course name" placeholder="Course name" value="${esc(c.name)}"></label>${Cloud ? `<label class="item" for="cl"><input id="cl" class="full" maxlength="80" autocomplete="off" aria-label="Town and state" placeholder="Town, state" value="${esc(c.loc)}"></label>` : ''}</div>
  <h3>Tees</h3><div class="group">${c.tees?.length ? c.tees.map((t, i) => teeRow(t, `data-act="etee" data-v="${i}"`, same(t.name, c.tee))).join('') : `<label class="item" for="ct"><span class="grow"><b>Tees</b></span><input id="ct" class="inl" maxlength="30" autocomplete="off" placeholder="White" value="${esc(c.tee)}"></label>`}</div>
  <div class="group gap"><label class="item" for="cr"><span class="grow"><b>Course rating</b></span><input id="cr" class="inl" inputmode="decimal" maxlength="5" placeholder="71.2" value="${esc(c.rating)}"></label><label class="item" for="cs"><span class="grow"><b>Slope</b></span><input id="cs" class="inl" inputmode="numeric" maxlength="3" placeholder="125" value="${esc(c.slope)}"></label></div>
  <p class="foot2">${c.src ? `From <a href="${esc(c.src)}" target="_blank" rel="noopener">${esc(c.src.split('/')[2].replace(/^www\./, ''))}</a>. Your scorecard has the final say.` : 'Both are printed on the scorecard.'}</p>
  <h3>Par <span id="cpt">${G.sum(c.pars)}</span></h3><div class="group pad2"><div class="pars">${c.pars.map((p, i) => `<button type="button" data-act="cpar" data-v="${i}" aria-label="Hole ${i + 1}, par ${p}"><small>${i + 1}</small><b>${p}</b></button>`).join('')}</div></div><p class="foot2">${c.noPars ? 'These are placeholders. ' : ''}Tap a hole to change its par.${saved ? '' : ` <button type="button" class="tlink" data-act="choles">Make it ${c.pars.length === 18 ? '9' : '18'} holes</button>`}</p></div></form>
  ${saved && Cloud ? `<div class="sheet"><div class="group"><button class="item del" data-act="delcourse" data-v="${esc(c.id)}">Remove course</button></div></div>` : saved ? `<div class="sheet"><h3>Something changed?</h3><form id="fixf" class="search plain"><input id="fx" maxlength="200" autocomplete="off" enterkeyhint="send" aria-label="What changed" placeholder="Hole 4 is now a par 5"><button id="fxgo">Update</button></form><p id="fxout" class="foot2" role="status">Leave it blank to check every number again.</p>
  <div class="group gap"><button class="item del" data-act="delcourse" data-v="${esc(c.id)}">Remove course</button></div></div>` : ''}`);
}
const readDraft = () => { const c = S.draft, n = id => { const v = $(id).value.trim().replace(',', '.'); return v === '' ? null : Number(v); }; c.name = $('#cn').value.trim(); if ($('#cl') && $('#cl').value.trim() !== (c.loc || '')) { c.loc = $('#cl').value.trim(); delete c.lat; delete c.lon; } if ($('#ct')) c.tee = $('#ct').value.trim(); c.rating = n('#cr'); c.slope = n('#cs'); return c; };
async function fix() {
  if (S.ctl) return S.ctl.abort();
  const q = $('#fx').value.trim() || 'Check every number against the current scorecard.', c = readDraft(), out = $('#fxout'), b = $('#fxgo'); b.textContent = 'Stop'; $('#fx').blur(); out.textContent = 'Searching';
  try { S.ask ||= await S.asking; if (!S.ask) throw { code: 'not_granted' }; const [f] = await lookup(q, { name: c.name, location: c.loc, tees_played: c.tee, rating: c.rating, slope: c.slope, pars: c.pars }, t => out.textContent = t); if (!out.isConnected) return;
    if (!f) { out.textContent = 'Nothing to change was found.'; b.textContent = 'Update'; return; }
    const now = readDraft(), t = f.tees.find(t => q.toLowerCase().includes(t.name.toLowerCase())) || f.tees.find(t => same(t.name, now.tee)) || f.tees[0], keepN = rounds().some(r => r.courseId === c.id) && f.pars?.length !== c.pars.length;
    const n = { ...now, name: f.name, loc: f.loc || c.loc, tees: f.tees.length ? f.tees : c.tees, src: f.src || c.src, tee: t?.name ?? now.tee, rating: t ? t.rating ?? (same(t.name, now.tee) ? now.rating : null) : now.rating, slope: t ? t.slope ?? (same(t.name, now.tee) ? now.slope : null) : now.slope, pars: f.pars && !keepN ? f.pars : now.pars }; if (f.pars && !keepN) delete n.noPars;
    const ch = [['tees', now.tee, n.tee], ['rating', now.rating, n.rating], ['slope', now.slope, n.slope], ['pars', now.pars.join(), n.pars.join()], ['name', now.name, n.name]].filter(x => x[1] !== x[2]).map(x => x[0]);
    editCourse(n); $('#fxout').textContent = ch.length ? `Changed: ${ch.join(', ')}. Tap Save to keep it.` : 'Everything is already up to date.'; $('#fxout').scrollIntoView({ block: 'nearest' });
  } catch (e) { if (out.isConnected) { out.textContent = e?.code === 'cancelled' ? 'Stopped.' : why(e); b.textContent = 'Update'; } }
}
function saveCourse() {
  const c = readDraft(), bad = (t, id) => { $('#cerr').textContent = t; $(id).focus(); }; if (!c.name) return bad('Give the course a name.', '#cn');
  const nine = c.pars.length === 9, lo = nine ? 25 : 50, hi = nine ? 45 : 85;
  if (c.rating != null && !(c.rating >= lo && c.rating <= hi)) return bad(`The rating should be between ${lo} and ${hi} for ${c.pars.length} holes.`, '#cr'); if (c.slope != null && !(c.slope >= 55 && c.slope <= 155)) return bad('Slope is a number from 55 to 155.', '#cs');
  const old = courses().find(x => x.id === c.id); c.tees?.forEach(t => { const o = old?.tees?.find(o => same(o.name, t.name) && (!t.yards || o.yards === t.yards)); if (o?.holes && !t.holes) t.holes = o.holes; });
  const unsure = c.noPars; c.guessed = c.rating == null || c.slope == null; c.rating ??= G.sum(c.pars); c.slope = Math.round(c.slope ?? 113); if (unsure && c.pars.join() !== DEF.slice(0, c.pars.length).join()) delete c.noPars; const mine = c.tees?.find(t => same(t.name, c.tee)); if (mine && !c.guessed) Object.assign(mine, { rating: c.rating, slope: c.slope });
  const twin = courses().find(x => x.id !== c.id && same(x.name, c.name) && same(x.tee, c.tee)), isNew = !courses().some(x => x.id === c.id); if (isNew && twin) c.id = twin.id;
  put('courses', c);
  rounds().filter(r => r.courseId === c.id).forEach(r => { const t = same(r.tee, c.tee) || !c.tees?.length ? c : c.tees.find(t => same(t.name, r.tee) && t.rating && t.slope); const n = { ...r, course: c.name, ...(t ? { tee: same(r.tee, c.tee) || t !== c ? r.tee : c.tee, slope: t.slope, rating: c.pars.length === 18 && r.holesN === 9 ? Math.round(t.rating * 5) / 10 : t.rating } : {}) }; if (JSON.stringify(n) !== JSON.stringify(r)) put('rounds', n); });
  livePars(c); enrich(c.id);
  if (isNew) { S.fc.cid = c.id; if (S.setup) { S.setup.cid = c.id; S.setup.tee = ''; } }
  render(); leave(); if (c.guessed) toast('Saved. Add its rating and slope when you can.');
}
const fitBars = () => { const st = document.documentElement.style; const f = $('.fit'), n = $('#nav').offsetHeight; if (n) st.setProperty('--nav', n + 'px'); if (f) st.setProperty('--top', f.getBoundingClientRect().top + scrollY + 'px'); };
{ const o = new ResizeObserver(fitBars); o.observe($('.top')); o.observe($('#nav')); addEventListener('resize', fitBars); }
dlg.addEventListener('close', () => { S.ctl?.abort(); S.back = false; });
{ let x0 = null, y0; main.addEventListener('touchstart', e => { x0 = e.touches.length === 1 && $('#hole') && !e.target.closest('.sh') ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true }); // swipe between holes
  main.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) { const n = S.hole + (dx < 0 ? 1 : -1); if (n >= 0 && n < cur().holesN) A.hole(n); } }, { passive: true }); }
async function enrich(id) {
  const c0 = courses().find(c => c.id === id); if (!c0) return; const n = courseN(c0), tee = c0.tees?.find(t => same(t.name, c0.tee));
  if (c0.si && (!tee || tee.holes) && !c0.noPars || c0.hx === c0.tee + today().slice(0, 7) || (S.enr ||= {})[id]) return; S.enr[id] = true;
  try { S.ask ||= await S.asking; if (!S.ask || !S.web) return;
    const d = await S.ask.json(`Find the hole-by-hole scorecard for this golf course: ${JSON.stringify({ name: c0.name, location: c0.loc || '', holes: n, tees: c0.tee, total_yards: tee?.yards })}
Search the web, more than once if needed. Return the par of every hole, the men's handicap (stroke index) of every hole, and the yards of every hole from those tees, all in hole order. The yards must add up to the total for those tees, so if one source doesn't, try another. Never guess: use null for a list you can't find.
Reply with only JSON: {"pars":[${n} numbers],"handicaps":[${n} numbers],"yards":[${n} numbers]}`, { webSearch: true });
    const c = courses().find(c => c.id === id); if (!c) return; const L = (a, lo, hi) => Array.isArray(a) && a.length === n && a.every(x => Number.isInteger(x) && x >= lo && x <= hi) ? a : null, out = { ...c, hx: c0.tee + today().slice(0, 7) };
    const si = L(d?.handicaps, 1, 18), y = L(d?.yards, 50, 750), pars = L(d?.pars, 3, 5); if (si && new Set(si).size === n) out.si = si;
    if (pars && c.noPars) { out.pars = pars; delete out.noPars; }
    if (y && tee && (!tee.yards || Math.abs(G.sum(y) - tee.yards) <= tee.yards * .01)) out.tees = c.tees.map(t => same(t.name, c0.tee) ? { ...t, holes: y, yards: t.yards || G.sum(y) } : t);
    put('courses', out); if (out.pars !== c.pars) livePars(out); refresh();
  } catch (e) { if (OFF.includes(e?.code)) S.ask = null; } finally { delete S.enr[id]; }
}
const livePars = c => rounds().filter(r => r.status === 'live' && r.courseId === c.id && r.holes).forEach(r => { const holes = r.holes.map((h, i) => ({ ...h, par: c.pars[absHole(r, i)] ?? h.par })); put('rounds', { ...r, holes, par: G.sum(holes.map(h => h.par)) }); });
const blank = () => ({ id: uid('c'), name: $('#fq')?.value.trim() || '', tee: '', rating: null, slope: null, pars: [...DEF], noPars: true });

// ---- Weather, looked up at the course: once at the first tee, again afterwards for the hours played
const when = t => new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const RANK = w => !w ? 0 : w.typ ? 1 : w.fc ? 2 : 3;
async function askWx(place, what, t, c, from, to) {
  if (Cloud) return Cloud.weather(c, from, to);
  S.ask ||= await S.asking; if (!S.ask) throw { code: 'not_granted' }; if (!S.web) throw { code: 'web_search_unavailable' };
  const on = new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), town = place.split(', ').slice(1).join(', ') || place;
  const d = await S.ask.json(`${what}
Place: ${JSON.stringify(place)}
Search the web, more than once if needed. Useful searches: ${JSON.stringify(`${town} weather forecast ${on}`)}, ${JSON.stringify(`${town} hourly weather ${on}`)}, and the local TV station's forecast for that date. A nearby town or airport is fine.
Search results often show old snapshots, so check the date on each page and skip readings from other days or years.
A golfer needs a usable answer, so always give your best numbers, and say honestly what they rest on in "kind":
"observed": a reading from that place and time.
"forecast": a forecast covering that date. Work out the temperature for the hour from its high and low, and turn words into numbers: light wind is about 5 mph, breezy about 14, windy about 20.
"typical": nothing dated was found, so these are normal conditions there for that time of year and hour.
Reply with only JSON: {"temp_f":68,"wind_mph":9,"rain":"none","kind":"forecast"}. wind_mph is sustained wind, not gusts. rain is "none", "light" or "heavy".`, { webSearch: true, cache: false });
  const n = v => { const x = typeof v === 'string' ? parseFloat(v) : v; return typeof x === 'number' && isFinite(x) ? x : null; }, f = n(d?.temp_f), w = n(d?.wind_mph);
  if (f == null || w == null || f < -20 || f > 125 || w < 0 || w > 80) return null;
  return { temp: Math.round(f), wind: Math.round(w), rain: ['light', 'heavy'].includes(d.rain) ? d.rain : 'none', ...(d.kind === 'observed' ? {} : d.kind === 'forecast' ? { fc: true } : { typ: true }) };
}
const place = r => r.course + (r.loc ? ', ' + r.loc : courses().find(c => c.id === r.courseId)?.loc ? ', ' + courses().find(c => c.id === r.courseId).loc : '');
const refresh = () => { if (!S.drag && !dlg.open && !main.contains(document.activeElement?.closest('input,textarea,select'))) render(); else S.stale = true; };
async function checkWx(id, kind) {
  if (S.wxBusy[id]) { if (kind === 'after') S.wxBusy[id] = 'after'; return; } // a finish during the first check is picked up below
  const r = round(id); if (!r) return; S.wxBusy[id] = kind; S.wxTried[id] = true; refresh();
  const what = kind === 'start' ? `What is the weather at this golf course right now? It is ${when(Date.now())}.`
    : kind === 'after' ? `What was the weather actually like at this golf course during a round played from ${when(r.start)} to ${when(r.last)}? Prefer recorded observations over forecasts. Give the average temperature and average wind over those hours, and the heaviest rain that lasted.`
    : `What was the weather at this golf course on ${day(r.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, between about 9 AM and 3 PM? Prefer recorded observations. Give the average temperature and wind over those hours.`;
  let w = null; try { w = await askWx(place(r), what, kind === 'start' ? Date.now() : kind === 'after' ? r.start : new Date(r.date + 'T12:00').getTime(), courses().find(c => c.id === r.courseId) || { loc: r.loc }, ...(kind === 'start' ? [] : kind === 'after' ? [r.start, r.last] : [new Date(r.date + 'T09:00').getTime(), new Date(r.date + 'T15:00').getTime()])); } catch (e) { if (OFF.includes(e?.code)) S.ask = null; }
  const next = S.wxBusy[id] !== kind; delete S.wxBusy[id];
  const now = round(id); // it may have changed or gone while we were looking
  if (now) { if (w && now.weather?.src !== 'you' && (kind === 'start' || RANK(w) >= RANK(now.weather))) { if (kind === 'start') now.wxStart = w; now.weather = { ...w, src: kind === 'start' ? 'start' : 'after' }; } if (kind !== 'start') delete now.wxDue; if (w || kind !== 'start') put('rounds', now); }
  if (next) return checkWx(id, 'after');
  if (kind !== 'start') repost(id);
  refresh();
}

// ---- Actions
const go = h => { if (location.hash === '#' + h) render(true); else location.hash = h; };
const A = {
  find: v => { S.back = v === 's'; finder(); }, leave, manual: () => editCourse(blank()), course1: v => { if (Cloud) return teeSheet(v); S.back = true; editCourse(courses().find(c => c.id === v)); },
  how: () => open(`${bar3('<button class="tbtn" data-act="settings">Back</button>', 'How it works', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet how">${HOW}</div>`),
  mytee: v => { const [id, name] = v.split('|'), c = courses().find(c => c.id === id), t = c?.tees?.find(t => same(t.name, name)); if (!t) return; put('courses', { ...c, tee: t.name, rating: t.rating ?? c.rating, slope: t.slope ?? c.slope }); press('mytee', v); render(); },
  etee: (v, el) => { const c = readDraft(), t = c.tees[v]; c.tee = t.name; $('#cr').value = t.rating ?? ''; $('#cs').value = t.slope ?? ''; press('etee', v); },
  tees: v => { const [i, j] = v.split('.').map(Number), c = S.found[i], t = c.tees[j] || {}, n = { id: c.id || uid('c'), ...(c.si ? { si: c.si, lat: c.lat, lon: c.lon } : {}), name: c.name, loc: c.loc, src: c.src, tees: c.tees, tee: t.name || '', rating: t.rating ?? null, slope: t.slope ?? null, pars: c.pars || DEF.slice(0, c.n), noPars: !c.pars };
    editCourse(n); if (c.pars && t.rating && t.slope) saveCourse(); }, // complete: one tap adds it. Otherwise the sheet stays open for the gaps
  cpar: (v, el) => { const p = S.draft.pars; p[v] = p[v] === 5 ? 3 : p[v] + 1; $('b', el).textContent = p[v]; el.setAttribute('aria-label', `Hole ${+v + 1}, par ${p[v]}`); $('#cpt').textContent = G.sum(p); },
  choles: () => { const c = readDraft(); c.pars = c.pars.length === 18 ? c.pars.slice(0, 9) : [...DEF]; c.rating = null; editCourse(c); },
  settings, lobby: () => lobby(), joincode: () => joinSheet(), phones: v => { S.setup.phones = v; setProfile({ phones: v }); render(); }, resend: async () => { if (await working('Sending', () => Cloud.text(S.texted))) toast('New code sent'); }, renumber: () => { S.texted = null; render(); $('#at').focus(); }, door: v => { if ($('#ae')) S.typedE = $('#ae').value; S.door = v || null; render(); scrollTo(0, 0); },
  share: async () => { const url = inviteUrl(); if (navigator.share) try { return await navigator.share({ title: 'Bay Hill Scramble', text: `Join my round at ${S.game.setup.course.name}`, url }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { $('#lerr').textContent = url; } },
  lside: v => { const p = S.game.players.find(p => p.user_id === v), was = p.side; p.side = was ? 0 : 1; lobby(); Cloud.live.side(S.game.id, v, p.side).catch(e => { p.side = was; if ($('#lobby')) { lobby(); $('#lerr').textContent = why(e); } }); }, lfirst: v => { S.firstId = v; lobby(); },
  lvlobby: () => { const id = S.lobby, stop = async () => { try { await Cloud.live.leave(id); setLobby(null); if (dlg.open) dlg.close(); render(); } catch (e) { if ($('#lerr')) $('#lerr').textContent = why(e); else toast(why(e)); } }; S.game && S.game.host === Cloud.uid && S.game.players.length > 1 ? ask('Call off this round?', 'Everyone who joined will be taken out.', [['Call it off', stop]]) : stop(); },
  livego: async (v, el) => { const d = S.game; if (d.setup.vs === true) { const n = d.players.filter(p => p.side).length; if (n < 2 || d.players.length - n < 2) { $('#lerr').textContent = 'Each team needs two players.'; return; } } el.disabled = true; el.textContent = 'Starting'; try { await Cloud.live.start(d.id, d.setup.game === 'alt' ? d.players.some(p => p.user_id === S.firstId) ? S.firstId : d.host : null); } catch (e) { S.lobbyHtml = ''; if ($('#lobby')) { lobby(); $('#lerr').textContent = why(e); } } },
  signout: () => Store.sync === 'saved' ? Cloud.leave() : ask('Some scores haven’t been sent yet', 'They stay on this phone and are sent the next time you log in here.', [['Log out', () => Cloud.leave()]]),
  delme: () => ask('Delete your account?', 'Your rounds, stats and courses will be deleted for good.', [['Delete account', () => Cloud.remove().catch(e => toast(why(e)))]]),
  close: () => dlg.close(), finish: () => finish(), past: () => { S.editing = null; S.setup = { ...setup0('totals'), past: true }; S.forceSetup = true; go('play'); },
  start: v => { S.setup = { ...setup0(), game: v }; go('play'); },
  startfc: () => { S.setup = live() ? null : { ...setup0(), nine: S.fc.nine || 'all', cid: courses().length ? fcCourse().id : 'new' }; go('play'); },
  fcrain: v => { S.fc.rain = v; S.fc.mine = wxKey(fcCourse()); press('fcrain', v); forecast(); wxNote(); }, 
  wrrain: v => { S.wr.rain = v; press('wrrain', v); },
  mode: v => { S.setup.mode = v; render(); }, course: v => { S.setup.cid = v; S.setup.tee = ''; S.setup.tees = {}; render(); }, nine: v => { S.setup.nine = v; render(); }, fcnine: v => { S.fc.nine = v; if (S.setup) S.setup.nine = v; render(); },
  tab: v => { S.tab = v; render(); },
  clubauto: (v, el) => { const on = !profile().club; setProfile({ club: on }); el.setAttribute('aria-checked', on); if (!on) Cloud.save(dueKey(), null); },
  pics: v => { S.picBack = v === 's'; picSheet(); }, animal: v => setPic('a:' + v), ghin: v => ghinSheet(v), seepost: v => postOpen(v), post: v => postSheet(v), postgo: async (v, el) => { const x = everyRow(hist()).find(x => x.r.id === v); el.disabled = true; el.textContent = 'Posting'; try { await Cloud.club.post(postOf(x)); CLUB.mine.push(v); dlg.close(); toast('Posted to the Clubhouse'); clubPull(true); const b = $('#postb'); if (b) b.outerHTML = postBtn(v); } catch (e) { if (el.isConnected) { el.disabled = false; el.textContent = 'Post'; $('#posterr').textContent = e.code === 'too_many' ? 'That’s ten posts today. Try again tomorrow.' : 'Can’t connect. Check your signal and try again.'; } } },
  unpost: async (v, el) => { el.disabled = true; try { await Cloud.club.unpost(v); CLUB.mine = CLUB.mine.filter(r => r !== v); CLUB.L = CLUB.L.filter(p => !(p.mine && p.round === v)); clubKeep(); if (dlg.open) dlg.close(); clubShow(); const b = $('#postb'); if (b) b.outerHTML = postBtn(v); toast('Taken down'); } catch (e) { el.disabled = false; toast(why(e)); } },
  cheer: async v => { const p = CLUB.L.find(p => p.id === v); if (!p || p.mine) return; const set = on => { p.cheered = on; p.cheers += on ? 1 : -1; clubShow(); const b = $('#dlg .cheer'); if (b) b.outerHTML = cheerBtn(p); }, on = !p.cheered; set(on); try { await Cloud.club.cheer(v, on); clubKeep(); } catch (e) { set(!on); toast(why(e)); } },
  report: v => ask('Report this post?', 'We’ll hide this golfer’s rounds from you.', [['Report and hide', async () => { try { await Cloud.club.report(v); toast('Reported and hidden'); clubPull(true); } catch (e) { toast(why(e)); } }]]),
  clubmore: async (v, el) => { el.disabled = true; try { const M = await Cloud.club.feed(CLUB.L.at(-1).created_at); CLUB.L.push(...M.filter(m => !CLUB.L.some(p => p.id === m.id))); CLUB.more = M.length === 30; clubShow(); } catch (e) { el.disabled = false; toast(why(e)); } },
  insby: v => { S.insBy = v; render(); scrollTo(0, 0); }, insr: v => { if (v) { S.insR = v; render(); } }, insof: v => { S.insBy = 'round'; S.insR = v; go('insights'); },
  metric: v => { S.metric = v; render(); }, heat: v => { S.heat = +v; $('#heat').outerHTML = heatCard(); $(`[data-k=heat${+v}]`)?.focus({ preventScroll: true }); }, units: v => { setProfile({ units: v }); press('units', v); render(); },
  hole: v => { if (dlg.open) dlg.close(); const r = cur(), from = S.hole; S.hole = +v; S.who = S.shot = null; render(true); if (S.hole === from + 1) cheer(r, from); },
  score: v => { const r = cur(), n = v === '' ? null : v === 'x' ? 'x' : Math.min(20, +v); if (duel(r) && S.who === 'foe') return setHole(h => { h.foe = n; if (r.live) Cloud.live.send(r.live, absHole(r, S.hole), { score: n }, r.foes[0].id); }); const id = ownBall(r) ? S.who = $('.whos [aria-pressed=true]').dataset.v : 'me';
    setHole(h => { if (id === 'me') h.score = n; else { h.o = { ...h.o, [id]: n === 'x' && h.o?.[id] === 'x' ? null : n }; if (r.live) scoreFor(r, h, id, n); } }); },
  who: v => { S.who = v; render(); }, shot: v => { S.shot = +v; render(); },
  by: v => { const h = cur().holes[S.hole], k = activeShot(h); if (k < 0) return toast('Tap a shot on the hole first'); S.shot = null; setHole(h => { const b = Array.from({ length: Math.max(k + 1, h.by?.length || 0) }, (_, j) => h.by?.[j] || null); b[k] = b[k] === v ? null : v; h.by = b; if (k === G.strokeKinds(h).length - 1) h.gimme = null; }); },
  gimme: () => { S.shot = null; setHole(h => { const k = G.strokeKinds(h).length - 1; h.gimme = G.isGimme(h) ? null : true; if (h.gimme && h.by?.[k]) h.by = h.by.map((x, j) => j === k ? null : x); }); },
  game: v => { S.setup.game = v; render(); }, group: v => { S.setup.group = !!v; render(); }, vs: v => { S.setup.vs = !!v; if (v) { const L = chosen({ ...S.setup, game: 'scramble' }); if (L.length > 1 && !L.some(m => S.setup.picks[m.id])) L.slice(1).forEach(m => { S.setup.picks[m.id] = 1; }); } render(); }, pcard: v => playerCard(...v.split('|')), lead: v => { S.lead = v; if (dlg.open && $('#card')) recard(); render(); }, rules: v => rulesSheet(v), first: v => { S.setup.first = v; render(); }, mate: v => { const p = S.setup.picks; if (S.setup.game === 'alt') { S.setup.mate = S.setup.mate === v ? null : v; return render(); } if (p[v] != null) delete p[v]; else if (mates().filter(m => p[m.id] != null).length >= 4) return toast('Up to five players in a round'); else p[v] = 0; render(); }, side: v => { S.setup.picks[v] = S.setup.picks[v] ? 0 : 1; render(); }, net: () => { S.setup.net = !S.setup.net; render(); },
  newmate: v => { S.back = v === 's'; mateSheet(); }, editin: v => { S.cardY = dlg.scrollTop; S.back = 'card'; mateSheet(everyone(cur()).find(p => p.id === v)); }, editmate: v => { S.back = !Cloud; mateSheet(mates().find(m => m.id === v)); }, delmate: v => { keepMates(mates().filter(m => m.id !== v)); if (S.setup) delete S.setup.picks[v]; leave(); render(); },
  putts: v => setHole(h => h.putts = v === '' ? null : +v),
  tee: v => { S.fly = 'tee'; if (!profile().tapped) setProfile({ tapped: true }); setHole(h => h.tee = h.tee === v ? null : v); S.fly = null; }, 
  app: v => { const g = G.isGir(cur().holes[S.hole]); if (g && v !== 'hit') return toast('Your score and putts say you hit this green'); if (g === false && v === 'hit') return toast('Your score and putts say this green was missed in regulation'); if (g) return; S.fly = 'app'; if (!profile().tapped) setProfile({ tapped: true }); setHole(h => h.app = h.app === v ? null : v); S.fly = null; },
  edit: v => { const r = round(v); if (r.quick) return editQuick(r); S.editing = v; S.hole = 0; go('play'); },
  remove: v => { const r = round(v); dropPost(v); del('rounds', v); if (!r.live) setTimeout(() => { if (!round(v)) Photos.of(r).forEach(p => Photos.drop(p.id)); }, 15000); go('rounds'); toast('Round deleted', () => { put('rounds', r); render(); }); },
  discard: () => ask('Discard this round?', cur().live ? 'It will be removed from your phone. The other players keep theirs.' : 'The holes you have scored so far will be deleted.', [['Discard round', () => { const r = cur(); del('rounds', r.id); if (!r.live) setTimeout(() => { if (!round(r.id)) Photos.of(r).forEach(p => Photos.drop(p.id)); }, 15000); S.editing = null; go('home'); toast('Round discarded', () => { put('rounds', r); render(); }); }]]),
  wx: v => { S.wxId = v; S.wr = { temp: 70, wind: 0, rain: 'none', ...round(v).weather }; open(`${bar3('<button class="tbtn" data-act="close">Cancel</button>', 'Weather', '<button class="tbtn strong" data-act="wxsave">Save</button>')}<div class="sheet wx">${wxCtl('wr', S.wr)}<button class="btn full" data-act="wxagain" data-v="${esc(v)}">Look it up again</button></div>`); dlg.classList.add('short'); },
  wxsave: () => { const r = round(S.wxId), { temp, wind, rain } = S.wr; r.weather = { temp, wind, rain, src: 'you' }; delete r.wxDue; put('rounds', r); dlg.close(); render(); },
  wxagain: v => { dlg.close(); const r = round(v); if (r.weather?.src === 'you') { r.weather = r.wxStart ? { ...r.wxStart, src: 'start' } : null; put('rounds', r); } checkWx(v, r.start ? 'after' : 'day'); },
  wxnow: () => wxFetch(fcCourse(), true), wxsheet: () => wxSheet(), card: () => cardSheet(), pens: () => penSheet(),
  photo: (v, el) => viewer(v, el.dataset.in), sharephoto: () => sharePhoto(), delphoto: () => { const { L, at } = S.view, p = L[at]; ask('Delete this photo?', 'It will be gone for everyone in the round.', [['Delete photo', () => { Photos.drop(p.id); render(); toast('Photo deleted'); }]]); },
  penat: v => { setHole(h => { h.penAt = v; }); penSheet(); },
  pen: v => { const [k, d] = v.split('.'); setHole(h => { if (+d > 0 && (h.pen || 0) >= penRoom(h)) return; const P = { ...pensOf(h) }; P[k] = Math.max(0, (P[k] || 0) + +d); h.pens = P; h.pen = G.sum(Object.values(P)); }); penSheet(); if (+d > 0) { document.body.classList.add('pop'); setTimeout(() => document.body.classList.remove('pop'), 400); } },
  delcourse: v => { const c = courses().find(c => c.id === v); del('courses', v); leave(); render(); toast('Course removed. Its rounds are kept.', () => { put('courses', c); render(); }); },
  csv: async () => { const t = csv(); try { if (S.downloads) await S.downloads.save({ filename: 'golf-rounds.csv', data: t }); else { await navigator.clipboard.writeText(t); toast('Copied. Paste it into a spreadsheet.'); } } catch { toast('That didn’t go through. Try again.'); } }
};
function editQuick(r) {
  const F = [['score', 'Score'], ['putts', 'Putts'], ['gir', 'Greens hit'], ['fw', 'Fairways hit'], ['fwOf', 'Fairways on the course'], ['pen', 'Penalties']];
  open(`<form id="qf">${bar3('<button type="button" class="tbtn" data-act="close">Cancel</button>', 'Edit round', '<button class="tbtn strong">Save</button>')}<div class="sheet form"><label for="eqd">Date<input type="date" id="eqd" value="${esc(r.date)}" max="${today()}"></label><div class="two">${F.map(([k, l]) => `<label for="eq${k}">${l}<input id="eq${k}" inputmode="numeric" maxlength="3" value="${esc(r.quick[k])}"></label>`).join('')}</div><p id="eqerr" role="alert" style="font-weight:600"></p></div></form>`);
  $('#qf').onsubmit = e => { e.preventDefault(); const q = {}, bad = t => $('#eqerr').textContent = t; for (const [k, l] of F) { const v = $('#eq' + k).value.trim(); q[k] = v === '' ? null : +v; if (q[k] != null && !(Number.isInteger(q[k]) && q[k] >= 0)) return bad(l + ' needs to be a whole number.'); }
    if (q.score == null || q.score < r.holesN * 2 || q.score > r.holesN * 12) return bad('Enter your total score.'); if (q.putts >= q.score && q.putts != null) return bad('Putts can’t be more than your score.'); if (q.gir > r.holesN || q.fwOf > r.holesN) return bad(`There were only ${r.holesN} holes.`); if (q.fw != null) q.fwOf ??= Math.round(r.holesN * 14 / 18); if (q.fw > q.fwOf) return bad('Fairways hit can’t be more than fairways on the course.');
    const d = $('#eqd').value; if (!d || d > today()) return bad('Pick a date up to today.');
    put('rounds', { ...r, date: d, quick: q }); dlg.close(); render(); toast('Changes saved'); repost(r.id); };
}
const press = (act, v) => document.querySelectorAll(`[data-act="${act}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
const act = el => A[el.dataset.act]?.(el.dataset.v, el);
document.addEventListener('click', e => { if (Date.now() - (S.dropped || 0) < 120 && e.target.closest('.sh')) return; const el = e.target.closest('[data-act]'); if (el && !el.disabled) act(el); else if (e.target === dlg) dlg.close(); });
document.addEventListener('keydown', e => { const el = e.target.closest?.('.zone[role]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act(el); } });
let nt; const saveNote = el => { const r = round(el.dataset.id); if (r && (r.notes || '') !== el.value) { r.notes = el.value; put('rounds', r); } };
document.addEventListener('input', e => { const el = e.target, d = el.dataset;
  if (d.wx) { const o = d.wx === 'fc' ? S.fc : S.wr, k = el.id.slice(2); o[k] = +el.value; $('#' + el.id + 'o').textContent = k === 'wind' ? wind(o[k]) : temp(o[k]); if (d.wx === 'fc') { S.fc.mine = wxKey(fcCourse()); forecast(); $('#wxnote').textContent = 'Set by you'; } }
  else if (d.set) { const [a, b] = d.set.split('.'); b ? S.setup[a][b] = el.value : S.setup[a] = el.value; }
  else if (el.id === 'ac') { if (el.value.replace(/\D/g, '').length === 6) useCode(); }
  else if (el.id === 'q') { S.q = el.value; $('#rlist').innerHTML = roundRows(hist(), S.q.toLowerCase()); }
  else if (el.id === 'notes') { clearTimeout(nt); nt = setTimeout(() => saveNote(el), 500); } });
document.addEventListener('change', e => { const el = e.target, v = el.value; if (el.tagName === 'SELECT') el.blur(); // an iPhone opens the menu again if the redraw below gives it focus
  if (el.dataset.photo) return void addPhotos(el); if ('pic' in el.dataset) return void photoPic(el);
  if (el.id === 'sname') { setProfile({ name: v.trim() }); render(); } if (el.id === 'stee') { S.setup.tee = v; render(); } if (el.dataset.ptee) { S.setup.tees = { ...S.setup.tees, [el.dataset.ptee]: v }; render(); } if (el.dataset.ltee) lobbyTee(el.dataset.ltee, v); if (el.dataset.rtee) changeTee(el.dataset.rtee, v); if (el.id === 'sdrives') S.setup.drives = +v; if (el.id === 'scourse') { if (v === '+') { el.value = S.setup.cid; finder(); } else { S.setup.cid = v; S.setup.tee = ''; S.setup.tees = {}; render(); } }
  if (el.id === 'shcp') saveHcp(el);
  if (el.id === 'pdist') { setHole(h => h.dist = v || null); }
  if (el.id === 'notes') { clearTimeout(nt); saveNote(el); } else if (el.id === 'fccourse') { if (v === '+') { el.value = fcCourse().id || ''; finder(); } else { S.fc.cid = v; S.fc.mine = null; render(); } } else if (el.id === 'insr') { S.insR = v; render(); } else if (el.id === 'frange') { S.range = v; render(); } else if (el.id === 'fcourse') { S.fCourse = v; render(); } else if (el.id === 'fwx') { S.fWx = v; render(); } else if (el.id === 'goal') { setProfile({ goal: +v }); render(); } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'setup') begin(); if (e.target.id === 'hcpf') { const n = $('#hh').value.trim().replace(',', '.'); if (n === '' || !(+n >= -10 && +n <= 54)) $('#hherr').textContent = 'Enter a number up to 54.'; else { $('#hh').blur(); setProfile({ startHcp: +n }); render(true); } } if (e.target.id === 'findf') find(); if (e.target.id === 'mf') saveMate(); if (e.target.id === 'authf') enter(); if (e.target.id === 'phonef') sendCode(); if (e.target.id === 'codef') useCode(); if (e.target.id === 'jf') join($('#jc').value); if (e.target.id === 'nmf') { const n = $('#nm').value.trim(), f = S.named; if (!n) $('#nmerr').textContent = 'Add your name.'; else { setProfile({ name: n }); S.named = null; f(); } } if (e.target.id === 'welf') startUp(); if (e.target.id === 'cf') saveCourse(); if (e.target.id === 'fixf') fix(); });

// ---- Screen
const NAV = [['home', 'Home', '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'], ['play', 'Play', '<path d="M8 21V3l10 4-10 4M4 21h9"/>'], ['rounds', 'Rounds', '<path d="M5 4h14v16H5zM5 9h14M10 9v11"/>'], ['insights', 'Insights', '<path d="M4 20h16M7 16v-4M12 16V6M17 16V9"/>']];
const view = () => { const h = location.hash.slice(1); return ['home', 'expected', 'play', 'rounds', 'insights', ...(Cloud?.uid ? ['club'] : [])].includes(h) || h.startsWith('round-') ? h : 'home'; };
function render(top) {
  const v = view(), ae = document.activeElement, k = ae?.dataset?.k, id = ae?.id, note = Store.state === 'local' ? `<div class="note"><span>Not connected to your account, so rounds are kept in this browser only. Sign in to Claude to save them everywhere.</span></div>` : ['slow', 'lost'].includes(Store.state) ? `<div class="note"><span>Can’t reach your saved rounds right now. Anything you enter is kept on this device and sent when the connection returns.</span></div>` : '';
  $('#nav').innerHTML = NAV.map(([h, n, p]) => `<a href="#${h}" ${v === h || h === 'play' && v === 'expected' || h === 'rounds' && v.startsWith('round-') || h === 'home' && v === 'club' ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${n}</a>`).join('');
  const up = v === 'expected' ? ['play', 'Play'] : v.startsWith('round-') ? ['rounds', 'Rounds'] : v === 'club' ? ['home', 'Home'] : null; $('#back').innerHTML = up ? `<a href="#${up[0]}"><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>${up[1]}</a>` : ''; document.body.classList.toggle('sub', !!up); document.body.classList.toggle('new', v === 'home' && Store.state !== 'loading' && fresh()); document.body.classList.remove('door');
  if (Cloud && !Cloud.uid) { document.body.classList.add('new', 'door'); main.innerHTML = signIn(); fitBars(); return; }
  if (Store.state === 'loading') return;
  document.body.classList.toggle('playing', v === 'play' && !S.forceSetup && !!cur()?.holes);
  const h = hist(); trendRows = nav(h);
  main.innerHTML = note + (v === 'home' ? fresh() ? welcome() : home() : v === 'expected' ? expected() : v === 'rounds' ? roundsView() : v === 'insights' ? insights() : v === 'club' ? clubView() : v === 'play' ? S.forceSetup ? setupView() : playView() : detail(v.slice(6)));
  forecast(); drawTrend(); fitBars(); liveTick(); fillPhotos(); { const g = v.startsWith('round-') && round(v.slice(6)); if (g?.live) pullPics(g.live, everyone(g).slice(1).map(p => p.id)); } if (v === 'play') Photos.pull(); if (v === 'home' || v === 'club' || v.startsWith('round-')) clubPull();
  if (v.startsWith('round-')) { const x = round(v.slice(6)); if (x?.wxDue && !S.wxBusy[x.id] && !S.wxTried[x.id]) checkWx(x.id, 'after'); } // the app was closed before the second check finished
  if ((v === 'expected' || $('#hexp') || $('.texp')) && hist().base != null) wxFetch(fcCourse());
  if (top === true) { if (v === 'play' && !$('#toast button') && Date.now() - (toast.at || 0) > 400) hush(); if (S.y != null) S.y = 0; scrollTo(0, 0); if (k === 'next' || k === 'prev' || !k) return main.focus({ preventScroll: true }); }
  const back = k ? $(`[data-k="${CSS.escape(k)}"]`, main) : id && main.contains(document.getElementById(id)) ? document.getElementById(id) : null; back?.focus({ preventScroll: true });
}
// A page that is only just too tall closes up its gaps and fits, so nothing scrolls by a sliver
function snug() {
  if (scrollY > 0 || dlg.open) return; const d = document.documentElement, b = document.body.classList; b.remove('snug'); const over = d.scrollHeight - innerHeight; if (innerHeight - $('#svh').offsetHeight > 20) return; if (over > 0 && over <= 60) { b.add('snug'); if (d.scrollHeight > innerHeight) b.remove('snug'); }
}
new ResizeObserver(snug).observe(main); addEventListener('resize', snug);
addEventListener('hashchange', () => { if (view() !== 'play') { S.forceSetup = false; if (S.editing && round(S.editing)?.status === 'done') S.editing = null; } if (dlg.open) dlg.close(); render(true); });
Store.onchange = () => { const a = document.activeElement; if (main.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { S.stale = true; return; } render(); };
dlg.addEventListener('close', () => { if (S.stale && !main.contains(document.activeElement?.closest('input,textarea,select'))) { S.stale = false; render(); } });
document.addEventListener('focusout', () => setTimeout(() => { if (S.stale && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && view() !== 'play') { S.stale = false; render(); } }, 250));
Store.onsync = x => $('#sync').textContent = x === 'stuck' ? 'Offline' : '';
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ['home', 'club'].includes(view())) clubPull(); });
window.claude?.use?.('downloads').then(d => { S.downloads = d; if (view() === 'rounds') render(); }).catch(() => {});
S.asking = Promise.resolve(window.claude?.use?.('sample')).then(async a => { S.web = !!(await a?.limits().catch(() => null))?.webSearch; return S.ask = a || null; }).catch(() => null);
window.claude?.hot?.snapshot?.(() => ({ setup: S.setup, hole: S.hole, editing: S.editing, forceSetup: S.forceSetup, fc: S.fc, metric: S.metric, range: S.range }));
const boot = d => { if (d?.demo) d = {}; Object.assign(S, d || {}); if (Cloud && !Cloud.uid) { render(); const had = Cloud.texts; return void Cloud.ways().then(() => { if (Cloud.texts !== had) render(); }); } render(); Store.start(); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}

if (Cloud && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
