// Everyone with an account: their finished rounds, so anyone can open anyone's insights.
// A round someone else scored counts for each player in it who has an account.
import * as G from './golf.js';
import { postWhenReady } from './clubhouse.js';
import { load, rpc, save, uid } from './cloud/client.js';
import { pictureCache, savePictureCache, validPicture } from './pictures.js';
import { refresh } from './screen.js';
import { GAMES, allDocs, oneBall, ownBall, profile, rounds, saveDoc, state } from './state.js';
import { Store } from './store.js';
import { cleanText, numberWithin, wholeWithin } from './validate.js';

const KEY = 'golf.golfers.' + uid;
const ASK_EVERY = 60000;

let people = uid ? load(KEY, []) : [];
let askedAt = 0;

const SIDES = ['hit', 'left', 'right', 'short', 'long'];
const oneOf = (L, v) => (L.includes(v) ? v : null);

// What other accounts hold is checked before it is used, like anything else from another phone
function cleanHole(h) {
  const o = Object.entries(h?.o || {}).map(([id, v]) => [cleanText(id, 60), wholeWithin(v, 1, 20)]);
  return {
    par: wholeWithin(h?.par, 3, 6) || 4,
    score: wholeWithin(h?.score, 1, 20),
    putts: wholeWithin(h?.putts, 0, 20),
    pen: wholeWithin(h?.pen, 0, 20) || 0,
    tee: oneOf(SIDES, h?.tee),
    app: oneOf(SIDES, h?.app),
    dist: oneOf(Object.keys(G.DIST), h?.dist),
    sand: oneOf(G.SAND, h?.sand),
    foe: wholeWithin(h?.foe, 1, 20),
    ...(h?.pens && typeof h.pens === 'object'
      ? {
          pens: Object.fromEntries(
            ['water', 'ob', 'lost', 'unplay', 'other'].map((k) => [k, wholeWithin(h.pens[k], 1, 20) || 0]),
          ),
        }
      : {}),
    ...(Array.isArray(h?.by) ? { by: h.by.slice(0, 20).map((v) => (v == null ? null : cleanText(v, 60))) } : {}),
    o: Object.fromEntries(o),
  };
}

const cleanPlayers = (L) =>
  Array.isArray(L)
    ? L.slice(0, 8).map((p) => ({
        id: cleanText(p?.id, 60),
        name: cleanText(p?.name, 24) || 'Player',
        hcp: numberWithin(p?.hcp ?? NaN, -10, 54),
        side: p?.side ? 1 : 0,
        ...(p?.tee ? { tee: cleanText(p.tee, 30) } : {}),
        rating: numberWithin(p?.rating, 20, 90),
        slope: numberWithin(p?.slope, 50, 160),
      }))
    : null;

function cleanRound(r) {
  const holesN = wholeWithin(r?.holesN, 1, 18);
  const team = cleanPlayers(r?.team);
  const game = oneOf(Object.keys(GAMES), r?.game);
  if (!r || !holesN || !/^\d{4}-\d\d-\d\d$/.test(r.date) || (game && !team?.length)) return null;
  const w = r.weather;
  const q = r.quick;
  const count = (v) => wholeWithin(v, 0, 250);
  return {
    id: cleanText(r.id, 60),
    created: +r.created || 0,
    date: r.date,
    courseId: cleanText(r.courseId, 40),
    course: cleanText(r.course, 80),
    tee: cleanText(r.tee, 30),
    rating: numberWithin(r.rating, 20, 90) || +r.par || 72,
    slope: numberWithin(r.slope, 50, 160) || 113,
    par: wholeWithin(r.par, 1, 90),
    holesN,
    nine: oneOf(['all', 'front', 'back'], r.nine) || 'all',
    hcp: numberWithin(r.hcp ?? NaN, -10, 54),
    net: r.net === true,
    status: 'done',
    weather: w
      ? {
          temp: numberWithin(w.temp, -60, 140) ?? 70,
          wind: numberWithin(w.wind, 0, 150) ?? 0,
          rain: oneOf(['none', 'light', 'heavy'], w.rain) || 'none',
          ...(w.typ ? { typ: true } : {}),
        }
      : null,
    ...(r.live ? { live: cleanText(r.live, 60) } : {}),
    ...(r.from ? { from: cleanText(r.from, 24) } : {}),
    ...(game ? { game, team } : {}),
    ...(r.foes ? { foes: cleanPlayers(r.foes) } : {}),
    ...(q
      ? { quick: Object.fromEntries(['score', 'putts', 'gir', 'fw', 'fwOf', 'pen'].map((k) => [k, count(q[k])])) }
      : { holes: (Array.isArray(r.holes) ? r.holes : []).slice(0, holesN).map(cleanHole) }),
  };
}

