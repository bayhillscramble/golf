import * as G from './golf.js';
import { esc } from './draw.js';
import { signed } from './format.js';
import { strokeIndexes } from './hole-plan.js';
import { avatar, faces } from './pictures.js';
import { leaders, tallyOf, teamTable } from './scorecard.js';
import { counts } from './shots.js';
import { absHole, ballAt, duel, nameOf, names, oneBall, ours, roundHistory, theirs } from './state.js';
import { courseHandicap } from './tees.js';

// Best ball
export const playingHandicap = (r, p) => courseHandicap(p.hcp, p.id === 'me' || !p.rating ? r : p, r.holesN, r.par); // from the tees that player is on

export function teamHandicap(r, P) {
  // USGA allowances, lowest handicap first
  const C = P.map((p) => playingHandicap(r, p)).sort((a, b) => a - b);
  const W =
    r.game === 'alt' ? [0.5, 0.5] : { 2: [0.35, 0.15], 3: [0.3, 0.2, 0.1], 4: [0.25, 0.2, 0.15, 0.1] }[C.length];
  return W && C.every((c) => c != null) ? Math.round(G.sum(C.map((c, k) => c * W[k]))) : null;
}

export function netOf(r) {
  // shots received on each hole by the ball you are scoring, or null when there is no net score
  const si = strokeIndexes(r);
  if (!si) return null;
  if (r.game === 'best') {
    const off = handicapBase(r);
    return off && ((i) => off('me', i));
  }
  let n;
  if (!oneBall(r)) n = courseHandicap(r.hcp ?? (r.status === 'live' ? roundHistory().hcp : null), r, r.holesN, r.par);
  else n = teamHandicap(r, r.team);
  return n == null ? null : (i) => G.strokesOn(n, si, i);
}

export function handicapBase(r) {
  // shots each player gets, or null when playing without handicaps
  if (!r.net || !strokeIndexes(r)) return null;
  const SI = Object.fromEntries(r.team.map((p) => [p.id, strokeIndexes(r, p.id)]));
  const C = Object.fromEntries(r.team.map((p) => [p.id, playingHandicap(r, p) || 0]));
  const low = r.team.some((p) => p.side) ? Math.min(...Object.values(C)) : 0;
  const vs = r.team.some((p) => p.side);
  const N = Object.fromEntries(
    Object.entries(C).map(([k, c]) => [k, vs ? Math.round(0.9 * (c - low)) : Math.round(0.85 * c)]),
  ); // USGA allowances for four-ball
  return (id, i) => G.strokesOn(N[id], SI[id], i);
}

export const versusTeam = (r) => r.team.some((p) => p.side);

export function duelOff(r) {
  // with handicaps, the higher team gets the difference
  const si = r.net && strokeIndexes(r);
  const a = si ? teamHandicap(r, r.team) : null;
  const b = si ? teamHandicap(r, r.foes) : null;
  if (a == null || b == null) return null;
  return (id, i) => (id === 'me' ? G.strokesOn(Math.max(0, a - b), si, i) : G.strokesOn(Math.max(0, b - a), si, i));
}

export const duelAs = (r) => ({
  holesN: r.holesN,
  team: [
    { id: 'me', side: 0 },
    { id: 'foe', side: 1 },
  ],
  holes: r.holes.map((h) => ({ score: h.score, o: { foe: h.foe ?? null } })),
});

export const matchOf = (r) =>
  duel(r) ? G.match(duelAs(r), duelOff(r)) : r.game === 'best' && versusTeam(r) ? G.match(r, handicapBase(r)) : null;

export const duelSum = (r, id) => {
  const L = r.holes.map((h) => [id === 'me' ? h.score : h.foe, h.par]).filter((x) => x[0] != null);
  return { n: L.length, sum: G.sum(L.map((x) => x[0])), over: G.sum(L.map((x) => x[0] - x[1])) };
};

export const duelTable = (r) =>
  `<div class="group gap duelt">${[
    ['me', r.team, ours(r)],
    ['foe', r.foes, theirs(r)],
  ]
    .map(([id, L, n]) => {
      const t = duelSum(r, id);
      return `<div class="item">${faces(r, L)}<span class="grow"><b>${esc(n)}</b>${t.n ? `<small>${t.sum}, ${t.n === r.holesN ? 'finished' : `after ${t.n}`}</small>` : ''}</span><span class="val big ${t.n && t.over < 0 ? 'rd' : ''}">${t.n ? signed(t.over) : '–'}</span></div>`;
    })
    .join('')}</div>`;

