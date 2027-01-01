// The scoring model: weather, handicaps, expected scores, stats and team games. No page and no storage here.

export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---- Weather: strokes added over 18 holes for a typical club golfer (rule-of-thumb estimates)
export function weather(w) {
  w = w || {};
  const t = w.temp ?? 70;
  const m = w.wind ?? 0;
  const cold = Math.max(0, 70 - t) * 0.03 + Math.max(0, 50 - t) * 0.03;
  const heat = Math.max(0, t - 90) * 0.05;
  const wind = Math.max(0, m - 6) * 0.13;
  const rain = { none: 0, light: 0.9, heavy: 2.2 }[w.rain] || 0;
  return { cold, heat, wind, rain, total: cold + heat + wind + rain };
}

// ---- One hole
const toGreen = (h) => h.score - h.putts;
export const known = (h) => h.score != null && h.putts != null;
export const isGir = (h) => (known(h) ? toGreen(h) <= h.par - 2 : null);
// Splits a hole's score to par into four parts that always add up exactly.
export function split(h) {
  const e = toGreen(h) - (h.par - 2);
  const pen = Math.min(h.pen || 0, Math.max(e, 0));
  const r = e - pen;
  const miss = Math.min(r, 1);
  return { putt: h.putts - 2, pen, miss, extra: r - miss };
}

// ---- One round
export const played = (r) => (r.holes || []).filter((h) => h.score != null);
export function totals(r) {
  if (r.quick) {
    const q = r.quick;
    return {
      quick: true,
      n: r.holesN,
      score: q.score,
      par: r.par,
      over: q.score - r.par,
      putts: q.putts ?? null,
      gir: q.gir ?? null,
      girOf: r.holesN,
      fw: q.fw ?? null,
      fwOf: q.fwOf ?? null,
      pen: q.pen ?? null,
      complete: q.score != null,
    };
  }
  const p = played(r);
  const k = p.filter(known);
  const f = p.filter((h) => h.par > 3 && h.tee);
  const par = sum(p.map((h) => h.par));
  const score = sum(p.map((h) => h.score));
  return {
    n: p.length,
    score,
    par,
    over: score - par,
    putts: k.length && k.length === p.length ? sum(k.map((h) => h.putts)) : null,
    gir: k.length ? k.filter(isGir).length : null,
    girOf: k.length,
    fw: f.length ? f.filter((h) => h.tee === 'hit').length : null,
    fwOf: f.length,
    pen: sum(p.map((h) => h.pen || 0)),
    complete: p.length === r.holesN && p.length > 0,
  };
}

// ---- Handicap index, World Handicap System table (lowest differentials of the last 20)
export function index(diffs) {
  const d = diffs.slice(-20);
  const n = d.length;
  if (n < 3) return null;
  const [use, adj] =
    n === 3
      ? [1, -2]
      : n === 4
        ? [1, -1]
        : n === 5
          ? [1, 0]
          : n === 6
            ? [2, -1]
            : n <= 8
              ? [2, 0]
              : n <= 11
                ? [3, 0]
                : n <= 14
                  ? [4, 0]
                  : n <= 16
                    ? [5, 0]
                    : n <= 18
                      ? [6, 0]
                      : n === 19
                        ? [7, 0]
                        : [8, 0];
  return Math.min(54, Math.round((mean([...d].sort((a, b) => a - b).slice(0, use)) + adj) * 10) / 10);
}
const typicalDiff = (hcp) => 1.04 * hcp + 2.4; // average differential of a player with this index
// Net double bogey cap. Hole stroke indexes are not collected, so extra strokes are spread evenly.
function adjusted(r, hcp) {
  if (r.quick) return r.quick.score;
  const ch = hcp == null ? 54 : (hcp * r.slope) / 113;
  const cap = hcp == null ? 5 : 2 + Math.ceil(ch / 18);
  return sum(played(r).map((h) => Math.min(h.score, h.par + Math.max(2, cap))));
}

