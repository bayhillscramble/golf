import * as G from './golf.js';
import { columns, donut, esc, gauge, missPad, ring, runLine } from './draw.js';
import { formatDay, oneDecimal, percent, shortCourse, signed, weatherText } from './format.js';
import { bar, factGrid, segmented } from './markup.js';
import { duelTable, handicapBase, matchOf, matchSays, teamOver, versusTeam } from './match.js';
import { golfers, lookingAt } from './golfers.js';
import { playerFace } from './pictures.js';
import { penaltiesByType } from './round-detail.js';
import { counts, shotSplit } from './shots.js';
import {
  GAMES,
  countsForStats,
  duel,
  everyRow,
  goal,
  similar,
  hasNoOwnBall,
  names,
  oneBall,
  profile,
  roundHistory,
  rounds,
  seenAs,
  state,
  theirs,
} from './state.js';
import { teamInsights } from './team-insights.js';
import { courseHole } from './tees.js';
import { trendHtml, setTrendRows } from './trends.js';

const card = (title, body, sub = '') =>
  `<section class="ic"><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${body}</section>`;

export const gapRow = (l, v, m, sub = '') =>
  `<div class="gr"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><b>${v == null ? '–' : signed(v, 1).replace('E', '0.0')}</b><div class="gt"><span>${v < 0 ? `<i style="width:${(Math.abs(v) / m) * 100}%"></i>` : ''}</span><span>${v > 0 ? `<i style="width:${(v / m) * 100}%"></i>` : ''}</span></div></div>`;

export const gapBars = (g) => {
  const m = Math.max(1, ...g.map((x) => Math.abs(x.gap)));
  return `<div class="gaps"><div class="gk"><span>Better</span><span>Worse</span></div>${[...g]
    .sort((a, b) => b.gap - a.gap)
    .map((x) => gapRow(x.name, x.gap, m))
    .join('')}</div>`;
};

export const SCORE_COLORS = ['#2a7d6c', '#b3bfcc', '#e3b29d', '#b9543e']; // better, par, a shot worse, two or more worse

// What a hole came to against par
const KINDS = [
  ['Birdie', (d) => d < 0, SCORE_COLORS[0]],
  ['Par', (d) => d === 0, SCORE_COLORS[1]],
  ['Bogey', (d) => d === 1, SCORE_COLORS[2]],
  ['Double', (d) => d === 2, SCORE_COLORS[3]],
  ['Worse', (d) => d > 2, '#7f3a2b'],
];
const scoreColumns = (H) =>
  columns(
    KINDS.map(([l, is, c]) => {
      const v = H.filter((q) => is(q.score - q.par)).length;
      return { l, v, t: v, c };
    }),
  );

const people = () => {
  const L = golfers();
  const at = lookingAt()?.id;
  const faces = L.map((p) => ({ id: p.me ? 'me' : p.id, name: p.name }));
  return L.length < 2
    ? ''
    : `<div class="who" role="group" aria-label="Whose insights">${L.map((p, k) => `<button data-act="golfer" data-v="${p.me ? '' : esc(p.id)}" data-k="golfer${esc(p.id)}" aria-pressed="${p.me ? !at : at === p.id}">${playerFace(faces, k)}<span>${esc(p.name.split(' ')[0])}</span></button>`).join('')}</div>`;
};

export const insightsHeader = (by, rest) =>
  `<section class="ihead">${people()}<div class="isw" role="group" aria-label="Show">${[
    ['me', 'Overall'],
    ['round', 'By round'],
    ['course', 'By course'],
  ]
    .map(
      ([v, t]) => `<button data-act="insby" data-v="${v}" data-k="insby${v}" aria-pressed="${v === by}">${t}</button>`,
    )
    .join('')}</div>${rest}</section>`;

export function insights() {
  const person = lookingAt();
  return person ? seenAs(person, drawInsights) : drawInsights();
}

