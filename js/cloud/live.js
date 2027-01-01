// Live rounds: everyone scores on their own phone and sees the others straight away.
// Scores are kept on the phone until the server has them, so a dead spot on the course loses nothing.
import { load, rpc, save, sb, uid } from './client.js';

const PENDING_KEY = 'golf.live.' + uid;
const REFUSED = ['not_allowed', 'bad_patch', '23514']; // trying again won't help

/** Set by the app: onchange(gameId, game or null) and onmove() when someone changes hole. */
export const Live = { onchange() {}, onmove() {}, at: {} };

let gameId = null;
let channel = null;
let myHole = null;

// ---- Reading the round
let asked = 0;
let shown = 0;
let soon;
let poll;

Live.look = async () => {
  clearTimeout(poll);
  const id = gameId;
  const turn = ++asked;
  if (!id) return;
  let wait = 15000;
  if (document.visibilityState !== 'hidden') {
    const [game, players, holes] = await Promise.all([
      sb.from('games').select('*').eq('id', id).maybeSingle(),
      sb.from('players').select('*').eq('game_id', id).order('joined_at'),
      sb.from('holes').select('ball,hole,data').eq('game_id', id),
    ]);
    if (id !== gameId || turn < shown) return; // a slow, older answer never replaces a newer one
    if (!game.error && !players.error && !holes.error) {
      shown = turn;
      Live.onchange(id, game.data && { ...game.data, players: players.data, holes: holes.data });
      if (game.data?.status === 'lobby') wait = 4000;
    }
  }
  clearTimeout(poll);
  poll = setTimeout(Live.look, wait);
};

const nudge = () => {
  clearTimeout(soon);
  soon = setTimeout(Live.look, 150);
};

// Which hole each phone is on. The last known hole stays when a phone locks
function readPositions() {
  const before = JSON.stringify(Live.at);
  for (const [player, entries] of Object.entries(channel?.presenceState() || {})) {
    const hole = entries.at(-1)?.hole;
    if (player !== uid && Number.isInteger(hole) && hole >= 0 && hole < 18) Live.at[player] = hole;
  }
  if (JSON.stringify(Live.at) !== before) Live.onmove();
}

Live.watch = (id) => {
  if (id === gameId) return;
  gameId = id;
  if (channel) sb.removeChannel(channel);
  channel = null;
  if (!id) return;
  Live.at = {};
  channel = sb.channel('game-' + id, { config: { presence: { key: uid } } });
  channel.on('presence', { event: 'sync' }, readPositions);
  const tables = { games: 'id', players: 'game_id', holes: 'game_id' };
  for (const [table, column] of Object.entries(tables)) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `${column}=eq.${id}` }, nudge);
  }
  channel.subscribe((status) => {
    if (status !== 'SUBSCRIBED') return;
    nudge();
    if (myHole != null) channel.track({ hole: myHole });
  });
  Live.look();
};

Live.here = (hole) => {
  if (hole === myHole) return;
  myHole = hole;
  if (channel?.state === 'joined') channel.track({ hole });
};

// ---- The lobby
Live.create = (setup, name, hcp) => rpc('create_game', { setup, name, hcp });
Live.join = (code, name, hcp) => rpc('join_game', { code, name, hcp });
Live.leave = (game) => rpc('leave_game', { game });
Live.side = (game, player, side) => rpc('set_side', { game, player, side }).finally(nudge);
Live.start = (game, first) => rpc('start_game', { game, first }).finally(nudge);
Live.tee = (game, tee, player) => rpc('set_tee', { game, tee, ...(player ? { player } : {}) }).finally(nudge);

// ---- Sending scores
const pending = load(PENDING_KEY, {}); // 'game/hole' or 'game/hole/player' -> what changed
let sending = false;
let retry;

const keyOf = (game, hole, player) => [game, hole, player].filter((x) => x != null).join('/');

/** What is still on its way for a hole. player: someone else, when this phone scores for them. */
Live.waiting = (game, hole, player) => pending[keyOf(game, hole, player)] || {};

Live.send = (game, hole, patch, player) => {
  const key = keyOf(game, hole, player);
  pending[key] = { ...pending[key], ...patch };
  save(PENDING_KEY, pending);
  push();
};

async function push() {
  if (sending) return;
  sending = true;
  clearTimeout(retry);
  let wait = 1500;
  for (const key of Object.keys(pending)) {
    const patch = pending[key];
    const [game, hole, player] = key.split('/');
    try {
      await rpc('put_hole', { game, hole: +hole, patch, ...(player ? { player } : {}) });
    } catch (error) {
      if (!REFUSED.includes(error.code)) {
        wait = 4000;
        break;
      }
    }
    if (pending[key] === patch) delete pending[key]; // it may have changed again meanwhile
  }
  sending = false;
  const left = Object.keys(pending).length;
  save(PENDING_KEY, left ? pending : null);
  if (left) retry = setTimeout(push, wait);
}

Live.begin = () => {
  push();
  const again = () => {
    push();
    Live.look();
  };
  addEventListener('online', again);
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') again();
  });
};
