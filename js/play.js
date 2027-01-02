import * as G from './golf.js';
import { cheer } from './birdie.js';
import { Live } from './cloud/live.js';
import { autoPost, repost } from './clubhouse.js';
import { dialog } from './dom.js';
import { esc, mapOf, shotPad } from './draw.js';
import { holeNote, holePlan, strokeIndexes } from './hole-plan.js';
import { movedOn, sendHole } from './live-rounds.js';
import { arrowIcon } from './markup.js';
import { handicapBase, otherBall, whoRow } from './match.js';
import { penaltiesOf, penaltyShot, penaltyText } from './penalties.js';
import { camBtn } from './photo-views.js';
import { scoreHead } from './scorecard.js';
import { goTo, render } from './screen.js';
import { setupView } from './setup.js';
import { confirmSheet } from './sheets.js';
import { altBy, altStrip, altTee, shotPicker, shotsNote } from './shots.js';
import {
  absHole,
  ballAt,
  courses,
  currentRound,
  duel,
  nameOf,
  oneBall,
  ownBall,
  profile,
  sameName,
  saveDoc,
  state,
} from './state.js';
import { courseOf, halfRating, isNine, mixed, teamYards, teeOf } from './tees.js';
import { toast } from './toast.js';
import { checkWeather } from './weather.js';

