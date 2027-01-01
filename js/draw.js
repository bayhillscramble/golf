import { MAPS } from './data/maps.js';

// Pictures and charts. Everything returns markup or draws into an <svg>.
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

// Real holes (maps.js), drawn like a yardage book. Coordinates are half yards: tee at 0,0, green along +x
export const mapOf = (id, i, par) =>
  MAPS[id]?.[i % MAPS[id].length] || MAPS.plain[(Math.max(3, Math.min(5, par || 4)) - 3) * 2 + (i % 2)]; // courses without a map get a drawn hole of the same par
export const rounded = {};
export const smooth = (d) =>
  (rounded[d] ||= d.replace(/M([^MZ]+)Z/g, (_, p) => {
    const n = p.split(' ').map(Number);
    const L = n.length;
    const m = (i) => `${(n[i % L] + n[(i + 2) % L]) / 2} ${(n[(i + 1) % L] + n[(i + 3) % L]) / 2}`;
    let s = 'M' + m(L - 2);
    for (let i = 0; i < L; i += 2) s += `Q${n[i]} ${n[i + 1]} ${m(i)}`;
    return s + 'Z';
  })); // curves instead of corners
export const land = (o, big = 1) =>
  ['r', 'm', 's', 'w', 'n', 'cut', 'f', 't', 'b', 'fringe', 'g']
    .map((k) => {
      const d = o[{ cut: 'f', fringe: 'g' }[k] || k];
      return d ? `<path class="l${k}" d="${smooth(d)}"/>` : '';
    })
    .join('') + tree(o.k, big);
export const tree = (k, big) => {
  // canopies: one path for the shadows, one for the leaves, one for the sunlit side
  if (!k) return '';
  const T = k
    .split(' ')
    .map((t) => t.split(',').map(Number))
    .map(([x, y, r]) => [x, y, r * big]);
  const c = (dx, dy, f, cls) =>
    `<path class="${cls}" d="${T.map(([x, y, r]) => {
      const q = +(r * f).toFixed(1);
      return `M${+(x + r * dx - q).toFixed(1)} ${+(y + r * dy).toFixed(1)}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0`;
    }).join('')}"/>`;
  return c(-0.35, 0.3, 1.05, 'lts') + c(0, 0, 1, 'ltr') + c(0.24, -0.2, 0.58, 'lth');
};
export const along = (P, t) => {
  // the point a share t of the way down the line of play
  const D = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1]));
  let x = t * D.reduce((a, b) => a + b, 0);
  for (let i = 0; i < D.length; i++) {
    if (x <= D[i] || i === D.length - 1) {
      const k = D[i] ? Math.min(1, x / D[i]) : 0;
      return [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k];
    }
    x -= D[i];
  }
};
// Each view turns map points into picture points and gives the matching transform
export const viewTee = (o, H) => {
  const Y = o.p.map((p) => p[1]);
  const lo = Math.min(...Y);
  const hi = Math.max(...Y);
  const X = o.p.at(-1)[0];
  const s = Math.min((H - 40) / X, 130 / Math.max(1, hi - lo));
  const by = H / 2 + (X * s) / 2 + 2;
  const m = (lo + hi) / 2;
  return { f: ([x, y]) => [100 + (y - m) * s, by - x * s], t: `matrix(0 ${-s} ${s} 0 ${100 - m * s} ${by})` };
};
export const viewGreen = (o, H) => {
  const [a, g] = o.p.slice(-2);
  const r = -Math.PI / 2 - Math.atan2(g[1] - a[1], g[0] - a[0]);
  const s = Math.max(0.72, Math.min(1.2, 76 / Math.max(...(greenReach(o) || [0])))); // big shared greens fit too
  const c = Math.cos(r) * s;
  const n = Math.sin(r) * s;
  const y0 = H / 2;
  return {
    f: ([x, y]) => [100 + (x - g[0]) * c - (y - g[1]) * n, y0 + (x - g[0]) * n + (y - g[1]) * c],
    t: `translate(100 ${y0}) rotate(${(r * 180) / Math.PI}) scale(${s}) translate(${-g[0]} ${-g[1]})`,
  };
};
export const viewSide = (o, W, H) => {
  const Y = o.p.map((p) => p[1]);
  const lo = Math.min(...Y);
  const hi = Math.max(...Y);
  const X = o.p.at(-1)[0];
  const s = Math.min((W - 58) / X, (H - 68) / Math.max(1, hi - lo));
  const x0 = (W - X * s) / 2;
  const y0 = H / 2 - 6 - ((lo + hi) / 2) * s;
  return viewAt(s, x0, y0);
};
// How far this hole's own green reaches from the flag: [along, across]
const greenReach = (o) => {
  const [x, y] = o.p.at(-1);
  return (o.g || '')
    .split(/[MZ]+/)
    .filter(Boolean)
    .map((p) => {
      const n = p.split(' ').map(Number);
      const X = n.filter((_, i) => !(i % 2));
      const Y = n.filter((_, i) => i % 2);
      const a = Math.min(...X);
      const b = Math.max(...X);
      const c = Math.min(...Y);
      const e = Math.max(...Y);
      return {
        far: Math.hypot((a + b) / 2 - x, (c + e) / 2 - y),
        reach: [Math.max(b - x, x - a), Math.max(e - y, y - c)],
      };
    })
    .sort((a, b) => a.far - b.far)[0]?.reach;
};
export const viewClose = (o, W, H) => {
  const [x, y] = o.p.at(-1); // this hole's own green, filling the picture
  const g = greenReach(o);
  const s = g ? Math.max(1.1, Math.min(2, (W / 2 - 8) / g[0], (H / 2 - 8) / g[1])) : 1.3;
  return viewAt(s, W / 2 - x * s, H / 2 - y * s);
};
export const viewAt = (s, x0, y0) => ({
  m: [s, x0, y0],
  f: ([x, y]) => [x0 + x * s, y0 + y * s],
  t: `translate(${x0} ${y0}) scale(${s})`,
});
export const shore = (o, v, W, H) =>
  (o?.w || '')
    .split(/[MZ]+/)
    .filter(Boolean)
    .flatMap((p) => {
      const n = p.split(' ').map(Number);
      const L = [];
      for (let i = 0; i + 1 < n.length; i += 2) L.push(v.f([n[i], n[i + 1]]));
      return L;
    })
    .filter(([x, y]) => x > 0 && x < W && y > 0 && y < H);
