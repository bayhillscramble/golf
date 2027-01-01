import * as G from './golf.js';
import { canPost, postBtn, repost } from './clubhouse.js';
import { $, dialog } from './dom.js';
import { esc, mark } from './draw.js';
import { formatDay, signed, weatherText } from './format.js';
import { Photos } from './hole-photos.js';
import { strokeIndexes } from './hole-plan.js';
import { courseLook } from './markup.js';
import { bestResult, duelResult } from './match.js';
import { PENALTIES, penaltiesOf } from './penalties.js';
import { reel } from './photo-views.js';
import { avatar } from './pictures.js';
import { leaders } from './scorecard.js';
import { render } from './screen.js';
import { openSheet, sheetHeader } from './sheets.js';
import { carried } from './shots.js';
import {
  GAMES,
  duel,
  everyRow,
  findRound,
  hasNoOwnBall,
  names,
  oneBall,
  roundHistory,
  saveDoc,
  state,
  today,
} from './state.js';
import { courseHandicap } from './tees.js';
import { toast } from './toast.js';

export const scoreMix = (r) => {
  const P = G.played(r);
  const n = (f) => P.filter((h) => f(h.score - h.par)).length;
  return [
    ['Under par', n((d) => d < 0)],
    ['Pars', n((d) => d === 0)],
    ['Bogeys', n((d) => d === 1)],
    ['Doubles+', n((d) => d > 1)],
  ]
    .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`)
    .join('');
};

export const penaltiesByType = (H) =>
  Object.entries(PENALTIES)
    .map(([k, [, n]]) => [n, G.sum(H.map((h) => penaltiesOf(h)[k] || 0))])
    .filter((e) => e[1])
    .sort((a, b) => b[1] - a[1]);

// GHIN has no open way in, so this gets the numbers ready to enter there. Each hole is capped at net double bogey
export const canGhin = (x) =>
  !!x &&
  x.r.status === 'done' &&
  !oneBall(x.r) &&
  !hasNoOwnBall(x.r) &&
  !!x.r.holes &&
  x.t.complete &&
  [9, 18].includes(x.r.holesN);

export function adjustedGross(r) {
  const n = courseHandicap(r.hcp ?? roundHistory().hcp, r, r.holesN, r.par);
  const si = strokeIndexes(r);
  return G.sum(
    r.holes.map((h, i) =>
      Math.min(h.score, h.par + (n == null ? 5 : 2 + (si ? G.strokesOn(n, si, i) : Math.ceil(n / r.holesN)))),
    ),
  );
}

export function ghinSheet(id) {
  const r = findRound(id);
  const row = (l, v) =>
    v ? `<div class="item"><span class="grow">${l}</span><span class="val">${esc(v)}</span></div>` : '';
  openSheet(
    `${sheetHeader('<span></span>', 'Post to GHIN', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><div class="wexp"><b>${adjustedGross(r)}</b><span>Adjusted gross score</span></div><div class="group">${row('Course', r.course)}${row('Tees', r.tee)}${row('Rating and slope', r.rating && r.slope ? `${r.rating.toFixed(1)} / ${r.slope}` : '')}${row('Date', formatDay(r.date, { month: 'long', day: 'numeric', year: 'numeric' }))}${row('Holes', r.holesN === 18 ? '18' : r.nine === 'back' ? 'Back 9' : 'Front 9')}</div><a class="btn go wide gap2" href="https://www.ghin.com/" target="_blank" rel="noopener">Open GHIN</a></div>`,
  );
  dialog.classList.add('short');
}

function coursePhoto(id = '') {
  if (courseLook(id))
    return `<div class="cph ${courseLook(id)}" role="img" aria-label="The sixth hole at Evermore"></div>`;
  return id.startsWith('cbayhill') ? '<div class="cph" role="img" aria-label="Bay Hill from above"></div>' : '';
}

export function detail(id) {
  const h = roundHistory();
  const x = everyRow(h).find((x) => x.r.id === id);
  if (!x)
    return `<section class="band"><h1>That round isn’t here</h1><p><a class="link" href="#rounds">All rounds</a></p></section>`;
  const { r, t } = x;
  const offs = r.nine === 'back' ? 9 : 0;
  const nine = (a, b, name) => {
    const H = r.holes.slice(a, b);
    if (!H.length) return '';
    const s = (k) => (H.some((q) => q[k] != null) ? G.sum(H.map((q) => q[k] || 0)) : '–');
    const T = Object.fromEntries(
      [
        ['hit', '✓'],
        ['left', '←'],
        ['right', '→'],
        ['short', '↓'],
        ['long', '↑'],
      ].map(([k, g]) => [k, `<span role="img" aria-label="${k}">${g}\ufe0e</span>`]),
    );
    return `<div class="scroll mb-18"><table class="card"><thead><tr><th>Hole</th>${H.map((_, i) => `<th>${a + i + 1 + offs}</th>`).join('')}<th class="tot">${name}</th></tr></thead><tbody>
    <tr><td>Par</td>${H.map((q) => `<td>${q.par}</td>`).join('')}<td class="tot">${s('par')}</td></tr><tr><td>Score</td>${H.map((q) => `<td>${q.score == null ? '–' : mark(q.score, q.par)}</td>`).join('')}<td class="tot">${s('score')}</td></tr>
    <tr><td>Putts</td>${H.map((q) => `<td>${q.putts ?? '–'}</td>`).join('')}<td class="tot">${s('putts')}</td></tr>${
      oneBall(r)
        ? `<tr class="small"><td>Drive</td>${H.map((q) => `<td>${q.by?.[0] ? avatar(r, q.by[0], 'xs') : '–'}</td>`).join('')}<td class="tot"></td></tr><tr class="small"><td>Holed</td>${H.map(
            (q) => {
              const k = q.score == null ? -1 : G.strokeKinds(q).length - 1;
              return `<td>${q.by?.[k] ? avatar(r, q.by[k], 'xs') : '–'}</td>`;
            },
          ).join('')}<td class="tot"></td></tr>`
        : `<tr class="small"><td>Tee</td>${H.map((q) => `<td>${q.par > 3 ? T[q.tee] || '–' : ''}</td>`).join('')}<td class="tot"></td></tr>
    <tr class="small"><td>Green</td>${H.map((q) => `<td>${G.isGir(q) ? T.hit : q.app ? T[q.app] : G.known(q) ? '✕' : '–'}</td>`).join('')}<td class="tot"></td></tr>`
    }</tbody></table></div>`;
  };
  const scr = oneBall(r);
  const facts = [
    ['Putts', t.putts],
    ['Greens hit', t.gir == null ? null : `${t.gir} of ${t.girOf}`],
    ...(scr ? [] : [['Fairways hit', t.fw == null ? null : `${t.fw} of ${t.fwOf}`]]),
    ['Penalties', t.pen],
    ...((n) => (n ? [['Sand saves', `${r.holes.filter((h) => h.sand === 'saved').length} of ${n}`]] : []))(
      (r.holes || []).filter((h) => h.sand).length,
    ),
  ];
  const topd = r.game === 'best' || duel(r);
  return `${duel(r) ? duelResult(r) : r.game === 'best' ? bestResult(r) : ''}<section class="band mid"><div class="grid2"><div>${topd ? '<h2>' : '<h1>'}${esc(r.course)}${topd ? '</h2>' : '</h1>'}${coursePhoto(r.courseId)}<p class="mut mt-6">${formatDay(r.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}. ${esc(r.tee ? r.tee + ' tees.' : '')}${r.game ? `<br>${GAMES[r.game]} with ${esc(names(r.team.slice(1).map((p) => p.name)))}` : ''}</p><button class="wxline" data-act="wx" data-v="${esc(r.id)}">${r.weather ? weatherText(r.weather) : state.wxBusy[r.id] ? '<i class="spin"></i>Getting the weather' : 'Add the weather'}</button>
  ${
    hasNoOwnBall(r)
      ? '</div></div></section>'
      : `${r.game === 'best' ? '<p class="mut mt-14">Your own ball</p>' : ''}<div class="num">${t.score ?? '–'}</div><p class="sum">${t.complete ? (t.over ? `${signed(t.over)} against par` : 'Even with par') : `${t.n} of ${r.holesN} holes played`}${x.exp != null ? `, <b>${Math.abs(x.vs) < 0.5 ? 'right on your expected score' : Math.abs(x.vs).toFixed(1) + (x.vs < 0 ? ' better' : ' worse') + ' than expected'}</b>` : ''}</p>${r.holes ? `<div class="mixrow">${scoreMix(r)}</div>` : ''}</div>
  <div class="figs" style="grid-template-columns:repeat(${scr ? 3 : 2},minmax(0,1fr))">${facts.map(([l, v, sub]) => `<div><span class="small">${l}</span><b class="fact">${v ?? '–'}</b>${sub ? `<span class="small mut">${sub}</span>` : ''}</div>`).join('')}</div></div></section>`
  }
  ${canPost(x) || canGhin(x) ? `<section class="band postband">${canPost(x) ? postBtn(r.id) : ''}${canGhin(x) ? `<button class="btn wide" data-act="ghin" data-v="${esc(r.id)}">Post to GHIN</button>` : ''}</section>` : ''}
  ${scr ? carried(r) : ''}
  ${r.game === 'stroke' ? `<section class="band board2"><h2>Leaderboard</h2>${leaders(r)}</section>` : ''}
  ${r.holes && !(r.game && !t.n) ? `<section class="band">${nine(0, 9, r.nine === 'back' ? 'In' : 'Out')}${nine(9, 18, 'In')}<p class="small mut">Circles are under par, squares are over.${scr ? '' : ' Arrows show which way you missed: ↓ is short, ↑ is long.'}</p><button class="btn wide mt-16" data-act="insof" data-v="${esc(r.id)}">See round insights</button></section>` : ''}
  ${((L) => (L.length ? `<section class="band"><h2>Photos</h2>${reel(L, 'round')}</section>` : ''))(Photos.of(r))}
  <section class="band"><label for="notes">Notes</label><textarea id="notes" data-id="${esc(id)}" rows="3" maxlength="1000" placeholder="What worked, what didn’t">${esc(r.notes)}</textarea><div class="two mt-12"><button class="btn" data-act="edit" data-v="${esc(id)}">Edit round</button><button class="btn" data-act="remove" data-v="${esc(id)}">Delete round</button></div></section>`;
}

export function editQuick(r) {
  const F = [
    ['score', 'Score'],
    ['putts', 'Putts'],
    ['gir', 'Greens hit'],
    ['fw', 'Fairways hit'],
    ['fwOf', 'Fairways on the course'],
    ['pen', 'Penalties'],
  ];
  openSheet(
    `<form id="qf">${sheetHeader('<button type="button" class="tbtn" data-act="close">Cancel</button>', 'Edit round', '<button class="tbtn strong">Save</button>')}<div class="sheet form"><label for="eqd">Date<input type="date" id="eqd" value="${esc(r.date)}" max="${today()}"></label><div class="two">${F.map(([k, l]) => `<label for="eq${k}">${l}<input id="eq${k}" inputmode="numeric" maxlength="3" value="${esc(r.quick[k])}"></label>`).join('')}</div><p id="eqerr" role="alert" style="font-weight:600"></p></div></form>`,
  );
  $('#qf').onsubmit = (e) => {
    e.preventDefault();
    const q = {};
    const bad = (t) => ($('#eqerr').textContent = t);
    for (const [k, l] of F) {
      const v = $('#eq' + k).value.trim();
      q[k] = v === '' ? null : +v;
      if (q[k] != null && !(Number.isInteger(q[k]) && q[k] >= 0)) return bad(l + ' needs to be a whole number.');
    }
    if (q.score == null || q.score < r.holesN * 2 || q.score > r.holesN * 12) return bad('Enter your total score.');
    if (q.putts >= q.score && q.putts != null) return bad('Putts can’t be more than your score.');
    if (q.gir > r.holesN || q.fwOf > r.holesN) return bad(`There were only ${r.holesN} holes.`);
    if (q.fw != null) q.fwOf ??= Math.round((r.holesN * 14) / 18);
    if (q.fw > q.fwOf) return bad('Fairways hit can’t be more than fairways on the course.');
    const d = $('#eqd').value;
    if (!d || d > today()) return bad('Pick a date up to today.');
    saveDoc('rounds', { ...r, date: d, quick: q });
    dialog.close();
    render();
    toast('Changes saved');
    repost(r.id);
  };
}

let noteTimer;

const saveNote = (el) => {
  const r = findRound(el.dataset.id);
  if (r && (r.notes || '') !== el.value) {
    r.notes = el.value;
    saveDoc('rounds', r);
  }
};

/** Notes save themselves: shortly after typing stops, or as soon as you leave the field. */
export function noteTyped(el) {
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => saveNote(el), 500);
}
export function noteLeft(el) {
  clearTimeout(noteTimer);
  saveNote(el);
}
