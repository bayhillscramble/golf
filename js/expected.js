import * as G from './golf.js';
import { $ } from './dom.js';
import { esc } from './draw.js';
import { oneDecimal, percent } from './format.js';
import { segmented } from './markup.js';
import { GAMES, completeRounds, courses, liveRound, profile, roundHistory, sameName, state } from './state.js';
import {
  courseHandicap,
  halfRating,
  holeChoices,
  holesOn,
  isHalf,
  nineFor,
  parText,
  parsFor,
  plannedCourse,
  planningNine,
  teesOf,
} from './tees.js';
import { applyWeather, freshWeather, weatherLine } from './weather.js';

// What any player should shoot from the tees they're playing, before the round starts
export const expectedFor = (c, nine, tee, hcp, me) => {
  const h = me ? roundHistory() : hcp == null ? { base: null } : G.history([], { startHcp: hcp });
  const t = teesOf(c).find((t) => sameName(t.name, tee)) || c;
  const half = isHalf(c, nine);
  const w = c.id === plannedCourse().id ? state.fc : freshWeather(c, 45)?.w || { temp: 70, wind: 6, rain: 'none' };
  return G.forecast(
    h,
    { rating: half ? halfRating(t.rating) : t.rating, slope: t.slope, holesN: half ? 9 : holesOn(c) },
    w,
  );
};

export const expectedText = (tee, hcp, me) => {
  const f = state.ex && expectedFor(state.ex.c, state.ex.nine, tee, hcp, me);
  return f ? `Expected ${Math.round(f.exp)}${parText(state.ex.c, state.ex.nine)}` : 'No handicap';
};

export const expectedTag = (tee, hcp, me) =>
  `<small data-ex="${esc(JSON.stringify([tee, hcp ?? null, !!me]))}">${expectedText(tee, hcp, me)}</small>`;

export function forecast() {
  document.querySelectorAll('[data-ex]').forEach((e) => {
    e.textContent = expectedText(...JSON.parse(e.dataset.ex));
  });
  const tile = $('#hexp');
  if (!tile && !$('#exp')) return;
  const h = roundHistory();
  const k = plannedCourse();
  const t = tile && state.setup?.tee && k.tees?.find((t) => sameName(t.name, state.setup.tee));
  const c = t ? { ...k, tee: t.name, rating: t.rating, slope: t.slope } : k;
  const f = G.forecast(
    h,
    planningNine(c) ? { ...c, rating: halfRating(c.rating), holesN: 9 } : { ...c, holesN: holesOn(c) },
    state.fc,
  );
  if (tile) return void (tile.textContent = Math.round(f.exp));
  $('#exp').textContent = Math.round(f.exp);
  if ($('#wexp')) $('#wexp').textContent = Math.round(f.exp);
  if ($('#wxp')) $('#wxp').innerHTML = weatherLine(c);
  $('#rng').textContent = `Most likely ${Math.round(f.exp - f.sd)} to ${Math.round(f.exp + f.sd)}`;
}

