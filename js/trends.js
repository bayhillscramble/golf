import * as G from './golf.js';
import { $ } from './dom.js';
import { esc, trend } from './draw.js';
import { formatDay, weatherText } from './format.js';
import { factGrid } from './markup.js';

export const METRICS = {
  score: ['Score', (x) => (x.r.holesN === 18 ? x.t.score : null), (v) => v.toFixed(0)],
  hcp: ['Handicap', (x) => x.hcp, (v) => v.toFixed(v % 1 ? 1 : 0)],
  putts: ['Putts', (x) => (x.t.putts == null ? null : (x.t.putts * 18) / x.t.n), (v) => v.toFixed(0)],
  gir: [
    'Greens',
    (x) => (x.t.gir == null || !x.t.girOf ? null : (x.t.gir / x.t.girOf) * 100),
    (v) => v.toFixed(0) + '%',
  ],
  fir: ['Fairways', (x) => (x.t.fw == null || !x.t.fwOf ? null : (x.t.fw / x.t.fwOf) * 100), (v) => v.toFixed(0) + '%'],
};

export function trendPts(rows, m) {
  const [name, get, fmt] = METRICS[m];
  const L = rows.map((x) => ({ x, v: get(x) })).filter((p) => p.v != null);
  return L.map((p, i) => {
    const r = p.x.r;
    const sc = m === 'score';
    const ref = sc ? p.x.exp : m === 'hcp' ? null : G.mean(L.slice(Math.max(0, i - 4), i + 1).map((q) => q.v));
    return {
      x: formatDay(r.date),
      v: p.v,
      ref,
      lo: sc && p.x.exp != null ? p.x.exp - p.x.sd : null,
      hi: sc && p.x.exp != null ? p.x.exp + p.x.sd : null,
      r,
      fmt,
      tip: `<b>${name} ${fmt(p.v)}</b>${ref != null ? `<br>${sc ? 'Expected' : '5-round average'} ${sc ? ref.toFixed(1) : fmt(ref)}` : ''}<br>${esc(r.course)}, ${formatDay(r.date)}<br>${weatherText(r.weather)}`,
    };
  });
}

export const TYPICAL = { putts: 'putts', gir: 'gir', fir: 'fir' };

const TITLES = {
  score: 'Average score',
  hcp: 'Handicap',
  putts: 'Putts a round',
  gir: 'Greens hit',
  fir: 'Fairways hit',
};

// The measures with enough rounds to draw a line, and the one showing
const measures = (rows) => Object.keys(METRICS).filter((k) => trendPts(rows, k).length > 1);

export function trendHtml(rows, want, T, go) {
  const able = measures(rows);
  if (!able.length) return '';
  const m = able.includes(want) ? want : able[0];
  const p = trendPts(rows, m).slice(-30);
  const s = m === 'score';
  const hc = m === 'hcp';
  const low = s || hc || m === 'putts';
  const fmt = METRICS[m][2];
  const V = p.map((q) => q.v);
  const n = V.length;
  const in1 = p.filter((q) => q.ref != null && s);
  const beat = in1.filter((q) => q.v < q.ref).length;
  const pick = `<select id="metric" class="pickm" aria-label="Measure">${able.map((k) => `<option value="${k}" ${k === m ? 'selected' : ''}>${TITLES[k]}</option>`).join('')}</select>`;
  const one = (v) => (m === 'gir' || m === 'fir' ? Math.round(v) + '%' : v.toFixed(1));
  const k = Math.min(5, Math.floor(n / 2));
  const d = hc ? (n > 1 ? V[n - 1] - V[0] : null) : k > 1 ? G.mean(V.slice(-k)) - G.mean(V.slice(-2 * k, -k)) : null;
  const dt = d == null ? '' : one(Math.abs(d));
  const flat = d == null || parseFloat(dt) === 0;
  const good = d < 0 === low;
  const best = (low ? Math.min : Math.max)(...V);
  const tv = TYPICAL[m] && T[TYPICAL[m]] * (m === 'putts' ? 1 : 100);
  const three = hc
    ? [
        ['Lowest', one(best)],
        ['Highest', one(Math.max(...V))],
        ['Rounds', n],
      ]
    : [
        ['Best', fmt(best)],
        ['Latest', fmt(V[n - 1])],
        s
          ? in1.length
            ? ['Beat expected', `${beat} of ${in1.length}`]
            : ['Rounds', n]
          : [go ? `${go} handicap` : 'Scratch', one(tv)],
      ];
  return `<section class="ic trendc deep">${pick}<div class="big1"><b>${hc ? one(V[n - 1]) : one(G.mean(V))}</b>${d == null ? '' : `<p>${flat ? '<em>No change</em>,' : `<em class="${good ? 'gd' : 'bd'}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d < 0 ? 'M1 2.500h8L5 8.500z' : 'M1 7.500h8L5 1.500z'}"/></svg>${dt}</em>`} ${hc ? `since ${formatDay(p[0].r.date)}` : `last ${k} rounds vs the ${k} before`}</p>`}</div>
  <svg class="chart" id="trend" data-m="${m}" tabindex="0" role="img" aria-label="${METRICS[m][0]} by round. Use left and right arrow keys to read each round."></svg>
  ${hc ? '' : `<div class="key">${s ? (in1.length ? '<span>Score</span><span class="l">Expected</span><span class="a">Likely range</span>' : '') : '<span>Each round</span><span class="l">5-round average</span>'}</div>`}
  ${factGrid(three)}
  <details><summary>Every round</summary><div class="scroll"><table><thead><tr><th>Round</th><th>${METRICS[m][0]}</th>${hc ? '' : `<th>${s ? 'Expected' : 'Average'}</th>`}</tr></thead><tbody>${p
    .slice()
    .reverse()
    .map(
      (q) =>
        `<tr><td>${formatDay(q.r.date)}, ${esc(q.r.course)}</td><td>${q.fmt(q.v)}</td>${hc ? '' : `<td>${q.ref == null ? '–' : s ? q.ref.toFixed(1) : q.fmt(q.ref)}</td>`}</tr>`,
    )
    .join('')}</tbody></table></div></details></section>`;
}

let trendRows = [];
export const setTrendRows = (rows) => (trendRows = rows);

export function drawTrend() {
  const el = $('#trend');
  if (el) {
    const p = trendPts(trendRows, el.dataset.m).slice(-30);
    trend(el, p, { fmt: METRICS[el.dataset.m][2], min0: true });
  }
}

export let drawnWidth = innerWidth;

export function startTrends() {
  addEventListener('resize', () => {
    if (innerWidth !== drawnWidth) {
      drawnWidth = innerWidth;
      drawTrend();
    }
  });
}
