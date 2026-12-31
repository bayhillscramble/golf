const G = require('./golf.js'), A = require('assert');
const near = (a, b, e = 1e-6) => A(Math.abs(a - b) < e, a + ' vs ' + b);
// WHS table
A.equal(G.index([10, 12]), null); A.equal(G.index([10, 12, 14]), 8); A.equal(G.index([10, 12, 14, 9, 11, 13]), 8.5);
A.equal(G.index(Array(12).fill(40).concat([1,1,1,1,1,1,1,1], Array(12).fill(9)).slice(-20)), 1);
// split adds up on every hole
const s = require('./sample.js')('2026-12-31');
for (const r of s.rounds) { for (const h of r.holes) { const p = G.split(h); A.equal(p.putt + p.pen + p.miss + p.extra, h.score - h.par); A(h.putts < h.score); } }
for (const h of [{par:5,score:3,putts:1,pen:0},{par:3,score:1,putts:0},{par:4,score:9,putts:2,pen:2},{par:4,score:4,putts:1,pen:1}]) { const p = G.split(h); A.equal(p.putt+p.pen+p.miss+p.extra, h.score-h.par); }
// typical split adds up
for (const h of [0, 3, 10, 17, 36]) { const t = G.typical(h); near(G.sum(Object.values(t.split)), t.over); A(t.split.extra > -.6, h + ' ' + t.split.extra); }
// history: forecast parts add up; expectation never uses the round itself
const H = G.history(s.rounds, {}); A.equal(H.rows[0].exp, undefined); A(H.rows[1].exp > 60);
const cut = G.history(s.rounds.slice(0, 5), {}); A.equal(cut.rows.length, 5);
const f = G.forecast(H, { rating: 71, slope: 113, holesN: 18 }, { temp: 45, wind: 20, rain: 'light' });
near(f.exp, 71 + f.skill + G.sum(Object.values(f.parts)));
A(G.forecast(H, { rating: 71, slope: 113, holesN: 18 }, { temp: 70, wind: 0 }).exp < f.exp);
// 9 holes, incomplete, quick
const n9 = { id: 'n', status: 'done', date: '2026-12-31', rating: 35.4, slope: 126, holesN: 9, par: 36, holes: s.rounds[0].holes.slice(0, 9), weather: {} };
const H9 = G.history([...s.rounds, n9], {}); const x = H9.rows.at(-1); A(x.exp > 38 && x.exp < 52, x.exp); A(Math.abs(x.diff - H.base) < 12);
const part = G.history([{ ...n9, id: 'p', holesN: 18 }], {}); A.equal(part.rows[0].diff, undefined); A.equal(part.base, null);
const quick = { id: 'q', status: 'done', date: '2026-12-31', rating: 71, slope: 120, holesN: 18, par: 72, quick: { score: 90, putts: 34, gir: 5, fw: 6, fwOf: 14 }, weather: {} };
const qs = G.stats([quick]); near(qs.putts, 34); near(qs.gir, 5 / 18); A.equal(G.gaps(qs, 10), null);
A.equal(G.history([], { startHcp: 15 }).hcp, 15); A(G.history([], { startHcp: 15 }).base > 17); G.findings(G.history([], {}), [], 10); G.stats([]);
console.log('ok. hcp', H.hcp, 'k', H.k.toFixed(2), 'sd', H.sd.toFixed(1), 'scores', H.rows.map(x => x.t.score).join(' '), 'exp', H.rows.map(x => x.exp?.toFixed(0)).join(' '));
console.log(G.findings(H, H.rows, 10).map(f => f.title)); const S=G.stats(s.rounds); console.log(S.putts, S.gir, S.fir, S.ud, S.pen, G.gaps(S,10).map(g=>g.k+g.gap.toFixed(1)));

{ const hs = [4,3,4,5,4,5,3,4,4,4,4,5,4,3,4,5,3,4].map((par, i) => ({ par, si: [9,11,5,1,15,13,17,3,7,12,4,10,14,18,6,2,16,8][i] })), a = G.plan(88, hs), b = G.plan(88, hs.map((h, i) => i ? h : { ...h, past: [7, 7, 8] })), c = G.plan(70, hs);
  for (const x of [a, b, c]) near(G.sum(x), x === c ? 70 : 88); A(a[3] - 5 > a[13] - 3); A(b[0] > a[0] + .5); near(G.sum(G.plan(44, hs.slice(0, 9))), 44); near(G.plan(90, hs.map(h => ({ par: h.par })))[0], 5); }

{ const K = h => G.strokeKinds(h).join(' ');
  A.equal(K({ par: 4, score: 4, putts: 2 }), 'tee app putt putt'); A.equal(K({ par: 5, score: 4, putts: 2 }), 'tee app putt putt'); A.equal(K({ par: 5, score: 5, putts: 1 }), 'tee mid app chip putt'); A.equal(K({ par: 3, score: 3, putts: 1 }), 'tee chip putt'); A.equal(K({ par: 4, score: 5, putts: 2, pen: 1 }), 'tee app putt putt'); A.equal(K({ par: 4, score: null }), 'tee app putt putt'); A.equal(K({ par: 3, score: 1, putts: 0 }), 'tee'); A.equal(K({ par: 4, score: 3, putts: 0 }), 'tee app chip');
  const u = G.shotsUsed([{ holes: [{ par: 4, score: 4, putts: 2, by: ['a', 'b', 'a', null] }, { par: 3, score: 2, putts: 1, by: ['b', 'b'] }] }]); A.deepEqual(u.a, { n: 2, tee: 1, app: 0, chip: 0, putt: 1, holed: 0 }); A.equal(u.b.holed, 1);
  const si = [3, 1, 2]; A.deepEqual([0, 1, 2].map(i => G.strokesOn(4, si, i)), [1, 2, 1]); A.deepEqual([0, 1, 2].map(i => G.strokesOn(-1, si, i)), [-1, 0, 0]);
  const mk = (us, them) => ({ holesN: us.length, team: [{ id: 'me', side: 0 }, { id: 'p', side: 0 }, { id: 'x', side: 1 }], holes: us.map((a, i) => ({ score: a, o: { p: 6, x: them[i] } })) });
  const m = mk([4, 4, 4, 4, 4], [5, 5, 4, 5, 3]); A.equal(G.match(m).text, '3 & 1'); A.equal(G.match(mk([4, 4, 4], [5, 4, 4])).text, '1 up'); A.equal(G.match(mk([4, null], [4, 'x'])).thru, 1); A.equal(G.match(mk([4, 5, 5], [5, 4, 4])).up, -1);
  A.deepEqual(G.bestOn(mk([7], [4]), 0, 0), { v: 6, who: ['p'] }); A.equal(G.bestOn(mk([7], [4]), 0, 0, id => id === 'me' ? 2 : 0).v, 5); }
A.doesNotThrow(() => { const h = G.history([{ id: 'z', status: 'done', date: '2026-01-01', holesN: 9, par: 36, game: 'best', holes: Array(9).fill({ par: 4, score: null }) }], { startHcp: 14 }); A.ok(h.hcp != null); });
