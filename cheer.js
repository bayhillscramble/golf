// The birdie moment: shows once per score, for the right player, and always clears. node cheer.js <outdir>
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http'), { chromium } = require('playwright'), out = process.argv[2];
const src = fs.readFileSync(__dirname + '/fit.js', 'utf8'), part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const { seed, lives, pre, mock } = vm.runInNewContext(`${part('const START', 'const look')};({ seed, lives, pre, mock })`, { vm, fs, path, __dirname, Date, Math, JSON, Array, Object });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => fs.readFile(path.join(__dirname, q.url === '/' ? 'index.html' : q.url.split('?')[0]), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(q.url)] || 'text/html' }); r.end(d); })).listen(8191);
(async () => {
  const b = await chromium.launch(), errs = [], ok = (v, n) => { if (!v) errs.push(n); };
  const open = async (game, edit, still) => { const c = await b.newContext({ viewport: { width: 402, height: 874 }, reducedMotion: still ? 'reduce' : 'no-preference' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(mock); await p.goto('http://localhost:8191/'); const r = JSON.parse(JSON.stringify(lives(game, 'mid'))); edit(r.holes[6]); await p.evaluate(d => { localStorage.mockdb = d; }, JSON.stringify({ ...seed, [pre + 'rounds/lv']: r })); await p.goto('about:blank'); await p.goto('http://localhost:8191/#play'); await p.waitForSelector('#hole'); await p.click('[data-k=prev]'); return p; };
  const next = p => p.click('[data-k=fwd]'), words = p => p.evaluate(() => document.querySelector('#cheer')?.innerText.replace(/\s+/g, ' ') || ''), gone = p => p.waitForFunction(() => !document.querySelector('#cheer'), null, { timeout: 3000 }).then(() => true, () => false);
  let p = await open('solo', h => { h.score = 2; h.putts = 1; }); await next(p); ok(/Birdie Hole 7/.test(await words(p)), 'birdie'); await p.waitForTimeout(1150); await p.screenshot({ path: out + '/cheer-birdie.png' }); ok(await gone(p), 'goes away'); ok(await p.textContent('.hname h1') === 'Hole 8', 'on the next hole'); await p.click('[data-k=prev]'); await next(p); ok(!await words(p), 'only once');
  p = await open('solo', h => { h.score = 1; h.putts = 0; }); await next(p); ok(/Hole in one/.test(await words(p)), 'ace'); await p.waitForTimeout(1100); await p.screenshot({ path: out + '/cheer-ace.png' }); await p.click('#cheer'); ok(!await words(p), 'a tap skips it');
  p = await open('solo', h => { h.score = 3; h.putts = 2; }); await next(p); ok(!await words(p), 'nothing for par');
  p = await open('stroke', h => { h.score = 4; h.o = { saj: 2, lau: 'x', noa: 5 }; }); await next(p); ok(/Birdie Saj, hole 7/.test(await words(p)), 'a friend’s birdie');
  p = await open('scramble', h => { h.score = 2; }, true); await next(p); ok(/Birdie/.test(await words(p)), 'team birdie, reduced motion'); ok(await gone(p), 'goes away with reduced motion');
  console.log('celebration errors', errs); await b.close(); srv.close();
})();