// ---- Every finished round, oldest first, with what was expected of it beforehand
export function history(rounds, profile) {
  profile = profile || {};
  const start = profile.startHcp ?? null;
  const list = rounds
    .filter((r) => r.status === 'done')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.created || 0) - (b.created || 0)));
  const run = (k) => {
    const diffs = [];
    const neutral = [];
    const res = [];
    const base = () => {
      let w = start != null ? 2 : 0;
      let s = w ? 2 * typicalDiff(start) : 0;
      neutral
        .slice(-12)
        .reverse()
        .forEach((d, i) => {
          const q = 0.92 ** i;
          s += q * d;
          w += q;
        });
      return w ? s / w : null;
    };
    const spread = () => Math.sqrt((5 * 3.2 ** 2 + sum(res.map((x) => x * x))) / (5 + res.length));
    const rows = list.map((r) => {
      const t = totals(r);
      const f = r.holesN / 18;
      const x = { r, t, wx: weather(r.weather).total * f * k, hcpBefore: index(diffs) ?? start };
      if (!t.complete) return x;
      const b = base();
      const c = 113 / r.slope;
      x.base = b;
      if (b != null) {
        x.exp = r.rating + (b * f) / c + x.wx;
        x.sd = (spread() * Math.sqrt(f)) / c;
        x.vs = t.score - x.exp;
      }
      const own = b ?? null;
      const rest = f < 1 ? 1 - f : 0;
      const full = (d) => (rest ? (own != null ? d + own * rest : d / f) : d); // a 9-hole round is completed with your expected nine
      x.neutral = full(c * (t.score - x.wx - r.rating));
      x.raw = full(c * (t.score - r.rating));
      x.diff = full(c * (adjusted(r, x.hcpBefore) - r.rating));
      if (b != null) res.push((x.neutral - b) * Math.sqrt(f));
      neutral.push(x.neutral);
      diffs.push(x.diff);
      x.hcp = index(diffs) ?? start;
      return x;
    });
    return {
      rows,
      base: base(),
      sd: spread(),
      hcp: index(diffs) ?? start,
      count: diffs.length,
      official: diffs.length >= 3,
    };
  };
  // How strongly weather hits this player: regression pulled toward 1x until there is evidence.
  const first = run(1).rows.filter((x) => x.raw != null && x.r.weather && !x.r.weather.typ && x.r.holesN === 18);
  let k = 1;
  if (first.length >= 8) {
    const w = first.map((x) => weather(x.r.weather).total);
    const d = first.map((x) => x.raw);
    const mw = mean(w);
    const md = mean(d);
    k = clamp((sum(w.map((v, i) => (v - mw) * (d[i] - md))) + 40) / (sum(w.map((v) => (v - mw) ** 2)) + 40), 0.3, 2.5);
  }
  return { ...run(k), k, kLearned: first.length >= 8 };
}

// Forecast for a course and conditions
export function forecast(h, c, w) {
  if (h.base == null) return null;
  const f = c.holesN / 18;
  const wx = weather(w);
  const s = c.slope / 113;
  const cut = h.k * f;
  const skill = h.base * f * s;
  const parts = { cold: wx.cold * cut, heat: wx.heat * cut, wind: wx.wind * cut, rain: wx.rain * cut };
  const exp = c.rating + skill + sum(Object.values(parts));
  return { exp, sd: h.sd * Math.sqrt(f) * s, rating: c.rating, skill, parts };
}

// The expected score shared out over the holes: more on the hard ones, nudged by your own scores there. Always adds up to exp.
export function plan(exp, holes) {
  // holes: [{ par, si, past: [scores] }]
  const n = holes.length;
  const over = (exp - sum(holes.map((h) => h.par))) / n;
  const spread = 0.35 + 0.3 * Math.max(0, over);
  const ranked = holes.every((h) => h.si);
  const e = holes.map((h) => {
    const z = ranked && n > 1 ? 0.5 - holes.filter((x) => x.si < h.si).length / (n - 1) : 0;
    const p = h.par + over + z * spread;
    const L = h.past || [];
    return (p * 5 + sum(L)) / (5 + L.length);
  });
  const d = (exp - sum(e)) / n;
  return e.map((x) => x + d);
}