// Penalties sit on the picture where they fit best: water at the nearest water, the rest out to the side of the miss
export const PENMK = {
  water: ['Water', 56],
  ob: ['OB', 38],
  lost: ['Lost', 46],
  unplay: ['Drop', 48],
  other: ['Penalty', 66],
};
export function penMarks(pens, want, side, W, H, blocks, water) {
  const B = [...blocks];
  const near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  return Object.entries(pens)
    .filter((e) => e[1])
    .map(([k, n]) => {
      let at = [want[0] + side * (k === 'ob' ? W : k === 'lost' ? 60 : 30), want[1]];
      let [name, w] = PENMK[k];
      if (n > 1) {
        name += ` ×${n}`;
        w += 22;
      }
      const h = 24;
      if (k === 'water' && water.length) {
        const from = [want[0] + side * 40, want[1]];
        at = water.reduce((a, b) => (near(b, from) < near(a, from) ? b : a));
      }
      let best = null;
      for (let x = w / 2 + 5; x <= W - w / 2 - 5; x += 5)
        for (let y = h / 2 + 5; y <= H - h / 2 - 5; y += 5) {
          const c =
            near([x, y], at) +
            B.reduce(
              (s, b) =>
                s + (Math.abs(x - b[0]) < (w + b[2]) / 2 + 3 && Math.abs(y - b[1]) < (h + b[3]) / 2 + 3 ? 1e6 : 0),
              0,
            );
          if (!best || c < best[2]) best = [x, y, c];
        }
      B.push([best[0], best[1], w, h]);
      return { x: best[0], y: best[1], w, h, name };
    });
}
export const marksSvg = (L) =>
  L.map(
    (m) =>
      `<g class="pmk"><rect x="${m.x - m.w / 2}" y="${m.y - 12}" width="${m.w}" height="24" rx="12"/><text x="${m.x}" y="${m.y + 5.5}">${m.name}</text></g>`,
  ).join('');

