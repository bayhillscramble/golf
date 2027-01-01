import * as G from './golf.js';
import { $, main } from './dom.js';
import { along, esc, land, mapOf, penMarks, shore, viewClose, viewSide } from './draw.js';
import { strokeIndexes } from './hole-plan.js';
import { duelOff, handicapBase, playingHandicap } from './match.js';
import { penaltiesOf } from './penalties.js';
import { avatar, playerFace } from './pictures.js';
import { setHole } from './play.js';
import { render } from './screen.js';
import { TEAMC, absHole, duel, nameOf, names, profile, setProfile, state } from './state.js';
import { holeYards, mixed, teeDot, teeOf } from './tees.js';

// Alternate shot: one partner tees off on odd holes, the other on even, and they take turns. Penalty strokes don't change the turn.
export const altTee = (r, i) => ((absHole(r, i) % 2 === 0) === (r.first !== r.team[1].id) ? 0 : 1);

export const altBy = (r, i) => G.strokeKinds(r.holes[i]).map((_, j) => r.team[(altTee(r, i) + j) % 2].id);

// Scramble
export const activeShot = (h) => {
  const n = G.strokeKinds(h).length;
  if (state.shot != null && state.shot < n) return state.shot;
  return Array.from({ length: n }, (_, j) => h.by?.[j]).findIndex((x, j) => !x && !(j === n - 1 && G.isGimme(h)));
};

export const SHOT_NAMES = { tee: 'Drive', mid: 'Second', app: 'Approach', chip: 'Chip', putt: 'Putt' };

// The hole from tee to flag with a face on every shot
// Two pictures, both in true proportion: the whole hole for full shots, the green close up for chips and putts. Any ball can be dragged
export const SURVEYED = ['cbayhillcc', 'cseaburydu', 'cseaburyoc', 'cevermoreln'];

export const NEAR = {
  putt: [
    [-27, 20],
    [24, 20],
    [30, -24],
    [-4, -34],
    [-42, -8],
    [44, 2],
  ],
  chip: [
    [-43, -30],
    [-43, 32],
    [-4, -38],
    [42, 34],
  ],
};

export const notchedPath = () => {
  const e = document.createElement('i');
  e.style.cssText =
    'position:absolute;visibility:hidden;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)';
  document.body.append(e);
  const h = e.offsetHeight;
  e.remove();
  return h;
};

export const shotKeys = (K) => {
  const n = {};
  return K.map((k) => k + (n[k] = (n[k] ?? -1) + 1));
}; // tee0, app0, putt0, putt1: a moved ball stays put when the score changes

