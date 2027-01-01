import { esc } from './draw.js';
import { oneDecimal } from './format.js';
export const segmented = (act, opts, cur, label) =>
  `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" data-k="${act}${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;

/** A player's name with their handicap after it. */
export const nameAndHcp = (p) =>
  `<span>${esc(p.name)}${p.hcp == null ? '' : ` <i class="hc">(${oneDecimal(p.hcp).replace(/\.0$/, '')})</i>`}</span>`;

/** Numbers side by side. One with nothing to say yet is left out. */
export const factGrid = (all) => {
  const L = all.filter(([, v]) => v != null && v !== '–');
  if (!L.length) return '';
  return `<div class="trio" style="--n:${L.length}">${L.map(([l, v, sub]) => `<div><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;
};

export const bar = (l, v, max, txt, ref) =>
  `<div class="bar"><span>${l}</span><span class="m">${!v ? '' : `<i style="width:${(Math.max(0, v) / max) * 100}%"></i>`}${ref != null ? `<u style="left:${(ref / max) * 100}%"></u>` : ''}</span><b>${txt}</b></div>`;

export const arrowIcon = (d) =>
  `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="${d < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'}"/></svg>`;

export const icon = (d) => `<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

// How each game gets to the flag. Dark: the ball that counts. Pale: the other players'
const FLAG = '<path class="pole" d="M18 3.500V18"/><path class="flag" d="M18 3l10 3.800-10 3.800z"/>';
const played = (x, y) => `<circle cx="${x}" cy="${y}" r="3.9"/>`;
const others = (x, y) => `<circle class="pale" cx="${x}" cy="${y}" r="3.9"/>`;
const path = (d) => `<path class="flight" d="${d}"/>`;
const STRAIGHT = 'M18 20v8';
const BOTH_SIDES = 'M6 28c.5-5 4.500-8.500 9.500-9.500M30 28c-.5-5-4.500-8.500-9.500-9.500';

const GAME_PICTURES = {
  solo: path(STRAIGHT) + played(18, 30.5),
  scramble: path(STRAIGHT) + others(6, 30.5) + played(18, 30.5) + others(30, 30.5),
  best: path(STRAIGHT + BOTH_SIDES) + others(6, 30.5) + played(18, 30.5) + others(30, 30.5),
  alt: path('M7 30.500L29 25L20 19') + played(7, 30.5) + others(29, 25),
};

export const gameIcon = (game) =>
  `<svg class="gamei" viewBox="0 0 36 36" aria-hidden="true">${FLAG}${GAME_PICTURES[game]}</svg>`;

export const ROWICON = {
  course:
    '<path d="M12 21c4.500-5 6.500-8.300 6.500-11.200a6.500 6.500 0 0 0-13 0C5.500 12.700 7.500 16 12 21z"/><circle cx="12" cy="9.800" r="2.300"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>',
};

/** The class that puts a course's own photo behind a panel, for courses that have one. */
export const courseLook = (id) => (id === 'cevermoreln' ? 'evermore' : '');

export const CHEVRON = '<svg class="chev" viewBox="0 0 8 14" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';