// ---- Team games
// Shots received on hole i from a course handicap; si ranks the round's holes
export function strokesOn(ch, si, i) {
  const n = si.length;
  const rank = si.filter((x) => x < si[i]).length;
  const m = Math.abs(ch);
  const q = Math.floor(m / n) + ((ch < 0 ? n - 1 - rank : rank) < m % n ? 1 : 0);
  return ch < 0 ? -q : q;
}
// What each stroke on a hole was, first to last. Before there is a score it assumes a par.
export function strokeKinds(h) {
  const n = h.score == null ? h.par : Math.max(1, h.score - (h.pen || 0));
  const putts = Math.min(n - 1, h.putts ?? 2);
  const to = n - putts;
  const reg = h.par - 2;
  return Array.from({ length: n }, (_, j) =>
    j >= to ? 'putt' : j === 0 ? 'tee' : j + 1 > reg ? 'chip' : j + 1 === reg || j + 1 === to ? 'app' : 'mid',
  );
}
// A short last putt the group gives you: it counts on the score, but it is nobody's shot
export const isGimme = (h) => !!h.gimme && strokeKinds(h).at(-1) === 'putt';
// Scramble: whose shots were used
export function shotsUsed(rounds) {
  const o = {};
  rounds.forEach((r) =>
    played(r)
      .concat((r.holes || []).filter((h) => h.score == null && h.by))
      .forEach((h) => {
        const K = strokeKinds(h);
        (h.by || []).slice(0, K.length).forEach((p, j) => {
          if (!p) return;
          const x = (o[p] ||= { n: 0, tee: 0, app: 0, chip: 0, putt: 0, holed: 0 });
          x.n++;
          x[K[j] === 'mid' ? 'app' : K[j]]++;
          if (h.score != null && j === K.length - 1) x.holed++;
        });
      }),
  );
  return o;
}
// Best ball: each side's best score on a hole and whose it was. off(id, i) is shots received.
export const ballOf = (h, id) => (id === 'me' ? h.score : typeof h.o?.[id] === 'number' ? h.o[id] : null);
export function bestOn(r, i, side, off) {
  const L = r.team
    .filter((p) => (p.side || 0) === side)
    .map((p) => ({ id: p.id, s: ballOf(r.holes[i], p.id) }))
    .filter((x) => x.s != null)
    .map((x) => ({ ...x, v: x.s - (off ? off(x.id, i) : 0) }));
  if (!L.length) return null;
  const v = Math.min(...L.map((x) => x.v));
  return { v, who: L.filter((x) => x.v === v).map((x) => x.id) };
}
export function match(r, off) {
  // up > 0: our side leads. Stops once a side can't be caught.
  let up = 0;
  let thru = 0;
  let end = null;
  for (let i = 0; i < r.holesN && !end; i++) {
    const a = bestOn(r, i, 0, off);
    const b = bestOn(r, i, 1, off);
    if (!a || !b) continue;
    thru++;
    up += Math.sign(b.v - a.v);
    const left = r.holesN - thru;
    if (Math.abs(up) > left) end = left;
  }
  const m = Math.abs(up);
  return {
    up,
    thru,
    over: end != null || thru === r.holesN,
    text: !thru ? 'All square' : end ? `${m} & ${end}` : up ? `${m} ${up > 0 ? 'up' : 'down'}` : 'All square',
  };
}

