import { load, save, uid } from './cloud/client.js';
import { Live } from './cloud/live.js';
import { $, dialog } from './dom.js';
import { esc } from './draw.js';
import { expectedTag } from './expected.js';
import { oneDecimal } from './format.js';
import { segmented } from './markup.js';
import { holeNo } from './photo-views.js';
import { pictureCache, playerFace, pullPictures, sendPicture, syncMyPicture } from './pictures.js';
import { tidyHole } from './play.js';
import { playerCard, putTee, recard, sendTee } from './scorecard.js';
import { goTo, refresh, render, view } from './screen.js';
import { newHole, newRound, resolveLive, teeOff } from './setup.js';
import { openSheet, sheetHeader } from './sheets.js';
import { altBy } from './shots.js';
import {
  GAMES,
  absHole,
  ballAt,
  courses,
  currentRound,
  everyone,
  findRound,
  isNewHere,
  liveRound,
  ownBall,
  profile,
  roundHistory,
  rounds,
  sameName,
  saveDoc,
  setProfile,
  state,
  today,
} from './state.js';
import { Store } from './store.js';
import { holesOn, isHalf, teeFit, teeOpts, teesOf } from './tees.js';
import { toast } from './toast.js';
import { SHARED, cleanSetup, cleanShared, cleanText, explain, numberWithin, wholeWithin } from './validate.js';
import { fetchWeather } from './weather.js';

// Each phone keeps its own copy of the round, so stats stay private. Only what the others need is shared.
export const bareSetup = (f) => {
  if (profile().name) return f();
  state.named = f;
  openSheet(
    `<form id="nmf">${sheetHeader('<button type="button" class="tbtn" data-act="close">Cancel</button>', 'Your name', '<button class="tbtn strong">Next</button>')}<div class="sheet"><div class="group"><label class="item" for="nm"><span class="grow"><b>Name</b></span><input id="nm" class="first-name inl" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="First name"></label></div><p id="nmerr" class="foot2" role="alert">The other players will see this.</p></div></form>`,
    '#nm',
  );
};

export const myHandicap = () => {
  const h = roundHistory().hcp;
  return h == null ? null : Math.round(h * 10) / 10;
};

export const liveBlock = (s, c) =>
  `<div>${s.game === 'scramble' ? `<div class="group soft"><label class="item" for="sdrives">Drives needed from each player<select id="sdrives">${[0, 1, 2, 3, 4].map((n) => `<option value="${n}" ${s.drives === n ? 'selected' : ''}>${n || 'None'}</option>`).join('')}</select></label>${s.vs && c?.si ? `<button type="button" class="item" data-act="net" data-k="net" role="switch" aria-checked="${!!s.net}"><span class="grow">Use handicaps</span><i class="sw"></i></button>` : ''}</div>` : s.game === 'best' && c?.si ? `<div class="group soft"><button type="button" class="item" data-act="net" data-k="net" role="switch" aria-checked="${!!s.net}"><span class="grow">Use handicaps</span><i class="sw"></i></button></div>` : ''}<button type="button" class="link ctr" data-act="rules" data-v="${s.game}">${GAMES[s.game]} rules</button></div>`;

export const setLobby = (id) => {
  state.lobby = id;
  state.game = null;
  save('golf.lobby.' + uid, id);
  Live.watch(id || tracked());
};

export const tracked = () =>
  state.lobby ||
  rounds()
    .filter((r) => r.live && (r.status === 'live' || Date.now() - r.created < 432e5))
    .sort((a, b) => b.created - a.created)[0]?.live ||
  null;

export function invite(s, c, game) {
  if (liveRound()) return resolveLive();
  bareSetup(async () => {
    if (dialog.open) dialog.close();
    const b = $('#setup .btn.go');
    if (b) {
      b.disabled = true;
      b.textContent = 'Setting up';
    }
    try {
      const g = await Live.create(
        {
          game,
          course: c,
          nine: isHalf(c, s.nine) ? s.nine : 'all',
          vs: game === 'scramble' && !!s.vs,
          net: !!((game === 'best' || (game === 'scramble' && s.vs)) && s.net && c.si),
          drives: game === 'scramble' ? s.drives : 0,
        },
        profile().name,
        myHandicap(),
      );
      setProfile({ game: s.game, group: !!s.group, vs: !!s.vs, phones: 'all', drives: s.drives, net: s.net });
      state.setup = null;
      setLobby(g.id);
      toLobby();
    } catch (e) {
      const el = $('#serr');
      if (el) el.textContent = explain(e);
      if (b?.isConnected) {
        b.disabled = false;
        b.textContent = 'Invite players';
      }
    }
  });
}