// The picture you tap for one shot
export function shotPad(kind, sel, K, o, pens, fly) {
  const H = 220 * K;
  const tee = kind === 'tee';
  const v = tee ? viewTee(o, H) : viewGreen(o, H);
  const flag = tee ? v.f(o.p.at(-1)) : [100, H / 2];
  const column = (x) => Math.max(89, Math.min(105, x)); // clear of Left and Right, following the fairway's bend
  const over = flag[1] > 62; // room above the flag
  const farAt = [column(v.f(along(o.p, 0.88))[0]), over ? 20 : flag[1] + 30];
  const fairway = [column(v.f(along(o.p, 0.56))[0]), Math.max(H * 0.46, over ? 0 : farAt[1] + 30)];
  const Z = tee
    ? [
        ['long', 'Long', ...farAt, 48, 'M0 0H200V70H0Z'],
        ['left', 'Left', 29, fairway[1], 44, 'M0 70H64V168H0Z'],
        ['right', 'Right', 169, fairway[1], 50, 'M136 70H200V168H136Z'],
        ['hit', 'Fairway', ...fairway, 70, 'M64 70H136V168H64Z'],
        ['short', 'Short', 100, H - 30, 52, 'M0 168H200V220H0Z'],
      ]
    : [
        ['long', 'Long', 100, 21, 48, 'M0 0H200L145 60H55Z'],
        ['left', 'Left', 29, H / 2, 44, 'M0 0L55 60V160L0 220Z'],
        ['right', 'Right', 169, H / 2, 50, 'M200 0L145 60V160L200 220Z'],
        ['short', 'Short', 100, H - 21, 52, 'M0 220L55 160H145L200 220Z'],
        ['hit', 'On green', 100, H / 2 + 28, 76, 'M55 60H145V160H55Z'],
      ];
  const A = tee
    ? {
        left: [40, fairway[1] + 24],
        right: [160, fairway[1] + 24],
        hit: [fairway[0], fairway[1] + 23],
        short: [100, H - 54],
        long: [farAt[0] + 34, farAt[1]],
      }
    : { left: [48, H * 0.3], right: [152, H * 0.3], hit: [112, H / 2 - 8], short: [100, H - 52], long: [100, 50] };
  const ball = A[sel];
  const side = sel === 'left' ? -1 : sel === 'right' ? 1 : 0;
  const want = side || !ball ? [100, H * 0.34] : ball;
  const blocks = [
    ...Z.map((z) => [z[2], z[3], z[4], 26]),
    ...(ball ? [[...ball, 18, 18]] : []),
    [flag[0] + 4, flag[1] - 10, 18, 24],
  ];
  return `<svg class="pad real" viewBox="0 0 200 ${H}" role="group" aria-label="${tee ? 'Tee shot' : 'Shot at the green'}"><rect width="200" height="${H}" class="lbg"/><g transform="${v.t}">${land(o, tee ? 1.5 : 1)}</g>${tee ? `<path class="lplay" d="M${o.p.map((p) => v.f(p).join(' ')).join('L')}"/>` : ''}
  <rect width="200" height="${H}" fill="url(#sheen)"/><path class="lpin" d="M${flag[0]} ${flag[1]}v-18l11 5-11 5"/>
  ${Z.map(([z, n, x, y, w, d]) => `<g class="rz ${sel === z ? 'on' : ''} ${z === 'hit' ? 'ok' : ''}" role="button" tabindex="0" aria-pressed="${sel === z}" aria-label="${n}" data-act="${kind}" data-v="${z}" data-k="${kind}${z}"><path d="${d}" transform="scale(1 ${K})"/><rect x="${x - w / 2}" y="${y - 13}" width="${w}" height="26" rx="13"/><text x="${x}" y="${y + 5.5}">${n}</text></g>`).join('')}
  ${ball ? `<g class="${fly ? 'fly' : ''}" style="--x:${100 - ball[0]}px;--y:${(H - 8 - ball[1]).toFixed(0)}px"><ellipse class="lsh" cx="${ball[0]}" cy="${ball[1] + 6}" rx="5" ry="2"/><circle class="lball" cx="${ball[0]}" cy="${ball[1]}" r="6"/></g>` : ''}${marksSvg(penMarks(pens || {}, want, side || (sel ? 0 : 1), 200, H, blocks, shore(o, v, 200, H)))}</svg>`;
}

