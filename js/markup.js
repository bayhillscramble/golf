export const segmented = (act, opts, cur, label) =>
  `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" data-k="${act}${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;

export const factGrid = (L) =>
  `<div class="trio" style="--n:${L.length}">${L.map(([l, v, sub]) => `<div><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;

export const bar = (l, v, max, txt, ref) =>
  `<div class="bar"><span>${l}</span><span class="m">${!v ? '' : `<i style="width:${(Math.max(0, v) / max) * 100}%"></i>`}${ref != null ? `<u style="left:${(ref / max) * 100}%"></u>` : ''}</span><b>${txt}</b></div>`;

export const arrowIcon = (d) =>
  `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="${d < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'}"/></svg>`;

export const icon = (d) => `<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

// How each game gets to the flag. Solid: the ball that is played. Hollow: the other players'
const FLAG = '<path d="M18 15V3"/><path class="solid" d="M18 3l8 3-8 3z"/>';
const played = (x, y) => `<circle class="solid ball" cx="${x}" cy="${y}" r="4"/>`;
const others = (x, y) => `<circle cx="${x}" cy="${y}" r="3.1"/>`;
const path = (d) => `<path class="flight" d="${d}"/>`;
const STRAIGHT = 'M18 24.5V18';
const BOTH_SIDES = 'M7.6 24C8.6 20 11 17 14.5 15.5M28.4 24C27.4 20 25 17 21.5 15.5';
const THREE_BALLS = others(6.5, 29.5) + played(18, 29.5) + others(29.5, 29.5);

const GAME_PICTURES = {
  solo: path(STRAIGHT) + played(18, 29.5),
  scramble: path(STRAIGHT) + THREE_BALLS,
  best: path(STRAIGHT + BOTH_SIDES) + THREE_BALLS,
  alt: path('M13.4 28.2L23 24.6M23.4 20.4L18.2 17.6') + played(8, 29.5) + others(27, 22.8),
};

export const gameIcon = (game) =>
  `<svg class="gamei" viewBox="0 0 36 36" aria-hidden="true">${FLAG}${GAME_PICTURES[game]}</svg>`;

export const ROWICON = {
  course:
    '<path d="M12 21c4.500-5 6.500-8.300 6.500-11.200a6.500 6.500 0 0 0-13 0C5.500 12.700 7.500 16 12 21z"/><circle cx="12" cy="9.800" r="2.300"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>',
};

export const CHEVRON = '<svg class="chev" viewBox="0 0 8 14" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';
