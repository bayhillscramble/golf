// Rounds, courses and settings for the tests, built from the real courses.
const { sum, weather, iso } = require('../../js/golf.js');
const { STARTERS: START } = require('../../js/data/starters.js');

const team = [
  { id: 'me', name: 'Cam', hcp: 8.4, side: 0 },
  { id: 'saj', name: 'Saj', hcp: 14, side: 0, tee: 'Blue', rating: 74, slope: 134 },
  { id: 'lau', name: 'Laurie', hcp: 21.6, side: 1, tee: 'White (women)', rating: 70.8, slope: 126 },
  { id: 'noa', name: 'Noah', hcp: 11, side: 1, tee: 'Yellow', rating: 71.5, slope: 133 },
];
const seed = (() => {
  const D = {};
  START.forEach((c) => (D['courses/' + c.id] = c));
  D['settings/profile'] = { id: 'profile', name: 'Cam', startHcp: 8.4, seen: true, phones: 'one' };
  for (let k = 0; k < 9; k++) {
    const c = [START[0], START[2], START[3]][k % 3],
      day = new Date(Date.now() - (k + 1) * 5 * 864e5),
      g = [null, 'scramble', 'best', 'alt', null, null, 'scramble', null, 'best'][k],
      tm = g === 'alt' ? team.slice(0, 2) : team;
    const holes = c.pars.map((par, i) => {
      const v = (i * 7 + k * 5) % 9,
        score = par + (v < 1 ? -1 : v < 5 ? 0 : v < 8 ? 1 : 3),
        pen = v === 8 ? 2 : 0,
        putts = 1 + ((i + k) % 3);
      return {
        par,
        score: Math.max(score, putts + 1),
        putts,
        pen,
        ...(pen ? { pens: { water: 1, ob: 1 } } : {}),
        tee: par > 3 ? ['hit', 'left', 'right'][i % 3] : null,
        app: ['hit', 'short', 'left', 'long'][(i + k) % 4],
        dist: 'c',
        o: { saj: par + (i % 3), lau: par + 1 + (i % 3), noa: i % 5 ? par + 1 : 'x' },
      };
    });
    if (g === 'scramble' || g === 'alt')
      holes.forEach((h, i) => (h.by = Array.from({ length: h.score - h.pen }, (_, j) => tm[(i + j) % tm.length].id)));
    if (g === 'scramble')
      holes.forEach((h, i) => {
        if (i % 3) {
          h.gimme = h.putts > 0;
          h.by[h.by.length - 1] = h.putts > 0 ? null : h.by.at(-1);
        }
      });
    D['rounds/r' + k] = {
      id: 'r' + k,
      status: 'done',
      course: c.name,
      courseId: c.id,
      tee: c.tee,
      rating: c.rating,
      slope: c.slope,
      si: c.si,
      holesN: 18,
      par: 72,
      nine: 'all',
      date: day.toLocaleDateString('en-CA'),
      created: +day,
      holes,
      weather: { temp: 78, wind: 14, rain: k % 3 ? 'none' : 'light' },
      ...(g ? { game: g, team: tm, first: 'saj', drives: 3, net: true } : {}),
    };
  }
  return D;
})();
const lives = (game0, state) => {
  const duel = game0 === 'duel',
    game = duel ? 'scramble' : game0,
    c = START.at(duel ? -1 : 0),
    tm = duel ? [team[0], team[3]] : game === 'alt' ? team.slice(0, 2) : team,
    n = state === 'end' ? 17 : state === 'new' ? 0 : 6;
  const holes = c.pars.map((par, i) =>
    i < n || (state === 'big' && i === n)
      ? {
          par,
          score: state === 'big' ? 11 : par + (i % 3),
          putts: 2,
          pen: state === 'big' ? 3 : 0,
          ...(state === 'big' ? { pens: { water: 1, ob: 1, lost: 1 } } : {}),
          tee: par > 3 ? 'left' : null,
          app: 'short',
          dist: 'd',
          by: !/scr|alt/.test(game) ? undefined : Array.from({ length: 8 }, (_, j) => tm[j % tm.length].id),
          ...(duel ? { foe: par + ((i + 1) % 2) } : {}),
          o: { saj: par, lau: 10, noa: par + 1 },
        }
      : { par, score: null, putts: null, pen: 0, tee: null, app: null, dist: null },
  );
  return {
    id: 'lv',
    status: 'live',
    course: c.name,
    courseId: c.id,
    tee: c.tee,
    rating: c.rating,
    slope: c.slope,
    si: c.si,
    yards: c.tees[0].holes,
    holesN: 18,
    par: 72,
    nine: 'all',
    date: new Date().toLocaleDateString('en-CA'),
    created: Date.now(),
    start: Date.now(),
    last: Date.now(),
    holes,
    weather: { temp: 78, wind: 14, rain: 'none' },
    ...(game === 'solo'
      ? {}
      : {
          game,
          team: tm,
          first: 'saj',
          drives: 3,
          net: true,
          ...(duel
            ? {
                foes: [
                  { ...team[1], side: 1 },
                  { ...team[2], side: 1 },
                ],
              }
            : {}),
        }),
  };
};
seed['rounds/r9'] = { ...lives('duel', 'end'), id: 'r9', status: 'done' };
seed['rounds/r9'].holes.forEach((h) => {
  h.score ??= h.par;
  h.foe ??= h.par + 1;
});

