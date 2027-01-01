import { esc } from './draw.js';
import { CHEVRON } from './markup.js';
import { openSheet, sheetHeader } from './sheets.js';
import { absHole, courses, everyone, profile, rounds, sameName, state } from './state.js';

export const plannedCourse = () =>
  courses().find((c) => c.id === state.fc.cid) ||
  courses().find((c) => c.id === [...rounds()].sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.courseId) ||
  courses()[0] || { name: 'A typical course', rating: 71, slope: 120, pars: null };

export const holesOn = (c) => c.pars?.length || 18;

export const planningNine = (c) => holesOn(c) === 18 && !!state.fc.nine && state.fc.nine !== 'all';

export const halfRating = (v) => Math.round(v * 5) / 10;

// Shots you get at a course: handicap adjusted for its slope and rating
export const courseHandicap = (hcp, x, n, par) =>
  hcp == null || !x.rating || !x.slope ? null : Math.round((((hcp * n) / 18) * x.slope) / 113 + x.rating - par);

export const teesOf = (c) => (c?.tees || []).filter((t) => t.rating && t.slope);

export const teeFit = (c, r, name) => {
  const t = teesOf(c).find((t) => sameName(t.name, name)) || { name: c.tee, rating: c.rating, slope: c.slope };
  return {
    tee: t.name,
    rating: r.holesN < holesOn(c) && t.rating ? Math.round(t.rating * 5) / 10 : t.rating,
    slope: t.slope,
  };
}; // what a player needs to remember about the tees they play

export const teeOpts = (T, on) =>
  T.map(
    (t) =>
      `<option value="${esc(t.name)}" ${sameName(t.name, on) ? 'selected' : ''}>${esc(t.name)}${t.yards ? `, ${t.yards.toLocaleString()} yd` : ''}</option>`,
  ).join('');

export const pickTee = (s, c, id) => {
  // what a player teed off from last: here, or else the same color on another course
  const T = teesOf(c);
  const kept = profile().tees || {};
  const elsewhere = Object.keys(kept)
    .filter((k) => k !== c.id)
    .map((k) => kept[k][id]);
  return (
    [s.tees?.[id], kept[c.id]?.[id], ...elsewhere, s.tee, c.tee].find((n) => n && T.some((t) => sameName(t.name, n))) ||
    c.tee
  );
};

export const teeOf = (r, id) => (id !== 'me' && everyone(r).find((p) => p.id === id)?.tee) || r.tee;

export const mixed = (r) => !!r.team?.some((p) => !sameName(teeOf(r, p.id), r.tee));

export const holeYards = (r, id, i) =>
  courses()
    .find((c) => c.id === r.courseId)
    ?.tees?.find((t) => sameName(t.name, teeOf(r, id)))?.holes?.[absHole(r, i)];

export const teamYards = (r, i) =>
  r.team
    .map((p) => holeYards(r, p.id, i))
    .filter(Boolean)
    .sort((a, b) => a - b);

export const teeWords = (r) =>
  !r.tee ? '' : mixed(r) ? r.team.map((p) => `${esc(p.name)} ${esc(teeOf(r, p.id))}`).join(', ') : `${esc(r.tee)} tees`;

export const TEE_COLORS = {
  black: '#1d2321',
  blue: '#2b66b1',
  white: '#fff',
  yellow: '#e8bf3f',
  gold: '#d6a93a',
  red: '#cf352a',
  green: '#2f8a4a',
  silver: '#b4bdc1',
  orange: '#e07b2c',
  purple: '#6d4aa0',
  bronze: '#a5713c',
  gray: '#8b9490',
  grey: '#8b9490',
  copper: '#b06a3b',
};

export const teeDot = (n) => {
  const c = (
    String(n)
      .toLowerCase()
      .match(/[a-z]+/g) || []
  )
    .map((w) => TEE_COLORS[w])
    .filter(Boolean);
  return `<i class="dotc" style="background:${c.length > 1 ? `linear-gradient(90deg,${c[0]} 50%,${c[1]} 50%)` : c[0] || '#9fb0a6'}"></i>`;
};

export const teeRow = (t, a, on) =>
  `<button type="button" class="item" ${a} ${on == null ? '' : `aria-pressed="${on}"`}>${teeDot(t.name)}<span class="grow"><b>${esc(t.name)}</b>${t.yards ? `<small>${t.yards.toLocaleString()} yards</small>` : ''}</span><span class="val">${t.rating ? t.rating.toFixed(1) : '–'} / ${t.slope ?? '–'}</span>${on == null ? '' : `<svg class="tick" viewBox="0 0 16 12" aria-hidden="true"><path d="M1.500 6l4.500 4.500L14.500 1.500"/></svg>`}</button>`;

export const courseItems = () =>
  `<div class="group">${courses()
    .map(
      (c) =>
        `<button class="item" data-act="course1" data-v="${esc(c.id)}">${teeDot(c.tee)}<span class="grow"><b>${esc(c.name)}</b><small>${c.tee ? esc(c.tee) + ' tees' : 'No tees set'}</small></span>${CHEVRON}</button>`,
    )
    .join('')}</div>`;

// The course list is ours (courses.js); people only choose their tees
export function teeSheet(id) {
  const c = courses().find((c) => c.id === id);
  if (!c) return;
  openSheet(
    `${sheetHeader('<button class="tbtn" data-act="settings">Back</button>', 'Your tees', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><h3>${esc(c.name)}</h3><div class="group">${teesOf(
      c,
    )
      .map((t) => teeRow(t, `data-act="mytee" data-v="${esc(c.id)}|${esc(t.name)}"`, sameName(t.name, c.tee)))
      .join('')}</div></div>`,
  );
}
