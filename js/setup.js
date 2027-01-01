import * as G from './golf.js';
import { $, dialog } from './dom.js';
import { esc } from './draw.js';
import { expectedTag } from './expected.js';
import { golfers } from './golfers.js';
import { invite, liveBlock } from './live-rounds.js';
import { CHEVRON, ROWICON, icon, nameAndHcp, segmented } from './markup.js';
import { playerFace } from './pictures.js';
import { goTo, render } from './screen.js';
import { leaveSheet, openSheet, sheetHeader } from './sheets.js';
import {
  GAMES,
  MODES,
  courses,
  currentRound,
  everyone,
  liveRound,
  myName,
  newId,
  profile,
  roundHistory,
  sameName,
  saveDoc,
  setProfile,
  state,
  today,
} from './state.js';
import {
  asPlayed,
  holeChoices,
  isHalf,
  nineFor,
  parText,
  parsFor,
  pickTee,
  plannedCourse,
  teeDot,
  teeFit,
  teeOpts,
  teesOf,
} from './tees.js';
import { toast } from './toast.js';
import { applyWeather, checkWeather, freshWeather } from './weather.js';

export const newSetup = (mode = 'holes') => {
  const f = plannedCourse();
  return {
    mode,
    cid: f.id,
    name: '',
    tee: '',
    rating: '',
    slope: '',
    nine: 'all',
    date: today(),
    q: {},
    game: profile().game || 'solo',
    picks: {},
    people: [],
    first: profile().first,
    drives: profile().drives || 0,
    net: !!profile().net,
    vs: !!profile().vs,
    group: !!profile().group,
    phones: profile().phones || 'all',
  };
};

export const gameIn = (s) => (s.past ? 'solo' : s.game === 'solo' && s.group ? 'stroke' : s.game); // stroke play on your own, or with others