export function joinSheet(msg = '') {
  openSheet(
    `<form id="jf">${sheetHeader('<button type="button" class="tbtn" data-act="close">Cancel</button>', 'Join a round', '<span></span>')}<div class="sheet"><div class="group"><label class="item" for="jc"><input id="jc" class="full codein" maxlength="7" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Round code" placeholder="Round code"></label></div><p id="jerr" class="foot2 mid" role="alert">${esc(msg)}</p><button class="btn go wide" id="jgo">Join</button></div></form>`,
    '#jc',
  );
}

export function join(code) {
  code = String(code)
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase();
  if (code.length !== 6)
    return $('#jerr') ? void ($('#jerr').textContent = 'The code has six letters and numbers.') : joinSheet();
  bareSetup(async () => {
    const say = (t) => {
      if ($('#jerr')) {
        $('#jerr').textContent = t;
        $('#jgo').disabled = false;
      } else joinSheet(t);
    };
    if ($('#jgo')) $('#jgo').disabled = true;
    try {
      const g = await Live.join(code, profile().name, myHandicap());
      if (findRound('g' + g.id)) {
        state.editing = 'g' + g.id;
        return goTo('play');
      }
      if (liveRound()) {
        if (g.status === 'lobby') Live.leave(g.id).catch(() => {});
        if (dialog.open) dialog.close();
        return resolveLive();
      }
      const c = g.setup.course;
      const last =
        courses().find((x) => x.id === c.id)?.tee ||
        rounds()
          .filter((x) => x.courseId === c.id && x.tee)
          .sort((a, b) => b.created - a.created)[0]?.tee;
      if (g.status === 'lobby' && last && !sameName(last, c.tee) && teesOf(c).some((t) => sameName(t.name, last)))
        await Live.tee(g.id, last).catch(() => {}); // the tees you played here last time
      setLobby(g.id);
      toLobby();
    } catch (e) {
      say(explain(e));
    }
  });
}

export const toLobby = () => {
  if (location.hash === '#home') {
    render(true);
    return lobby();
  }
  addEventListener('hashchange', () => setTimeout(lobby), { once: true });
  location.hash = 'home';
}; // changing page closes any open sheet

export const inviteUrl = () => location.origin + location.pathname + '#join-' + state.game.code;

export function lobbyTee(id, tee) {
  const d = state.game;
  const me = d?.players.find((p) => p.user_id === id);
  if (!me) return;
  const was = me.tee;
  me.tee = tee;
  document.activeElement?.blur();
  lobby();
  Live.tee(d.id, tee, id).catch((e) => {
    me.tee = was;
    lobby();
    if ($('#lerr')) $('#lerr').textContent = explain(e);
  });
}