function drawInsights() {
  if (state.insBy === 'round') {
    const o = roundInsights();
    if (o) return o;
  }
  if (state.insBy === 'course') {
    const o = courseInsights();
    if (o) return o;
  }
  const h = roundHistory();
  const all = h.rows;
  const TR = rounds().filter((r) => r.game && r.game !== 'stroke' && r.status === 'done');
  if (!all.length && !TR.length)
    return `<section class="ihead">${people()}</section><div class="ins"><div class="none">${lookingAt() ? `<p>${esc(profile().name)} hasn’t finished a round yet.</p>` : '<p>Finish a round to see your misses, putting and trends.</p><a class="btn go" href="#play">Start a round</a>'}</div></div>`;
  const T1 = [
    ...(all.length
      ? [
          ['shots', 'Overview'],
          ['misses', 'Misses'],
          ['putting', 'Putting'],
          ['trend', 'Scoring'],
        ]
      : []),
    ...(TR.length ? [['team', 'Team']] : []),
  ];
  const tab = T1.some((t) => t[0] === state.tab) ? state.tab : T1[0][0];
  const opt = (o, c) =>
    o.map(([v, t]) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const ranges = [
    ...[5, 10, 20].filter((n) => n < all.length).map((n) => [String(n), `Last ${n} rounds`]),
    ['all', 'All rounds'],
  ];
  const top =
    insightsHeader(
      'me',
      `${
        tab === 'team' || ranges.length < 2
          ? ''
          : `<div class="ifil"><select id="frange" aria-label="Rounds">${opt(ranges, ranges.some(([v]) => v === state.range) ? state.range : 'all')}</select></div>`
      }`,
    ) + `<div class="ins">${T1.length > 1 ? segmented('tab', T1, tab, 'Section') : ''}`;
  if (tab === 'team') return top + teamInsights(TR) + '</div>';
  const L = state.range === 'all' ? all : all.slice(-state.range);
  const go = goal(h);
  const s = G.stats(L.map((x) => x.r));
  const T = G.typical(go);
  const who = go ? `${go} handicap` : 'scratch golfer';
  const H = L.flatMap((x) => (x.r.holes ? G.played(x.r) : []));
  const K = H.filter(G.known);
  const complete = L.filter((x) => x.t.complete);
  setTrendRows(complete);
  state.insL = L;
  const need = '<p class="none1">Score a round hole by hole, with putts, to see this.</p>';
  const body = {
    shots() {
      const g = G.gaps(s, go);
      const like = similar(h);
      const compare = `<label class="vs1" for="goal"><span>Compared with a</span><select id="goal">${opt(
        [
          [String(like), like ? `similar golfer, ${like} handicap` : 'similar golfer, scratch'],
          ...[0, 5, 10, 15, 20, 25, 30]
            .filter((v) => v !== like)
            .map((v) => [String(v), v ? `${v} handicap` : 'scratch golfer']),
        ],
        String(go),
      )}</select></label>`;
      const tot = g && G.sum(g.map((x) => x.gap));
      return (
        trendHtml(complete, state.metric, T, go) +
        card(
          'At a glance',
          compare +
            `<div class="rings">${ring(s.fir, T.fir, 'Fairways', 'Typical ' + percent(T.fir))}${ring(s.gir, T.gir, 'Greens', 'Typical ' + percent(T.gir))}${ring(s.ud, T.ud, 'Par saves', 'Typical ' + percent(T.ud))}</div><hr>${factGrid(
              [
                ['Birdies', oneDecimal(s.birdies), 'per 18 holes'],
                ['Sand saves', s.sandOf ? `${s.sandSaves} of ${s.sandOf}` : '–', 'up and down'],
                ['Doubles or worse', oneDecimal(s.holes ? s.mix[3] * 18 : null), 'per 18 holes'],
              ],
            )}<hr>${factGrid([
              ['Putts', oneDecimal(s.putts), 'Typical ' + oneDecimal(T.putts)],
              ['Three-putts', s.three == null ? '–' : oneDecimal(s.three * 18), 'Typical ' + oneDecimal(T.three)],
              ['Penalties', oneDecimal(s.pen), 'Typical ' + oneDecimal(T.pen)],
            ])}<p class="foot1">The mark on each ring is typical.</p>`,
        ) +
        (g
          ? card(
              'Where the shots go',
              `<div class="big1"><b>${Math.abs(tot).toFixed(1)}</b><p>shots a round ${tot > 0 ? 'more' : 'fewer'} than a ${who}</p></div>${gapBars(g)}`,
            )
          : '')
      );
    },
    misses() {
      const tp = Object.fromEntries(
        ['left', 'hit', 'right', 'short', 'long'].map((k) => [k, s.teeN ? (s.tee[k] || 0) / s.teeN : 0]),
      );
      const mr = s.girN ? 1 - s.app.hit / s.girN : 0;
      const ap = { hit: s.girN ? s.app.hit / s.girN : 0 };
      ['left', 'right', 'short', 'long'].forEach((k) => (ap[k] = s.appMiss ? ((s.app[k] || 0) / s.appMiss) * mr : 0));
      const pb = penaltiesByType(L.flatMap((x) => x.r.holes || []));
      const gp = [3, 4, 5].map((p) => {
        const M = K.filter((q) => q.par === p);
        return [p, M.filter(G.isGir).length, M.length];
      });
      return (
        card(
          'Off the tee',
          s.teeN
            ? missPad('tee', tp) +
                factGrid([
                  ['Fairways hit', percent(s.fir), 'Typical ' + percent(T.fir)],
                  ['Cost of a miss', s.fwCost == null ? '–' : signed(s.fwCost, 1), 'shots'],
                  ['Tee shots', s.teeN, 'recorded'],
                ])
            : need,
        ) +
        card(
          'Into the green',
          s.girN
            ? missPad('app', ap) +
                factGrid([
                  ['Greens hit', percent(s.gir), 'Typical ' + percent(T.gir)],
                  ['Cost of a miss', s.girCost == null ? '–' : signed(s.girCost, 1), 'shots'],
                  ['Par saves', percent(s.ud), 'after a miss'],
                ])
            : need,
        ) +
        (s.sandOf
          ? card(
              'From the sand',
              `<div class="rings one">${ring(s.sandSaves / s.sandOf, null, 'Up and down', `${s.sandSaves} of ${s.sandOf}`)}</div>`,
            )
          : '') +
        (K.length
          ? card(
              'Greens hit by hole',
              `<div class="rings">${gp.map(([p, hit, n]) => ring(n ? hit / n : null, null, `Par ${p}s`, n ? `${hit} of ${n}` : 'None yet')).join('')}</div>`,
            )
          : '') +
        (pb.length
          ? card(
              'Penalty strokes',
              `<div class="big1"><b>${oneDecimal(s.pen)}</b><p>a round, typical ${who} ${oneDecimal(T.pen)}</p></div><div class="bars">${pb.map(([n, v]) => bar(n, v, pb[0][1], v)).join('')}</div>`,
            )
          : '')
      );
    },
    putting() {
      if (s.putts == null) return card('Putting', need);
      const on = K.filter(G.isGir);
      const D = Object.entries(G.DIST)
        .map(([k, [n, t]]) => {
          const M = K.filter((q) => q.dist === k);
          const z = (f) => M.filter(f).length / M.length;
          return M.length
            ? {
                n,
                t,
                c: M.length,
                a: G.mean(M.map((q) => q.putts)),
                p: [z((q) => q.putts <= 1), z((q) => q.putts === 2), z((q) => q.putts > 2)],
              }
            : null;
        })
        .filter(Boolean);
      const c3 = [SCORE_COLORS[0], SCORE_COLORS[1], SCORE_COLORS[3]];
      const nm = ['One or none', 'Two putts', 'Three or more'];
      return (
        card(
          'Putts per hole',
          (K.length
            ? donut(
                nm.map((n, i) => [n, s.puttDist[i] || 0, c3[i]]),
                oneDecimal(s.putts),
                'a round',
              ) + '<hr>'
            : '') +
            factGrid([
              ['Typical', oneDecimal(T.putts), 'a round'],
              ['Three-putts', s.three == null ? '–' : oneDecimal(s.three * 18), 'Typical ' + oneDecimal(T.three)],
              ['On greens hit', on.length ? G.mean(on.map((q) => q.putts)).toFixed(2) : '–', 'per hole'],
            ]),
        ) +
        card(
          'By length of first putt',
          D.length
            ? `<div class="key k3">${nm.map((n, i) => `<span style="--k:${c3[i]}">${n}</span>`).join('')}</div><div class="dists">${D.map((d) => `<div><p><b>${d.n}</b><span>${d.a.toFixed(2)} putts</span></p><div class="sbar" role="img" aria-label="${nm.map((n, i) => `${n} ${percent(d.p[i])}`).join(', ')}">${d.p.map((v, i) => (v ? `<i style="flex:${v};background:${c3[i]};color:${i === 1 ? '#14294a' : '#fff'}">${v >= 0.14 ? percent(v) : ''}</i>` : '')).join('')}</div><small>Typical ${d.t.toFixed(2)}, from ${d.c} hole${d.c === 1 ? '' : 's'}</small></div>`).join('')}</div>`
            : '<p class="none1">Tap a first-putt length while scoring and this fills in.</p>',
        )
      );
    },
    trend() {
      const over = H.map((q) => q.score - q.par);
      const rate = (f) => (H.length ? (over.filter(f).length / H.length) * 18 : 0);
      const full = L.map((x) => x.r).filter((r) => r.holes && r.holesN === 18 && G.totals(r).complete);
      const st = full.length
        ? [0, 3, 6, 9, 12, 15].map((a) => [
            `${a + 1}–${a + 3}`,
            G.mean(full.map((r) => G.sum(r.holes.slice(a, a + 3).map((q) => q.score - q.par)))),
          ])
        : null;
      // Worth showing once there are two kinds of day to compare
      const we = G.weatherEffect(all)
        .map((b) => ({ ...b, rows: b.rows.filter((r) => r.n) }))
        .filter((b) => b.rows.length > 1);
      const wm = Math.max(2, ...we.flatMap((b) => b.rows.map((r) => Math.abs(r.v || 0))));
      const par = (v) => (v == null ? '–' : signed(v, 2).replace('E', '0'));
      return (
        card(
          'Scores by hole',
          H.length
            ? columns(
                KINDS.map(([l, f, c]) => {
                  const v = rate(f);
                  return { l, v, t: v.toFixed(1), c };
                }),
              ) +
                '<hr>' +
                factGrid(s.byPar.map((b) => [`Par ${b.p}s`, par(b.avg), 'per hole']))
            : need,
          H.length ? 'For every 18 holes' : '',
        ) +
        heatCard() +
        (st
          ? card(
              'Through the round',
              columns(st.map(([l, v]) => ({ l, v, t: signed(v, 1).replace('E', '0'), c: '#34557f' }))),
              'Shots over par on every three holes',
            )
          : '') +
        (we.length
          ? card(
              'What weather costs',
              we
                .map(
                  (b) =>
                    `<h3>${b.name}</h3><div class="gaps">${b.rows.map((r) => gapRow(r.l, r.v, wm, `${r.n} round${r.n === 1 ? '' : 's'}`)).join('')}</div>`,
                )
                .join(''),
              'Shots against the usual level, from every round',
            )
          : '') +
        `<section class="ic how"><details><summary>How these numbers are worked out</summary><div class="form mt-8">${HOW}</div></details></section>`
      );
    },
  };
  return top + body[tab]() + '</div>';
}

// One round on its own, measured against your other rounds of the same kind
export function roundInsights() {
  const h = roundHistory();
  const all = everyRow(h);
  if (!all.length) return '';
  const at = Math.max(0, state.insR ? all.findIndex((x) => x.r.id === state.insR) : all.length - 1);
  const x = all[state.insR && !all.some((q) => q.r.id === state.insR) ? all.length - 1 : at];
  const { r, t } = x;
  const one = oneBall(r);
  const none = hasNoOwnBall(r);
  const P = G.played(r);
  const n = t.n;
  const f = n / 18;
  const step = (d, l) => {
    const y = all[all.indexOf(x) + d];
    return `<button data-act="insr" data-v="${y ? esc(y.r.id) : ''}" data-k="insr${d}" ${y ? '' : 'disabled'} aria-label="${l}"><svg viewBox="0 0 8 14" aria-hidden="true"><path d="${d < 0 ? 'M7 1L1 7l6 6' : 'M1 1l6 6-6 6'}"/></svg></button>`;
  };
  const top = insightsHeader(
    'round',
    `<div class="ipick">${step(-1, 'Earlier round')}<select id="insr" aria-label="Round">${[...all]
      .reverse()
      .map(
        (y) =>
          `<option value="${esc(y.r.id)}" ${y === x ? 'selected' : ''}>${formatDay(y.r.date)}, ${esc(
            shortCourse(y.r.course)
              .replace(/^New Seabury (?=\S)/, '')
              .split('/')[0],
          )}</option>`,
      )
      .join('')}</select>${step(1, 'Later round')}</div>`,
  );
  const o = r.game === 'stroke' ? { n: 0 } : none || r.game === 'best' ? teamOver(r) : null;
  const sc = none ? o.sum : t.score;
  const ov = none ? o.over : t.over;
  const rest = (
    one
      ? rounds().filter((q) => q.status === 'done' && q.game === r.game && q.team.length === r.team.length)
      : rounds().filter((q) => q.status === 'done' && countsForStats(q))
  ).filter((q) => q.id !== r.id);
  const s = G.stats([r]);
  const u = G.stats(rest);
  const has = u.holes >= 18;
  const us = (v, here = '') => (has && v !== '–' ? 'Usual ' + v : here);
  const putted = P.filter((q) => q.putts != null); // some holes may have been left without putts
  const missed = P.filter((q) => G.known(q) && !G.isGir(q)).length;
  const kind = r.game ? GAMES[r.game] : 'Solo';
  const w = r.weather ? weatherText(r.weather) : '';
  const facts = [
    ['Against par', sc ? signed(ov) : '–'],
    ...(x.exp != null
      ? [
          ['Expected', x.exp.toFixed(1)],
          ['Weather cost', x.wx >= 0.05 ? '+' + x.wx.toFixed(1) : '0'],
        ]
      : [['Holes', none ? o.n : n], ...(!none && t.putts != null ? [['Putts', t.putts]] : [])]),
  ];
  let out = `<section class="ic deep"><div class="rtop"><h2>${esc(r.course)}</h2><p>${kind}${r.tee ? `, ${esc(r.tee)} tees` : ''}${w ? `<br>${w}` : ''}</p></div><div class="big1"><span>${none && r.game === 'best' ? 'Team score' : one ? 'Team score' : 'Score'}</span><b class="xl">${sc || '–'}</b>${x.exp != null ? `<p>${Math.abs(x.vs) < 0.5 ? '<em>Right on</em> the expected score' : `<em class="${x.vs < 0 ? 'gd' : 'bd'}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="${x.vs < 0 ? 'M1 2.500h8L5 8.500z' : 'M1 7.500h8L5 1.500z'}"/></svg>${Math.abs(x.vs).toFixed(1)}</em> ${x.vs < 0 ? 'better' : 'worse'} than expected`}</p>` : ''}</div>${x.exp != null ? gauge(sc, x.exp, x.sd) + `<div class="key gk2"><span class="d">Score</span><span class="l">Expected</span><span class="a">Likely ${Math.round(x.exp - x.sd)}–${Math.round(x.exp + x.sd)}</span></div>` : ''}${factGrid(facts)}${lookingAt() ? '' : `<a class="btn" href="#round-${esc(r.id)}">See the scorecard</a>`}</section>`;
  if (r.game === 'best') {
    const m = versusTeam(r) ? G.match(r, handicapBase(r)) : null;
    const c = counts(r, 'me');
    const mates2 = r.team.filter((p) => !p.side).length > 1;
    if (m?.thru || (!none && mates2 && o.n))
      out += card(
        m?.thru ? matchSays(m, ['Won', 'Lost']) : 'The team',
        `<div class="rings one">${!none && mates2 && o.n ? ring(c / o.n, null, 'Own ball counted', `${c} of ${o.n} holes`) : ''}</div>`.replace(
          '<div class="rings one"></div>',
          `<p class="none1">After ${m?.thru} holes</p>`,
        ),
        m?.thru
          ? 'Against ' + esc(names(r.team.filter((p) => p.side).map((p) => p.name)))
          : 'With ' + esc(names(r.team.slice(1).map((p) => p.name))),
      );
  }
  if (duel(r) && matchOf(r).thru)
    out += card(matchSays(matchOf(r), ['Won', 'Lost']), duelTable(r), 'Against ' + esc(theirs(r)));
  if (none) return top + `<div class="ins">${out}</div>`;
  if (one && Object.keys(G.shotsUsed([r])).length)
    out += card(r.game === 'alt' ? 'Who hit what' : 'Whose shots were used', shotSplit(r));
  if (r.holes && P.length > 2) {
    let c = 0;
    const V = P.map((q) => (c += q.score - q.par));
    out += card(
      'How it unfolded',
      runLine(V, x.exp != null ? x.exp - t.par : null, r.nine === 'back' ? 9 : 0) +
        (x.exp != null
          ? '<div class="key"><span class="d">Score</span><span class="l">Expected pace</span></div>'
          : ''),
      'Shots against par after each hole',
    );
  }
  const num = (v) => (v == null ? '–' : (v * f).toFixed(1));
  if (s.gir != null || s.putts != null)
    out += card(
      has ? (one ? 'Against the team’s usual' : 'Against a usual round') : 'At a glance',
      `<div class="rings ${one ? 'two' : ''}">${one ? '' : ring(s.fir, has ? u.fir : null, 'Fairways', us(percent(u.fir), `${t.fw} of ${t.fwOf}`))}${ring(s.gir, has ? u.gir : null, 'Greens', us(percent(u.gir), `${t.gir} of ${t.girOf}`))}${ring(s.ud, has ? u.ud : null, 'Par saves', us(percent(u.ud), `${Math.round((s.ud || 0) * missed)} of ${missed}`))}</div><hr>${factGrid(
        [
          [
            'Putts',
            putted.length ? G.sum(putted.map((q) => q.putts)) : (t.putts ?? '–'),
            putted.length && putted.length < n ? `on ${putted.length} holes` : us(num(u.putts)),
          ],
          [
            'Three-putts',
            putted.length ? putted.filter((q) => q.putts >= 3).length : '–',
            us(u.three == null ? '–' : num(u.three * 18)),
          ],
          ['Penalties', t.pen ?? '–', us(num(u.pen))],
        ],
      )}<hr>${factGrid([
        ['Birdies', P.filter((q) => q.score < q.par).length, us(num(u.birdies))],
        ['Sand saves', s.sandOf ? `${s.sandSaves} of ${s.sandOf}` : '–', 'up and down'],
      ])}${has ? `<p class="foot1">The marks show ${one ? 'other ' + GAMES[r.game].toLowerCase() + ' rounds' : 'other rounds'}.</p>` : ''}`,
    );
  if (s.known >= 9 && u.known >= 18) {
    const g = Object.keys(G.PARTS).map((k) => ({ name: G.PARTS[k], gap: ((s.split[k] - u.split[k]) * s.known) / 18 }));
    const d = G.sum(g.map((q) => q.gap));
    out += card(
      'Where it was won and lost',
      `<div class="big1"><b>${Math.abs(d).toFixed(1)}</b><p>shots ${d <= 0 ? 'better' : 'worse'} than the ${one ? 'team’s ' : ''}usual${s.known < 18 ? ` ${s.known} holes` : ' round'}</p></div>${gapBars(g)}`,
    );
  }
  if (P.length)
    out += card(
      one ? 'Team scores by hole' : 'Scores by hole',
      scoreColumns(P) +
        '<hr>' +
        factGrid(
          [3, 4, 5].map((p) => {
            const M = P.filter((q) => q.par === p);
            return [
              `Par ${p}s`,
              M.length ? signed(G.sum(M.map((q) => q.score - q.par))) : '–',
              `${M.length} hole${M.length === 1 ? '' : 's'}`,
            ];
          }),
        ),
    );
  return top + `<div class="ins">${out}</div>`;
}

// One course: how you score there, and how each hole plays for you
export function courseInsights() {
  const all = roundHistory().rows;
  if (!all.length) return '';
  const by = {};
  all.forEach((x) => (by[x.r.courseId] ||= []).push(x));
  const L = Object.values(by).sort((a, b) => b.length - a.length || (a.at(-1).r.date < b.at(-1).r.date ? 1 : -1));
  const on = by[state.insC] || L[0];
  const at = L.indexOf(on);
  const step = (d, label) =>
    `<button data-act="insc" data-v="${esc(L[at + d]?.[0].r.courseId || '')}" data-k="insc${d}" ${L[at + d] ? '' : 'disabled'} aria-label="${label}"><svg viewBox="0 0 8 14" aria-hidden="true"><path d="${d < 0 ? 'M7 1L1 7l6 6' : 'M1 1l6 6-6 6'}"/></svg></button>`;
  const top = insightsHeader(
    'course',
    L.length > 1
      ? `<div class="ipick">${step(-1, 'Course before')}<select id="insc" aria-label="Course">${L.map((x) => `<option value="${esc(x[0].r.courseId)}" ${x === on ? 'selected' : ''}>${esc(x[0].r.course)}</option>`).join('')}</select>${step(1, 'Next course')}</div>`
      : '',
  );
  const R = on.map((x) => x.r);
  const s = G.stats(R);
  const rest = G.stats(all.filter((x) => x.r.courseId !== on[0].r.courseId).map((x) => x.r));
  const other = (v, here) => (rest.holes >= 9 && v != null ? `Elsewhere ${percent(v)}` : here);
  const whole = on.filter((x) => x.t.complete);
  // Full rounds of the length played most here, so nines and eighteens never mix in an average
  const long = whole.filter((x) => x.r.holesN === 18);
  const full = long.length * 2 >= whole.length ? long : whole.filter((x) => x.r.holesN < 18);
  const score = full.map((x) => x.t.score);
  const vs = full.filter((x) => x.vs != null).map((x) => x.vs);
  const last = on.at(-1).r;
  state.insL = on;
  const lead = `<section class="ic deep"><div class="rtop"><h2>${esc(last.course)}</h2><p>${on.length === 1 ? 'Played once' : `Played ${on.length} times`}, last on ${formatDay(last.date)}</p></div>${
    full.length
      ? `<div class="big1"><span>${full.length > 1 ? 'Average score' : 'Score'}${full[0].r.holesN < 18 ? `, ${full[0].r.holesN} holes` : ''}</span><b class="xl">${full.length > 1 ? G.mean(score).toFixed(1) : score[0]}</b></div>${factGrid(
          [
            ['Best', full.length > 1 ? Math.min(...score) : null],
            ['Against par', signed(G.mean(full.map((x) => x.t.over)), full.length > 1 ? 1 : 0)],
            ['Vs expected', vs.length ? signed(G.mean(vs), 1) : null],
            ['Rounds', full.length > 1 ? null : 1],
          ],
        )}`
      : ''
  }</section>`;
  const H = R.filter((r) => r.holes).flatMap((r) => G.played(r));
  const glance =
    s.holes || s.gir != null
      ? card(
          'At a glance',
          `<div class="rings">${ring(s.fir, rest.holes >= 9 ? rest.fir : null, 'Fairways', other(rest.fir, 'hit'))}${ring(s.gir, rest.holes >= 9 ? rest.gir : null, 'Greens', other(rest.gir, 'hit'))}${ring(s.ud, rest.holes >= 9 ? rest.ud : null, 'Par saves', other(rest.ud, 'after a miss'))}</div><hr>${factGrid(
            [
              ['Birdies', oneDecimal(s.birdies), 'per 18 holes'],
              ['Putts', oneDecimal(s.putts), 'per 18 holes'],
              ['Penalties', oneDecimal(s.pen), 'per 18 holes'],
            ],
          )}${rest.holes >= 9 ? '<p class="foot1">The mark on each ring is your other courses.</p>' : ''}`,
        )
      : '';
  const mix = H.length ? card('Scores by hole', scoreColumns(H), 'Every hole you’ve played here') : '';
  return top + `<div class="ins">${lead}${heatCard()}${glance}${mix}</div>`;
}

// Every hole of one course, shaded by how hard it plays for you. Tap one for more.
export function heatCard() {
  const by = {};
  (state.insL || []).forEach((x) => {
    if (x.r.holes) (by[x.r.courseId] ||= []).push(x.r);
  });
  const R = Object.values(by).sort((a, b) => b.length - a.length)[0];
  if (!R) return '';
  const H = {};
  R.forEach((r) =>
    r.holes.forEach((q, i) => {
      if (q.score != null) (H[courseHole(r, i)] ||= []).push(q);
    }),
  );
  const N = Math.max(9, ...Object.keys(H).map((k) => +k + 1)) > 9 ? 18 : 9;
  const avg = (i) => (H[i] ? G.mean(H[i].map((q) => q.score - q.par)) : null);
  const A = Array.from({ length: N }, (_, i) => avg(i));
  const hard = A.reduce((b, v, i) => (v != null && (b < 0 || v > A[b]) ? i : b), -1);
  if (hard < 0) return '';
  const at = A[state.heat] != null ? state.heat : hard;
  const Q = H[at];
  const k = Q.filter(G.known);
  const P = k.length ? G.mean(k.map((q) => q.putts)).toFixed(1) : '–';
  return `<section class="ic" id="heat"><h2>Hole by hole</h2><p class="sub">${R.length > 1 ? 'Average against par' : 'Against par'}${state.insBy === 'course' ? '' : ' at ' + esc(R[0].course)}</p><div class="heat">${A.map(
    (v, i) => {
      const o = v == null ? 0 : Math.min(1, Math.abs(v) / 1.6);
      return `<button data-act="heat" data-v="${i}" data-k="heat${i}" aria-pressed="${i === at}" ${v == null ? 'disabled' : ''} aria-label="Hole ${i + 1}${v == null ? ', not played' : `, ${signed(v, 1)}`}" style="background:color-mix(in srgb,${v < 0 ? '#2a7d6c' : '#b04a34'} ${Math.round(o > 0.7 ? 82 + (o - 0.7) * 60 : o * 72)}%,#f6f8fa);color:${o > 0.7 ? '#fff' : '#15181a'}"><small>${i + 1}</small><b>${v == null ? '–' : signed(v, 1)}</b></button>`;
    },
  ).join('')}</div>
  <div class="hd1"><h3>Hole ${at + 1}</h3><span>Par ${Q[0].par}, played ${Q.length === 1 ? 'once' : Q.length + ' times'}</span></div>${factGrid(
    [
      ['Average', G.mean(Q.map((q) => q.score)).toFixed(1)],
      ['Best', Math.min(...Q.map((q) => q.score))],
      ['Putts', P],
      ['Greens', k.length ? percent(k.filter(G.isGir).length / k.length) : '–'],
    ],
  )}</section>`;
}

export const HOW = `<p><b>Expected score</b> starts with the course rating, adds your recent form scaled by the slope, then adds shots for the weather. Your form is the average of your last 12 rounds with the newest counting most, after taking out what the weather cost. Each round’s expected score uses only the rounds before it. The likely range should hold about two rounds in three.</p>
  <p><b>Weather</b> is looked up for you, including again after you finish for the hours you played. It comes from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>. Its effect starts from rules of thumb: about 0.13 shots for each mph of wind above 6, 0.03 for each degree below 70°F (double below 50), 0.05 for each degree above 90, 0.9 for light rain and 2.2 for heavy. After eight 18-hole rounds it scales to your own results.</p>
  <p><b>Animals</b> are from Microsoft’s <a href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noopener">Fluent set</a>. <b>Hole maps</b> use data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> and aerial photos from the US Geological Survey.</p>
  <p><b>Team games</b>: in best ball, and in stroke play with friends, you play your own ball, so it counts toward your handicap and stats like any round. Scrambles and alternate shot are team scores, so they only count toward your team stats. After two rounds of the same game with the same size team, the average you see on each hole comes from those rounds.</p>
  <p><b>Net scores</b> take off the shots each player gets on the holes played so far, worked out from the tees that player is on. Team games use the USGA’s recommended share of each handicap. In a best ball match, shots count from the lowest handicap.</p>
  <p><b>Handicap</b> is the one you enter in Settings. If you leave it blank, it is estimated from your rounds, and the handicap chart in Insights always is. The estimate uses the World Handicap System table, the best 8 of your last 20 rounds. It is not an official index: big holes are capped without your course’s stroke index, and 9-hole rounds are filled out with your expected score for the other nine.</p>
  <p><b>Where the shots go</b> splits each hole’s score to par exactly: putts beyond two, penalties, one shot for a missed green, and anything else it took to reach the green. The last group is called extra recovery shots. The typical-golfer figures are approximate averages for each handicap. <b>By round</b> makes the same split against your own other rounds, or your team’s other rounds of the same game.</p>`;
