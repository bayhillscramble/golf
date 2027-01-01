// Opens the app in a phone-sized browser against the stand-in server, and collects everything that goes wrong.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '../..');
const FAKE = path.join(__dirname, 'fake-supabase.js');
const ME = '11111111-1111-4111-8111-111111111111';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function serve(fake, served) {
  const server = http.createServer((request, response) => {
    const name = request.url.split('?')[0];
    const file = fake && name === '/vendor/supabase.js' ? FAKE : path.join(ROOT, name === '/' ? 'index.html' : name);
    fs.readFile(file, (error, found) => {
      const body = served[name] ?? found;
      response.writeHead(error ? 404 : 200, { 'content-type': TYPES[path.extname(file)] || 'text/plain' });
      response.end(body);
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

/** 61°F and 8 mph right now; 58°F, 17 mph and light rain for a round that was played. */
function weather(request) {
  const url = new URL(request.url());
  const hour = Math.floor(Date.now() / 3600e3) * 3600;
  if (url.searchParams.get('current')) {
    const current = { time: hour, interval: 900, temperature_2m: 61.4, wind_speed_10m: 8, precipitation: 0 };
    return { current };
  }
  const time = Array.from({ length: 72 }, (_, i) => hour + (i - 48) * 3600);
  const all = (value) => time.map(() => value);
  return { hourly: { time, temperature_2m: all(58), wind_speed_10m: all(17), precipitation: all(0.5) } };
}

/**
 * Runs one test file. The test gets { open, ok, equal, out, url, served }:
 *   open({ docs, posts, hash, size, inset, signedIn, ...context }) -> a page, with page.restart(docs, hash)
 */
async function suite(name, test, { fake = true } = {}) {
  const problems = [];
  const out = process.env.SHOTS || path.join(__dirname, '../.shots');
  fs.mkdirSync(out, { recursive: true });
  const served = {}; // path -> what the server sends instead of the file
  const server = await serve(fake, served);
  const url = `http://localhost:${server.address().port}/`;
  const proxy = !fake && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined;
  const browser = await chromium.launch({ proxy });
  const ok = (value, what) => value || problems.push(what);
  const equal = (got, want, what) => ok(String(got) === String(want), `${what}: ${got}, not ${want}`);

  async function open(options = {}) {
    const {
      docs,
      posts,
      golfers,
      hash = '#home',
      size = [402, 874],
      inset = [0, 0],
      signedIn = true,
      ...rest
    } = options;
    const context = await browser.newContext({
      viewport: { width: size[0], height: size[1] },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
      ...rest,
    });
    if (fake) {
      const session = signedIn
        ? JSON.stringify({ access_token: 'x', user: { id: ME, email: 'cam@example.com' } })
        : null;
      await context.addInitScript(
        ([docs, posts, golfers, session]) => {
          try {
            if (docs) localStorage.docs ||= docs;
            if (posts) localStorage.posts ||= posts;
            if (golfers) localStorage.golfers ||= golfers;
            if (session) localStorage['sb-vzaesavrikstsxwtarcf-auth-token'] = session;
          } catch {
            // about:blank has no storage
          }
        },
        [docs && JSON.stringify(docs), posts && JSON.stringify(posts), golfers && JSON.stringify(golfers), session],
      );
    }
    await context.route(/open-meteo\.com/, (route) =>
      page.weatherDown ? route.abort() : route.fulfill({ json: weather(route.request()) }),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', (error) => problems.push(error.stack));
    page.on('console', (m) => /Content Security Policy/.test(m.text()) && problems.push(m.text().slice(0, 300)));
    if (inset[0] || inset[1]) {
      const session = await context.newCDPSession(page);
      await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: inset[0], bottom: inset[1] } });
    }
    await page.goto(hash === 'about:blank' ? hash : url + hash);
    page.docs = () => page.evaluate(() => JSON.parse(localStorage.docs || '{}'));
    page.restart = async (docs, next = hash) => {
      if (docs) {
        await page.evaluate((d) => {
          localStorage.clear();
          localStorage.docs = d;
        }, JSON.stringify(docs));
      }
      await page.goto('about:blank');
      await page.goto(url + next);
    };
    return page;
  }

  try {
    await test({ open, ok, equal, out, url, browser, served });
  } catch (error) {
    problems.push(`stopped: ${String(error.stack || error).slice(0, 600)}`);
  }
  await browser.close();
  server.close();
  console.log(problems.length ? `FAIL ${name}\n  ${problems.slice(0, 40).join('\n  ')}` : `ok   ${name}`);
  process.exitCode = problems.length ? 1 : 0;
}

/** Steps a score or putts counter to a number, the way a thumb would. */
async function setStep(page, which, value) {
  for (let i = 0; i < 24; i++) {
    const { now, def } = await page.evaluate(
      (w) => ({ ...document.querySelector(`.step[data-s=${w}]`).dataset }),
      which,
    );
    if (now !== '' && +now === value) return;
    const at = now === '' ? +def : +now;
    const key = now === '' && value === +def ? 'set' : value > at ? 'more' : 'less';
    await page.click(`[data-k=${which}${key}]`);
  }
  throw new Error(`${which} is stuck before ${value}`);
}

/** Adds players to the round being set up. */
async function addPlayers(page, players) {
  for (const [name, handicap = ''] of players) {
    await page.click('[data-act=newmate]');
    await page.fill('#mn', name);
    await page.fill('#mh', String(handicap));
    await page.click('dialog >> text=Save');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  }
}

module.exports = { suite, setStep, addPlayers, ME };
