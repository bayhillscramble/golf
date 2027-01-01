import * as G from './golf.js';
import { uid } from './cloud/client.js';
import { PENALTIES } from './penalties.js';
import { GAMES, newId } from './state.js';

// What other phones send is checked before it is used
export const wholeWithin = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

export const SHARED = ['score', 'putts', 'pen', 'pens', 'at', 'gimme', 'sand', 'by'];

export function cleanShared(d, ids) {
  const o = {};
  for (const k of ['score', 'putts']) if (k in d) o[k] = wholeWithin(d[k], k === 'score' ? 1 : 0, 20);
  if ('pen' in d) o.pen = wholeWithin(d.pen, 0, 20) || 0;
  if ('pens' in d)
    o.pens =
      d.pens && typeof d.pens === 'object'
        ? Object.fromEntries(
            Object.keys(PENALTIES)
              .filter((k) => wholeWithin(d.pens[k], 1, 20))
              .map((k) => [k, d.pens[k]]),
          )
        : null;
  if ('at' in d)
    o.at =
      d.at && typeof d.at === 'object'
        ? Object.fromEntries(
            Object.entries(d.at)
              .filter(
                ([k, v]) =>
                  /^(tee|mid|app|chip|putt)\d$/.test(k) &&
                  Array.isArray(v) &&
                  v.length === 2 &&
                  v.every((n) => wholeWithin(n, -2000, 3000) != null),
              )
              .slice(0, 20),
          )
        : null;
  if ('sand' in d) o.sand = G.SAND.includes(d.sand) ? d.sand : null;
  if ('gimme' in d) o.gimme = d.gimme === true || null;
  if ('by' in d)
    o.by = Array.isArray(d.by) ? d.by.slice(0, 20).map((x) => (x === uid ? 'me' : ids.has(x) ? x : null)) : null;
  return o;
}

export function cleanSetup(s) {
  const x = s?.course || {};
  const c = cleanCourse({ ...x, location: x.loc, source: x.src, holes: x.pars?.length });
  if (!c?.pars || !GAMES[s.game]) return null;
  const n = c.n;
  const L = (a, lo, hi, gaps) =>
    Array.isArray(a) && a.length === n && a.every((v) => (gaps && v === null) || wholeWithin(v, lo, hi) != null)
      ? a
      : null;
  c.tees.forEach((t) => {
    const h = L(x.tees.find((q) => q?.name === t.name)?.holes, 50, 750, true);
    if (h) t.holes = h;
  });
  return {
    game: s.game,
    vs: s.game === 'scramble' && s.vs === true,
    nine: n === 18 && ['front', 'back'].includes(s.nine) ? s.nine : 'all',
    net: s.net === true,
    drives: wholeWithin(s.drives, 0, 4) || 0,
    first: s.first,
    course: {
      id: /^[\w-]{1,40}$/.test(x.id) ? x.id : newId('c'),
      name: c.name,
      loc: c.loc,
      src: c.src,
      pars: c.pars,
      tees: c.tees,
      tee: cleanText(x.tee, 30),
      rating: numberWithin(x.rating, 25, 85) || G.sum(c.pars),
      slope: Math.round(numberWithin(x.slope, 55, 155) || 113),
      ...(L(x.si, 1, 18) ? { si: x.si } : {}),
      ...(L(x.siw, 1, 18) ? { siw: x.siw } : {}),
      ...(numberWithin(x.lat, -90, 90) != null && numberWithin(x.lon, -180, 180) != null
        ? { lat: +x.lat, lon: +x.lon }
        : {}),
    },
  };
}

export const numberWithin = (v, lo, hi) => ((v = Number(v)), v >= lo && v <= hi ? v : null);

export const cleanText = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export function cleanCourse(c) {
  // keep only what makes sense
  if (!c || !cleanText(c.name, 80)) return null;
  const p = Array.isArray(c.pars) ? c.pars.map(Number) : [];
  const good = (p.length === 9 || p.length === 18) && p.every((x) => x >= 3 && x <= 5);
  const n = good ? p.length : Number(c.holes) === 9 ? 9 : 18;
  const tees = (Array.isArray(c.tees) ? c.tees : [])
    .slice(0, 14)
    .map((t) => {
      let r = numberWithin(t?.rating, 25, 85);
      if (r && n === 9 && r > 45) r = Math.round(r * 5) / 10;
      if (r && n === 18 && r < 50) r = null;
      const s = numberWithin(t?.slope, 55, 155);
      return {
        name: cleanText(t?.name, 30),
        rating: r,
        slope: s && Math.round(s),
        yards: numberWithin(t?.yards, 500, 9000),
      };
    })
    .filter((t) => t.name);
  return {
    name: cleanText(c.name, 80),
    loc: cleanText(c.location, 80),
    n,
    pars: good ? p : null,
    tees,
    src: /^https:\/\/[^\s"'<>]+$/.test(c.source) ? c.source : '',
  };
}

export const explain = (e) => MESSAGES[e?.code] || 'Can’t connect. Check your signal and try again.';

export const MESSAGES = {
  no_place: 'Add the course’s town to get its weather.',
  no_game: 'That code didn’t work. Check it with whoever sent it.',
  started: 'That round has already started.',
  full: 'That round is full.',
  too_many: 'That’s a lot of rounds for one day. Try again tomorrow.',
  need_players: 'Someone needs to join first.',
};