export function lobby() {
  // who's in, before the first tee
  const d = state.game;
  const me = uid;
  if (!d)
    return (
      openSheet(
        `${sheetHeader('<span></span>', 'Your round', '<button class="tbtn strong" data-act="close">Close</button>')}<div class="sheet" id="lobby"><p class="state"><i class="spin"></i>Loading</p></div>`,
      ),
      dialog.classList.add('short'),
      Live.look()
    );
  state.ex = { c: d.setup.course, nine: d.setup.nine || 'all' };
  fetchWeather(d.setup.course);
  const LT = teesOf(d.setup.course);
  const lt = (p) => (p.tee && LT.find((t) => sameName(t.name, p.tee))?.name) || d.setup.course.tee;
  const host = d.host === me;
  const P = [...d.players].sort((a, b) => (b.user_id === me) - (a.user_id === me));
  const T = P.map((p) => ({ id: p.user_id === me ? 'me' : p.user_id, name: p.name }));
  const my = P[0]?.side || 0;
  const boss = P.find((p) => p.user_id === d.host);
  const alt = d.setup.game === 'alt';
  const first = state.firstId && P.some((p) => p.user_id === state.firstId) ? state.firstId : d.host;
  const kept = dialog.open && $('#lobby') ? document.activeElement?.dataset?.k : null;
  const html = `${sheetHeader('<button class="tbtn" data-act="lvlobby">Leave</button>', GAMES[d.setup.game], '<button class="tbtn strong" data-act="close">Close</button>')}<div class="sheet" id="lobby"><p class="foot2 mid">${esc(d.setup.course.name)}, ${isHalf(d.setup.course, d.setup.nine) ? `${d.setup.nine} 9` : `${holesOn(d.setup.course)} holes`}</p><div class="code"><span>Round code</span><b aria-label="Round code ${d.code.split('').join(' ')}">${d.code.slice(0, 3)}<i></i>${d.code.slice(3)}</b><button class="btn wide ${P.length < 2 ? 'go' : ''}" data-act="share" data-k="share">Send invite link</button></div>
  <div class="group gap texp">${P.map((p, k) => `<label class="item duo">${playerFace(T, k)}<span><b>${esc(p.name)}</b>${p.hcp == null ? '' : `<small>Handicap ${oneDecimal(p.hcp)}</small>`}${expectedTag(lt(p), p.hcp, p.user_id === me)}</span>${LT.length > 1 ? `<select data-ltee="${esc(p.user_id)}" data-k="lt${esc(p.user_id)}" aria-label="${esc(p.name)}’s tees">${teeOpts(LT, lt(p))}</select>` : ''}</label>`).join('')}</div>
  ${
    (d.setup.game === 'best' || d.setup.vs === true) && P.length > 1
      ? `<h3 class="mid gap2">Teams</h3><div class="group">${P.slice(1)
          .map(
            (p, k) =>
              `<div class="item"><span class="grow pl">${playerFace(T, k + 1)}<b>${esc(p.name)}</b></span>${host ? `<button class="sidebtn" data-act="lside" data-v="${esc(p.user_id)}" data-k="ls${esc(p.user_id)}">${p.side !== my ? 'Against you' : 'With you'}</button>` : `<span class="val">${p.side !== my ? 'Against you' : 'With you'}</span>`}</div>`,
          )
          .join('')}</div>`
      : ''
  }
  ${
    host && alt && P.length > 1
      ? `<h3 class="mid gap2">Tees off on odd holes</h3>${segmented(
          'lfirst',
          P.map((p) => [esc(p.user_id), esc(p.name)]),
          first,
          'Tees off on odd holes',
        )}`
      : ''
  }
  ${host ? (P.length < 2 ? '<p class="state" role="status">Players show up here as they join</p>' : '<button class="btn go wide gap2" data-act="livego" data-k="livego">Tee off</button>') : `<p class="state" role="status">Waiting for ${esc(boss?.name || 'the host')} to tee off</p>`}<p id="lerr" class="foot2 mid" role="alert"></p></div>`;
  if (dialog.open && $('#lobby')) {
    if (state.lobbyHtml === html || document.activeElement?.dataset?.ltee) return;
    dialog.innerHTML = html;
    if (kept) $(`[data-k="${CSS.escape(kept)}"]`, dialog)?.focus({ preventScroll: true });
  } else openSheet(html);
  dialog.classList.add('short');
  state.lobbyHtml = html;
}

// In a live round you stay on your hole when the others go ahead; the top bar says so and takes you there
export function movedOn(r, i, best) {
  const h = r.holes[i];
  const T = r.team.filter((p) => p.id !== 'me');
  const over = best ? r.team.every((p) => ballAt(h, p.id) != null) : h.score != null;
  const seen = Live.at || {};
  const on = (p) => seen[p.id] ?? (best ? r.holes.findLastIndex((q) => ballAt(q, p.id) != null) : -1);
  const ahead = T.filter((p) => on(p) > i);
  let to = -1;
  let who = '';
  if (ahead.length) {
    const n = {};
    ahead.forEach((p) => {
      n[on(p)] = (n[on(p)] || 0) + 1;
    });
    to = +Object.entries(n).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    const L = ahead.filter((p) => on(p) === to).map((p) => esc(p.name));
    who =
      L.length === 1
        ? `${L[0]} is`
        : L.length === T.length && L.length > 2
          ? 'Everyone else is'
          : L.length === 2 && L.join('').length < 13
            ? `${L[0]} and ${L[1]} are`
            : `${L.length} players are`;
  } else if (!best) {
    to = r.holes.findLastIndex((q) => q.score != null);
    if (to > i) who = 'Your group is';
  }
  if (!who || to <= i || (!over && !(best && h.score == null))) return null;
  const no = holeNo(r, to);
  const at = `${who} on hole ${no}`;
  return over
    ? { to, no, top: `Hole ${holeNo(r, i)} is done`, sub: at }
    : { to, no, top: at, sub: 'Add your score here first' };
}

