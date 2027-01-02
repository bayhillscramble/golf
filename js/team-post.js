// A best ball round in the Clubhouse: one card for the team, and every player's scores inside.
import * as G from './golf.js';
import { esc, mark } from './draw.js';
import { signed } from './format.js';
import { golfers } from './golfers.js';
import { myPicture, nameNumber, pictureBadge, validPicture } from './pictures.js';
import { TEAMC, names, sameName } from './state.js';
import { cleanText, wholeWithin } from './validate.js';

/** Everyone's scores on this side, to go with a best ball post. */
export const ballsOf = (r, myName, ballOn) => {
  const side = r.game === 'best' && r.holes ? r.team.filter((p) => !p.side) : [];
  return side.length < 2
    ? null
    : side.map((p) => ({
        n: (p.id === 'me' ? myName : p.name).slice(0, 24),
        t: (p.tee || r.tee || '').slice(0, 20),
        s: r.holes.map((h) => wholeWithin(ballOn(h, p.id), 1, 20)),
      }));
};

/** The post as the team's: the better ball on each hole. Nothing when it isn't a whole best ball round. */
export function teamOf(p) {
  const { pars, balls } = p.more || {};
  if (p.game !== 'best' || !Array.isArray(pars) || !Array.isArray(balls) || balls.length < 2) return null;
  const players = balls.slice(0, 4).map((b) => ({
    name: cleanText(b?.n, 24) || 'Golfer',
    tee: cleanText(b?.t, 20),
    score: pars.map((_, i) => wholeWithin(b?.s?.[i], 1, 20)),
  }));
  players.forEach((b) => (b.me = !!p.mine && sameName(b.name, p.name)));
  players.sort((a, b) => b.me - a.me);
  const best = pars.map((_, i) => Math.min(...players.map((b) => b.score[i] ?? Infinity)));
  if (!best.every(Number.isFinite)) return null;
  const marks = best.map((v, i) => v - pars[i]);
  return { ...p, players, best, marks, score: G.sum(best), over: G.sum(marks), tag: null };
}

export const teamNames = (t) => esc(names(t.players.map((b) => (b.me ? 'You' : b.name))));

const face = (b) =>
  pictureBadge(
    b.me ? myPicture() : validPicture(golfers().find((g) => sameName(g.name, b.name))?.pic),
    b.name,
    0,
    TEAMC[nameNumber(b.name) % TEAMC.length],
  );

export const teamFaces = (t) => `<span class="pals">${t.players.slice(0, 2).map(face).join('')}</span>`;

/** Each player's total, then the scorecard with the ball that counted picked out. */
export function teamCard(t) {
  const { pars } = t.more;
  const off = t.more.from === 10 ? 9 : 0;
  const total = (b) => {
    const played = b.score.map((v, i) => (v == null ? null : v - pars[i])).filter((v) => v != null);
    const over = G.sum(played);
    return [G.sum(b.score), played.length < pars.length ? `${played.length} holes` : over ? signed(over) : 'Even'];
  };
  const rows = t.players
    .map((b) => {
      const [score, over] = total(b);
      return `<div class="item">${face(b)}<span class="grow"><b>${b.me ? 'You' : esc(b.name)}</b>${b.tee ? `<small>${esc(b.tee)} tees</small>` : ''}</span><span class="ps"><b>${score}</b><small>${over}</small></span></div>`;
    })
    .join('');
  const half = (a, z, name) => {
    const P = pars.slice(a, z);
    if (!P.length) return '';
    const line = (label, L, draw, cls = '') =>
      `<tr class="${cls}"><td>${label}</td>${L.slice(a, z)
        .map(
          (v, i) =>
            `<td${draw && v === t.best[a + i] ? ' class="won"' : ''}>${v == null ? '–' : draw ? draw(v, P[i]) : v}</td>`,
        )
        .join('')}<td class="tot">${G.sum(L.slice(a, z))}</td></tr>`;
    return `<table class="card teamc"><thead><tr><th>Hole</th>${P.map((_, i) => `<th>${a + i + 1 + off}</th>`).join('')}<th class="tot">${name}</th></tr></thead><tbody>${line('Par', pars)}${t.players.map((b) => line(b.me ? 'You' : esc(b.name), b.score, (v) => v)).join('')}${line('Team', t.best, mark, 'team1')}</tbody></table>`;
  };
  return `<div class="group balls">${rows}</div>${half(0, 9, off ? 'In' : 'Out')}${half(9, 18, 'In')}`;
}
