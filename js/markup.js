export const segmented = (act, opts, cur, label) =>
  `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" data-k="${act}${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;

export const factGrid = (L) =>
  `<div class="trio" style="--n:${L.length}">${L.map(([l, v, sub]) => `<div><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;

export const bar = (l, v, max, txt, ref) =>
  `<div class="bar"><span>${l}</span><span class="m">${!v ? '' : `<i style="width:${(Math.max(0, v) / max) * 100}%"></i>`}${ref != null ? `<u style="left:${(ref / max) * 100}%"></u>` : ''}</span><b>${txt}</b></div>`;

export const arrowIcon = (d) =>
  `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="${d < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'}"/></svg>`;

export const icon = (d) => `<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export const GAMEICON = {
  solo: '<path d="M8 21V4l9 3.500-9 3.500M5 21h7"/>',
  scramble:
    '<circle cx="6.500" cy="6.500" r="2.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="17" cy="12" r="4"/><path d="M9 8l3.500 2M9 16l3.500-2"/>',
  best: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5c0 2.500 1 4 3.300 4.300M16 6h3c0 2.500-1 4-3.300 4.300M12 13v6M8.500 20h7"/>',
  alt: '<path d="M4 8.500h15l-4-4M20 15.500H5l4 4"/>',
};

export const ROWICON = {
  course:
    '<path d="M12 21c4.500-5 6.500-8.300 6.500-11.200a6.500 6.500 0 0 0-13 0C5.500 12.700 7.500 16 12 21z"/><circle cx="12" cy="9.800" r="2.300"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>',
};

export const CHEVRON = '<svg class="chev" viewBox="0 0 8 14" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';
