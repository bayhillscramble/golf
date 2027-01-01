// The scoring model on its own: handicaps, expected scores, and every team game. No browser.
const A = require('node:assert/strict');
const { test } = require('node:test');
const G = require('../js/golf.js');
const { STARTERS } = require('../js/data/starters.js');
const { season } = require('./support/data.js');

const near = (a, b, what) => A.ok(Math.abs(a - b) < 1e-6, `${what || 'near'}: ${a} vs ${b}`);
const rounds = season('2026-12-31');
const history = G.history(rounds, {});
const course = { rating: 71, slope: 113, holesN: 18 };

test('handicap follows the World Handicap System table', () => {
  A.equal(G.index([10, 12]), null);
  A.equal(G.index([10, 12, 14]), 8);
  A.equal(G.index([10, 12, 14, 9, 11, 13]), 8.5);
  const latest20 = [...Array(12).fill(40), ...Array(8).fill(1), ...Array(12).fill(9)].slice(-20);
  A.equal(G.index(latest20), 1);
});

test('where shots went adds up to the score on every hole', () => {
  const odd = [
    { par: 5, score: 3, putts: 1, pen: 0 },
    { par: 3, score: 1, putts: 0 },
    { par: 4, score: 9, putts: 2, pen: 2 },
    { par: 4, score: 4, putts: 1, pen: 1 },
  ];
  for (const h of [...rounds.flatMap((r) => r.holes), ...odd]) {
    const s = G.split(h);
    A.equal(s.putt + s.pen + s.miss + s.extra, h.score - h.par);
  }
});

test('typical golfer adds up at every handicap', () => {
  for (const handicap of [0, 3, 10, 17, 36]) {
    const t = G.typical(handicap);
    near(G.sum(Object.values(t.split)), t.over, handicap);
    A.ok(t.split.extra > -0.6);
  }
});

test('expected score only uses earlier rounds, and its parts add up', () => {
  A.equal(history.rows[0].exp, undefined);
  A.ok(history.rows[1].exp > 60);
  const bad = G.forecast(history, course, { temp: 45, wind: 20, rain: 'light' });
  near(bad.exp, 71 + bad.skill + G.sum(Object.values(bad.parts)));
  A.ok(G.forecast(history, course, { temp: 70, wind: 0 }).exp < bad.exp);
});

test('nine holes, unfinished rounds and totals-only rounds', () => {
  const nine = { ...rounds[0], id: 'n', date: '2026-12-31', rating: 35.4, slope: 126, holesN: 9, par: 36, weather: {} };
  nine.holes = rounds[0].holes.slice(0, 9);
  const row = G.history([...rounds, nine], {}).rows.at(-1);
  A.ok(row.exp > 36 && row.exp < 54, row.exp);
  const unfinished = G.history([{ ...nine, holesN: 18 }], {});
  A.equal(unfinished.rows[0].diff, undefined);
  A.equal(unfinished.base, null);
  const totals = {
    ...nine,
    holes: null,
    holesN: 18,
    par: 72,
    quick: { score: 90, putts: 34, gir: 5, fw: 6, fwOf: 14 },
  };
  const stats = G.stats([totals]);
  near(stats.putts, 34);
  near(stats.gir, 5 / 18);
  A.equal(G.gaps(stats, 10), null);
});

test('someone new: a typed handicap is enough, and nothing breaks without rounds', () => {
  const start = G.history([], { startHcp: 15 });
  A.equal(start.hcp, 15);
  A.ok(start.base > 17);
  G.findings(G.history([], {}), [], 10);
  G.stats([]);
  const noBall = { ...rounds[0], game: 'best', holesN: 9, holes: Array(9).fill({ par: 4, score: null }) };
  A.notEqual(G.history([noBall], { startHcp: 14 }).hcp, null);
});

