// Rounds other people have set up and are waiting to start, so joining one is a tap on the front page.
import { rpc, uid } from './cloud/client.js';
import { $, dialog } from './dom.js';
import { esc } from './draw.js';
import { nameNumber, pictureBadge, validPicture } from './pictures.js';
import { refresh, view } from './screen.js';
import { openSheet, sheetHeader } from './sheets.js';
import { GAMES, TEAMC, liveRound, state } from './state.js';
import { cleanText, wholeWithin } from './validate.js';

const ASK_EVERY = 6000;

let open = [];
let asking = false;

const clean = (r) => ({
  code: String(r.code).replace(/[^A-Z0-9]/g, ''),
  game: GAMES[r.game] || GAMES.stroke,
  course: cleanText(r.course, 80),
  holes: wholeWithin(r.holes, 1, 18),
  nine: r.nine === 'front' || r.nine === 'back' ? r.nine : null,
  host: cleanText(r.host, 24) || 'Player',
  pic: validPicture(r.pic),
  players: (r.players || []).map((name) => cleanText(name, 24)),
  taken: r.taken === true,
});

const roundRow = (r) => {
  const length = r.nine ? `${r.nine} 9` : `${r.holes} holes`;
  const others = r.players.length ? `<small>With ${esc(new Intl.ListFormat('en').format(r.players))}</small>` : '';
  const face = pictureBadge(r.pic, r.host, 0, TEAMC[nameNumber(r.host) % TEAMC.length]);
  const act = r.taken
    ? '<span class="val">Full</span>'
    : `<button class="btn go" data-act="joinround" data-v="${r.code}" data-k="join${r.code}" aria-label="Join ${esc(r.host)}’s round">Join</button>`;
  return `<div class="item">${face}<span class="grow"><b>${esc(r.host)}’s round</b><small>${r.game}, ${length}</small><small>${esc(r.course)}</small>${others}</span>${act}</div>`;
};

const list = () =>
  open.length
    ? `<div class="group">${open.map(roundRow).join('')}</div>`
    : '<p class="state">No open rounds right now.<br>When a friend starts a live round, it shows here.</p>';

/** What the button on the front page says. */
export function joinLabel() {
  const free = open.filter((r) => !r.taken);
  if (free.length === 1) return `Join ${esc(free[0].host)}’s round`;
  return free.length ? `Join a round, ${free.length} open` : 'Join a friend’s round';
}

export function joinSheet(message = '') {
  openSheet(
    `${sheetHeader('<span></span>', 'Join a round', '<button class="tbtn strong" data-act="close">Close</button>')}<div class="sheet" id="openrounds"><div>${list()}</div><p id="jerr" class="foot2 mid" role="alert">${esc(message)}</p></div>`,
  );
  dialog.classList.add('short');
  pullOpenRounds();
}

export async function pullOpenRounds() {
  const sheet = dialog.open && $('#openrounds');
  const wanted = sheet || (view() === 'home' && !liveRound() && !state.lobby);
  if (!uid || asking || !wanted || document.hidden) return;
  asking = true;
  try {
    const was = JSON.stringify(open);
    open = ((await rpc('open_rounds')) || []).map(clean);
    if (JSON.stringify(open) === was) return;
    const shown = $('#openrounds > div');
    if (shown) shown.innerHTML = list();
    if (view() === 'home') refresh();
  } catch {
    // no signal; the next look will try again
  } finally {
    asking = false;
  }
}

export function startOpenRounds() {
  setInterval(pullOpenRounds, ASK_EVERY);
  document.addEventListener('visibilitychange', pullOpenRounds);
  addEventListener('hashchange', () => setTimeout(pullOpenRounds));
  pullOpenRounds();
}