// Where shots finish, on the same picture as while playing: the share each way, biggest miss in red
export function missPad(kind, pct) {
  const H = 156;
  const tee = kind === 'tee';
  const o = MAPS.plain[tee ? 2 : 0];
  const v = tee ? viewTee(o, H) : viewGreen(o, H);
  const miss = Object.entries(pct)
    .filter((e) => e[0] !== 'hit')
    .sort((a, b) => b[1] - a[1])[0];
  const Z = tee
    ? [
        ['long', 'Long', 100, 25],
        ['left', 'Left', 36, H / 2],
        ['hit', 'Fairway', 100, H / 2],
        ['right', 'Right', 164, H / 2],
        ['short', 'Short', 100, H - 27],
      ]
    : [
        ['long', 'Long', 100, 25],
        ['left', 'Left', 36, H / 2],
        ['hit', 'Green', 100, H / 2],
        ['right', 'Right', 164, H / 2],
        ['short', 'Short', 100, H - 25],
      ];
  const say = `${tee ? 'Tee shots' : 'Shots at the green'}: ${Z.map((z) => `${z[1].toLowerCase()} ${Math.round((pct[z[0]] || 0) * 100)}%`).join(', ')}`;
  return `<svg class="pad real" viewBox="0 0 200 ${H}" role="img" aria-label="${say}"><rect width="200" height="${H}" class="lbg"/><g transform="${v.t}">${land(o, tee ? 1.5 : 1)}</g><rect width="200" height="${H}" fill="url(#sheen)"/>${Z.map(([z, n, x, y]) => `<g class="mz ${z === 'hit' ? 'ok' : miss?.[1] > 0.15 && miss[0] === z ? 'hot' : ''}"><rect x="${x - 23}" y="${y - 18}" width="46" height="36" rx="10"/><text x="${x}" y="${y + 0.5}" class="big">${Math.round((pct[z] || 0) * 100)}%</text><text x="${x}" y="${y + 12}">${n}</text></g>`).join('')}</svg>`;
}

// A share as a ring, with a mark where a typical golfer sits
export const ring = (v, ref, label, sub) =>
  `<div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="trk"/>${v ? `<circle cx="50" cy="50" r="42" class="arc" pathLength="100" style="--v:${Math.min(99.99, v * 100).toFixed(2)}" transform="rotate(-90 50 50)"/>` : ''}${ref == null ? '' : `<g transform="rotate(${(ref * 360).toFixed(1)} 50 50)"><path d="M50 2v12" class="tw"/><path d="M50 1v14" class="tk"/></g>`}</svg><b>${v == null ? '–' : Math.round(v * 100) + '%'}</b><span>${label}</span><small>${sub}</small></div>`;
// A whole split into parts. parts: [name, share, colour]
export function donut(parts, big, small) {
  let at = 0;
  const live = parts.filter((p) => p[1] > 0.004);
  const gap = live.length > 1 ? 0.9 : 0;
  return `<div class="donut"><div class="dring"><svg viewBox="0 0 160 160" role="img" aria-label="${parts.map((p) => `${p[0]} ${Math.round(p[1] * 100)}%`).join(', ')}">${live
    .map((p) => {
      const x = `<circle cx="80" cy="80" r="67" pathLength="100" stroke="${p[2]}" stroke-dasharray="${Math.max(0.5, p[1] * 100 - gap).toFixed(2)} 100" stroke-dashoffset="${(-at - gap / 2).toFixed(2)}" transform="rotate(-90 80 80)"/>`;
      at += p[1] * 100;
      return x;
    })
    .join(
      '',
    )}</svg><p><b>${big}</b><span>${small}</span></p></div><ul>${parts.map((p) => `<li style="--k:${p[2]}"><span>${p[0]}</span><b>${Math.round(p[1] * 100)}%</b></li>`).join('')}</ul></div>`;
}
// Columns from one baseline; below it when negative. items: {l, v, t, c}
export function columns(items) {
  const up = Math.max(0.001, ...items.map((x) => x.v || 0));
  const dn = Math.max(0, ...items.map((x) => -(x.v || 0)));
  const k = 104 / (up + dn);
  return `<div class="cols" style="--n:${items.length}">${items.map((x) => `<div><span class="cu" style="height:${(up * k + 24).toFixed(0)}px"><b>${x.t}</b>${x.v > 0 ? `<i style="height:${Math.max(2, x.v * k).toFixed(1)}px;background:${x.c}"></i>` : ''}</span><span class="cd" style="height:${(dn * k).toFixed(0)}px">${x.v < 0 ? `<i style="height:${Math.max(2, -x.v * k).toFixed(1)}px;background:var(--good)"></i>` : ''}</span><small>${x.l}</small></div>`).join('')}</div>`;
}

