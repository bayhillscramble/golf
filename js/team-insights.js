import * as G from './golf.js';
import { esc, ring } from './draw.js';
import { percent, signed } from './format.js';
import { SCORE_COLORS } from './insights.js';
import { bar, factGrid } from './markup.js';
import { handicapBase, teamOver, versusTeam } from './match.js';
import { counts } from './shots.js';

export function teamInsights(L) {
  const X = L.filter((r) => r.game === 'scramble' && G.played(r).length);
  const B = L.filter((r) => r.game === 'best');
  const per18 = (R) => {
    const t = R.map(G.totals);
    return (G.sum(t.map((x) => x.over)) / G.sum(t.map((x) => x.n))) * 18;
  };
  const holes = (R) => G.sum(R.map((r) => G.totals(r).n));
  const enough = (R) => holes(R) >= 9;
  const avg = (R) => (enough(R) ? signed(per18(R), 1) : '–');
  const played = (R) =>
    enough(R) ? `${R.length} round${R.length === 1 ? '' : 's'}` : `${holes(R)} hole${holes(R) === 1 ? '' : 's'} so far`;
  const mates = (by) =>
    `<ul class="rows">${Object.values(by)
      .sort((a, b) => enough(b.R) - enough(a.R) || per18(a.R) - per18(b.R))
      .map(
        (b) =>
          `<li class="prow"><span><b>${esc(b.name)}</b><small>${played(b.R)}</small></span><span class="vs">${avg(b.R)}</span></li>`,
      )
      .join('')}</ul>`;
  let out = '';
  if (X.length) {
    const u = G.shotsUsed(X);
    const all = Object.values(u);
    const me = u.me || {};
    const kinds = [
      ['tee', 'Drives'],
      ['app', 'Approaches'],
      ['chip', 'Chips'],
      ['putt', 'Putts'],
      ['holed', 'Holed it'],
    ];
    const share = (f) => {
      const n = G.sum(all.map((x) => x[f]));
      return n ? (me[f] || 0) / n : null;
    };
    const even = G.mean(X.map((r) => 1 / r.team.length));
    const by = {};
    X.forEach((r) =>
      r.team.slice(1).forEach((p) => {
        const b = (by[p.id] ||= { name: p.name, R: [] });
        b.name = p.name;
        b.R.push(r);
      }),
    );
    out += `<section class="ic"><h2>Scrambles</h2><div class="duo3"><div class="big1"><span>Average for 18 holes</span><b>${avg(X)}</b><p>${enough(X) ? played(X) : 'Shows after 9 holes'}</p></div>${ring(share('n'), even, 'Your shots used', `Even share ${percent(even)}`)}</div>
    ${
      all.length
        ? `<hr><h3>Where your team uses you</h3><div class="bars">${kinds
            .filter((k) => share(k[0]) != null)
            .map(([f, n]) => bar(n, share(f), 1, percent(share(f)), even))
            .join('')}</div><p class="foot1">The marks show an even share.</p>`
        : ''
    }</section>
    <section class="ic"><h2>Your scramble partners</h2>${mates(by)}</section>`;
  }
  const A = L.filter((r) => r.game === 'alt' && G.played(r).length);
  if (A.length) {
    const by = {};
    A.forEach((r) => {
      const p = r.team[1];
      const b = (by[p.id] ||= { name: p.name, R: [] });
      b.name = p.name;
      b.R.push(r);
    });
    out += `<section class="ic"><h2>Alternate shot</h2><div class="big1"><span>Average for 18 holes</span><b>${avg(A)}</b><p>${enough(A) ? played(A) : 'Shows after 9 holes'}</p></div><hr><h3>Your partners</h3>${mates(by)}</section>`;
  }
  if (B.length) {
    const V = B.filter(versusTeam)
      .map((r) => G.match(r, handicapBase(r)))
      .filter((m) => m.thru);
    const P = B.filter((r) => r.team.filter((p) => !p.side).length > 1);
    const ho = P.map((r) => [counts(r, 'me'), teamOver(r).n]).filter((x) => x[1]);
    const rec = [
      ['Won', V.filter((m) => m.up > 0).length, SCORE_COLORS[0]],
      ['Halved', V.filter((m) => !m.up).length, SCORE_COLORS[1]],
      ['Lost', V.filter((m) => m.up < 0).length, SCORE_COLORS[3]],
    ];
    if (V.length || ho.length)
      out += `<section class="ic"><h2>Best ball</h2>${V.length ? `<div class="sbar" aria-hidden="true">${rec.map(([, n, c]) => (n ? `<i style="flex:${n};background:${c}"></i>` : '')).join('')}</div>${factGrid(rec.map(([l, n, c]) => [`<u style="background:${c}"></u>${l}`, n]))}` : ''}${ho.length ? `${V.length ? '<hr>' : ''}<div class="rings one">${ring(G.sum(ho.map((x) => x[0])) / G.sum(ho.map((x) => x[1])), null, 'Your ball counted', 'of holes with a partner')}</div>` : ''}</section>`;
  }
  return out;
}