export function recentForm(h) {
  const a = completeRounds(h);
  const last = a.slice(-5);
  const prev = a.slice(-10, -5);
  const st = (L) => G.stats(L.map((x) => x.r));
  const A = st(last);
  const B = prev.length >= 3 ? st(prev) : null;
  const s18 = (L) => G.mean(L.filter((x) => x.r.holesN === 18).map((x) => x.t.score));
  const d = (x, y, low, f) => {
    if (x == null || y == null) return 'Last 5 rounds';
    const v = x - y;
    return Math.abs(v) < (f === percent ? 0.005 : 0.05)
      ? 'Same as the 5 before'
      : `<span class="${v < 0 === low ? 'up' : 'dn'}">${f === percent ? Math.round(Math.abs(v) * 100) + ' pts' : Math.abs(v).toFixed(1)} ${v < 0 ? 'lower' : 'higher'}</span>`;
  };
  const hp = a.length > 5 ? a[a.length - 6].hcp : null;
  return `<div class="figs">${[
    [
      'Handicap',
      h.hcp == null ? '–' : oneDecimal(h.hcp),
      profile().startHcp != null
        ? h.est == null
          ? 'The one you entered'
          : `From your rounds ${oneDecimal(h.est)}`
        : h.official
          ? h.hcp == null || hp == null
            ? 'From your best rounds'
            : d(h.hcp, hp, true, oneDecimal)
          : h.hcp == null
            ? 'After 3 rounds'
            : '',
    ],
    ['Average score', oneDecimal(s18(last)), d(s18(last), B && s18(prev), true, oneDecimal)],
    ['Putts a round', oneDecimal(A.putts), d(A.putts, B?.putts, true, oneDecimal)],
    ['Greens hit', percent(A.gir), d(A.gir, B?.gir, false, percent)],
  ]
    .map(([l, v, s]) => `<div><span class="small">${l}</span><b>${v}</b><span class="small mut">${s}</span></div>`)
    .join('')}</div>`;
}

export function expected() {
  const h = roundHistory();
  const done = completeRounds(h);
  const L = liveRound();
  const resume =
    L &&
    `Continue ${L.game ? GAMES[L.game].toLowerCase() : 'round'}, hole ${
      Math.max(
        0,
        L.holes.findIndex((q) => q.score == null),
      ) +
      1 +
      (L.nine === 'back' ? 9 : 0)
    }`;
  if (h.base == null)
    return `<section class="auth"><form id="hcpf" novalidate><h1>Your expected score</h1><div class="wf"><label for="hh">Handicap<input id="hh" inputmode="decimal" maxlength="5" autocomplete="off" placeholder="14.2"></label></div><p id="hherr" role="alert"></p><button class="btn go">Show my expected score</button><a class="swap link ctr" href="#play">${resume || 'No handicap? Start a round'}</a></form></section>`;
  state.fc.nine = nineFor(
    courses().find((c) => c.id === plannedCourse().id),
    state.fc.nine,
  );
  const c = plannedCourse();
  const cs = courses();
  const tee = c.tees?.find((t) => sameName(t.name, c.tee));
  const nine = planningNine(c);
  const cut = (L) => (!nine ? L : state.fc.nine === 'front' ? L.slice(0, 9) : L.slice(9));
  const par = c.pars && G.sum(parsFor(c, state.fc.nine));
  const ch =
    par && courseHandicap(h.hcp, nine ? { ...c, rating: halfRating(c.rating) } : c, nine ? 9 : holesOn(c), par);
  const facts = [
    ['Par', par],
    [
      'Yards',
      (nine
        ? tee?.holes && !cut(tee.holes).includes(null)
          ? G.sum(cut(tee.holes))
          : null
        : tee?.yards
      )?.toLocaleString(),
    ],
    ['Your shots', ch == null ? null : ch < 0 ? '+' + -ch : ch],
  ].filter((f) => f[1] != null);
  applyWeather(c);
  return `<div class="fit"><section class="say gloss"><h1><label for="fccourse">Your expected score</label></h1><select id="fccourse">${(cs.length ? cs : [c]).map((x) => `<option value="${esc(x.id || '')}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}${x.tee ? ', ' + esc(x.tee) : ''}</option>`).join('')}</select>${
    c.pars ? segmented('fcnine', holeChoices(cs.find((x) => x.id === c.id)), state.fc.nine, 'Holes') : ''
  }<div class="num" id="exp"></div><p id="rng"></p>${c.id ? '<button class="wxpill" id="wxp" data-act="wxsheet" aria-label="Weather"></button>' : ''}</section>
  <section>${facts.length ? `<div class="facts">${facts.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>` : ''}<button class="btn go" data-act="startfc">${resume || 'Start a round'}</button></section></div>
  ${done.length ? `<section class="band">${recentForm(h)}</section>` : ''}`;
}
