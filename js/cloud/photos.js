// Photos of a hole: a private bucket, with a row in the photos table saying which hole each belongs to.
import { fail, rpc, save, sb, uid, unwrap } from './client.js';

const bucket = sb.storage.from('photos');
const path = (owner, id) => `${owner}/${id}.jpg`;

export async function listPhotos() {
  const rows = unwrap(await sb.from('photos').select('*').order('created_at'));
  return rows.map((p) => ({
    id: p.id,
    user: p.user_id,
    round: p.round,
    game: p.game_id,
    hole: p.hole,
    at: Date.parse(p.created_at),
  }));
}

/** Safe to repeat: a photo that already went up, or half went up, is not an error. */
export async function putPhoto(photo, blob) {
  const { id, round, game, hole, user } = photo;
  const row = await sb.from('photos').insert({ id, round, game_id: game, hole });
  if (row.error && row.error.code !== '23505') fail(row.error);
  const options = { contentType: 'image/jpeg', cacheControl: '31536000' };
  const file = await bucket.upload(path(user, id), blob, options);
  if (file.error && !/exists/i.test(file.error.message)) fail(file.error);
}

export async function getPhoto(owner, id) {
  const { data } = await bucket.download(path(owner, id)).catch(() => ({}));
  return data || null;
}

export async function deletePhoto(owner, id) {
  unwrap(await bucket.remove([path(owner, id)]));
  unwrap(await sb.from('photos').delete().eq('id', id));
}

/** Everything this person has taken, here and on the server. */
export async function clearPhotos() {
  const rows = unwrap(await sb.from('photos').select('id').eq('user_id', uid));
  if (rows.length) unwrap(await bucket.remove(rows.map((p) => path(uid, p.id))));
  save('golf.photos.' + uid, null);
  indexedDB.deleteDatabase('golf-photos');
}

// ---- Profile pictures: an animal ('a:3'), or a small square photo
export const pictures = {
  async mine() {
    return unwrap(await sb.from('pics').select('pic').eq('user_id', uid).maybeSingle())?.pic || null;
  },
  async set(pic) {
    unwrap(await sb.from('pics').upsert({ user_id: uid, pic, updated_at: new Date().toISOString() }));
  },
  of: (game) => rpc('pics_in', { game }),
};
