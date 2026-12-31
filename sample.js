// Made-up rounds for the tests only. Not part of the app.
const { sum, clamp, weather, iso } = require('./golf.js');
  // ---- Sample rounds, only for the "look around" mode. Never stored.
function sample(today) {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (...p) => { let x = rnd(), i = 0; while ((x -= p[i]) > 0 && i < p.length - 1) i++; return i; };
    const C = [{ id: 's1', name: 'Heron Creek', tee: 'White', rating: 70.8, slope: 126, pars: [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 3, 4, 5, 4, 4, 3, 4, 5] },
      { id: 's2', name: 'Oak Hollow', tee: 'Blue', rating: 71.6, slope: 131, pars: [4, 5, 4, 3, 4, 4, 5, 3, 4, 4, 4, 3, 5, 4, 3, 4, 4, 5] },
      { id: 's3', name: 'Dunes North', tee: 'White', rating: 69.9, slope: 121, pars: [4, 3, 4, 4, 5, 3, 4, 4, 4, 4, 4, 3, 4, 5, 4, 3, 5, 4] }];
    const rounds = [];
    for (let i = 0; i < 18; i++) {
      const c = C[[0, 1, 0, 2, 0, 1][i % 6]], d = new Date(today + 'T12:00'); d.setDate(d.getDate() - (17 - i) * 9 - 3);
      const w = { temp: Math.round(66 + 20 * Math.cos((d.getMonth() - 6.5) / 6 * Math.PI) + rnd() * 14 - 7), wind: Math.round(rnd() * rnd() * 26 + 2), rain: rnd() < .14 ? 'light' : 'none' };
      const bad = weather(w).total * .035 - i * .006 + (rnd() - .5) * .16;
      const holes = c.pars.map((par, n) => {
        const late = n > 11 ? .07 : 0;
        const tee = par > 3 ? ['hit', 'right', 'left'][pick(.46 - bad * .5, .38, .16)] : null;
        const gir = rnd() < .33 - bad - late + (tee === 'hit' ? .08 : par > 3 ? -.08 : .02);
        const app = gir ? null : ['short', 'right', 'left', 'long'][pick(.48, .25, .17, .10)];
        const pen = tee && tee !== 'hit' && rnd() < .13 ? 1 : 0;
        const dist = gir ? 'abcd'[pick(.06, .3, .4, .24)] : 'abcd'[pick(.3, .38, .22, .1)];
        const m = { a: .75, b: .2, c: .08, d: .03 }[dist], th = { a: .02, b: .06, c: .17, d: .42 }[dist];
        const putts = [1, 3, 2][pick(m, th, 1 - m - th)];
        const extra = gir ? (rnd() < .04 ? -1 : 0) : 1 + pen + (rnd() < .26 + bad + late ? 1 : 0) + (rnd() < .06 ? 1 : 0);
        return { par, tee, app, pen, dist, putts, score: Math.max(putts + 1, par - 2 + extra + putts) };
      });
      rounds.push({ id: 'sample' + i, status: 'done', date: iso(d), created: i, courseId: c.id, course: c.name, tee: c.tee, rating: c.rating, slope: c.slope, holesN: 18, par: sum(c.pars), nine: 'all', weather: w, holes });
    }
    return { rounds, courses: C, profile: { goal: 5 } };
  }
module.exports = sample;