// ---- What a golfer of a given handicap typically does, per 18 holes. Approximate, rounded from published amateur averages.
const TABLE = [
  // hcp, over par, putts, gir, fairways, up and down, penalties, 3-putts
  [0, 2.6, 30.8, 0.58, 0.54, 0.5, 0.4, 0.7],
  [5, 8, 31.8, 0.46, 0.51, 0.4, 0.8, 1.1],
  [10, 14, 32.6, 0.35, 0.48, 0.33, 1.2, 1.7],
  [15, 19.8, 33.6, 0.27, 0.46, 0.27, 1.7, 2.4],
  [20, 25.5, 34.6, 0.2, 0.43, 0.21, 2.2, 3.1],
  [25, 31.3, 35.6, 0.14, 0.4, 0.17, 2.8, 3.9],
  [36, 43, 37.6, 0.06, 0.34, 0.1, 4.2, 5.6],
];
export function typical(h) {
  h = clamp(h, 0, 36);
  let i = TABLE.findIndex((r) => r[0] >= h);
  if (i < 1) i = 1;
  const a = TABLE[i - 1];
  const b = TABLE[i];
  const q = (h - a[0]) / (b[0] - a[0]);
  const [, over, putts, gir, fir, ud, pen, three] = a.map((v, j) => v + (b[j] - v) * q);
  const s = { putt: putts - 36, pen, miss: 18 * (1 - gir) };
  s.extra = over - s.putt - s.pen - s.miss;
  return { over, putts, gir, fir, ud, pen, three, split: s };
}

// Average putts from first-putt distance for a mid-handicapper (approximate)
export const DIST = { a: ['Inside 6 ft', 1.3], b: ['6–15 ft', 1.8], c: ['15–30 ft', 2.05], d: ['Over 30 ft', 2.35] };

// Near the green in sand: up and down in two, or not
export const SAND = ['saved', 'missed'];

// ---- Totals over a set of rounds
export function stats(rounds) {
  const T = rounds.map(totals);
  const H = rounds.flatMap((r) => played(r));
  const K = H.filter(known);
  const q = T.filter((t) => t.quick);
  const rate = (a, b) => (b ? a / b : null);
  const avg = (L) => mean(L.map((h) => h.score - h.par));
  const pn = K.length + sum(q.filter((t) => t.putts != null).map((t) => t.n));
  const gn = K.length + sum(q.filter((t) => t.gir != null).map((t) => t.n));
  const F = H.filter((h) => h.par > 3 && h.tee);
  const qf = q.filter((t) => t.fw != null && t.fwOf);
  const miss = K.filter((h) => !isGir(h));
  const app = miss.filter((h) => h.app);
  const s = {};
  ['putt', 'pen', 'miss', 'extra'].forEach(
    (c) => (s[c] = K.length ? (sum(K.map((h) => split(h)[c])) / K.length) * 18 : null),
  );
  const dir = (L, key) => {
    const o = {};
    L.forEach((h) => (o[h[key]] = (o[h[key]] || 0) + 1));
    return o;
  };
  const gHit = K.filter(isGir);
  const fHit = F.filter((h) => h.tee === 'hit');
  const fMiss = F.filter((h) => h.tee !== 'hit');
  const full = rounds.filter((r, i) => !T[i].quick && T[i].complete && r.holesN === 18);
  return {
    rounds: rounds.length,
    holes: H.length,
    known: K.length,
    split: s,
    putts: pn ? ((sum(K.map((h) => h.putts)) + sum(q.map((t) => t.putts || 0))) / pn) * 18 : null,
    puttHoles: pn,
    gir: rate(gHit.length + sum(q.map((t) => t.gir || 0)), gn),
    girOf: gn,
    fir: rate(fHit.length + sum(qf.map((t) => t.fw)), F.length + sum(qf.map((t) => t.fwOf))),
    firOf: F.length + sum(qf.map((t) => t.fwOf)),
    three: rate(K.filter((h) => h.putts >= 3).length, K.length),
    one: rate(K.filter((h) => h.putts <= 1).length, K.length),
    puttDist: [1, 2, 3].map((n) =>
      rate(K.filter((h) => (n === 1 ? h.putts <= 1 : n === 3 ? h.putts >= 3 : h.putts === 2)).length, K.length),
    ),
    ud: rate(miss.filter((h) => h.score <= h.par).length, miss.length),
    udOf: miss.length,
    birdies: H.length ? (H.filter((h) => h.score < h.par).length / H.length) * 18 : null,
    sandOf: H.filter((h) => h.sand).length,
    sandSaves: H.filter((h) => h.sand === 'saved').length,
    pen: H.length ? (sum(H.map((h) => h.pen || 0)) / H.length) * 18 : null,
    tee: dir(F, 'tee'),
    teeN: F.length,
    app: { ...dir(app, 'app'), hit: gHit.length },
    appN: gHit.length + app.length,
    appMiss: app.length,
    girN: K.length,
    fwCost: fHit.length > 5 && fMiss.length > 5 ? avg(fMiss) - avg(fHit) : null,
    girCost: gHit.length > 5 && miss.length > 5 ? avg(miss) - avg(gHit) : null,
    dist: Object.keys(DIST).map((k) => {
      const L = K.filter((h) => h.dist === k);
      return { k, n: L.length, avg: mean(L.map((h) => h.putts)) };
    }),
    byPar: [3, 4, 5].map((p) => {
      const L = H.filter((h) => h.par === p);
      return { p, n: L.length, avg: avg(L) };
    }),
    mix: [(d) => d < 0, (d) => d === 0, (d) => d === 1, (d) => d >= 2].map((f) =>
      rate(H.filter((h) => f(h.score - h.par)).length, H.length),
    ),
    phase: full.length
      ? [
          [0, 6],
          [6, 12],
          [12, 18],
        ].map(([a, b]) => mean(full.flatMap((r) => r.holes.slice(a, b)).map((h) => h.score - h.par)))
      : null,
    phaseN: full.length,
  };
}