export function shotStrip(r, h, by, on) {
  const H = Math.round(G.clamp(innerHeight - notchedPath() - (innerHeight > 790 ? 630 : 578), 104, 200));
  const o = mapOf(r.courseId, absHole(r, r.holes.indexOf(h)), h.par);
  const K = G.strokeKinds(h);
  const N = shotKeys(K);
  const tap = on != null;
  const near = (k) => k === 'chip' || k === 'putt';
  const m = K.filter((k) => !near(k)).length;
  const pin = o.p.at(-1);
  const pane = (green, W) => {
    const v = green ? viewClose(o, W, H) : viewSide(o, W, H);
    const I = K.map((_, j) => j).filter((j) => near(K[j]) === green);
    const small = I.length > 4;
    const end = v.f(pin);
    const low = green || small ? 23 : 42;
    const P = I.map((j) => {
      const at = h.at?.[N[j]];
      const k = K[j];
      const d = NEAR[k]?.[+N[j].slice(k.length) % NEAR[k].length];
      const [x, y] = at
        ? v.f(at)
        : green
          ? [end[0] + d[0], end[1] + d[1]]
          : v.f(along(o.p, m === 2 ? j * 0.58 : m === 3 ? j * 0.37 : j / m));
      return [G.clamp(x, 23, W - 23), G.clamp(y, 23, H - low)];
    });
    const M = green
      ? []
      : penMarks(
          penaltiesOf(h),
          [W / 2, H / 2],
          0,
          W,
          H,
          [
            ...P.map((p) => [p[0], p[1] + (small ? 0 : 10), small ? 34 : 56, small ? 34 : 64]),
            [end[0] + 4, end[1] - 10, 20, 28],
          ],
          shore(o, v, W, H),
        );
    const pc = (x, y) => `left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%`;
    return `<div class="strack ${green ? 'close' : ''} ${small ? 'many' : ''}" style="aspect-ratio:${W}/${H}" data-w="${W}" data-h="${H}" data-low="${low}" data-m="${v.m.join()}" data-end="${end.join()}" data-pin="${pin.join()}" data-real="${SURVEYED.includes(r.courseId) ? 1 : ''}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><rect width="${W}" height="${H}" class="lbg"/><g transform="${v.t}">${land(o, green ? 1 : 1.3)}</g><rect width="${W}" height="${H}" fill="url(#sheen)"/><path d="M${[...P, end].map((p) => p.join(' ')).join('L')}" class="line"/>${green ? `<ellipse class="cup" cx="${end[0]}" cy="${end[1]}" rx="3.500" ry="2"/>` : ''}<path class="lpin" d="M${end.join(' ')}v-${green ? 26 : 18}l${green ? 15 : 11} ${green ? 6 : 5}-${green ? 15 : 11} ${green ? 6 : 5}"/></svg>${I.map(
      (j, q) => {
        const k = K[j];
        return `<${tap ? 'button' : 'div'} class="sh" data-ball="${N[j]}" data-j="${j}" ${tap ? `data-act="shot" data-v="${j}" data-k="shot${j}"` : 'role="img"'} style="${pc(...P[q])};--in:${G.clamp(P[q][0], 36, W - 36) - P[q][0]}px" ${j === on ? 'aria-current="true"' : ''} aria-label="Shot ${j + 1}, ${SHOT_NAMES[k]}${by?.[j] ? ', ' + esc(nameOf(r, by[j])) : ''}">${by?.[j] ? avatar(r, by[j]) : j === K.length - 1 && G.isGimme(h) ? `<i class="av given">${CHECK}</i>` : `<i class="av empty">${j + 1}</i>`}<small>${h.par === 3 && k === 'tee' ? 'Tee shot' : SHOT_NAMES[k]}</small></${tap ? 'button' : 'div'}>`;
      },
    ).join('')}${M.map((m) => `<span class="pmt" style="${pc(m.x, m.y)}">${m.name}</span>`).join('')}</div>`;
  };
  return `<div class="shots">${pane(false, 230)}${pane(true, 132)}</div>`;
}

export function altStrip(r, i) {
  const h = r.holes[i];
  const t = altTee(r, i);
  const by = altBy(r, i);
  return `<div class="spick"><h3>${r.team[t].id === 'me' ? 'You tee off' : `${esc(r.team[t].name)} tees off`}</h3>${shotStrip(r, h, by)}
  <div class="team duo2" style="--n:2">${r.team.map((p, k) => `<div class="pc ${k === t ? 'on' : ''}">${avatar(r, p.id, 'lg')}<b>${esc(p.name)}</b><small>Tees off on ${r.first === p.id || (r.first === 'me' && p.id === 'me') ? 'odd' : 'even'} holes</small></div>`).join('')}</div></div>`;
}

export const SHOT_COUNT = {
  tee: ['drive', 'drives'],
  app: ['approach', 'approaches'],
  chip: ['chip', 'chips'],
  putt: ['putt', 'putts'],
  n: ['shot', 'shots'],
};

export const shotCount = (n, k) => `${n} ${SHOT_COUNT[k][n === 1 ? 0 : 1]}`;

