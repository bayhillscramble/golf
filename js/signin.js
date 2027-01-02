import { enter, textCode, textSignIn, useTextCode } from './cloud/account.js';
import { load, save } from './cloud/client.js';
import { $ } from './dom.js';
import { esc } from './draw.js';
import { render } from './screen.js';
import { state } from './state.js';

// Signing in
export const parsePhone = (v) => {
  const d = v.replace(/\D/g, '');
  return v.trim()[0] === '+'
    ? d.length >= 8 && d.length <= 15
      ? '+' + d
      : null
    : d.length === 10
      ? '+1' + d
      : d.length === 11 && d[0] === '1'
        ? '+' + d
        : null;
}; // US and Canada unless it starts with +

export const readablePhone = (p) => p.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');

export function signIn() {
  const page = (id, h, p, body, go, swap) =>
    `<section class="auth"><div class="shot"></div><form id="${id}" novalidate><h1 class="mark"><img src="img/mark.svg" alt="" width="108" height="108"><span>Bay Hill<br>Scramble</span></h1><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}<div class="wf">${body}</div><p id="welerr" role="alert"></p><button class="btn go" id="ago">${go}</button>${swap}</form></section>`;
  if (textSignIn.on) {
    return state.texted
      ? page(
          'codef',
          'Enter your code',
          `Sent to ${esc(readablePhone(state.texted))}`,
          '<label for="ac">Code<input id="ac" class="otp" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code"></label>',
          'Sign in',
          '<button type="button" class="swap" data-act="resend">Send a new code</button><button type="button" class="swap" data-act="renumber">Use a different number</button>',
        )
      : page(
          'phonef',
          'Sign in',
          load('golf.join', null) ? 'Then you’ll join the round.' : '',
          `<label for="at">Mobile number<input id="at" type="tel" inputmode="tel" maxlength="24" autocomplete="tel" value="${esc(state.typed)}"></label>`,
          'Text me a code',
          '',
        );
  }
  const inv = load('golf.join', null);
  const make = state.door === 'new';
  if (!state.door)
    return `<section class="auth"><div class="shot"></div><div class="doors"><h1 class="mark"><img src="img/mark.svg" alt="" width="108" height="108"><span>Bay Hill<br>Scramble</span></h1>${inv ? '<p>You’re invited to a round.</p>' : ''}<button class="btn go" data-act="door" data-v="new">Create account</button><button class="btn glass" data-act="door" data-v="in">Log in</button></div></section>`;
  return `<section class="auth in ${make ? 'join' : ''}"><div class="shot"></div><button type="button" class="doorback" data-act="door" data-v=""><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>Back</button><form id="authf" novalidate><h1>${make ? 'Create account' : 'Log in'}</h1><div class="wf"><label for="ae">Email<input id="ae" type="email" inputmode="email" maxlength="200" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(state.typedE || '')}"></label><label for="ap">Password<input id="ap" type="password" maxlength="72" ${make ? 'placeholder="At least 8 characters" ' : ''}autocomplete="${make ? 'new-password' : 'current-password'}"></label>${make ? '<label for="ai">Invite code<input id="ai" maxlength="30" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="From whoever invited you"></label>' : ''}</div><p id="welerr" role="alert"></p><button class="btn go" id="ago">${make ? 'Create account' : 'Log in'}</button></form></section>`;
}

export const whileWorking = async (label, f) => {
  const b = $('#ago');
  const t = b.textContent;
  $('#welerr').textContent = '';
  b.disabled = true;
  b.textContent = label;
  const bad = await f();
  if (b.isConnected) {
    b.disabled = false;
    b.textContent = t;
  }
  if (bad && $('#welerr')) $('#welerr').textContent = bad;
  return !bad;
};

export async function sendCode() {
  const n = parsePhone($('#at').value);
  state.typed = $('#at').value;
  if (!n) return void ($('#welerr').textContent = 'Enter your mobile number, area code first.');
  if (await whileWorking('Sending', () => textCode(n))) {
    state.texted = n;
    render();
    $('#ac').focus();
  }
}

export async function useCode() {
  const v = $('#ac').value.replace(/\D/g, '');
  if (v.length !== 6) return void ($('#welerr').textContent = 'The code has six numbers.');
  if ($('#ago').disabled) return;
  if (await whileWorking('One moment', () => useTextCode(state.texted, v))) location.reload();
}

export async function submitLogin() {
  const e = $('#ae').value.trim();
  const p = $('#ap').value;
  const say = (t) => {
    $('#welerr').textContent = t;
  };
  const b = $('#ago');
  const t = b.textContent;
  if (!/^\S+@\S+\.\S+$/.test(e)) return say('Enter your email address.');
  const make = state.door === 'new';
  if (make ? p.length < 8 : !p)
    return say(make ? 'Use at least 8 characters for your password.' : 'Enter your password.');
  const invite = make ? $('#ai').value.trim() : '';
  if (make && !invite) return say('Enter your invite code.');
  say('');
  b.disabled = true;
  b.textContent = 'One moment';
  const bad = await enter(make, e, p, invite);
  if (!bad) {
    save('golf.known', true);
    return location.reload();
  }
  b.disabled = false;
  b.textContent = t;
  say(bad);
}