// Strokes a round lost (+) or gained (−) against a typical golfer of the goal handicap
export const PARTS = { miss: 'Missed greens', extra: 'Recovery shots', putt: 'Putting', pen: 'Penalties' };
export function gaps(s, goal) {
  if (s.known < 18) return null;
  const t = typical(goal).split;
  return Object.keys(PARTS).map((k) => ({ k, name: PARTS[k], you: s.split[k], them: t[k], gap: s.split[k] - t[k] }));
}

// Weather buckets: strokes against a calm, mild, dry day
export function weatherEffect(rows) {
  const L = rows.filter((x) => x.raw != null && x.base != null && x.r.weather && !x.r.weather.typ);
  const W = (x) => x.r.weather || {};
  const g = (name, set) => ({
    name,
    rows: set.map(([l, f]) => {
      const m = L.filter(f);
      return { l, n: m.length, v: mean(m.map((x) => x.raw - x.base)) };
    }),
  });
  return [
    g('Wind', [
      ['Calm', (x) => (W(x).wind ?? 0) < 8],
      ['Breezy', (x) => W(x).wind >= 8 && W(x).wind < 16],
      ['Windy', (x) => W(x).wind >= 16],
    ]),
    g('Temperature', [
      ['Cold', (x) => (W(x).temp ?? 70) < 55],
      ['Mild', (x) => (W(x).temp ?? 70) >= 55 && (W(x).temp ?? 70) < 85],
      ['Hot', (x) => W(x).temp >= 85],
    ]),
    g('Rain', [
      ['Dry', (x) => !W(x).rain || W(x).rain === 'none'],
      ['Wet', (x) => W(x).rain && W(x).rain !== 'none'],
    ]),
  ];
}