export function shotPicker(r, h) {
  const K = G.strokeKinds(h);
  const on = activeShot(h);
  const used = G.shotsUsed([r]);
  const final = on === K.length - 1;
  const kind = on < 0 ? 'n' : K[on] === 'mid' ? 'app' : K[on];
  const q =
    on < 0
      ? 'Every shot is in'
      : final && h.score != null
        ? 'Who holed it?'
        : `Whose ${h.par === 3 && kind === 'tee' ? 'tee shot' : K[on] === 'mid' ? 'second shot' : SHOT_NAMES[kind].toLowerCase()} did you use?`;
  const yards = (p) => holeYards(r, p.id, r.holes.indexOf(h));
  const given = final && kind === 'putt';
  const note = (p) => {
    const n = used[p.id]?.[kind] || 0;
    return kind === 'tee' && r.drives && n <= r.drives ? `${n} of ${r.drives}` : shotCount(n, kind);
  };
  return `<div class="spick"><h3>${q}</h3>${shotStrip(r, h, h.by, on)}
  <div class="team" style="--n:${r.team.length + (given ? 1 : 0)}">${r.team.map((p) => `<button data-act="by" data-v="${esc(p.id)}" data-k="by${esc(p.id)}" aria-pressed="${on >= 0 && h.by?.[on] === p.id}">${avatar(r, p.id, 'lg')}<b>${esc(p.name.split(' ')[0])}</b><span class="notes"><small>${note(p)}</small>${mixed(r) ? `<small class="from">${teeDot(teeOf(r, p.id))}${yards(p) ? `${yards(p)} yd` : esc(teeOf(r, p.id))}</small>` : ''}</span></button>`).join('')}${given ? `<button data-act="gimme" data-k="gimme" aria-pressed="${G.isGimme(h)}"><i class="av lg given">${CHECK}</i><b>Gimme</b><small>Inside 5 ft</small></button>` : ''}</div></div>`;
}

export const CHECK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 12.500l4.300 4.300 8.700-9.300"/></svg>';

// Whose shots a team used, one bar for each kind of shot
export function shotSplit(r) {
  const used = G.shotsUsed([r]);
  const gimmes = G.played(r).filter(G.isGimme).length;
  const row = ([k, l]) => {
    const P = r.team.map((p, i) => ({ p, i, n: used[p.id]?.[k] || 0 })).filter((x) => x.n);
    return P.length
      ? `<div><p><b>${l}</b><span>${G.sum(P.map((x) => x.n))}</span></p><div class="share" role="img" aria-label="${P.map((x) => `${esc(x.p.name)} ${x.n}`).join(', ')}">${P.map((x) => `<i style="flex:${x.n};background:${TEAMC[x.i]}">${x.n}</i>`).join('')}</div></div>`
      : '';
  };
  return `<div class="split"><div class="who">${r.team.map((p) => `<span>${avatar(r, p.id, 'sm')}${esc(p.name.split(' ')[0])}</span>`).join('')}</div>${[
    ['tee', 'Drives'],
    ['app', 'Approaches'],
    ['chip', 'Chips'],
    ['putt', 'Putts'],
  ]
    .map(row)
    .join(
      '',
    )}${gimmes ? `<p class="mut">${gimmes === 1 ? '1 gimme' : gimmes + ' gimmes'}, not counted as anyone’s putt</p>` : ''}</div>`;
}

export function carried(r) {
  // the round's shots, by player
  const used = G.shotsUsed([r]);
  if (!Object.keys(used).length) return '';
  const T = r.team.map((p, k) => ({ p, k, x: used[p.id] || {} }));
  const top = (f) => {
    const m = Math.max(...T.map((t) => t.x[f] || 0));
    return m ? { L: T.filter((t) => t.x[f] === m), m } : null;
  };
  const you = (L) => names(L.map((t, i) => (t.p.id === 'me' ? (i ? 'you' : 'You') : esc(t.p.name))));
  const award = ([f, l, count]) => {
    const a = top(f);
    return a
      ? `<div><span class="faces">${a.L.slice(0, 3)
          .map((t) => playerFace(r.team, t.k))
          .join('')}</span><b>${you(a.L)}</b><small>${l}, ${count(a.m)}${a.L.length > 1 ? ' each' : ''}</small></div>`
      : '';
  };
  return `<section class="band soft mid"><h2>${r.game === 'alt' ? 'Who hit what' : 'Whose shots you used'}</h2>${shotSplit(r)}${
    r.game === 'alt'
      ? ''
      : `<div class="awards">${[
          ['tee', 'Off the tee', (n) => shotCount(n, 'tee')],
          ['app', 'Into the green', (n) => shotCount(n, 'app')],
          ['chip', 'Short game', (n) => shotCount(n, 'chip')],
          ['holed', 'Holed it', (n) => `${n} hole${n === 1 ? '' : 's'}`],
        ]
          .map(award)
          .join('')}</div>`
  }</section>`;
}