/** Eighteen solo rounds with a believable pattern: worse in wind and rain, a little better with time. */
function season(today) {
  let state = 11;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const pick = (...p) => {
    let x = rnd();
    let i = 0;
    while ((x -= p[i]) > 0 && i < p.length - 1) i++;
    return i;
  };
  const C = [START[0], START[2], START[3]];
  const rounds = [];
  for (let i = 0; i < 18; i++) {
    const c = C[[0, 1, 0, 2, 0, 1][i % 6]],
      d = new Date(today + 'T12:00');
    d.setDate(d.getDate() - (17 - i) * 9 - 3);
    const w = {
      temp: Math.round(66 + 20 * Math.cos(((d.getMonth() - 6.5) / 6) * Math.PI) + rnd() * 14 - 7),
      wind: Math.round(rnd() * rnd() * 26 + 2),
      rain: rnd() < 0.14 ? 'light' : 'none',
    };
    const bad = weather(w).total * 0.035 - i * 0.006 + (rnd() - 0.5) * 0.16;
    const holes = c.pars.map((par, n) => {
      const late = n > 11 ? 0.07 : 0;
      const tee = par > 3 ? ['hit', 'right', 'left'][pick(0.46 - bad * 0.5, 0.38, 0.16)] : null;
      const gir = rnd() < 0.33 - bad - late + (tee === 'hit' ? 0.08 : par > 3 ? -0.08 : 0.02);
      const app = gir ? null : ['short', 'right', 'left', 'long'][pick(0.48, 0.25, 0.17, 0.1)];
      const pen = tee && tee !== 'hit' && rnd() < 0.13 ? 1 : 0;
      const dist = gir ? 'abcd'[pick(0.06, 0.3, 0.4, 0.24)] : 'abcd'[pick(0.3, 0.38, 0.22, 0.1)];
      const m = { a: 0.75, b: 0.2, c: 0.08, d: 0.03 }[dist],
        th = { a: 0.02, b: 0.06, c: 0.17, d: 0.42 }[dist];
      const putts = [1, 3, 2][pick(m, th, 1 - m - th)];
      const extra = gir
        ? rnd() < 0.04
          ? -1
          : 0
        : 1 + pen + (rnd() < 0.26 + bad + late ? 1 : 0) + (rnd() < 0.06 ? 1 : 0);
      return { par, tee, app, pen, dist, putts, score: Math.max(putts + 1, par - 2 + extra + putts) };
    });
    rounds.push({
      id: 's' + i,
      status: 'done',
      date: iso(d),
      created: i,
      courseId: c.id,
      course: c.name,
      tee: c.tee,
      rating: c.rating,
      slope: c.slope,
      holesN: 18,
      par: sum(c.pars),
      nine: 'all',
      weather: w,
      holes,
    });
  }
  return rounds;
}

/** Any of the above as the stored documents a person would have. */
const docsOf = (rounds, profile = {}) =>
  Object.fromEntries([
    ...START.map((c) => ['courses/' + c.id, c]),
    ...rounds.map((r) => ['rounds/' + r.id, r]),
    ['settings/profile', { id: 'profile', name: 'Cam', seen: true, phones: 'one', ...profile }],
  ]);

module.exports = { START, team, seed, lives, season, docsOf };