// One round, hole by hole: shots against par so far, and the pace that was expected
export function runLine(v, pace, off) {
  const W = 340;
  const H = 190;
  const L = 40;
  const R = 46;
  const T = 14;
  const B = 26;
  const n = v.length;
  const all = [0, ...v, ...(pace == null ? [] : [pace])];
  let a = Math.min(...all);
  let b = Math.max(...all);
  const st = [1, 2, 5, 10, 20].find((s) => (b - a) / s <= 4) || 40;
  a = Math.floor(a / st) * st;
  b = Math.max(a + st, Math.ceil(b / st) * st);
  const X = (i) => L + (i * (W - L - R)) / n;
  const Y = (q) => T + ((b - q) / (b - a)) * (H - T - B);
  const f = (q) => (q === 0 ? 'E' : (q > 0 ? '+' : '−') + Math.abs(q));
  const P = [0, ...v].map((q, i) => `${X(i).toFixed(1)} ${Y(q).toFixed(1)}`).join('L');
  let s = '';
  for (let q = a; q <= b; q += st)
    s += `<line x1="${L}" x2="${W - R}" y1="${Y(q)}" y2="${Y(q)}" class="grid"/><text x="${L - 8}" y="${Y(q) + 4.5}" text-anchor="end">${f(q)}</text>`;
  const e = v[n - 1];
  return `<svg class="run" viewBox="0 0 ${W} ${H}" role="img" aria-label="Shots against par after each hole: ${v.map(f).join(', ')}"><defs><linearGradient id="wash2" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--ln,#34557f)" stop-opacity=".22"/><stop offset="1" stop-color="var(--ln,#34557f)" stop-opacity="0"/></linearGradient></defs>${s}<path d="M${P}L${X(n)} ${H - B}L${L} ${H - B}Z" fill="url(#wash2)"/>${pace == null ? '' : `<path class="ref" d="M${X(0)} ${Y(0)}L${X(n)} ${Y(pace)}"/>`}<path class="ln" d="M${P}"/><circle class="dot" cx="${X(n)}" cy="${Y(e)}" r="6"/><text class="end" x="${X(n) + 10}" y="${Y(e) + 5}">${f(e)}</text>${[...new Set(n > 9 ? [1, 6, 9, 12, n] : [1, 3, 6, n])].map((i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${i + off}</text>`).join('')}</svg>`;
}
// Where a score fell against the range that was likely that day
export function gauge(v, exp, sd) {
  const lo = Math.min(exp - 2 * sd, v - 1);
  const hi = Math.max(exp + 2 * sd, v + 1);
  const p = (q) => (((q - lo) / (hi - lo)) * 100).toFixed(1);
  return `<div class="gauge" role="img" aria-label="Scored ${v}, expected ${exp.toFixed(1)}, likely ${Math.round(exp - sd)} to ${Math.round(exp + sd)}"><div><i style="left:${p(exp - sd)}%;right:${(100 - p(exp + sd)).toFixed(1)}%"></i><u style="left:${p(exp)}%"></u><b style="left:${p(v)}%"></b></div></div>`;
}

// Score marks: circles under par, squares over, as on a paper card
export const mark = (s, par) => {
  const d = s - par;
  return `<span class="mk ${d <= -2 ? 'e' : d === -1 ? 'b' : d === 1 ? 'o' : d >= 2 ? 'dd' : ''}">${s}</span>`;
};

// One dot per round, joined up. pts: {x label, v, ref, lo, hi, tip, id}
export function trend(svg, pts, o) {
  const W = svg.clientWidth || 600;
  const H = svg.clientHeight || 230;
  const L = 44;
  const R = 14;
  const T = 14;
  const B = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const all = pts.flatMap((p) => [p.v, p.ref, p.lo, p.hi]).filter((v) => v != null);
  let a = Math.min(...all);
  let b = Math.max(...all);
  const step = [1, 2, 5, 10, 20].find((s) => (b - a) / s <= 5) || 25;
  a = Math.floor((a - step * 0.2) / step) * step;
  b = Math.ceil((b + step * 0.2) / step) * step;
  if (o.min0) a = Math.max(0, a);
  const X = (i) => (pts.length < 2 ? (L + W - R) / 2 : L + 8 + (i * (W - L - R - 16)) / (pts.length - 1));
  const Y = (v) => T + ((b - v) / (b - a)) * (H - T - B);
  let s = '';
  for (let v = a; v <= b + 0.001; v += step)
    s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${o.fmt(v)}</text>`;
  const band = pts.map((p, i) => ({ ...p, i })).filter((p) => p.lo != null);
  if (band.length > 1)
    s += `<path class="band" d="M${band.map((p) => X(p.i) + ' ' + Y(p.hi)).join('L')}L${band
      .reverse()
      .map((p) => X(p.i) + ' ' + Y(p.lo))
      .join('L')}Z"/>`;
  const ref = pts.map((p, i) => ({ ...p, i })).filter((p) => p.ref != null);
  if (ref.length > 1) s += `<path class="ref" d="M${ref.map((p) => X(p.i) + ' ' + Y(p.ref)).join('L')}"/>`;
  if (pts.length > 1) {
    const ln = pts.map((p, i) => X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('L');
    s += `<defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--ln,#34557f)" stop-opacity=".22"/><stop offset="1" stop-color="var(--ln,#34557f)" stop-opacity="0"/></linearGradient></defs>${band.length ? '' : `<path class="wash" d="M${ln}L${X(pts.length - 1)} ${H - B}L${X(0)} ${H - B}Z"/>`}<path class="ln" d="M${ln}"/>`;
  }
  s += pts
    .map(
      (p, i) => `<circle class="dot" data-i="${i}" cx="${X(i)}" cy="${Y(p.v)}" r="${i === pts.length - 1 ? 6 : 4}"/>`,
    )
    .join('');
  const n = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor((W - L) / 78))));
  pts.forEach((p, i) => {
    if ((pts.length - 1 - i) % n === 0)
      s += `<text x="${Math.min(W - R - 16, Math.max(L + 12, X(i)))}" y="${H - 6}" text-anchor="middle">${esc(p.x)}</text>`;
  });
  svg.innerHTML = s;
  const tip = document.getElementById('tip');
  const at = (e) => {
    const r = svg.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(
        pts.length - 1,
        Math.round((e.clientX - r.left - L - 8) / ((W - L - R - 16) / Math.max(1, pts.length - 1))),
      ),
    );
  };
  const show = (i) => {
    const r = svg.getBoundingClientRect();
    const p = pts[i];
    svg.querySelectorAll('.dot').forEach((d, j) => d.classList.toggle('on', i === j));
    tip.innerHTML = p.tip;
    tip.className = 'on';
    const w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + X(i) - w / 2)) + 'px';
    tip.style.top = Math.max(8, r.top + Y(p.v) - tip.offsetHeight - 14) + 'px';
  };
  const hide = () => {
    tip.className = '';
    svg.querySelectorAll('.on').forEach((d) => d.classList.remove('on'));
  };
  let cur = pts.length - 1;
  svg.onpointermove = svg.onpointerdown = (e) => show((cur = at(e)));
  svg.onpointerleave = hide;
  svg.onblur = hide;
  svg.onkeydown = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) {
      e.preventDefault();
      show((cur = Math.max(0, Math.min(pts.length - 1, cur + d))));
    }
    if (e.key === 'Escape') hide();
  };
}
