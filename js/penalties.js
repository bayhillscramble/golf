import { dialog } from './dom.js';
import { segmented } from './markup.js';
import { openSheet, sheetHeader } from './sheets.js';
import { currentRound, oneBall, state } from './state.js';

export const PENALTIES = {
  water: ['Water', 'Water'],
  ob: ['Out of bounds', 'OB'],
  lost: ['Lost ball', 'Lost ball'],
  unplay: ['Unplayable lie', 'Unplayable'],
  other: ['Other', 'Other'],
};

export const penaltiesOf = (h) => (h.pen ? h.pens || { other: h.pen } : {}); // holes scored before penalties had a type

export const penaltyShot = (h) =>
  h.par === 3 ? 'app' : h.penAt || (h.tee && h.tee !== 'hit' ? 'tee' : h.app && h.app !== 'hit' ? 'app' : 'tee'); // which shot the penalty came from

export const penaltyText = (h) => {
  const L = Object.entries(penaltiesOf(h)).filter((e) => e[1]);
  return !L.length
    ? 'None'
    : L.length === 1
      ? PENALTIES[L[0][0]][1] + (L[0][1] > 1 ? ` ×${L[0][1]}` : '')
      : L.length === 2 && L.every((e) => e[1] === 1) && L.some((e) => e[0] === 'ob') && L.some((e) => e[0] === 'water')
        ? 'Water, OB'
        : `${h.pen} strokes`;
};

export const penaltyRoom = (h) => (h.score == null ? 9 : Math.max(0, h.score - (h.putts ?? 0) - 1));

export function penaltySheet() {
  const h = currentRound().holes[state.hole];
  const P = penaltiesOf(h);
  const full = (h.pen || 0) >= penaltyRoom(h);
  openSheet(`${sheetHeader('<span></span>', 'Penalties', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><div class="group">${Object.entries(
    PENALTIES,
  )
    .map(
      ([k, [n]]) =>
        `<div class="item penr"><button class="grow" data-act="pen" data-v="${k}.1" ${full ? 'disabled' : ''} aria-label="Add ${n}"><b>${n}</b></button>${P[k] ? `<button class="pm" data-act="pen" data-v="${k}.-1" aria-label="Remove one ${n}">−</button><span class="cnt">${P[k]}</span>` : ''}<button class="pm" data-act="pen" data-v="${k}.1" ${full ? 'disabled' : ''} aria-label="Add one ${n}">+</button></div>`,
    )
    .join('')}</div>
  ${
    h.pen && h.par > 3 && !oneBall(currentRound())
      ? `<h3 class="mid gap2">Which shot?</h3>${segmented(
          'penat',
          [
            ['tee', 'Tee shot'],
            ['app', 'Approach'],
          ],
          penaltyShot(h),
          'Which shot',
        )}`
      : ''
  }
  <p class="foot2 mid">${full && h.score != null ? `That’s the most that fits a score of ${h.score}${h.putts != null ? ` with ${h.putts} putt${h.putts === 1 ? '' : 's'}` : ''}.` : 'Penalty strokes only. Your score should already include them.'}</p></div>`);
  dialog.classList.add('short');
}
