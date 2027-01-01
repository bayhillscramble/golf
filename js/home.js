import { clubStrip } from './clubhouse.js';
import { $ } from './dom.js';
import { esc } from './draw.js';
import { formatDay, oneDecimal } from './format.js';
import { Photos } from './hole-photos.js';
import { CHEVRON, courseLook, gameIcon } from './markup.js';
import { teamOver } from './match.js';
import { joinLabel } from './open-rounds.js';
import { reel } from './photo-views.js';
import { playerFace } from './pictures.js';
import { rowHtml } from './rounds.js';
import { render } from './screen.js';
import {
  GAMES,
  MODES,
  ballAt,
  completeRounds,
  everyRow,
  hasNoOwnBall,
  liveRound,
  myName,
  ownBall,
  profile,
  roundHistory,
  setProfile,
  state,
} from './state.js';
import { plannedCourse } from './tees.js';
import { applyWeather } from './weather.js';

export function welcome() {
  return `<section class="auth"><form id="welf" novalidate><p>Your handicap shows how each round compares.</p><div class="group soft"><label class="item" for="wn">First name<input id="wn" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="Required"></label><label class="item" for="wh">Handicap<input id="wh" inputmode="decimal" maxlength="5" autocomplete="off" placeholder="Optional"></label></div><p id="welerr" role="alert"></p><button class="btn go">Continue</button></form></section>`;
}

export function saveWelcome() {
  const v = $('#wh').value.trim().replace(',', '.').replace(/^\+/, '-');
  const n = v === '' ? null : Number(v);
  if (n != null && !(n >= -10 && n <= 54)) return void ($('#welerr').textContent = 'A handicap is a number up to 54.');
  if (!$('#wn').value.trim()) return void ($('#welerr').textContent = 'Add your first name.');
  setProfile({ seen: true, name: $('#wn').value.trim(), ...(n == null ? {} : { startHcp: n }) });
  render(true);
}

// The top of the front page
export function greeting() {
  const hr = new Date().getHours();
  return `<div><h1>Good ${hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening'}${profile().name ? ', ' + esc(profile().name) : ''}</h1><p>${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div><button class="mypic" data-act="pics" data-k="mypic" aria-label="Your picture">${playerFace([{ id: 'me', name: myName() }], 0)}</button>`;
}

export function home() {
  // the front page: start, continue, or go anywhere
  const h = roundHistory();
  const L = liveRound();
  const c = plannedCourse();
  const all = everyRow(h);
  const last = all.at(-1);
  const whole = completeRounds(h);
  const long = whole.filter((x) => x.r.holesN === 18);
  const best = (long.length ? long : whole).reduce((a, x) => (!a || x.t.score <= a.t.score ? x : a), null);
  applyWeather(c);
  const at =
    L &&
    Math.max(
      0,
      L.holes.findIndex((q) => (ownBall(L) ? !L.team.some((p) => ballAt(q, p.id) != null) : q.score == null)),
    );
  const n =
    L && L.holes.filter((q) => (ownBall(L) ? L.team.some((p) => ballAt(q, p.id) != null) : q.score != null)).length;
  const tile = (href, l, v, sub, id = '') =>
    `<a class="tile" ${href[0] === '#' ? `href="${href}"` : `href="#home" data-act="${href}"`}><span>${l}</span><b ${id}>${v}</b><small>${sub}</small></a>`;
  const ls = last && (hasNoOwnBall(last.r) ? teamOver(last.r).sum : last.t.score);
  return `<section class="dash">${
    L
      ? `<a class="resume gloss ${courseLook(L.courseId)}" href="#play" data-k="resume"><span><b>Continue round</b><small>${esc(L.course)}<br>${L.game ? GAMES[L.game] : 'Solo'}, ${n ? `${n} of ${L.holesN} holes played` : 'not started yet'}</small></span><i>Hole ${at + 1 + (L.nine === 'back' ? 9 : 0)}</i></a>`
      : state.lobby
        ? `<a class="resume gloss ${courseLook(state.game?.setup.course.id)}" href="#home" data-act="lobby"><span><b>Round waiting</b><small>See who’s joined</small></span><i>Open</i></a>`
        : `<div class="play1 gloss"><h2>Start a round</h2><div class="games">${Object.entries(MODES)
            .map(
              ([k, l]) =>
                `<button data-act="start" data-v="${k}">${gameIcon(k)}<b>${l}</b><small>${{ solo: 'Solo or with friends', scramble: 'Play the best shot', best: 'Best score counts', alt: 'Take turns hitting' }[k]}</small></button>`,
            )
            .join('')}</div><button class="joinc" data-act="joins">${joinLabel()}${CHEVRON}</button></div>`
  }
  <div class="tiles">${tile('#insights', 'Handicap', h.hcp == null ? '–' : oneDecimal(h.hcp), 'View stats')}${tile(last ? '#round-' + esc(last.r.id) : '#rounds', 'Last round', ls || '–', last ? (last.t && !last.t.complete ? `${last.t.n} hole${last.t.n === 1 ? '' : 's'}, ${formatDay(last.r.date)}` : formatDay(last.r.date)) : 'None yet')}${tile(best ? '#round-' + esc(best.r.id) : '#rounds', 'Best round', best ? best.t.score : '–', best ? (long.length ? formatDay(best.r.date) : `${best.r.holesN} holes`) : 'None yet')}</div>
  ${clubStrip()}
  ${((m) => (m ? `<div><div class="hd"><h2>Photos</h2></div>${m}</div>` : ''))(reel(Photos.all().slice(0, 12), 'all'))}
  ${all.length ? `<div><div class="hd"><h2>Recent rounds</h2><a class="all" href="#rounds" aria-label="See all rounds">See all${CHEVRON}</a></div><ul class="rows">${all.slice(-3).reverse().map(rowHtml).join('')}</ul></div>` : ''}</section>`;
}