export const shotsNote = (r, i, id) => {
  if (duel(r)) {
    const g = duelOff(r)?.('foe', i);
    return `<span>${g > 0 ? `They get ${g} shot${g === 1 ? '' : 's'} here` : '&nbsp;'}</span>`;
  }
  const st = r.game === 'stroke';
  const n =
    st && strokeIndexes(r)
      ? playingHandicap(
          r,
          r.team.find((p) => p.id === id),
        )
      : null;
  const g = st ? (n == null ? 0 : G.strokesOn(n, strokeIndexes(r, id), i)) : handicapBase(r)?.(id, i);
  return `<span>${g > 0 ? `${esc(nameOf(r, id))} gets ${g} shot${g === 1 ? '' : 's'} here` : g < 0 ? `${esc(nameOf(r, id))} gives ${-g} here` : r.net || n != null ? 'No shots on this hole' : '&nbsp;'}</span>`;
};

export const counts = (r, id) => {
  const p = r.team.find((p) => p.id === id);
  const off = handicapBase(r);
  return r.holes.filter((_, i) => G.bestOn(r, i, p.side || 0, off)?.who.includes(id)).length;
};

export function startShots() {
  {
    // dragging a ball to where it was hit from
    let b = null;
    const put = (p, x, y) => {
      p.x = G.clamp(x, 23, p.W - 23);
      p.y = G.clamp(y, 23, p.H - p.low);
      p.el.style.left = (p.x / p.W) * 100 + '%';
      p.el.style.top = (p.y / p.H) * 100 + '%';
      p.el.style.setProperty('--in', G.clamp(p.x, 36, p.W - 36) - p.x + 'px');
    };
    const map = (p) => [(p.x - p.m[1]) / p.m[0], (p.y - p.m[2]) / p.m[0]];
    main.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.sh');
      if (!el || !e.isPrimary || e.button) return;
      const pane = el.closest('.strack');
      const d = pane.dataset;
      const k = pane.getBoundingClientRect();
      b = {
        el,
        pane,
        id: e.pointerId,
        W: +d.w,
        H: +d.h,
        low: +d.low,
        m: d.m.split(',').map(Number),
        pin: d.pin.split(',').map(Number),
        k: d.w / k.width,
        sx: e.clientX,
        sy: e.clientY,
        x0: (parseFloat(el.style.left) / 100) * d.w,
        y0: (parseFloat(el.style.top) / 100) * d.h,
        on: false,
      };
    });
    addEventListener('pointermove', (e) => {
      if (!b || e.pointerId !== b.id) return;
      const dx = e.clientX - b.sx;
      const dy = e.clientY - b.sy;
      if (!b.on) {
        if (Math.hypot(dx, dy) < 6) return;
        b.on = state.drag = true;
        b.el.classList.add('moving');
        b.el.setPointerCapture?.(b.id);
      }
      put(b, b.x0 + dx * b.k, b.y0 + dy * b.k);
      const pts = [...b.pane.querySelectorAll('.sh')].map((s) => [
        (parseFloat(s.style.left) / 100) * b.W,
        (parseFloat(s.style.top) / 100) * b.H,
      ]);
      $('.line', b.pane).setAttribute(
        'd',
        'M' + [...pts.map((p) => p.join(' ')), b.pane.dataset.end.replace(',', ' ')].join('L'),
      );
      if (b.pane.dataset.real) {
        const [x, y] = map(b);
        const far = Math.hypot(x - b.pin[0], y - b.pin[1]);
        $('small', b.el).textContent = b.pane.classList.contains('close')
          ? `${Math.round(far * 1.5)} ft`
          : `${Math.round(far / 2)} yd`;
      }
    });
    const drop = (e) => {
      if (!b || e.pointerId !== b.id) return;
      const p = b;
      b = null;
      if (!p.on) return;
      state.drag = false;
      if (e.type === 'pointercancel') return render();
      state.dropped = Date.now();
      const at = map(p).map(Math.round);
      const key = p.el.dataset.ball;
      if (!profile().dragged) setProfile({ dragged: true });
      if (p.el.dataset.act) state.shot = +p.el.dataset.j;
      setHole((h) => {
        h.at = { ...h.at, [key]: at };
      });
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  }
}