export function playView() {
  const r = currentRound();
  if (!r || !r.holes) return setupView();
  state.editing = r.id;
  if (state.hole == null)
    state.hole =
      r.status === 'live'
        ? Math.max(
            0,
            r.holes.findIndex((q) => (ownBall(r) ? !r.team.some((p) => ballAt(q, p.id) != null) : q.score == null)),
          )
        : 0;
  const i = (state.hole = G.clamp(state.hole, 0, r.holesN - 1));
  const h = r.holes[i];
  const a = absHole(r, i);
  const last = i === r.holesN - 1;
  const gir = G.isGir(h);
  const done = r.status === 'done';
  const plan = holePlan(r);
  const best = ownBall(r);
  const scr = oneBall(r);
  const vs = duel(r);
  const who = vs
    ? state.who === 'foe'
      ? 'foe'
      : 'me'
    : best
      ? state.who && r.team.some((p) => p.id === state.who)
        ? state.who
        : r.live
          ? 'me'
          : (r.team.find((p) => ballAt(h, p.id) == null) || r.team[0]).id
      : 'me';
  const other = who !== 'me';
  const sc = vs && other ? h.foe : other ? h.o?.[who] : h.score;
  const mixedTees = r.game === 'scramble' && mixed(r);
  const c = courseOf(r);
  const yd = c?.tees?.find((x) =>
    sameName(x.name, teeOf(r, other && !vs ? who : r.game === 'alt' ? r.team[altTee(r, i)].id : 'me')),
  )?.holes?.[a];
  const si = strokeIndexes(r, other && !vs ? who : 'me')?.[i];
  const far = mixedTees ? teamYards(r, i) : [];
  const note = holeNote(r, i);
  // Shown above the pictures until the first time they're used
  const tip =
    other || done
      ? ''
      : scr
        ? !i && !plan && !profile().dragged && 'Drag any ball to where it was'
        : i < 3 && !profile().tapped && !r.holes.some((q) => q.tee || q.app) && 'Tap where your ball finished';
  const hm = mapOf(r.courseId, a, h.par);
  const names = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };
  const word = (v) => (v === 1 ? 'Ace' : names[v - h.par] || `${v - h.par} over`);
  // A hole starts at par, and that's what Next hole saves. Someone scoring on their own phone is left blank here
  const par = r.status === 'live' && sc == null && (!other || !r.live);
  const full = h.score ?? (par ? h.par : null);
  const step = (act, label, v, def, min, max, sub) => {
    const at = v ?? def;
    const given = act === 'score' && par;
    const b = (n, k, name, sign) =>
      `<button data-act="${act}" data-v="${n}" data-k="${act}${k}" aria-label="${label}, ${name}" ${n > max || (n !== '' && n < min) ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14${sign}"/></svg></button>`;
    return `<div class="step ${given ? 'par' : v == null ? 'un' : ''}" data-s="${act}" data-now="${v ?? ''}" data-def="${def}"><h3>${label}</h3><div>${b(v === min ? '' : at - 1, 'less', 'one less', '')}<button class="sv" ${v == null ? `data-act="${act}" data-v="${def}"` : 'aria-disabled="true"'} data-k="${act}set" aria-label="${label} ${v ?? (given ? `${def}, par` : `not set. Tap for ${def}`)}">${at}</button>${b(at + 1, 'more', 'one more', 'M12 5v14')}</div><small>${sub}</small></div>`;
  };
  const nextP = vs
    ? !r.live && (sc != null || par) && (other ? h.score : h.foe) == null
      ? { id: other ? 'me' : 'foe', name: 'Them' }
      : null
    : best && (!r.live || other) && (sc != null || par)
      ? [...r.team.slice(r.team.findIndex((p) => p.id === who) + 1), ...r.team].find(
          (p) => p.id !== who && ballAt(h, p.id) == null,
        )
      : null;
  const mv = r.live && !done && movedOn(r, i, best);
  if (r.live && !done) Live.here(i);
  const moved =
    mv &&
    `<button class="moved ${state.moved === mv.top + mv.sub ? '' : 'new'}" data-act="hole" data-v="${mv.to}" data-k="moved" aria-label="${mv.top}. ${mv.sub}. Go to hole ${mv.no}"><b>${mv.top}</b><span>${mv.sub}</span><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg></button>`;
  const html = `<div class="hole ${r.game === 'stroke' ? 'best stroke' : vs ? (other ? 'best duel' : 'scramble duel') : r.game || ''} ${other ? 'oth' : ''}" id="hole"><div class="ptop"><header class="phead">${done ? '<button class="tbtn" data-act="finish">Done</button>' : '<a class="tbtn" href="#home">Home</a>'}${scoreHead(r)}<button class="tbtn" data-act="card">Scorecard</button></header>
  <div class="prog" aria-hidden="true">${r.holes
    .map((q, j) => [q, r.game === 'best' ? G.bestOn(r, j, 0, handicapBase(r))?.v : q.score, j])
    .map(
      ([q, v, j]) =>
        `<i class="${v == null ? '' : v < q.par ? 'u' : v === q.par ? 'p' : v === q.par + 1 ? 'o' : 'd'} ${j === i ? 'at' : ''}"></i>`,
    )
    .join('')}</div>
  <div class="hname"><button data-act="hole" data-v="${i - 1}" data-k="prev" aria-label="Previous hole" ${i ? '' : 'disabled'}>${arrowIcon(-1)}</button><div><h1>Hole ${a + 1}</h1><p>${[`Par ${h.par}`, far.length > 1 && far[0] < far.at(-1) ? `${far[0]}–${far.at(-1)} yd` : yd && `${yd} yards`, si && `Handicap ${si}`].filter(Boolean).join('<i></i>')}</p></div><button data-act="hole" data-v="${i + 1}" data-k="fwd" aria-label="Next hole" ${last ? 'disabled' : ''}>${arrowIcon(1)}</button></div></div>
  ${best || vs ? whoRow(r, i, who) : ''}${moved || `<p class="hnote">${other ? shotsNote(r, i, who) : plan ? `<b>${scr ? 'Your average' : 'Expected score'} ${plan[i].toFixed(1)}</b>` : ''}${note && !other && !tip ? `<span>${note}</span>` : ''}</p>`}
  <div class="steps ${other ? 'one' : ''}">${step('score', vs && other ? 'Their score' : other ? `${esc(nameOf(r, who))}’s score` : best ? 'Your score' : scr ? 'Team score' : 'Score', typeof sc === 'number' ? sc : null, h.par, 1, 20, typeof sc === 'number' ? word(sc) : par ? 'Par' : 'Tap for par')}${other ? '' : step('putts', 'Putts', h.putts, full == null ? 2 : Math.min(2, full - 1), 0, full == null ? 9 : full - 1, h.putts == null ? 'Tap to set' : h.putts === 0 ? 'Holed out' : h.putts === 1 ? 'One putt' : `${['', '', 'Two', 'Three', 'Four'][h.putts] || h.putts} putts`)}</div>
  ${
    other
      ? otherBall(r, i, who)
      : `${tip ? `<p class="hnote tip"><b>${tip}</b></p>` : ''}${scr ? (r.game === 'alt' ? altStrip(r, i) : shotPicker(r, h)) : `<div class="pads ${h.par > 3 ? '' : 'one'}">${h.par > 3 ? `<div><h3>Tee shot</h3>${shotPad('tee', h.tee, best ? 0.92 : 0.98, hm, penaltyShot(h) === 'tee' ? penaltiesOf(h) : null, state.fly === 'tee')}</div>` : ''}<div><h3>${gir === false && !h.app ? 'Missed green' : h.par > 3 ? 'Approach' : 'Tee shot'}</h3>${shotPad('app', gir ? 'hit' : h.app, best ? 0.92 : 0.98, hm, penaltyShot(h) === 'app' ? penaltiesOf(h) : null, state.fly === 'app')}</div></div>`}
  <div class="extras ${scr ? 'two' : ''}">${
    scr
      ? ''
      : `<label class="${h.dist ? 'on' : ''}"><span>First putt</span><select id="pdist" ${h.putts === 0 ? 'disabled' : ''}><option value="">Not set</option>${Object.entries(
          G.DIST,
        )
          .map(([k, v]) => `<option value="${k}" ${h.dist === k ? 'selected' : ''}>${v[0]}</option>`)
          .join('')}</select></label>`
  }<label class="${h.sand ? 'on' : ''}"><span>Sand</span><select id="psand"><option value="">None</option><option value="saved" ${h.sand === 'saved' ? 'selected' : ''} ${h.putts > 1 ? 'disabled' : ''}>Up &amp; down</option><option value="missed" ${h.sand === 'missed' ? 'selected' : ''}>Not saved</option></select></label><button class="${h.pen ? 'on' : ''}" data-act="pens" data-k="pens"><span>Penalties</span><b>${penaltyText(h)}</b></button>${camBtn(r, i)}</div>`
  }
  <div class="hfoot">${nextP ? `<button class="btn go" data-act="nextplayer" data-v="${esc(nextP.id)}" data-k="nextp">${nextP.id === 'me' ? 'Your score next' : nextP.id === 'foe' ? 'Their score next' : `${esc(nextP.name)}’s score next`}</button>` : last ? `<button class="btn go" data-act="lasthole" data-k="next">${done ? 'Save changes' : 'Finish round'}</button>` : `<button class="btn go" data-act="nexthole" data-v="${i + 1}" data-k="next">Next hole</button>`}</div></div>`;
  state.moved = mv ? mv.top + mv.sub : null;
  return html;
}

