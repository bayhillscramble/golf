// Runs in the page: text that can't be seen, outside its box, cut short or on top of other text, overlaps, and pages that scroll for no reason.
module.exports = () => {
  const bad = [],
    dlg = document.querySelector('dialog[open]'),
    root = dlg || document.body,
    name = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 30),
    paint = (e) => {
      const c = getComputedStyle(e);
      return (
        e.matches('.strack') ||
        c.boxShadow !== 'none' ||
        c.backgroundImage !== 'none' ||
        !/rgba?\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor) ||
        parseFloat(c.borderTopWidth) > 0 ||
        /hidden|clip/.test(c.overflowX + c.overflowY)
      );
    },
    L = [],
    rgba = (s) => s.match(/[\d.]+/g).map((v, i) => (s.startsWith('color(') && i < 3 ? v * 255 : +v)),
    light = (s) => {
      const [r, g, b] = rgba(s).map((v) => (v /= 255) && (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return r * 0.2126 + g * 0.7152 + b * 0.0722;
    },
    // how well text stands out from the plain colour behind it; over a picture or a see-through colour it isn't known
    contrast = (p) => {
      for (let e = p; e; e = e.parentElement) {
        const c = getComputedStyle(e);
        const a = rgba(c.backgroundColor)[3] ?? 1;
        if (
          c.backgroundImage !== 'none' ||
          (a > 0 && a < 1) ||
          e.matches('#nav,.top,.gloss') ||
          e.querySelector(':scope > img')
        )
          return null;
        if (a === 0) continue;
        const [x, y] = [light(getComputedStyle(p).color), light(c.backgroundColor)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      }
      return null;
    };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode,
      p = t.parentElement;
    if (
      !t.textContent.trim() ||
      !p.checkVisibility({ visibilityProperty: true }) ||
      p.closest('option,script,style,output:empty,#tip,details:not([open]) > :not(summary)') ||
      (!dlg && p.closest('dialog,#toast'))
    )
      continue;
    const r = document.createRange();
    r.selectNodeContents(t);
    const b = r.getBoundingClientRect();
    if (!b.width) continue;
    const fs = parseFloat(getComputedStyle(p).fontSize),
      ink = {
        l: b.left,
        r: b.right,
        t: b.top + ((b.height - fs * 0.72) / 2) * (r.getClientRects().length > 1 ? 0.4 : 1),
        b: b.bottom - ((b.height - fs * 0.72) / 2) * (r.getClientRects().length > 1 ? 0.4 : 1),
      };
    let box = p;
    while (box && box !== document.body && !paint(box)) box = box.parentElement;
    const seen = contrast(p);
    if (seen != null && seen < 2 && !p.closest(':disabled,svg'))
      bad.push(`"${name(t.textContent)}" hard to see, ${seen.toFixed(1)} to 1`);
    L.push({ t, p, ink, n: name(t.textContent), fix: p.closest('nav,.top,.bar3') });
    if (box && box !== document.body && !p.closest('.scroll')) {
      const q = box.getBoundingClientRect(),
        pad =
          (parseFloat(getComputedStyle(box).borderLeftWidth) === 0 &&
            /rgba\(0, 0, 0, 0\)/.test(getComputedStyle(box).backgroundColor)) ||
          box.matches('td,th,.val,.lead *,.sc9 *,.phead *,.row *,.rows *,.tile *,.av,.av *,.sh *') ||
          getComputedStyle(box).textOverflow === 'ellipsis'
            ? 0
            : 3,
        sc = /auto|scroll/.test(getComputedStyle(box).overflowY);
      const o = [
          q.left + pad - ink.l,
          ink.r - q.right + pad,
          sc ? -9 : q.top + 1 - ink.t,
          sc ? -9 : ink.b - q.bottom + 1,
        ].map((x) => Math.round(x * 10) / 10),
        m = Math.max(...o);
      if (m > 0.5)
        bad.push(
          `"${name(t.textContent)}" ${['left of', 'right of', 'above', 'below'][o.indexOf(m)]} its box by ${m} <${box.className?.baseVal ?? box.className ?? box.tagName}>`,
        );
    }
    for (let e = p; e && e !== root; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (e.scrollWidth > e.clientWidth + 1 && c.textOverflow === 'ellipsis' && c.overflowX === 'hidden') {
        bad.push(`"${name(t.textContent)}" cut short`);
        break;
      }
    }
  }
  for (const s of root.querySelectorAll('select')) {
    if (!s.checkVisibility() || (!dlg && s.closest('dialog'))) continue;
    const c = getComputedStyle(s),
      x = Object.assign(document.createElement('canvas').getContext('2d'), {
        font: `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`,
      }),
      need =
        ((x.letterSpacing = c.letterSpacing === 'normal' ? '0px' : c.letterSpacing), x).measureText(
          s.selectedOptions[0]?.text || '',
        ).width +
        parseFloat(c.paddingLeft) +
        parseFloat(c.paddingRight);
    if (need > s.clientWidth + 1)
      bad.push(`choice "${s.selectedOptions[0].text}" cut short by ${Math.round(need - s.clientWidth)}`);
  }
  for (let i = 0; i < L.length; i++)
    for (let j = i + 1; j < L.length; j++) {
      const a = L[i],
        b = L[j];
      if (!a.fix !== !b.fix) continue;
      if (a.p.closest('p') && a.p.closest('p') === b.p.closest('p') && !a.p.closest('.hnote')) continue;
      const x = Math.min(a.ink.r, b.ink.r) - Math.max(a.ink.l, b.ink.l),
        y = Math.min(a.ink.b, b.ink.b) - Math.max(a.ink.t, b.ink.t);
      if (x > 1 && y > 1) bad.push(`"${a.n}" over "${b.n}"`);
    }
  const K = [...root.querySelectorAll('.hole > *,.dash > *,#setup > *,.fit > *,.fit .say > *')].filter(
    (e) => (dlg || !e.closest('dialog')) && e.offsetHeight && !e.matches('.sfoot'),
  );
  for (let i = 1; i < K.length; i++)
    if (K[i].parentElement === K[i - 1].parentElement) {
      const g = K[i].getBoundingClientRect().top - K[i - 1].getBoundingClientRect().bottom;
      if (g < -1)
        bad.push(
          `<${K[i].className || K[i].tagName}> overlaps <${K[i - 1].className || K[i - 1].tagName}> by ${Math.round(-g)}`,
        );
    }
  const h = document.querySelector('.hole');
  if (!dlg && h) {
    const f = h.querySelector('.hfoot .btn')?.getBoundingClientRect();
    if (f && f.bottom > innerHeight + 1)
      bad.push(`Next hole is ${Math.round(f.bottom - innerHeight)} below the screen`);
    for (const e of h.children)
      if (e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflowY !== 'auto')
        bad.push(`<${e.className}> contents taller by ${e.scrollHeight - e.clientHeight}`);
  }
  for (const e of root.querySelectorAll('h2,h3')) {
    if (!e.checkVisibility() || (!dlg && e.closest('dialog'))) continue;
    let x = e;
    while (x && !x.nextElementSibling && x !== root) x = x.parentElement;
    const q = x?.nextElementSibling;
    if (!q?.offsetHeight || !paint(q) || q.matches('section,nav,dialog')) continue;
    const g = Math.round(q.getBoundingClientRect().top - e.getBoundingClientRect().bottom),
      y = q.getBoundingClientRect(),
      z = e.getBoundingClientRect();
    if (y.left < z.right && y.right > z.left && g < 5) bad.push(`only ${g} under heading "${name(e.textContent)}"`);
  }
  for (const e of root.querySelectorAll('input:not([type=range]),select,textarea')) {
    if (!e.checkVisibility()) continue;
    const lum = (s) => {
        const [r, g, b, a = 1] = s.match(/[\d.]+/g).map(Number);
        return a < 0.5 ? null : r * 0.3 + g * 0.59 + b * 0.11;
      },
      c = getComputedStyle(e),
      x = lum(c.color),
      y = lum(c.backgroundColor);
    if (x != null && y != null && Math.abs(x - y) < 110) bad.push(`typed words hard to see in <${e.id || e.tagName}>`);
  }
  const over = document.documentElement.scrollHeight - innerHeight;
  // A little scrolling is fine when something really is under the menu; never while playing a hole
  const menu = document.querySelector('#nav').getBoundingClientRect();
  const last = [...document.querySelectorAll('main :is(button, a, p, i, td)')].map(
    (e) => e.getBoundingClientRect().bottom,
  );
  const needed = menu.height > 0 && Math.max(...last) > menu.top;
  if (!dlg && !needed && over > 0 && over < 70) bad.push(`scrolls ${over} for no reason`);
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page wider than the screen');
  return [...new Set(bad)];
};