export const matchHead = (m) =>
  m.up === 0
    ? ['Tied', 'Match', true]
    : m.over
      ? [m.text.replace(' & ', '&'), m.up > 0 ? 'Won' : 'Lost', true]
      : [`${Math.abs(m.up)} ${m.up > 0 ? 'up' : 'down'}`, 'Match', true];

export const matchSays = (m, [won, lost] = ['You won', 'You lost']) =>
  m.up === 0 ? 'Match halved' : m.up > 0 ? `${won} ${m.text}` : `${lost} ${m.text.replace(' down', ' up')}`;

export const duelGrid = (r) => {
  const off = duelOff(r);
  const half = (x, y) => {
    const H = r.holes.slice(x, y);
    return !H.length
      ? ''
      : `<table class="card duelc mt-14"><thead><tr><th>Hole</th>${H.map((_, j) => `<th>${absHole(r, x + j) + 1}</th>`).join('')}</tr></thead><tbody>${[
          ['me', 'You'],
          ['foe', 'Them'],
        ]
          .map(
            ([id, n]) =>
              `<tr><td>${n}</td>${H.map((h, j) => {
                const A =
                  h.score == null || h.foe == null
                    ? null
                    : h.foe - (off?.('foe', x + j) || 0) - (h.score - (off?.('me', x + j) || 0));
                const w = A && (id === 'me' ? A > 0 : A < 0);
                return `<td class="${w ? 'ct' : ''}">${(id === 'me' ? h.score : h.foe) ?? '–'}</td>`;
              }).join('')}</tr>`,
          )
          .join('')}</tbody></table>`;
  };
  return half(0, 9) + half(9, 18);
};

export function duelResult(r) {
  const m = matchOf(r);
  const a = duelSum(r, 'me');
  const b = duelSum(r, 'foe');
  return `<section class="band soft mid"><h1>${m.thru ? matchSays(m) : 'No match'}</h1><p class="mt-6">Against ${esc(theirs(r))}${a.n && a.n === b.n ? `. ${a.sum} to ${b.sum}` : ''}${r.net ? ', with handicaps' : ''}.</p><div class="left">${duelTable(r)}</div>${duelGrid(r)}<p class="small mut mt-12">Shaded holes are the ones each team won.</p></section>`;
}

export function teamOver(r, side = 0) {
  const off = handicapBase(r);
  const L = r.holes.map((h, i) => [G.bestOn(r, i, side, off)?.v, h.par]).filter((x) => x[0] != null);
  return { n: L.length, over: G.sum(L.map((x) => x[0] - x[1])), sum: G.sum(L.map((x) => x[0])) };
}

export function bestHead(r) {
  // [figure, label, whether any hole counts yet]
  const o = teamOver(r);
  if (!o.n) return ['First tee', 'Best ball' + (r.net ? ', with handicaps' : '')];
  const m = versusTeam(r) && G.match(r, handicapBase(r));
  if (!m || !m.thru) return [signed(o.over), 'Team', true];
  return matchHead(m);
}