const cleanPerson = (p) => ({
  id: p.id,
  name: cleanText(p.name, 24),
  hcp: numberWithin(p.hcp ?? NaN, -10, 54),
  pic: p.pic,
  rounds: (Array.isArray(p.rounds) ? p.rounds : []).map(cleanRound).filter(Boolean),
});

const firstName = (n) => n.trim().toLowerCase().split(/\s+/)[0];

// A round as another player in it would have kept it. Shared balls stay as they are; your own ball is only a score
function seenFrom(r, p, scorer) {
  const swap = (id) => (id === p.id ? 'me' : id === 'me' ? scorer.id : id);
  const flip = (q) => ({ ...q, id: swap(q.id), side: (q.side || 0) === (p.side || 0) ? 0 : 1 });
  const hole = (h) => ({
    ...(oneBall(r)
      ? { ...h, ...(h.by ? { by: h.by.map((v) => v && swap(v)) } : {}) }
      : { par: h.par, score: h.o[p.id] ?? null, putts: null, pen: 0, tee: null, app: null, dist: null }),
    o: Object.fromEntries(
      Object.entries({ ...h.o, me: h.score })
        .map(([id, v]) => [swap(id), v])
        .filter(([id, v]) => id !== 'me' && v != null),
    ),
  });
  const team = r.team.map(flip);
  return {
    ...r,
    id: `${r.id}-${p.id}`.slice(0, 60),
    from: scorer.name,
    hcp: p.hcp,
    tee: p.tee || r.tee,
    rating: p.rating || r.rating,
    slope: p.slope || r.slope,
    team: [team.find((q) => q.id === 'me'), ...team.filter((q) => q.id !== 'me').sort((a, b) => a.side - b.side)],
    holes: r.holes.map(hole),
  };
}

// Rounds other people scored with this person in them, unless the person has the round already
export function scoredFor(person, all = people) {
  const onlyOne = all.filter((p) => firstName(p.name) === firstName(person.name)).length === 1;
  const same = (a) => (b) => a.date === b.date && a.courseId === b.courseId && a.holesN === b.holesN;
  const found = [];
  for (const scorer of all) {
    if (scorer.id === person.id) continue;
    for (const r of scorer.rounds) {
      if (r.live || r.from || !r.team || !r.holes) continue;
      const p = r.team.find(
        (q) => q.id === person.id || (onlyOne && q.id.startsWith('m-') && firstName(q.name) === firstName(person.name)),
      );
      if (!p || [...person.rounds, ...found].some(same(r))) continue;
      const mine = seenFrom(r, p, scorer);
      if (G.played(mine).length && (ownBall(r) || oneBall(r))) found.push(mine);
    }
  }
  return found;
}

/** Everyone with an account, you first, then whoever has played most. */
export function golfers() {
  const others = people
    .filter((p) => p.id !== uid)
    .map((p) => ({ ...p, rounds: [...p.rounds, ...scoredFor(p)] }))
    .sort((a, b) => b.rounds.length - a.rounds.length || a.name.localeCompare(b.name));
  const mine = allDocs('settings').find((x) => x.id === 'profile');
  return [{ id: uid, name: mine?.name || 'You', me: true }, ...others];
}

/** Whose insights are open, or null for your own. */
export const lookingAt = () => (state.golfer && golfers().find((p) => p.id === state.golfer && !p.me)) || null;

// Keep the rounds others scored for you with your own. One you deleted stays deleted
function takeMine() {
  const me = people.find((p) => p.id === uid);
  if (!me || Store.state !== 'ready') return;
  const have = new Set([...rounds().map((r) => r.id), ...(profile().dropped || [])]);
  const fresh = scoredFor(me).filter((r) => !have.has(r.id));
  fresh.forEach((r) => saveDoc('rounds', r));
  if (profile().club) fresh.forEach((r) => postWhenReady(r.id)); // they've said yes to posting what they finish
}

export async function pullGolfers() {
  if (Date.now() - askedAt < ASK_EVERY) return;
  askedAt = Date.now();
  try {
    const was = JSON.stringify(people);
    people = ((await rpc('golfers')) || []).map(cleanPerson);
    save(KEY, people);
    for (const p of people) if (p.id !== uid && validPicture(p.pic)) pictureCache.who[p.id] = p.pic;
    savePictureCache();
    takeMine();
    if (JSON.stringify(people) !== was) refresh();
  } catch {
    askedAt = 0; // the next look will try again
  }
}
