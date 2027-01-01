import { $ } from './dom.js';
import { esc } from './draw.js';
import { scoreName } from './format.js';
import { holeNo } from './photo-views.js';
import { ballAt, ownBall } from './state.js';

// A birdie or better gets a moment of its own on the way to the next hole
export const cheered = new Set();

export function bestBall(r, i) {
  // the lowest ball this phone scored on the hole, as [name, score]
  const h = r.holes[i];
  const balls =
    ownBall(r) && !r.live ? r.team.map((p) => [p.id === 'me' ? '' : p.name, ballAt(h, p.id)]) : [['', h.score]];
  return balls.filter((b) => typeof b[1] === 'number').sort((a, b) => a[1] - b[1])[0];
}

export function cheer(r, i) {
  const h = r?.holes?.[i];
  const ball = h && bestBall(r, i);
  if (!ball || ball[1] >= h.par) return;
  const [name, score] = ball;
  const key = [r.id, i, name, score].join();
  if (cheered.has(key)) return;
  cheered.add(key);
  const rings = score - h.par === -1 ? [50] : [46, 54];
  const el = document.createElement('div');
  el.id = 'cheer';
  el.setAttribute('role', 'status');
  el.innerHTML = `<svg viewBox="0 0 240 200" aria-hidden="true"><clipPath id="horizon"><path d="M0 0H240V150H0Z"/></clipPath><g clip-path="url(#horizon)"><circle class="disc" cx="120" cy="92" r="84"/></g><path class="water" d="M30 160H210M58 174H182M86 188H154"/><text x="120" y="92">${score}</text>${rings.map((q) => `<circle class="ring1" cx="120" cy="92" r="${q}" pathLength="100"/>`).join('')}</svg><b>${scoreName(score, h.par)}</b><span>${name ? `${esc(name)}, h` : 'H'}ole ${holeNo(r, i)}</span>`;
  el.addEventListener('click', () => el.remove());
  setTimeout(() => el.remove(), 1860);
  $('#cheer')?.remove();
  document.body.append(el);
}