export function setupView() {
  const s = (state.setup ||= newSetup());
  const cs = courses();
  const course = cs.find((x) => x.id === s.cid);
  s.nine = nineFor(course, s.nine);
  const c = asPlayed(course, s.nine);
  const T = teesOf(c);
  const qf = (k, l) =>
    `<label for="q${k}">${l}<input id="q${k}" data-set="q.${k}" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${esc(s.q[k])}"></label>`;
  const game = gameIn(s);
  const expects = c && !s.past && (game === 'solo' || s.phones === 'all');
  if (c && !s.past) {
    state.fc.cid = c.id;
    state.fc.nine = s.nine;
    applyWeather(c);
    state.ex = { c, nine: s.nine };
  }
  return `<form class="play" id="setup" novalidate>${
    s.past
      ? segmented(
          'mode',
          [
            ['holes', 'Hole by hole'],
            ['totals', 'Totals only'],
          ],
          s.mode,
          'How to score',
        )
      : segmented('game', Object.entries({ ...MODES, alt: 'Alt shot' }), s.game, 'Game')
  }
  <div class="group soft"><label class="item" for="scourse">${icon(ROWICON.course)}Course<select id="scourse">${cs.map((x) => `<option value="${esc(x.id)}" ${s.cid === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
  ${T.length > 1 && (game === 'solo' || s.phones === 'all') ? `<label class="item" for="stee"><span class="gi">${teeDot(s.tee || c.tee)}</span>${game === 'solo' ? 'Tees' : 'Your tees'}<select id="stee">${teeOpts(T, s.tee || c.tee)}</select></label>` : ''}${expects ? `<a class="item" href="#expected">${icon(ROWICON.target)}<span class="grow">Expected score${parText(c, s.nine)}</span>${roundHistory().base == null ? '<span class="val">Add handicap</span>' : '<b class="val xs" id="hexp"></b>'}${CHEVRON}</a>` : ''}</div>
  ${segmented('nine', holeChoices(course), s.nine, 'Holes')}
  ${
    s.game === 'solo' && !s.past
      ? segmented(
          'group',
          [
            ['', 'Just me'],
            ['1', 'With friends'],
          ],
          s.group ? '1' : '',
          'Who’s playing',
        )
      : ''
  }
  ${
    game === 'scramble'
      ? segmented(
          'vs',
          [
            ['', 'One team'],
            ['1', 'Two teams'],
          ],
          s.vs ? '1' : '',
          'Teams',
        )
      : ''
  }
  ${
    game === 'solo'
      ? ''
      : `<h3 class="mid">Who keeps score?</h3>` +
        segmented(
          'phones',
          [
            ['all', 'Everyone, live'],
            ['one', 'Only me'],
          ],
          s.phones,
          'Where scores are entered',
        ) +
        (s.phones === 'all' ? liveBlock({ ...s, game }, c) : playersBlock({ ...s, game }, c))
  }
  ${s.mode === 'totals' ? `<div><h3 class="mb-8">Totals</h3><div class="two">${qf('score', 'Score')}${qf('putts', 'Putts')}${qf('gir', 'Greens hit')}${qf('fw', 'Fairways hit')}${qf('fwOf', 'Fairways on the course')}${qf('pen', 'Penalties')}</div><p class="small mut mt-8">Only the score is needed.</p></div>` : ''}
  ${s.past ? `<label for="sdate">Date<input type="date" id="sdate" data-set="date" value="${esc(s.date)}" max="${today()}"></label>` : ''}
  <div class="sfoot"><p id="serr" role="alert"></p><button class="btn go">${s.mode === 'totals' ? 'Save round' : game !== 'solo' && s.phones === 'all' ? 'Invite players' : 'Tee off'}</button></div></form>`;
}

export const newHole = (par) => ({ par, score: null, putts: null, tee: null, app: null, pen: 0, dist: null });

export function newRound(c, nine, date) {
  const half = isHalf(c, nine);
  const pars = parsFor(c, nine);
  return {
    id: newId('r'),
    created: Date.now(),
    date,
    courseId: c.id,
    course: c.name,
    tee: c.tee,
    rating: half ? Math.round(c.rating * 5) / 10 : c.rating,
    slope: c.slope,
    holesN: pars.length,
    nine: half ? nine : 'all',
    par: G.sum(pars),
    weather: null,
    loc: c.loc || '',
    pars,
  };
}

export function begin() {
  const s = state.setup;
  const bad = (t, id) => {
    $('#serr').textContent = t;
    $('#' + id)?.focus();
  };
  const num = (v) => (String(v ?? '').trim() === '' ? null : Number(String(v).replace(',', '.')));
  let c = courses().find((x) => x.id === s.cid);
  if (!c) return bad('Pick a course first.', 'scourse');
  const pick = teesOf(c).find((t) => sameName(t.name, s.tee));
  if (pick && !sameName(pick.name, c.tee))
    saveDoc('courses', (c = { ...c, tee: pick.name, rating: pick.rating, slope: pick.slope })); // becomes the usual tee
  c = asPlayed(c, s.nine);
  if (!s.past) s.date = today();
  if (!/^\d{4}-\d\d-\d\d$/.test(s.date) || s.date > today()) return bad('Pick a date up to today.', 'sdate');
  const game = gameIn(s);
  const picks = chosen({ ...s, game });
  if (game !== 'solo' && s.phones === 'all') return invite(s, c, game);
  if (game !== 'solo' && !picks.length)
    return bad(
      game === 'best'
        ? 'Add who you’re playing with or against.'
        : game === 'alt'
          ? 'Pick your partner.'
          : game === 'stroke'
            ? 'Add who you’re playing with.'
            : 'Add who’s on your team.',
    );
  const r = newRound(c, s.nine, s.date);
  const pars = r.pars;
  delete r.pars;
  if (s.mode === 'totals') {
    const q = {};
    for (const k of ['score', 'putts', 'gir', 'fw', 'fwOf', 'pen']) {
      q[k] = num(s.q[k]);
      if (q[k] != null && !(Number.isInteger(q[k]) && q[k] >= 0))
        return bad('Totals need to be whole numbers.', 'q' + k);
    }
    if (q.score == null || q.score < r.holesN * 2 || q.score > r.holesN * 12)
      return bad(`Enter your total score for ${r.holesN} holes.`, 'qscore');
    if (q.putts != null && q.putts >= q.score) return bad('Putts can’t be more than your score.', 'qputts');
    if (q.gir > r.holesN) return bad(`Greens hit can’t be more than ${r.holesN}.`, 'qgir');
    if (q.fw != null) q.fwOf ??= pars.filter((p) => p > 3).length;
    if (q.fwOf > r.holesN) return bad('That is more fairways than holes.', 'qfwOf');
    if (q.fw > q.fwOf) return bad(`Fairways hit can’t be more than ${q.fwOf}.`, 'qfw');
    Object.assign(r, { status: 'done', quick: q });
  } else {
    if (liveRound()) return resolveLive();
    if (game !== 'solo')
      Object.assign(r, {
        game,
        team: [
          { id: 'me', name: myName(), hcp: roundHistory().hcp, side: 0 },
          ...picks
            .map((m) => ({
              id: m.id,
              name: m.name,
              hcp: m.hcp,
              side: game === 'best' || (game === 'scramble' && s.vs) ? s.picks[m.id] || 0 : 0,
              ...teeFit(c, r, pickTee(s, c, m.id)),
            }))
            .sort((a, b) => a.side - b.side),
        ],
        ...(game === 'alt'
          ? { first: s.first === 'them' ? picks[0].id : 'me' }
          : game === 'scramble'
            ? { drives: s.drives }
            : { net: game === 'best' && s.net && canNet(s, c) }),
      });
    if (game === 'scramble' && s.vs) {
      r.foes = r.team.filter((p) => p.side);
      r.team = r.team.filter((p) => !p.side);
      r.net = !!s.net && canNet(s, c);
      if (!r.foes.length || r.team.length < 2)
        return bad(r.foes.length ? 'Put someone on your team.' : 'Put someone on the other team.');
    }
    if (game === 'solo' || game === 'stroke') r.hcp = roundHistory().hcp;
    if (!s.past)
      setProfile({
        game: s.game,
        group: !!s.group,
        ...(game === 'scramble' ? { vs: !!s.vs } : {}),
        ...(game === 'solo'
          ? {}
          : {
              tees: {
                ...profile().tees,
                [c.id]: {
                  ...profile().tees?.[c.id],
                  ...Object.fromEntries(picks.map((m) => [m.id, pickTee(s, c, m.id)])),
                },
              },
            }),
        ...(game === 'alt' ? { first: s.first || 'me' } : game !== 'solo' ? { drives: s.drives, net: s.net } : {}),
      });
    Object.assign(r, { status: 'live', holes: pars.map(newHole) });
  }
  if (s.mode !== 'totals' && !s.past) r.start = r.last = r.created;
  teeOff(r, c);
}

export function teeOff(r, c) {
  saveDoc('rounds', r);
  state.setup = null;
  state.hole = 0;
  state.who = state.shot = null;
  const kept = r.start && freshWeather(c, 20);
  if (kept) saveDoc('rounds', { ...r, weather: { ...kept.w, src: 'start' }, wxStart: kept.w });
  else checkWeather(r.id, r.start ? 'start' : 'day');
  state.forceSetup = false;
  if (r.quick) {
    goTo('round-' + r.id);
  } else {
    state.editing = r.id;
    goTo('play');
  }
}

export const resolveLive = () => {
  state.forceSetup = false;
  state.editing = liveRound().id;
  toast('You already have a round in progress. Finish or discard it first.');
  goTo('play');
};

// Players you type in belong to the round being set up
export const typedPlayers = () => state.setup?.people || [];

export const setTypedPlayers = (L) => {
  if (state.setup) state.setup.people = L;
};

export const chosen = (s) => typedPlayers().slice(0, s.game === 'alt' ? 1 : 4);

export const PENCIL =
  '<svg class="pen" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.500 16.500l.8-3.600L13.200 4a1.700 1.700 0 0 1 2.400 0l.4.4a1.700 1.700 0 0 1 0 2.400L7.100 15.700z"/></svg>';

export const RULES = {
  stroke: [
    'Everyone plays their own ball and counts every stroke, penalties included.',
    'Finish every hole. There are no pick-ups.',
    'The lowest total wins. Net takes off each player’s handicap shots.',
  ],
  scramble: [
    'Everyone tees off.',
    'Pick the best shot. Everyone plays the next one from that spot.',
    'Repeat until the ball is in. The team has one score.',
    'With two teams, the lower team score wins the hole. With handicaps, the higher team gets the difference.',
    'Your event decides how you may place the ball and how many drives each player must supply.',
  ],
  best: [
    'Everyone plays their own ball for the whole hole.',
    'The lowest score on each side counts for that hole. If yours can’t help, pick up.',
    'In a match, the lower side wins the hole. It’s over when one side leads by more holes than are left.',
    'With handicaps in a match, the lowest player gets no shots and everyone else gets 90% of the difference. Without opponents, each player gets 85% of their course handicap.',
  ],
  alt: [
    'Two partners share one ball and take turns hitting it until it’s in.',
    'One partner tees off on every odd hole, the other on every even hole, no matter who putted last.',
    'A penalty stroke counts in the score but doesn’t change whose turn it is.',
    'If the wrong partner hits, you lose the hole in match play. In stroke play it’s two penalty strokes, and the right partner plays again from the same spot.',
  ],
};

export const rulesSheet = (g) => {
  openSheet(
    `${sheetHeader('<span></span>', GAMES[g], '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet how"><ol>${RULES[g].map((t) => `<li>${t}</li>`).join('')}</ol></div>`,
  );
  dialog.classList.add('short');
};

export const canNet = (s, c) => !!c?.si && roundHistory().hcp != null && chosen(s).every((m) => m.hcp != null);

export function playersBlock(s, c) {
  const alt = s.game === 'alt';
  const vs = s.game === 'scramble' && !!s.vs;
  const on = chosen(s);
  const T = [{ id: 'me', name: myName(), hcp: roundHistory().hcp }, ...on];
  const tees = teesOf(c);
  const title = alt
    ? 'You and your partner'
    : s.game === 'stroke'
      ? 'Players'
      : s.game === 'best' || vs
        ? 'Who’s playing'
        : 'Your team';
  const player = (p, k) => {
    const tee = k ? pickTee(s, c, p.id) : s.tee || c.tee;
    const info = expectedTag(tee, p.hcp, !k);
    return `<div class="item duo">${playerFace(T, k)}${k ? `<button type="button" class="pname" data-act="editmate" data-v="${esc(p.id)}" data-k="m${esc(p.id)}" aria-label="Edit ${esc(p.name)}"><b>${nameAndHcp(p)}${PENCIL}</b>${info}</button>` : `<span class="pname"><b>${nameAndHcp(p)}</b>${info}</span>`}${tees.length > 1 ? `<select ${k ? `data-ptee="${esc(p.id)}"` : 'id="stee"'} aria-label="${esc(p.name)}’s tees">${teeOpts(tees, tee)}</select>` : ''}</div>`;
  };
  const sides =
    (s.game === 'best' || vs) && on.length
      ? `<h3 class="mid gap2">Teams</h3><div class="group soft">${on.map((m, k) => `<div class="item"><span class="grow pl">${playerFace(T, k + 1)}<b>${esc(m.name)}</b></span><button type="button" class="sidebtn" data-act="side" data-v="${esc(m.id)}" data-k="s${esc(m.id)}">${s.picks[m.id] ? 'Against you' : 'With you'}</button></div>`).join('')}</div>`
      : '';
  const net = canNet(s, c)
    ? `<button type="button" class="item" data-act="net" data-k="net" role="switch" aria-checked="${!!s.net}"><span class="grow">Use handicaps</span><i class="sw"></i></button>`
    : '';
  const drives = `<label class="item" for="sdrives">Drives needed from each player<select id="sdrives">${[0, 1, 2, 3, 4].map((n) => `<option value="${n}" ${s.drives === n ? 'selected' : ''}>${n || 'None'}</option>`).join('')}</select></label>`;
  const noNet = `<p class="item mut">${c?.si ? 'Add everyone’s handicap to play with shots.' : 'Scores count without handicaps on this course.'}</p>`;
  const options =
    !on.length || s.game === 'stroke'
      ? ''
      : alt
        ? `<h3 class="mid gap2">Tees off on odd holes</h3>${segmented(
            'first',
            [
              ['me', myName()],
              ['them', on[0].name],
            ],
            s.first || 'me',
            'Tees off on odd holes',
          )}`
        : `<div class="group soft gap">${s.game === 'scramble' ? drives + (vs ? net : '') : net || noNet}</div>`;
  return `<div><h3 class="mid">${title}</h3><div class="group soft texp">${T.map(player).join('')}${on.length >= (alt ? 1 : 4) ? '' : `<button type="button" class="item add" data-act="newmate">${alt ? 'Add your partner' : 'Add a player'}</button>`}</div>${sides}${options}<button type="button" class="link ctr" data-act="rules" data-v="${s.game}">${GAMES[s.game]} rules</button></div>`;
}

const PLAYER_FIELDS = (m) =>
  `<p id="merr" role="alert" class="foot2"></p><div class="group"><label class="item" for="mn"><span class="grow"><b>Name</b></span><input id="mn" class="first-name inl" maxlength="24" autocomplete="off" autocapitalize="words" placeholder="First name" value="${esc(m?.name)}"></label><label class="item" for="mh"><span class="grow"><b>Handicap</b></span><input id="mh" class="inl" inputmode="decimal" maxlength="5" placeholder="Optional" value="${esc(m?.hcp)}"></label></div>`;

/** Change a player's name or handicap. */
export function playerSheet(m) {
  openSheet(
    `<form id="mf" data-id="${esc(m.id)}">${sheetHeader('<button type="button" class="tbtn" data-act="leave">Cancel</button>', 'Player', '<button class="tbtn strong">Save</button>')}<div class="sheet">${PLAYER_FIELDS(m)}${state.back !== 'card' ? `<div class="group gap"><button type="button" class="item del" data-act="delmate" data-v="${esc(m.id)}">Remove player</button></div>` : ''}</div></form>`,
  );
  dialog.classList.add('short');
}

const room = () => (state.setup?.game === 'alt' ? 1 : 4) - typedPlayers().length;

const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.500l3.800 3.800 7.200-8.300"/></svg>';

// Everyone with an account, ticked when they're playing
function accountRows() {
  const L = golfers().filter((p) => !p.me);
  const faces = [{ id: 'me', name: myName() }, ...L];
  return L.map((p, k) => {
    const on = typedPlayers().some((m) => m.id === p.id);
    return `<button type="button" class="item pickp" data-act="pickmate" data-v="${esc(p.id)}" data-k="pm${esc(p.id)}" role="checkbox" aria-checked="${on}" ${on || room() > 0 ? '' : 'disabled'}>${playerFace(faces, k + 1)}<span class="grow"><b>${nameAndHcp(p)}</b></span><i class="tick">${TICK}</i></button>`;
  }).join('');
}

/** Add players: anyone with an account, or someone typed in. */
export function addPlayersSheet() {
  const rows = accountRows();
  const partner = state.setup?.game === 'alt';
  openSheet(
    `<form id="mf" data-id="">${sheetHeader('<span></span>', partner ? 'Add your partner' : 'Add players', '<button type="button" class="tbtn strong" data-act="close">Done</button>')}<div class="sheet">${rows ? `<div class="group" id="accounts">${rows}</div><h3 class="mid gap2">Someone else</h3>` : ''}${PLAYER_FIELDS()}<button class="btn wide mt-16">Add</button></div></form>`,
  );
}

const join = (m) => {
  const s = state.setup;
  const against = s.game === 'scramble' && s.vs && typedPlayers().length;
  setTypedPlayers([...typedPlayers(), m]);
  s.picks[m.id] = against ? 1 : 0;
};

export function pickPlayer(id) {
  const p = golfers().find((g) => g.id === id);
  if (!p || !state.setup) return;
  if (typedPlayers().some((m) => m.id === id)) {
    setTypedPlayers(typedPlayers().filter((m) => m.id !== id));
    delete state.setup.picks[id];
  } else if (room() > 0) {
    const typed = typedPlayers().find((m) => sameName(m.name, p.name)); // typed in by hand before
    if (typed) setTypedPlayers(typedPlayers().filter((m) => m !== typed));
    join({ id, name: p.name, hcp: p.hcp });
  }
  render();
  if (state.setup.game === 'alt' && !room()) return dialog.close();
  $('#accounts').innerHTML = accountRows();
  $(`#accounts [data-v="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

export function savePlayer() {
  const id = $('#mf').dataset.id;
  const name = $('#mn').value.trim();
  const v = $('#mh').value.trim().replace(',', '.');
  const hcp = v === '' ? null : Number(v);
  const bad = (t) => {
    $('#merr').textContent = t;
  };
  if (!name) return bad('Add a name.');
  if (hcp != null && !(hcp >= -10 && hcp <= 54)) return bad('A handicap is a number up to 54.');
  if (
    (state.back === 'card' ? everyone(currentRound() || {}) : typedPlayers()).some(
      (m) => m.id !== id && sameName(m.name, name),
    )
  )
    return bad('You already have a player with that name.');
  if (state.back === 'card') {
    const r = currentRound();
    const p = r && everyone(r).find((p) => p.id === id);
    if (p) {
      Object.assign(p, { name, hcp });
      saveDoc('rounds', r);
    }
    render();
    return leaveSheet();
  }
  if (id) {
    setTypedPlayers(typedPlayers().map((x) => (x.id === id ? { id, name, hcp } : x)));
  } else {
    if (room() < 1) return bad('That’s everyone for this game.');
    const made = 'm-' + name.toLowerCase().replace(/[|\s]+/g, '-');
    join({ id: typedPlayers().some((x) => x.id === made) ? newId('m') : made, name, hcp });
  }
  leaveSheet();
  render();
}