export function startLive(d) {
  // the host teed off: make this phone's copy of the round
  const s = cleanSetup(d.setup);
  const me = d.players.find((p) => p.user_id === uid);
  setLobby(null);
  if (dialog.open) dialog.close();
  if (!s || !me) return toast('That round couldn’t be opened');
  if (!courses().some((c) => c.id === s.course.id)) saveDoc('courses', s.course);
  const own = teesOf(s.course).find((t) => sameName(t.name, me.tee));
  const r = newRound(
    own ? { ...s.course, tee: own.name, rating: own.rating, slope: own.slope } : s.course,
    s.nine,
    today(),
  );
  const holes = r.pars.map(newHole);
  delete r.pars;
  const N = (p) => ({
    id: p.user_id,
    name: cleanText(p.name, 24) || 'Player',
    hcp: numberWithin(p.hcp ?? NaN, -10, 54),
    side: p.side === me.side ? 0 : 1,
    ...teeFit(s.course, r, p.tee),
  });
  const team = [
    { ...N(me), id: 'me', side: 0 },
    ...d.players
      .filter((p) => p !== me)
      .map(N)
      .sort((a, b) => a.side - b.side),
  ];
  Object.assign(
    r,
    { id: 'g' + d.id, live: d.id, game: s.game, team, status: 'live', holes, start: r.created, last: r.created },
    s.game === 'alt'
      ? { first: s.first === uid ? 'me' : team[1].id }
      : s.game === 'scramble'
        ? {
            drives: s.drives,
            ...(s.vs
              ? {
                  side: me.side ? 1 : 0,
                  net: s.net,
                  foes: team.filter((p) => p.side),
                  team: team.filter((p) => !p.side),
                }
              : {}),
          }
        : { net: s.net },
  );
  setProfile({ ...(s.game === 'stroke' ? { game: 'solo', group: true } : { game: s.game }), phones: 'all' });
  if (s.game === 'stroke') r.hcp = team[0].hcp;
  state.editing = null;
  teeOff(r, s.course);
  Live.watch(d.id);
  mergeLive(d);
}

export function scoreFor(r, h, id, n) {
  // another player's score, entered here; their putts and penalties still have to fit inside it
  const p = { score: n };
  const x = h.ox?.[id];
  if (x && n != null) {
    if (x.putts != null && x.putts >= n) p.putts = null;
    if (x.pen) p.pen = Math.min(x.pen, Math.max(0, n - (p.putts === null ? 0 : x.putts || 0) - 1));
    h.ox = { ...h.ox, [id]: { ...x, ...('putts' in p ? { putts: null } : {}), ...('pen' in p ? { pen: p.pen } : {}) } };
  }
  Live.send(r.live, absHole(r, state.hole), p, id);
}

export function sendHole(r, i, was) {
  const h = r.holes[i];
  const p = {};
  for (const k of r.game === 'stroke'
    ? ['score', 'putts', 'pen']
    : r.game === 'best'
      ? ['score']
      : r.game === 'alt'
        ? SHARED.slice(0, -1)
        : SHARED)
    if (JSON.stringify(h[k] ?? null) !== JSON.stringify(was[k] ?? null))
      p[k] = k === 'by' ? (h.by?.map((x) => (x === 'me' ? uid : x)) ?? null) : (h[k] ?? null);
  if (Object.keys(p).length) Live.send(r.live, absHole(r, i), p);
}

