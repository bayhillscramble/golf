// The connection to Supabase, and the helpers every part of the account code shares.
// The key is the public one. What each person can reach is decided by the database's rules (supabase/schema.sql).

const REF = 'vzaesavrikstsxwtarcf';
const KEY = 'sb_publishable_Wj3izglV-v8JPGrhTddbLQ_48bpo0ad';

export const URL_BASE = `https://${REF}.supabase.co`;
export const PUBLIC_KEY = KEY;
export const sb = window.supabase.createClient(URL_BASE, KEY);

export const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

/** Returns false when the phone has no room left or storage is blocked. */
export const save = (key, value) => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

// Read straight from storage, so the app opens without a signal
export const user = load(`sb-${REF}-auth-token`, null)?.user || null;
export const uid = user?.id || null;

/** Errors the app can explain carry a short code; anything else counts as being offline. */
export const fail = (error) => {
  const known = error.message && /^[a-z_]+$/.test(error.message);
  throw { code: known ? error.message : error.code || 'offline', status: error.status };
};

export const unwrap = ({ data, error }) => {
  if (error) fail(error);
  return data;
};

export const rpc = async (name, args) => unwrap(await sb.rpc(name, args));
