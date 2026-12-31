// Pictures and charts. Everything returns markup or draws into an <svg>.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The ball on the green screens
const scene = () => '<img class="ball" src="ball.webp" alt="" width="560" height="560">';

// Tap targets while playing (sel) and miss maps in insights (pct) share the same drawings.
const zone = (act, z, name, sel, pct, shape, x, y, extra = '', K = 1) => {
  y *= K; const on = sel === z, p = pct ? pct[z] || 0 : null;
  return `<g class="zone ${z === 'hit' ? 'ok' : ''} ${on ? 'on' : ''} ${pct && z !== 'hit' ? p > .24 ? 'hot' : 'cool' : ''}" ${pct ? '' : `role="button" tabindex="0" aria-pressed="${on}" aria-label="${name}" data-act="${act}" data-v="${z}" data-k="${act}${z}"`}>
  <g class="shape" ${pct ? `style="--o:${z === 'hit' ? 0 : Math.min(1, p * 2.4).toFixed(2)}"` : ''}><g transform="scale(1 ${K})">${shape}</g></g>
  ${pct ? `<text x="${x}" y="${y - 3}" class="big">${Math.round(p * 100)}%</text><text x="${x}" y="${y + 14}">${name}</text>` : `<text x="${x}" y="${y + 5}">${name}</text>`}${extra}</g>`;
};
const gloss = K => `<rect width="200" height="${220 * K}" fill="url(#sheen)" pointer-events="none"/>`;
const fairway = (sel, pct, K = 1) => `<svg class="pad" viewBox="0 0 200 ${220 * K}" ${pct ? 'role="img" aria-label="Tee shots by where they finished"' : 'role="group" aria-label="Tee shot"'}><rect width="200" height="${220 * K}" rx="14" class="rough"/>
  ${zone('tee', 'left', 'Left', sel, pct, '<path d="M14 0H58C40 60 78 110 58 168H0V14Q0 0 14 0Z"/>', 32, 92, '', K)}
  ${zone('tee', 'right', 'Right', sel, pct, '<path d="M142 0H186Q200 0 200 14V168H142C122 110 160 60 142 0Z"/>', 169, 92, '', K)}
  ${zone('tee', 'hit', pct ? 'Hit' : 'Fairway', sel, pct, '<path d="M61 0H139C157 60 119 110 139 168H61C81 110 43 60 61 0Z"/>', 100, 92, '', K)}
  ${zone('tee', 'short', 'Short', sel, pct, '<path d="M0 171H200V206Q200 220 186 220H14Q0 220 0 206Z"/>', 100, 196, '', K)}${pct ? '' : gloss(K)}</svg>`;
const green = (sel, pct, K = 1) => `<svg class="pad" viewBox="0 0 200 ${220 * K}" ${pct ? 'role="img" aria-label="Shots at the green by where they finished"' : 'role="group" aria-label="Shot at the green"'}><rect width="200" height="${220 * K}" rx="14" class="rough"/>
  ${zone('app', 'long', 'Long', sel, pct, '<path d="M14 0H186Q194 0 198 7L142 60Q100 40 58 60L2 7Q6 0 14 0Z"/>', 100, 28, '', K)}
  ${zone('app', 'left', 'Left', sel, pct, '<path d="M0 10L55 63Q41 110 55 157L0 210Z"/>', 24, 108, '', K)}
  ${zone('app', 'right', 'Right', sel, pct, '<path d="M200 10L145 63Q159 110 145 157L200 210Z"/>', 176, 108, '', K)}
  ${zone('app', 'short', 'Short', sel, pct, '<path d="M2 213L58 160Q100 180 142 160L198 213Q194 220 186 220H14Q6 220 2 213Z"/>', 100, 200, '', K)}
  ${zone('app', 'hit', pct ? 'Hit' : 'On green', sel, pct, '<ellipse cx="100" cy="110" rx="47" ry="50"/>', 100, 112, `<path transform="translate(0 ${86 * K - 86})" d="M122 86V62l13 6-13 6" fill="var(--flag)" stroke="#fff" stroke-width="2" pointer-events="none"/>`, K)}${pct ? '' : gloss(K)}</svg>`;

// Score marks: circles under par, squares over, as on a paper card
const mark = (s, par) => { const d = s - par; return `<span class="mk ${d <= -2 ? 'e' : d === -1 ? 'b' : d === 1 ? 'o' : d >= 2 ? 'dd' : ''}">${s}</span>`; };

// One dot per round, one line. pts: {x label, v, ref, lo, hi, tip, id}
function trend(svg, pts, o) {
  const W = svg.clientWidth || 600, H = svg.clientHeight || 230, L = 38, R = 14, T = 14, B = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const all = pts.flatMap(p => [p.v, p.ref, p.lo, p.hi]).filter(v => v != null);
  let a = Math.min(...all), b = Math.max(...all); const step = [1, 2, 5, 10, 20].find(s => (b - a) / s <= 5) || 25;
  a = Math.floor((a - step * .2) / step) * step; b = Math.ceil((b + step * .2) / step) * step; if (o.min0) a = Math.max(0, a);
  const X = i => pts.length < 2 ? (L + W - R) / 2 : L + 8 + i * (W - L - R - 16) / (pts.length - 1), Y = v => T + (b - v) / (b - a) * (H - T - B);
  let s = ''; for (let v = a; v <= b + .001; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${o.fmt(v)}</text>`;
  const band = pts.map((p, i) => ({ ...p, i })).filter(p => p.lo != null);
  if (band.length > 1) s += `<path class="band" d="M${band.map(p => X(p.i) + ' ' + Y(p.hi)).join('L')}L${band.reverse().map(p => X(p.i) + ' ' + Y(p.lo)).join('L')}Z"/>`;
  const ref = pts.map((p, i) => ({ ...p, i })).filter(p => p.ref != null);
  if (ref.length > 1) s += `<path class="ref" d="M${ref.map(p => X(p.i) + ' ' + Y(p.ref)).join('L')}"/>`;
  s += pts.map((p, i) => `<circle class="dot" data-i="${i}" cx="${X(i)}" cy="${Y(p.v)}" r="5"/>`).join('');
  const n = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor((W - L) / 78))));
  pts.forEach((p, i) => { if ((pts.length - 1 - i) % n === 0) s += `<text x="${Math.min(W - R - 16, Math.max(L + 12, X(i)))}" y="${H - 6}" text-anchor="middle">${esc(p.x)}</text>`; });
  svg.innerHTML = s;
  const tip = document.getElementById('tip'), at = e => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left - L - 8) / ((W - L - R - 16) / Math.max(1, pts.length - 1))))); };
  const show = i => { const r = svg.getBoundingClientRect(), p = pts[i]; svg.querySelectorAll('.dot').forEach((d, j) => d.classList.toggle('on', i === j));
    tip.innerHTML = p.tip; tip.className = 'on'; const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + X(i) - w / 2)) + 'px'; tip.style.top = Math.max(8, r.top + Y(p.v) - tip.offsetHeight - 14) + 'px'; };
  const hide = () => { tip.className = ''; svg.querySelectorAll('.on').forEach(d => d.classList.remove('on')); };
  let cur = pts.length - 1;
  svg.onpointermove = svg.onpointerdown = e => show(cur = at(e)); svg.onpointerleave = hide; svg.onblur = hide;
  svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(cur = Math.max(0, Math.min(pts.length - 1, cur + d))); } if (e.key === 'Escape') hide(); };
}
