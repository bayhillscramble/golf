import * as G from './golf.js';
import { Live } from './cloud/live.js';
import { $, dialog } from './dom.js';
import { esc, mark } from './draw.js';
import { oneDecimal, signed } from './format.js';
import { holePlan, pace, strokeIndexes } from './hole-plan.js';
import { segmented } from './markup.js';
import { bestHead, duelGrid, duelTable, handicapBase, matchHead, matchOf, netOf, playingHandicap } from './match.js';
import { avatar } from './pictures.js';
import { render } from './screen.js';
import { PENCIL } from './setup.js';
import { openSheet, sheetHeader } from './sheets.js';
import { counts, shotSplit } from './shots.js';
import {
  GAMES,
  absHole,
  ballAt,
  courses,
  currentRound,
  duel,
  everyone,
  findRound,
  oneBall,
  ownBall,
  sameName,
  saveDoc,
  state,
} from './state.js';
import { mixed, teeFit, teeOf, teeOpts, teeWords, teesOf } from './tees.js';

// Tees can change at any time, by anyone in the round
export function teeRows(r) {
  const T = teesOf(courses().find((c) => c.id === r.courseId));
  const P = r.team ? everyone(r) : [{ id: 'me' }];
  if (T.length < 2) return '';
  return `${r.team ? `<h3>${r.live ? 'Tees' : 'Players and tees'}</h3>` : ''}<div class="group teeset ${r.team ? '' : 'gap'}">${P.map(
    (p) => {
      const on = teeOf(r, p.id);
      const who = r.team ? `${avatar(r, p.id)}<span class="grow"><b>${esc(p.name)}</b></span>` : 'Tees';
      const pen = r.team && !r.live && p.id !== 'me';
      return `<${pen ? 'div' : 'label'} class="item">${pen ? `<button type="button" class="pl" data-act="editin" data-v="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">${avatar(r, p.id)}<b>${esc(p.name)}</b>${PENCIL}</button>` : who}<select data-rtee="${esc(p.id)}" aria-label="${r.team ? esc(p.name) + '’s tees' : 'Tees'}">${T.some((t) => sameName(t.name, on)) ? '' : `<option selected>${esc(on)}</option>`}${teeOpts(T, on)}</select></${pen ? 'div' : 'label'}>`;
    },
  ).join('')}</div>`;
}

export function putTee(r, id, name) {
  // true when it changed something
  const c = courses().find((c) => c.id === r.courseId);
  if (!teesOf(c).some((t) => sameName(t.name, name)) || sameName(teeOf(r, id), name)) return false;
  const f = teeFit(c, r, name);
  const p = everyone(r).find((p) => p.id === id);
  if (id === 'me') Object.assign(r, f);
  if (p && (id !== 'me' || p.tee)) Object.assign(p, f);
  return true;
}

export function changeTee(id, name) {
  const r = currentRound();
  if (!r || !putTee(r, id, name)) return;
  if (r.live) r.teeSend = { ...r.teeSend, [id]: name };
  saveDoc('rounds', r);
  if (r.live) sendTee(r.id);
  document.activeElement?.blur();
  render();
  recard();
}

export function recard() {
  const y = dialog.scrollTop;
  cardSheet();
  dialog.scrollTop = y;
} // the open scorecard, drawn again where it was

export function sendTee(id) {
  // kept and sent again later if there is no signal
  const r = findRound(id);
  for (const [who, tee] of Object.entries(r?.teeSend || {}))
    Live.tee(r.live, tee, who === 'me' ? null : who)
      .then(() => {
        const q = findRound(id);
        if (q?.teeSend?.[who] !== tee) return;
        delete q.teeSend[who];
        if (!Object.keys(q.teeSend).length) delete q.teeSend;
        saveDoc('rounds', q);
      })
      .catch(() => {});
}

