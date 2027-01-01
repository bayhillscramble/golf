import * as G from './golf.js';
import { Store } from './store.js';

export const today = () => G.iso(new Date());

export const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const state = {
  hole: null,
  setup: null,
  metric: 'score',
  range: '10',
  fCourse: 'all',
  fWx: 'all',
  q: '',
  tab: 'shots',
  fc: { cid: null, nine: 'all', temp: 70, wind: 6, rain: 'none' },
  wxBusy: {},
  wxTried: {},
  goals: {},
};

export const allDocs = (k) => Store.all(k);

export const saveDoc = (k, v) => Store.put(k, v);

export const deleteDoc = (k, id) => Store.del(k, id);

// Insights can be read through someone else's rounds. Everything in between is drawn in one go, then it is yours again
let through = null;
export function seenAs(person, draw) {
  through = person;
  try {
    return draw();
  } finally {
    through = null;
  }
}

const personProfile = (p) => ({ name: p.name, startHcp: p.hcp });

export const profile = () =>
  (through && personProfile(through)) || allDocs('settings').find((x) => x.id === 'profile') || {};

export const setProfile = (p) => saveDoc('settings', { ...profile(), ...p, id: 'profile' });

export const rounds = () => through?.rounds || allDocs('rounds');

export const courses = () => [...allDocs('courses')].filter((c) => c.name).sort((a, b) => a.name.localeCompare(b.name));

export const oneBall = (r) => r.game === 'scramble' || r.game === 'alt';

export const ownBall = (r) => r.game === 'best' || r.game === 'stroke';

export const countsForStats = (r) => !oneBall(r) && !(ownBall(r) && r.status === 'done' && !G.played(r).length);

export const roundHistory = () => {
  const h = G.history(rounds().filter(countsForStats), profile());
  const g = profile().startHcp;
  return g == null ? h : { ...h, est: h.official ? h.hcp : null, hcp: g };
}; // the handicap you enter is always the one used

export const everyRow = (h) =>
  [
    ...h.rows,
    ...rounds()
      .filter((r) => !countsForStats(r) && r.status === 'done')
      .map((r) => ({ r, t: G.totals(r) })),
  ].sort((a, b) => (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : (a.r.created || 0) - (b.r.created || 0)));

export const findRound = (id) => {
  const r = rounds().find((r) => r.id === id);
  return r && JSON.parse(JSON.stringify(r));
};

export const liveRound = () => rounds().find((r) => r.status === 'live');

/** The handicap nearest this golfer's own, which their numbers are first compared with. */
export const similar = (h) => Math.min(36, Math.max(0, Math.round(h.hcp ?? 15)));
/** The handicap they are compared with now: another choice lasts until the app is closed. */
export const goal = (h) => state.goals[state.golfer || 'me'] ?? similar(h);

export const completeRounds = (h) => h.rows.filter((x) => x.t.complete);

export const hasNoOwnBall = (r) => ownBall(r) && !G.played(r).length;

export const isNewHere = () => {
  const p = profile();
  return !p.seen && !p.name && p.startHcp == null && !rounds().length;
};

export const currentRound = () =>
  (state.editing && findRound(state.editing)) || (liveRound() && findRound(liveRound().id));

// What the card and your own rounds say about a hole
export const absHole = (r, i) => i + (r.nine === 'back' ? 9 : 0);

export const GAMES = { scramble: 'Scramble', best: 'Best ball', alt: 'Alternate shot', stroke: 'Stroke play' };

export const MODES = { solo: 'Stroke play', scramble: 'Scramble', best: 'Best ball', alt: 'Alternate shot' };

export const TEAMC = ['#1f7a55', '#2b66b1', '#b3541e', '#6d4aa0', '#a12f58'];

export const myName = () => profile().name || 'You';

export const names = (L) => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L.at(-1));

export const nameOf = (r, id) => everyone(r).find((p) => p.id === id)?.name || 'Someone';

export const ballAt = (h, id) => (id === 'me' ? h.score : (h.o?.[id] ?? null));

// Two teams in a scramble: r.team is yours, r.foes is theirs, and h.foe is what they made
export const duel = (r) => r.game === 'scramble' && !!r.foes?.length;

export const everyone = (r) => [...(r.team || []), ...(r.foes || [])];

export const ours = (r) => names(r.team.map((p) => (p.id === 'me' ? p.name : p.name)));

export const theirs = (r) => names(r.foes.map((p) => p.name));

export const sameName = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
