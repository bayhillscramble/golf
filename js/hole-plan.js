import * as G from './golf.js';
import { esc } from './draw.js';
import { absHole, countsForStats, names, oneBall, roundHistory, rounds } from './state.js';
import { courseHandicap, courseHole, courseOf, indexFor, teeOf } from './tees.js';

// How the holes rank for a player: women's tees have their own order. A team sharing one ball uses the men's.
export const strokeIndexes = (r, id = 'me') => {
  const L = indexFor(courseOf(r), oneBall(r) ? '' : teeOf(r, id));
  const si = L && r.holes.map((_, j) => L[absHole(r, j)]);
  return si && si.every(Boolean) ? si : null;
};

export function shotsOn(r, i) {
  // strokes received on this hole, or null
  const n = courseHandicap(roundHistory().hcp, r, r.holesN, r.par);
  const si = strokeIndexes(r);
  return n == null || !si ? null : G.strokesOn(n, si, i);
}

export const pastOn = (r, i) => {
  const a = courseHole(r, i);
  const par = r.holes[i].par;
  return rounds()
    .filter(
      (x) =>
        x.id !== r.id &&
        x.courseId === r.courseId &&
        x.holes &&
        countsForStats(x) &&
        x.status === 'done' &&
        x.date <= r.date,
    )
    .sort((x, y) => (x.date < y.date ? -1 : 1))
    .flatMap((x) => x.holes.filter((_, j) => courseHole(x, j) === a))
    .filter((h) => h.score != null && h.par === par);
};

export function holePlan(r) {
  // expected score on each hole, or null without a handicap
  if (oneBall(r)) {
    const g = teamTarget(r);
    const si = strokeIndexes(r);
    return g == null
      ? null
      : G.plan(
          g,
          r.holes.map((h, i) => ({ par: h.par, si: si?.[i] })),
        );
  }
  const f = G.forecast(roundHistory(), r, r.weather || {});
  const si = strokeIndexes(r);
  return (
    f &&
    G.plan(
      f.exp,
      r.holes.map((h, i) => ({ par: h.par, si: si?.[i], past: pastOn(r, i).map((q) => q.score) })),
    )
  );
}

export function holeNote(r, i) {
  if (oneBall(r)) return r.game === 'alt' ? '' : driveNote(r);
  const P = pastOn(r, i);
  const often = (k) => {
    const m = {};
    P.forEach((h) => {
      if (h[k] && h[k] !== 'hit') m[h[k]] = (m[h[k]] || 0) + 1;
    });
    const t = Object.entries(m).sort((x, y) => y[1] - x[1])[0];
    return t && t[1] >= 3 && t[1] / P.length >= 0.5 ? t[0] : null;
  };
  const t = often('tee');
  const g = often('app');
  if (t) return `You often miss the fairway ${t}`;
  if (g) return `You often miss the green ${g}`;
  if (P.length)
    return P.length > 1
      ? `Best ${Math.min(...P.map((h) => h.score))}, last time ${P.at(-1).score}`
      : `Last time you made ${P[0].score}`;
  const s = shotsOn(r, i);
  return s == null
    ? ''
    : s > 0
      ? `You get ${s === 1 ? 'a shot' : s + ' shots'} here`
      : s === 0
        ? 'No shot here'
        : 'You give a shot here';
}

export const pace = (r, plan) =>
  plan && r.status === 'live' ? Math.round(G.sum(r.holes.map((h, i) => h.score ?? plan[i]))) : null;

export function teamTarget(r) {
  // your average in finished rounds of this game with a team this size, once there are two
  const L = rounds().filter(
    (x) =>
      x.game === r.game &&
      x.status === 'done' &&
      x.id !== r.id &&
      x.team.length === r.team.length &&
      G.played(x).length >= 9 &&
      x.date <= r.date,
  );
  if (L.length < 2) return null;
  const T = L.map(G.totals);
  return r.par + (G.sum(T.map((t) => t.over)) / G.sum(T.map((t) => t.n))) * r.holesN;
}

export function driveNote(r) {
  if (!r.drives) return '';
  const u = G.shotsUsed([r]);
  const need = r.team.map((p) => [p, Math.max(0, r.drives - (u[p.id]?.tee || 0))]).filter((x) => x[1]);
  const left = r.holes.filter((h) => !h.by?.[0]).length;
  const sum = G.sum(need.map((x) => x[1]));
  if (!need.length) return 'Everyone’s drives are in';
  if (sum > left) return 'Too few holes left';
  if (sum === left)
    return `Must use a drive from ${esc(names(need.map((x) => (x[0].id === 'me' ? 'you' : x[0].name))))}`;
  return `${sum} required drive${sum === 1 ? '' : 's'} to go`;
}