// ---- Plain-language findings, most valuable first. Each needs enough evidence to be shown.
export function findings(h, rows, goal) {
  const s = stats(rows.map((x) => x.r));
  const out = [];
  const t = typical(goal);
  const f1 = (x) => Math.abs(x).toFixed(1);
  const pc = (x) => Math.round(x * 100) + '%';
  const add = (w, title, body, tip, good) => out.push({ w, title, body, tip, good: !!good });
  const g = gaps(s, goal);
  if (g) {
    const tips = {
      miss: 'Take one more club than you think and aim at the middle of the green.',
      extra: 'Practise one basic chip to 20 feet. Getting on the green first time matters more than getting close.',
      putt: 'Spend ten minutes on 30-foot putts before each round, aiming to leave them within 3 feet.',
      pen: 'On holes with water or out of bounds, choose the club that takes it out of play.',
    };
    const worst = [...g].sort((a, b) => b.gap - a.gap)[0];
    const best = [...g].sort((a, b) => a.gap - b.gap)[0];
    if (worst.gap > 0.4)
      add(
        worst.gap * 2,
        `${worst.name} ${worst.k === 'putt' ? 'costs' : 'cost'} you ${f1(worst.gap)} shots a round`,
        `That is the biggest gap between you and a typical ${goal} handicap.`,
        tips[worst.k],
      );
    if (best.gap < -0.4)
      add(
        1.2,
        `${best.name}: ${f1(best.gap)} shots better than a ${goal}`,
        'This is the strongest part of your game against that standard.',
        'Keep it ticking over, and put practice time elsewhere.',
        true,
      );
  }
  const L = s.tee.left || 0;
  const R = s.tee.right || 0;
  const M = L + R;
  if (M >= 12 && Math.max(L, R) / M >= 0.62) {
    const side = L > R ? 'left' : 'right';
    add(
      1 + (s.fwCost || 0.3) * 3,
      `You miss fairways ${side}`,
      `${Math.max(L, R)} of ${M} sideways misses went ${side}.` +
        (s.fwCost > 0.1 ? ` A missed fairway costs you ${s.fwCost.toFixed(1)} shots.` : ''),
      `Aim at the ${side === 'left' ? 'right' : 'left'} edge of the fairway so your usual miss still finds grass.`,
    );
  }
  if (s.appMiss >= 15 && (s.app.short || 0) / s.appMiss >= 0.4)
    add(
      2.2,
      `${pc(s.app.short / s.appMiss)} of missed greens are short`,
      'Short is your most common miss by some way.',
      'Choose clubs by your average carry, not your best strike.',
    );
  if (s.known >= 54 && s.three * 18 > t.three + 0.5)
    add(
      s.three * 18 - t.three,
      `${f1(s.three * 18)} three-putts a round`,
      `A typical ${goal} handicap has about ${f1(t.three)}.`,
      'Work on pace from long range. Most three-putts start with a poor first putt.',
    );
  if (s.phase && s.phaseN >= 4) {
    const d = (s.phase[2] - mean(s.phase.slice(0, 2))) * 6;
    if (d > 0.8)
      add(
        d,
        `You lose ${f1(d)} shots on the last six holes`,
        'Holes 13 to 18 play harder for you than the first twelve.',
        'Eat and drink around the turn, and go back to your full routine on 13.',
      );
    const e = (s.phase[0] - mean(s.phase.slice(1))) * 6;
    if (e > 0.8)
      add(
        e,
        `Slow starts cost you ${f1(e)} shots`,
        'Your first six holes are your hardest.',
        'Hit 15 balls before you play and take the safer club off the first tee.',
      );
  }
  if (h.kLearned && h.k > 1.25)
    add(
      1.5,
      `Weather hits you ${h.k.toFixed(1)} times harder than most`,
      'Your scores rise more than usual in wind, cold and rain.',
      'In wind, take an extra club and swing at three-quarter speed.',
    );
  if (h.kLearned && h.k < 0.75)
    add(
      1,
      'You hold up well in bad weather',
      'Wind, cold and rain raise your scores less than usual.',
      'Bad-weather days are a good chance to beat your handicap.',
      true,
    );
  const n = h.rows.filter((x) => x.neutral != null).map((x) => x.neutral);
  if (n.length >= 8) {
    const d = mean(n.slice(-4)) - mean(n.slice(-8, -4));
    if (Math.abs(d) > Math.max(2, h.sd * 0.6))
      add(
        1.6,
        d < 0 ? `You are improving: ${f1(d)} shots better` : `Your scores have slipped by ${f1(d)} shots`,
        'Your last four rounds against the four before, adjusted for course and weather.',
        d < 0
          ? 'Whatever you changed, keep doing it.'
          : 'Four rounds is a small sample. Check whether putts or greens moved with it.',
        d < 0,
      );
  }
  return out.sort((a, b) => b.w - a.w);
}

export const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