export function cardSheet() {
  const r = currentRound();
  const t = G.totals(r);
  const k = tally(r);
  const plan = holePlan(r);
  const pc = k.n ? pace(r, plan) : null;
  const half = (x, y, name) => {
    const H = r.holes.slice(x, y);
    if (!H.length) return '';
    const V = H.map((h, j) => cardCell(r, x + j));
    const n = V.filter((v) => v.s != null);
    const W = V.some((v) => v.who);
    return `<h3>${name}</h3><div class="group sc9" style="--k:${H.length + 1}"><div class="lb" aria-hidden="true"><small>Hole</small><small>Par</small><b>Score</b>${W ? '<span>Who</span>' : ''}</div>${H.map((h, j) => `<button data-act="hole" data-v="${x + j}" ${x + j === state.hole ? 'aria-current="true"' : ''} aria-label="Hole ${absHole(r, x + j) + 1}, par ${h.par}${V[j].s ? ', scored ' + V[j].s : ''}"><small>${absHole(r, x + j) + 1}</small><small>${h.par}</small><b>${V[j].s != null ? mark(V[j].s, h.par) : plan && r.game !== 'best' ? `<em>${plan[x + j].toFixed(1)}</em>` : '–'}</b>${W ? `<span>${V[j].who ? avatar(r, V[j].who, 'xs') : ''}</span>` : ''}</button>`).join('')}<div class="c9 tt"><small>${name === 'Back nine' ? 'In' : 'Out'}</small><small>${G.sum(H.map((h) => h.par))}</small><b>${n.length ? G.sum(n.map((v) => v.s)) : '–'}</b>${W ? '<span></span>' : ''}</div></div>`;
  };
  openSheet(`${sheetHeader('<span></span>', 'Scorecard', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet" id="card"><p class="foot2 mid">${esc(r.course)}${r.tee && !mixed(r) ? `, ${teeWords(r)}` : ''}${r.game ? `. ${GAMES[r.game]}` : ''}</p>${
    k.n
      ? `<div class="group"><div class="tot4">${[
          [`${ownBall(r) ? 'Your gross' : k.net == null ? 'Score' : 'Gross'} ${signed(k.over)}`, k.gross],
          k.net != null && [`Net ${signed(k.netOver)}`, k.net],
          pc && ['On pace for', pc],
        ]
          .filter(Boolean)
          .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`)
          .join('')}</div></div>`
      : ''
  }${r.game === 'stroke' ? `<h3>Leaderboard</h3>${leaders(r)}` : ''}${half(0, 9, r.nine === 'back' ? 'Back nine' : 'Front nine')}${half(9, 18, 'Back nine')}${plan && r.game !== 'best' && r.holes.some((h) => h.score == null) ? `<p class="foot2 mid">Lighter numbers are your ${oneBall(r) ? 'average' : 'expected scores'}.</p>` : ''}
  ${duel(r) ? `<h3>Match</h3>${duelTable(r)}${duelGrid(r)}<h3>Your team</h3>` : ''}${r.game && r.game !== 'stroke' ? teamTable(r) : ''}<div class="group gap"><div class="tot4">${[['Putts', t.putts], ['Greens', t.gir == null ? null : `${t.gir}/${t.girOf}`], oneBall(r) ? ['Birdies', G.played(r).filter((h) => h.score < h.par).length] : ['Fairways', t.fw == null ? null : `${t.fw}/${t.fwOf}`]].map(([l, v]) => `<div><b>${v ?? '–'}</b><span>${l}</span></div>`).join('')}</div></div>
  ${teeRows(r)}<div class="group gap"><button class="item add" data-act="finish">${r.status === 'done' ? 'Save and close' : 'Finish round'}</button>${r.status === 'live' ? '<button class="item del" data-act="discard">Discard round</button>' : ''}</div></div>`);
}

export function tally(r) {
  // gross and net so far
  const L = r.holes.map((h, i) => [h, i]).filter(([h]) => h.score != null);
  const off = netOf(r);
  const gross = G.sum(L.map(([h]) => h.score));
  const par = G.sum(L.map(([h]) => h.par));
  const net = off ? gross - G.sum(L.map(([, i]) => off(i))) : null;
  return { n: L.length, gross, over: gross - par, net, netOver: net == null ? null : net - par };
}

export function scoreHead(r, p) {
  // the running score at the top of every hole
  const best = r.game === 'best';
  const k = tally(r);
  const dm = duel(r) ? matchOf(r) : null;
  const o = best ? bestHead(r) : dm?.thru ? matchHead(dm) : null;
  const F = [
    ...(o?.[2] ? [[o[0], o[1]]] : []),
    ...(k.n
      ? [
          [k.gross, `${k.net == null && !o?.[2] ? 'Score' : 'Gross'} ${signed(k.over)}`],
          ...(k.net == null ? [] : [[k.net, `Net ${signed(k.netOver)}`]]),
        ]
      : []),
  ];
  if (r.game === 'stroke') {
    const L = ranked(r);
    const at = L.find((x) => x.p.id === 'me');
    if (k.n && L.filter((x) => x.k.n).length > 1) F.unshift([at.place, netLead(r) ? 'Net place' : 'Place']);
  }
  if (!F.length)
    return o
      ? `<div><b>${o[0]}</b><span>${o[1]}</span></div>`
      : `<div><b>${p || 'First tee'}</b><span>${p ? (oneBall(r) ? 'Your average' : 'Expected score') : ''}</span></div>`;
  return `<div class="figs">${F.map((f) => `<p><b>${f[0]}</b><span>${f[1]}</span></p>`).join('')}</div>`;
}

// Stroke play with others: everyone's own ball, side by side
export function tallyOf(r, p) {
  if (p.id === 'me') return tally(r);
  const si = strokeIndexes(r);
  const n = playingHandicap(r, p);
  const L = r.holes.map((h, i) => [h, i]).filter(([h]) => typeof ballAt(h, p.id) === 'number');
  const gross = G.sum(L.map(([h]) => ballAt(h, p.id)));
  const par = G.sum(L.map(([h]) => h.par));
  const net = n == null || !si ? null : gross - G.sum(L.map(([, i]) => G.strokesOn(n, si, i)));
  return { n: L.length, gross, over: gross - par, net, netOver: net == null ? null : net - par };
}

export const canNetLead = (r) => !!strokeIndexes(r) && r.team.every((p) => playingHandicap(r, p) != null);

export const netLead = (r) => state.lead === 'net' && canNetLead(r);

export function ranked(r) {
  // against par on the holes each has played, so players on different holes compare fairly
  const net = netLead(r);
  const L = r.team
    .map((p) => {
      const k = tallyOf(r, p);
      return { p, k, v: net ? k.netOver : k.over };
    })
    .sort((a, b) => (!b.k.n - !a.k.n ? !a.k.n - !b.k.n : a.v - b.v || b.k.n - a.k.n));
  const on = L.filter((x) => x.k.n);
  L.forEach((x) => {
    const at = on.findIndex((y) => y.v === x.v) + 1;
    const tie = on.filter((y) => y.v === x.v).length > 1;
    x.at = at;
    x.place = !x.k.n ? '–' : tie ? 'T' + at : at + (['st', 'nd', 'rd'][at - 1] || 'th');
  });
  return L;
}

export function leaders(r, bare) {
  const net = netLead(r);
  return `${
    canNetLead(r) && !bare
      ? segmented(
          'lead',
          [
            ['gross', 'Gross'],
            ['net', 'Net'],
          ],
          net ? 'net' : 'gross',
          'Leaderboard',
        )
      : ''
  }<div class="group lead"><p class="lbh" aria-hidden="true"><span>Pos</span><span>Player</span><span>${net ? 'Net' : 'To par'}</span></p>${ranked(
    r,
  )
    .map(
      ({ p, k, v, place }) =>
        `<button type="button" class="item" data-act="pcard" data-v="${esc(r.id)}|${esc(p.id)}"><i class="pl2">${place}</i>${avatar(r, p.id)}<span class="grow"><b>${esc(p.name)}</b><small>${k.n ? `${net ? k.net + ' net' : k.gross}, ${k.n === r.holesN ? 'finished' : `after ${k.n}`}` : 'Not started'}</small></span><span class="val big ${k.n && v < 0 ? 'rd' : ''}">${k.n ? signed(v) : '–'}</span></button>`,
    )
    .join('')}</div>`;
}

export function playerCard(rid, id) {
  // one player's whole card
  const r = findRound(rid);
  const p = r?.team?.find((p) => p.id === id);
  if (!p) return;
  const k = tallyOf(r, p);
  const T = r.holes.map((h) => (id === 'me' ? h : h.ox?.[id] || {}));
  const known = (f) => (T.some((h) => h[f] != null) ? G.sum(T.map((h) => h[f] || 0)) : null);
  const back = $('#card') || (dialog.open && state.pcBack);
  state.pcBack = !!back;
  const half = (x, y, name) => {
    const H = r.holes.slice(x, y);
    if (!H.length) return '';
    const V = H.map((h) => ballAt(h, id));
    const n = V.filter((v) => typeof v === 'number');
    return `<h3>${name}<span>${n.length ? G.sum(n) : ''}</span></h3><div class="group sc9" style="--k:${H.length}"><div class="lb" aria-hidden="true"><small>Hole</small><small>Par</small><b>Score</b></div>${H.map((h, j) => `<div class="c9" role="img" aria-label="Hole ${absHole(r, x + j) + 1}, par ${h.par}${typeof V[j] === 'number' ? ', scored ' + V[j] : ''}"><small>${absHole(r, x + j) + 1}</small><small>${h.par}</small><b>${typeof V[j] === 'number' ? mark(V[j], h.par) : V[j] === 'x' ? '×' : '–'}</b></div>`).join('')}</div>`;
  };
  const facts = [
    [`Gross${k.n ? ' ' + signed(k.over) : ''}`, k.n ? k.gross : null],
    k.net != null && [`Net${k.n ? ' ' + signed(k.netOver) : ''}`, k.n ? k.net : null],
    known('putts') != null && ['Putts', known('putts')],
    known('putts') != null && ['Penalties', known('pen') || 0],
  ].filter(Boolean);
  openSheet(
    `${sheetHeader(back ? '<button class="tbtn" data-act="card">Back</button>' : '<span></span>', esc(p.name), '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet" id="pcard" data-v="${esc(rid)}|${esc(id)}"><p class="foot2 mid">${[teeOf(r, id) ? esc(teeOf(r, id)) + ' tees' : '', p.hcp == null ? '' : 'handicap ' + oneDecimal(p.hcp)].filter(Boolean).join(', ')}</p><div class="group"><div class="tot4">${facts.map(([l, v]) => `<div><b>${v ?? '–'}</b><span>${l}</span></div>`).join('')}</div></div>${half(0, 9, r.nine === 'back' ? 'Back nine' : 'Front nine')}${half(9, 18, 'Back nine')}</div>`,
  );
}

export function teamTable(r) {
  if (oneBall(r))
    return Object.keys(G.shotsUsed([r])).length
      ? `<h3>${r.game === 'alt' ? 'Who hit what' : 'Whose shots you used'}</h3>${shotSplit(r)}`
      : '';
  const off = handicapBase(r);
  return `<div class="group gap">${r.team
    .map((p) => {
      const L = r.holes.filter((h) => typeof ballAt(h, p.id) === 'number');
      const c = r.team.filter((x) => (x.side || 0) === (p.side || 0)).length > 1 ? counts(r, p.id) : null;
      const sub =
        c == null
          ? p.side
            ? 'Against you'
            : ''
          : c
            ? `Counted on ${c} hole${c === 1 ? '' : 's'}`
            : r.status === 'done'
              ? 'Didn’t count on a hole'
              : 'Not counted yet';
      const net =
        off && L.length
          ? `Net ${signed(G.sum(r.holes.map((h, i) => (typeof ballAt(h, p.id) === 'number' ? ballAt(h, p.id) - h.par - off(p.id, i) : 0))))}`
          : '';
      return `<div class="item">${avatar(r, p.id)}<span class="grow"><b>${esc(p.name)}</b>${sub || net ? `<small>${[net, net ? sub[0]?.toLowerCase() + sub.slice(1) : sub].filter((x) => x && x !== 'undefined').join(', ')}</small>` : ''}</span><span class="val big">${L.length ? signed(G.sum(L.map((h) => ballAt(h, p.id) - h.par))) : '–'}</span></div>`;
    })
    .join('')}</div>`;
}

export const cardCell = (r, i) => {
  const h = r.holes[i];
  if (r.game === 'best') {
    const b = G.bestOn(r, i, 0, handicapBase(r));
    return { s: b?.v, who: b?.who[0] };
  }
  return { s: h.score, who: h.by?.[0] };
};
