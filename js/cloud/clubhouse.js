// The Clubhouse: rounds people chose to share. Every rule about who sees what lives in these database functions.
import { rpc } from './client.js';

export const club = {
  feed: (before = null, lim = 30) => rpc('club_feed', { before, lim }),
  mine: () => rpc('club_mine'),
  post: (round) => rpc('club_post', round),
  unpost: (round) => rpc('club_unpost', { round }),
  cheer: (post, yes) => rpc('club_cheer', { post, yes }),
  report: (post) => rpc('club_report', { post }),
};

// When the app was last opened: one time per person, which only the owner can read
const SEEN_EVERY = 5 * 60 * 1000;
let seenAt = 0;

function seen() {
  if (document.visibilityState !== 'visible' || Date.now() - seenAt < SEEN_EVERY) return;
  seenAt = Date.now();
  rpc('seen_now').catch(() => (seenAt = 0));
}

export function noteVisits() {
  seen();
  document.addEventListener('visibilitychange', seen);
}