export function mergeLive(d) {
  // other phones' scores into this one, leaving alone anything still on its way out
  const r = findRound('g' + d.id);
  if (!r) return;
  const was = JSON.stringify(r);
  const ids = new Set(r.team.map((p) => p.id));
  for (const q of d.holes) {
    const i = q.hole - (r.nine === 'back' ? 9 : 0);
    const h = r.holes[i];
    if (!h || !q.data) continue;
    if (ownBall(r)) {
      const me = q.ball === uid;
      if (!me && !ids.has(q.ball)) continue;
      const out = Live.waiting(r.live, q.hole, me ? null : q.ball);
      const got = {};
      for (const k of r.game === 'stroke' ? ['score', 'putts', 'pen'] : ['score'])
        if (k in q.data && !(k in out)) got[k] = wholeWithin(q.data[k], k === 'score' ? 1 : 0, 20);
      if (me) {
        if ('pen' in got) got.pen ||= 0;
        if (Object.keys(got).some((k) => (h[k] ?? null) !== got[k])) {
          Object.assign(h, got);
          tidyHole(h);
        }
      } // someone else may have entered it
      else {
        const { score, ...x } = got;
        if ('score' in got) h.o = { ...h.o, [q.ball]: score };
        if (r.game === 'stroke') h.ox = { ...h.ox, [q.ball]: { putts: null, pen: null, ...h.ox?.[q.ball], ...x } };
      }
      continue;
    }
    if (r.side != null && q.ball !== 'team' + r.side) {
      if (r.foes?.length && 'score' in q.data && !('score' in Live.waiting(r.live, q.hole, r.foes[0].id)))
        h.foe = wholeWithin(q.data.score, 1, 20);
      continue;
    }
    const mineToo = Live.waiting(r.live, q.hole);
    const o = cleanShared(q.data, ids);
    for (const k of Object.keys(o)) if (!(k in mineToo)) h[k] = o[k];
    if (r.game === 'alt') h.by = h.score == null ? null : altBy(r, i);
  }
  for (const q of d.players) {
    const me = q.user_id === uid;
    const id = me ? 'me' : q.user_id;
    if (r.teeSend?.[id] || (!me && !everyone(r).some((p) => p.id === id))) continue;
    putTee(r, id, q.tee || d.setup.course?.tee);
  }
  if (r.teeSend) sendTee(r.id);
  if (JSON.stringify(r) !== was) {
    saveDoc('rounds', r);
    refresh();
    if (dialog.open && $('#card') && currentRound()?.id === r.id && document.activeElement?.tagName !== 'SELECT')
      recard();
    const pc = dialog.open ? $('#pcard')?.dataset.v : null;
    if (pc?.startsWith(r.id + '|')) {
      const y = dialog.scrollTop;
      playerCard(...pc.split('|'));
      dialog.scrollTop = y;
    }
  }
}

export const CODE = /^#join-([A-Za-z0-9]{6})$/;

export const readInvite = () => {
  const m = location.hash.match(CODE);
  if (m) {
    save('golf.join', m[1].toUpperCase());
    history.replaceState(null, '', location.pathname + '#home');
  }
};

export function afterDraw() {
  // after each draw
  if (Store.state === 'loading') return;
  Live.watch(tracked());
  const code = load('golf.join', null);
  if (code && Store.state === 'ready' && !isNewHere()) {
    save('golf.join', null);
    setTimeout(() => join(code));
  }
}

export function startLiveRounds() {
  if (uid) {
    state.lobby = load('golf.lobby.' + uid, null);
    Live.onmove = () => {
      if (view() === 'play' && !state.forceSetup) refresh();
    };
    syncMyPicture();
    addEventListener('online', () => pictureCache.due && sendPicture());
    Live.onchange = (id, d) => {
      if (d)
        pullPictures(
          id,
          d.players.map((p) => p.user_id),
        );
      if (id === state.lobby) {
        if (!d || !d.players.some((p) => p.user_id === uid)) {
          setLobby(null);
          if ($('#lobby')) dialog.close();
          render();
          return toast('That round was called off');
        }
        if (Store.state === 'loading') return;
        if (d.status === 'live') return findRound('g' + d.id) ? setLobby(null) : startLive(d);
        state.game = d;
        if (dialog.open && $('#lobby')) lobby();
        return;
      }
      if (d) mergeLive(d);
    };
  }
  readInvite();
  addEventListener('hashchange', readInvite); // before the page's own listener, so an invite opens on the front page
}