export const tidyHole = (h) => {
  if (h.putts != null && h.score != null && h.putts >= h.score) h.putts = null;
  if (G.known(h)) {
    h.pen = Math.min(h.pen || 0, Math.max(0, h.score - h.putts - 1));
    if (G.isGir(h)) h.app = null;
    else if (h.app === 'hit') h.app = null;
  }
  if (h.pens) {
    let x = G.sum(Object.values(h.pens)) - (h.pen || 0);
    for (const k of Object.keys(h.pens).reverse()) {
      const y = Math.min(x, h.pens[k]);
      if (y > 0) {
        h.pens[k] -= y;
        x -= y;
      }
    }
  }
  if (h.putts === 0) h.dist = null;
  if (h.sand === 'saved' && h.putts > 1) h.sand = 'missed'; // up and down is one putt at most
  if (h.gimme && !G.isGimme(h)) h.gimme = null;
  if (h.by && h.score != null) h.by = h.by.slice(0, G.strokeKinds(h).length);
}; // putts and penalties always fit inside the score

export const setHole = (f) => {
  const r = currentRound();
  const h = r.holes[state.hole];
  const was = r.live && JSON.stringify(h);
  f(h, r);
  tidyHole(h);
  if (r.game === 'alt') h.by = h.score == null ? null : altBy(r, state.hole);
  if (r.status === 'live') r.last = Date.now();
  if (was) sendHole(r, state.hole, JSON.parse(was));
  saveDoc('rounds', r);
  render();
};

export function finish(force) {
  if (dialog.open && !force) dialog.close();
  const r = currentRound();
  const P = r.holes.map((h) => (ownBall(r) ? r.team.some((p) => ballAt(h, p.id) != null) : h.score != null));
  const n = P.filter(Boolean).length;
  if (!n) return toast('Score at least one hole first');
  const f = P.slice(0, 9).every(Boolean);
  const b = P.slice(9).every(Boolean);
  const twice = isNine(courses().find((c) => c.id === r.courseId));
  if (n < r.holesN && r.holesN === 18 && n === 9 && (f || (b && !twice)))
    Object.assign(r, {
      holes: f ? r.holes.slice(0, 9) : r.holes.slice(9),
      nine: twice ? 'all' : f ? 'front' : 'back',
      holesN: 9,
      rating: halfRating(r.rating),
    });
  else if (n < r.holesN && !force) {
    const m = P.indexOf(false);
    return confirmSheet(
      `${r.holesN - n} hole${r.holesN - n === 1 ? ' has' : 's have'} no score`,
      oneBall(r)
        ? 'You can still finish. Your team’s stats will cover the holes you played.'
        : 'You can still finish. The holes you played count toward your stats, but the round won’t count toward your handicap or expected score.',
      [
        [
          `Go to hole ${m + 1 + (r.nine === 'back' ? 9 : 0)}`,
          () => {
            state.hole = m;
            render();
          },
        ],
        ['Finish anyway', () => finish(true)],
      ],
    );
  }
  r.par = G.sum(r.holes.map((h) => h.par));
  const was = r.status;
  const after = was === 'live' && r.start && r.weather?.src !== 'you';
  r.status = 'done';
  if (after) r.wxDue = true;
  saveDoc('rounds', r);
  if (after) checkWeather(r.id, 'after');
  if (was === 'live') cheer(r, state.hole);
  state.editing = null;
  state.hole = 0;
  state.who = state.shot = null;
  goTo('round-' + r.id);
  if (was === 'done') {
    toast('Changes saved');
    repost(r.id);
  } else autoPost(r.id);
}