test('the plan for a round adds up, and leans on past scores on a hole', () => {
  const pars = [4, 3, 4, 5, 4, 5, 3, 4, 4, 4, 4, 5, 4, 3, 4, 5, 3, 4];
  const si = [9, 11, 5, 1, 15, 13, 17, 3, 7, 12, 4, 10, 14, 18, 6, 2, 16, 8];
  const holes = pars.map((par, i) => ({ par, si: si[i] }));
  const even = G.plan(88, holes);
  const past = G.plan(88, [{ ...holes[0], past: [7, 7, 8] }, ...holes.slice(1)]);
  near(G.sum(even), 88);
  near(G.sum(past), 88);
  near(G.sum(G.plan(70, holes)), 70);
  near(G.sum(G.plan(44, holes.slice(0, 9))), 44);
  A.ok(even[3] - 5 > even[13] - 3, 'harder holes get more');
  A.ok(past[0] > even[0] + 0.5);
});

test('what each stroke was', () => {
  const kinds = (h) => G.strokeKinds(h).join(' ');
  A.equal(kinds({ par: 4, score: 4, putts: 2 }), 'tee app putt putt');
  A.equal(kinds({ par: 5, score: 4, putts: 2 }), 'tee app putt putt');
  A.equal(kinds({ par: 5, score: 5, putts: 1 }), 'tee mid app chip putt');
  A.equal(kinds({ par: 3, score: 3, putts: 1 }), 'tee chip putt');
  A.equal(kinds({ par: 4, score: 5, putts: 2, pen: 1 }), 'tee app putt putt');
  A.equal(kinds({ par: 4, score: null }), 'tee app putt putt');
  A.equal(kinds({ par: 3, score: 1, putts: 0 }), 'tee');
  A.equal(kinds({ par: 4, score: 3, putts: 0 }), 'tee app chip');
});

test('whose shots a scramble used; a gimme is nobody’s', () => {
  const four = { par: 4, score: 4, putts: 2, by: ['a', 'b', 'a', null] };
  const used = G.shotsUsed([{ holes: [four, { par: 3, score: 2, putts: 1, by: ['b', 'b'] }] }]);
  A.deepEqual(used.a, { n: 2, tee: 1, app: 0, chip: 0, putt: 1, holed: 0 });
  A.equal(used.b.holed, 1);
  A.equal(G.isGimme({ ...four, gimme: true }), true);
  A.equal(G.isGimme({ par: 4, score: 3, putts: 0, gimme: true }), false);
});

test('handicap strokes fall on the hardest holes', () => {
  const si = [3, 1, 2];
  const over = (n) => [0, 1, 2].map((i) => G.strokesOn(n, si, i) || 0);
  A.deepEqual(over(4), [1, 2, 1]);
  A.deepEqual(over(-1), [-1, 0, 0]);
});

test('best ball and match play', () => {
  const round = (us, them) => ({
    holesN: us.length,
    team: [
      { id: 'me', side: 0 },
      { id: 'p', side: 0 },
      { id: 'x', side: 1 },
    ],
    holes: us.map((score, i) => ({ score, o: { p: 6, x: them[i] } })),
  });
  A.equal(G.match(round([4, 4, 4, 4, 4], [5, 5, 4, 5, 3])).text, '3 & 1');
  A.equal(G.match(round([4, 4, 4], [5, 4, 4])).text, '1 up');
  A.equal(G.match(round([4, null], [4, 'x'])).thru, 1);
  A.equal(G.match(round([4, 5, 5], [5, 4, 4])).up, -1);
  A.deepEqual(G.bestOn(round([7], [4]), 0, 0), { v: 6, who: ['p'] });
  A.equal(G.bestOn(round([7], [4]), 0, 0, (id) => (id === 'me' ? 2 : 0)).v, 5);
});

test('the scorecards add up', () => {
  for (const c of STARTERS) {
    const order = (L) => [...L].sort((a, b) => a - b).join();
    for (const L of [c.si, c.siw].filter(Boolean)) {
      A.equal(L.length, c.pars.length, c.name);
      A.equal(order(L), c.pars.map((_, i) => i + 1).join(), `${c.name} hole order`);
    }
    for (const t of c.tees.filter((t) => t.holes)) {
      A.equal(t.holes.length, c.pars.length, `${c.name} ${t.name}`);
      if (t.yards && !t.holes.includes(null)) A.equal(G.sum(t.holes), t.yards, `${c.name} ${t.name}`);
    }
    const usual = c.tees.find((t) => t.name === c.tee);
    A.deepEqual([usual.rating, usual.slope], [c.rating, c.slope], c.name);
  }
});
