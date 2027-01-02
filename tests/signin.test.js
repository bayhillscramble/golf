// Signing in with a text message and with a password, using the real Supabase library and stand-in replies.
const { suite, ME } = require('./support/app.js');

const HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': '*',
  'x-supabase-api-version': '2024-01-01',
  'access-control-allow-headers':
    'apikey,authorization,content-type,x-client-info,x-supabase-api-version,prefer,accept-profile,content-profile,range',
};
const session = {
  access_token: `e30.${Buffer.from(JSON.stringify({ sub: ME, exp: 4e9 })).toString('base64url')}.x`,
  token_type: 'bearer',
  expires_in: 3600,
  refresh_token: 'r',
};

suite(
  'sign-in',
  async ({ open, ok, equal }) => {
    /** texts: whether text sign-in is switched on. Returns the page and what was asked of the service. */
    async function start(texts, hash = '') {
      const asked = { codes: [], busy: false };
      const reply = (route) => {
        const request = route.request();
        const url = request.url();
        const json = (status, body) => route.fulfill({ status, json: body, headers: HEADERS });
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: HEADERS });
        if (/settings/.test(url)) return json(200, { external: { phone: texts, email: true } });
        if (/\/otp/.test(url)) {
          asked.codes.push(request.postDataJSON().phone);
          return asked.busy ? json(429, { code: 'over_sms_send_rate_limit', message: 'x' }) : json(200, {});
        }
        if (/\/verify/.test(url)) {
          const right = request.postDataJSON().token === '123456';
          if (!right) return json(403, { code: 'otp_expired', message: 'x' });
          return json(200, { ...session, user: { id: ME, phone: '14075550123' } });
        }
        if (/\/token/.test(url)) {
          const right = request.postDataJSON().password === 'right-one';
          if (!right) return json(400, { code: 'invalid_credentials', message: 'x' });
          return json(200, { ...session, user: { id: ME, email: 'ann@example.com' } });
        }
        if (/\/signup/.test(url)) {
          const right = request.postDataJSON().data.invite === 'PAR-72';
          if (!right) return json(500, { code: 'unexpected_failure', message: 'x' });
          return json(422, { code: 'user_already_exists', message: 'x' });
        }
        return json(200, []);
      };
      const page = await open({ hash: 'about:blank', signedIn: false });
      await page.context().route(/supabase\.co/, reply);
      await page.restart(null, hash);
      return { page, asked };
    }
    const welcome = async (page) => {
      await page.waitForSelector('#welf');
      await page.fill('#wn', 'Ann');
      await page.click('#welf .btn');
      await page.waitForSelector('.tiles');
    };

    async function byText() {
      const { page, asked } = await start(true, '#join-ABC234');
      await page.waitForSelector('#phonef');
      await page.fill('#at', '555');
      await page.click('#ago');
      await page.waitForSelector('text=area code first');
      await page.fill('#at', '(407) 555-0123');
      await page.click('#ago');
      await page.waitForSelector('#codef');
      equal(asked.codes[0], '+14075550123', 'the number that was sent');
      equal(await page.evaluate(() => document.activeElement.id), 'ac', 'ready to type the code');
      await page.fill('#ac', '000000');
      await page.waitForSelector('text=isn’t right');
      asked.busy = true;
      await page.click('text=Send a new code');
      await page.waitForSelector('text=Wait a minute');
      asked.busy = false;
      await page.click('text=Use a different number');
      equal(await page.inputValue('#at'), '(407) 555-0123', 'keeps the number');
      await page.fill('#at', '+44 7700 900123');
      await page.click('#ago');
      await page.waitForSelector('#codef');
      equal(asked.codes.at(-1), '+447700900123', 'other countries');
      await page.fill('#ac', '123456');
      await welcome(page);
      await page.waitForSelector('dialog[open]');
      ok(await page.locator('#jerr').count(), 'the invite opens after signing in');
      await page.click('dialog [data-act=close]');
      await page.click('[data-act=settings]');
      await page.waitForSelector('text=+1 407-555-0123');
    }

    async function byPassword() {
      const { page } = await start(false);
      await page.click('text=Create account');
      await page.fill('#ae', 'ann@example.com');
      await page.fill('#ap', 'something');
      await page.click('#ago');
      await page.waitForSelector('text=Enter your invite code');
      await page.fill('#ai', 'guess');
      await page.click('#ago');
      await page.waitForSelector('text=invite code isn’t right');
      await page.fill('#ai', 'PAR-72');
      await page.click('#ago');
      await page.waitForSelector('text=already have an account');
      await page.restart(null, '');
      await page.click('text=Log in');
      equal(await page.locator('#ai').count(), 0, 'no invite code to log in');
      await page.fill('#ae', 'ann@example.com');
      await page.fill('#ap', 'wrong-one');
      await page.click('#ago');
      await page.waitForSelector('text=don’t match');
      await page.fill('#ap', 'right-one');
      await page.click('#ago');
      await welcome(page);
      await page.click('[data-act=settings]');
      await page.waitForSelector('dialog >> text=ann@example.com');
      await page.waitForTimeout(1000); // until the new name is saved; otherwise it asks first
      await page.click('dialog >> text=Log out');
      await page.waitForSelector('.doors');
      const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token|golf\.cache/.test(k)));
      equal(left.length, 0, 'nothing personal stays after signing out');
    }

    await Promise.all([byText(), byPassword()]);
  },
  { fake: false },
);