export function whoRow(r, i, who) {
  if (duel(r)) {
    const h = r.holes[i];
    const off = duelOff(r);
    const v = (id, s) => (s == null ? null : s - (off?.(id, i) || 0));
    const A = v('me', h.score);
    const B = v('foe', h.foe);
    const chip = (id, L, s, win, g) =>
      `<button data-act="who" data-v="${id}" data-k="who${id}" aria-pressed="${who === id}" class="${win ? 'win' : ''}" aria-label="${esc(names(L.map((p) => p.name)))}, ${s ?? 'no score'}">${faces(r, L)}<span><b>${esc(L.map((p) => p.name.split(' ')[0]).join(', '))}</b><small>${s ?? '–'}${g > 0 ? ' ' + '•'.repeat(g) : ''}</small></span></button>`;
    return `<div class="whos two">${chip('me', r.team, h.score, A != null && B != null && A < B, off?.('me', i))}<i class="vs2">v</i>${chip('foe', r.foes, h.foe, A != null && B != null && B < A, off?.('foe', i))}</div>`;
  }
  if (r.game === 'stroke')
    return `<div class="whos">${r.team
      .map((p) => {
        const s = ballAt(r.holes[i], p.id);
        const k = tallyOf(r, p);
        return `<button data-act="who" data-v="${esc(p.id)}" data-k="who${esc(p.id)}" aria-pressed="${p.id === who}" aria-label="${esc(p.name)}, ${s === 'x' ? 'picked up' : (s ?? 'no score')} here, ${k.n ? signed(k.over) + ' in all' : 'not started'}">${avatar(r, p.id)}<span><b>${esc(p.name.split(' ')[0])}</b><small>${s === 'x' ? 'Out' : (s ?? '–')}${k.n ? `<em>${signed(k.over)}</em>` : ''}</small></span></button>`;
      })
      .join('')}</div>`;
  const h = r.holes[i];
  const off = handicapBase(r);
  const A = G.bestOn(r, i, 0, off);
  const B = G.bestOn(r, i, 1, off);
  const one = (p) => {
    const s = ballAt(h, p.id);
    const win = (p.side ? B : A)?.who.includes(p.id);
    const g = off?.(p.id, i);
    return `<button data-act="who" data-v="${esc(p.id)}" data-k="who${esc(p.id)}" aria-pressed="${p.id === who}" class="${win ? 'win' : ''}">${avatar(r, p.id)}<span><b>${esc(p.name.split(' ')[0])}</b><small>${s === 'x' ? 'Out' : (s ?? '–')}${g > 0 ? ' ' + '•'.repeat(g) : ''}</small></span></button>`;
  };
  const us = r.team.filter((p) => !p.side);
  const them = r.team.filter((p) => p.side);
  return `<div class="whos">${us.map(one).join('')}${them.length ? `<i class="vs2">v</i>${them.map(one).join('')}` : ''}</div>`;
}

export function otherBall(r, i, who) {
  if (duel(r)) return `<div class="board">${duelTable(r)}</div>`;
  if (r.game === 'stroke') return `<div class="board">${leaders(r, true)}</div>`;
  return `${r.live ? `<button class="btn out" data-act="pcard" data-v="${esc(r.id)}|${esc(who)}">${esc(nameOf(r, who))}’s scorecard</button>` : `<button class="btn out" data-act="score" data-v="x" data-k="scorex" aria-pressed="${r.holes[i].o?.[who] === 'x'}">Picked up</button>`}<div class="board">${teamTable(r)}</div>`;
}

export function bestResult(r) {
  const o = teamOver(r);
  const m = versusTeam(r) && G.match(r, handicapBase(r));
  const vs = m && m.thru;
  const them = r.team.filter((p) => p.side).map((p) => p.name);
  const us = r.team.filter((p) => !p.side);
  const top = us.map((p) => [p, counts(r, p.id)]).sort((a, b) => b[1] - a[1])[0];
  const half = (x, y) => {
    const H = r.holes.slice(x, y);
    return !H.length
      ? ''
      : `<table class="card mt-14"><thead><tr><th>Hole</th>${H.map((_, j) => `<th>${absHole(r, x + j) + 1}</th>`).join('')}</tr></thead><tbody>${r.team
          .map(
            (p) =>
              `<tr><td>${avatar(r, p.id, 'xs')}</td>${H.map((h, j) => {
                const s = ballAt(h, p.id);
                const w = G.bestOn(r, x + j, p.side || 0, handicapBase(r))?.who.includes(p.id);
                return `<td class="${w ? 'ct' : ''}">${s === 'x' ? '×' : (s ?? '–')}</td>`;
              }).join('')}</tr>`,
          )
          .join('')}</tbody></table>`;
  };
  return `<section class="band soft mid"><h1>${vs ? (m.up === 0 ? 'Match halved' : m.up > 0 ? `You won ${m.text}` : `You lost ${m.text}`) : `Team ${o.sum || '–'}`}</h1><p class="mt-6">${vs ? `Against ${esc(names(them))}${us.length > 1 ? `. Best ball ${o.sum}, ${signed(o.over)}` : ''}` : `${o.over ? signed(o.over) + ' against par' : 'Even with par'}${o.n < r.holesN ? ` after ${o.n} holes` : ''}`}${r.net ? ', with handicaps' : ''}.${us.length > 1 && top[1] ? ` ${top[0].id === 'me' ? 'Your ball' : esc(top[0].name) + '’s ball'} counted most, on ${top[1]} holes.` : ''}</p>
  <div class="left">${teamTable(r)}</div>${half(0, 9)}${half(9, 18)}<p class="small mut mt-12">Shaded scores are the ones that counted.</p></section>`;
}
