import { esc } from './draw.js';
import { formatDay, shortCourse, signed, versusExpected } from './format.js';
import { Photos } from './hole-photos.js';
import { teamOver } from './match.js';
import { reel } from './photo-views.js';
import { GAMES, everyRow, everyone, hasNoOwnBall, roundHistory, state } from './state.js';

export const rowHtml = (x) => {
  if (hasNoOwnBall(x.r) && x.r.game === 'best') {
    const o = teamOver(x.r);
    x = { ...x, t: { ...x.t, score: o.sum || null, over: o.over, n: o.n, complete: o.n === x.r.holesN } };
  }
  return `<li><a class="row" href="#round-${esc(x.r.id)}"><span class="sc ${x.vs == null || Math.abs(x.vs) < 0.5 ? '' : x.vs < 0 ? 'gs' : 'bs'}">${x.t.score ?? '–'}</span><span><span class="nm">${esc(shortCourse(x.r.course))}</span><br><span class="small mut">${x.r.game ? GAMES[x.r.game] + ', ' : ''}${formatDay(x.r.date)}${x.t.complete ? `, ${signed(x.t.over)}` : `, ${x.t.n} ${x.t.n === 1 ? 'hole' : 'holes'} played`}${x.r.holesN === 9 && x.t.complete ? ', 9 holes' : ''}${((n) => (n ? `, ${n} photo${n === 1 ? '' : 's'}` : ''))(Photos.of(x.r).length)}</span></span><span class="vs">${versusExpected(x)}</span></a></li>`;
};

export function roundsView() {
  const h = roundHistory();
  const q = state.q.toLowerCase();
  return `<section class="band"><h1 class="mid">Rounds</h1>
  ${
    everyRow(h).length
      ? `<button class="btn wide mt-16 mb-8" data-act="past">Add a past round</button><input id="q" type="search" aria-label="Find a course or month" placeholder="Find a course, player or month" value="${esc(state.q)}" autocomplete="off">${reel(Photos.all(), 'all')}<ul class="rows mt-10" id="rlist">${roundRows(h, q)}</ul>
  <button class="link ctr" data-act="csv">Copy all rounds as CSV</button>`
      : `<div class="none"><p>Your finished rounds will be here.</p><div class="two"><button class="btn" data-act="past">Add a past round</button><a class="btn go" href="#play">Start a round</a></div></div>`
  }</section>`;
}

export const roundRows = (h, q) => {
  const L = everyRow(h)
    .reverse()
    .filter(
      (x) =>
        !q ||
        (
          x.r.course +
          ' ' +
          (GAMES[x.r.game] || '') +
          ' ' +
          everyone(x.r)
            .map((p) => p.name)
            .join(' ') +
          ' ' +
          formatDay(x.r.date, { month: 'long', year: 'numeric' })
        )
          .toLowerCase()
          .includes(q),
    );
  return L.map(rowHtml).join('') || '<li style="padding:20px 0">No rounds match that.</li>';
};

export function csv() {
  const c = (v) => {
    v = v ?? '';
    return /[",\n]/.test(v) || (/^[=+\-@]/.test(v) && isNaN(v))
      ? `"${(/^[=+\-@]/.test(v) ? "'" : '') + String(v).replace(/"/g, '""')}"`
      : v;
  };
  return [
    [
      'Date',
      'Course',
      'Tees',
      'Holes',
      'Par',
      'Score',
      'Expected',
      'Putts',
      'Greens hit',
      'Fairways hit',
      'Fairways',
      'Penalties',
      'Temp F',
      'Wind mph',
      'Rain',
      'Hole scores',
      'Hole putts',
      'Notes',
      'Game',
      'Players',
    ],
    ...everyRow(roundHistory()).map(({ r, t, exp }) => [
      r.date,
      r.course,
      r.tee,
      r.holesN,
      t.par,
      t.score,
      exp?.toFixed(1),
      t.putts,
      t.gir,
      t.fw,
      t.fwOf,
      t.pen,
      r.weather?.temp,
      r.weather?.wind,
      r.weather?.rain,
      (r.holes || []).map((h) => h.score ?? '').join(' '),
      (r.holes || []).map((h) => h.putts ?? '').join(' '),
      r.notes,
      GAMES[r.game] || 'Solo',
      (r.team || [])
        .slice(1)
        .map((p) => p.name)
        .join(' '),
    ]),
  ]
    .map((l) => l.map(c).join(','))
    .join('\n');
}
