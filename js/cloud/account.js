// Signing in, signing out and deleting an account.
import { PUBLIC_KEY, URL_BASE, load, rpc, save, sb, uid, user } from './client.js';
import { clearPhotos } from './photos.js';

const ENTER = {
  invalid_credentials: 'That email and password don’t match.',
  user_already_exists: 'You already have an account. Go back and log in.',
  email_exists: 'You already have an account. Go back and log in.',
  weak_password: 'Choose a longer password.',
  email_address_invalid: 'Check the email address.',
  validation_failed: 'Check the email address.',
  email_not_confirmed: 'Open the link in your confirmation email first, then log in.',
  email_address_not_authorized: 'New accounts aren’t open yet. Try again soon.',
  signup_disabled: 'New accounts aren’t open yet. Try again soon.',
  over_email_send_rate_limit: 'New accounts are busy right now. Try again in an hour.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
};

const TEXT = {
  otp_expired: 'That code isn’t right, or it’s too old. Check it or send a new one.',
  over_sms_send_rate_limit: 'Wait a minute before asking for another code.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
  sms_send_failed: 'We couldn’t text that number. Check it and try again.',
  validation_failed: 'Check the phone number.',
  phone_provider_disabled: 'Text sign-in isn’t on yet. Try again soon.',
};

const OFFLINE = 'Can’t connect. Check your signal and try again.';
const caught = (request) => request.catch((error) => ({ error }));

const explainText = (error) => {
  if (TEXT[error.code]) return TEXT[error.code];
  if (error.status === 429) return TEXT.over_sms_send_rate_limit;
  return error.status >= 400 && error.status < 500 ? 'That didn’t work. Check it and try again.' : OFFLINE;
};

const readablePhone = (phone) => '+' + phone.replace(/^1(\d{3})(\d{3})(\d{4})$/, '1 $1-$2-$3');

/** What the account was made with: an email address, or a phone number. */
export const email = user?.email || (user?.phone ? readablePhone(user.phone) : '');

/** Logs in, or makes an account with an invite code. Returns a message to show, or nothing when it worked. */
export async function enter(isNew, address, password, invite) {
  const details = { email: address, password };
  const { data, error } = await caught(
    isNew ? sb.auth.signUp({ ...details, options: { data: { invite } } }) : sb.auth.signInWithPassword(details),
  );
  // The database turns away a wrong code, which arrives here as a failure to save the account
  if (isNew && error?.status === 500) return 'That invite code isn’t right.';
  if (error) return ENTER[error.code] || (error.status >= 400 ? 'That didn’t work. Try again.' : OFFLINE);
  if (!data.session) return 'Check your email to confirm your account, then log in.';
}

// Text sign-in appears by itself once it is switched on in Supabase; until then the app asks for an email and password
export const textSignIn = { on: load('golf.texts', false) };

export async function checkTextSignIn() {
  const settings = await fetch(`${URL_BASE}/auth/v1/settings`, { headers: { apikey: PUBLIC_KEY } })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (settings) save('golf.texts', (textSignIn.on = !!settings.external?.phone));
}

/** Both return a message to show, or nothing when it worked. */
export async function textCode(phone) {
  const { error } = await caught(sb.auth.signInWithOtp({ phone }));
  if (error) return explainText(error);
}
export async function useTextCode(phone, token) {
  const { error } = await caught(sb.auth.verifyOtp({ phone, token, type: 'sms' }));
  if (error) return explainText(error);
}

// Scores that haven't been sent yet stay on the phone for the next time this person logs in
const forget = () =>
  ['golf.cache.', 'golf.lobby.', 'golf.club.', 'golf.topost.'].forEach((key) => save(key + uid, null));

export async function signOut() {
  forget();
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  location.reload();
}

export async function deleteAccount() {
  await clearPhotos();
  await rpc('delete_me');
  save('golf.pending.' + uid, null);
  save('golf.live.' + uid, null);
  await signOut();
}

/** Signing out on another tab, or a session ending, signs this one out too. */
export const watchSession = () =>
  sb.auth.onAuthStateChange((event) => {
    if (event !== 'SIGNED_OUT') return;
    forget();
    location.reload();
  });
