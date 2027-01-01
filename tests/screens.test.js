// Every screen at one phone size. node tests/screens.test.js <full|safari|phone> [only screens matching this]
const { suite, addPlayers } = require('./support/app.js');
const { seed, lives } = require('./support/data.js');
const layout = require('./support/layout.js');

const SIZES = {
  full: { size: [402, 874], inset: [62, 34] },
  safari: { size: [402, 690] },
  phone: { size: [402, 713] },
};
const [, , size = 'full', only] = process.argv;
const PAGES_AT_ONCE = 4;

const press = (act, value) => `[data-act=${act}][data-v="${value}"]`;
const friends = [
  ['Saj', 14],
  ['Laurie', 21.6],
  ['Noah', 11],
];
const team = (page) => addPlayers(page, friends);
const partner = (page) => addPlayers(page, friends.slice(0, 1));

// Two rounds with only a hole or two each: what insights look like at the start
const justStarted = Object.fromEntries(
  Object.entries(seed)
    .filter(([key]) => !/rounds\/r[^136]$/.test(key))
    .map(([key, value]) => {
      const k = /rounds\/r(\d)$/.exec(key)?.[1];
      if (!k) return [key, value];
      const mates = [value.team[0], k === '6' ? { id: 'ric', name: 'Rich' } : value.team[1]];
      const holes = value.holes.map((h, i) =>
        i < (k === '1' ? 1 : 2)
          ? { ...h, by: h.by.map((_, j) => mates[j % 2].id) }
          : { par: h.par, score: null, putts: null, pen: 0, tee: null, app: null, dist: null },
      );
      return [key, { ...value, team: mates, holes }];
    }),
);

// name, page, { live: [game, how far], do: what to press or run first, docs }
const screens = [
  ['home', 'home'],
  ['home-live', 'home', { live: ['solo'] }],
  ['home-new', 'home', { docs: justStarted }],
  ['settings', 'home', { do: ['[data-act=settings]'] }],
  ['tees', 'home', { do: ['[data-act=settings]', 'dialog [data-act=course1] >> nth=0'] }],
  ['picture', 'home', { do: ['.mypic'] }],
  ['join', 'home', { do: ['[data-act=joins]'] }],
  ['clubhouse', 'club'],
  ['expected', 'expected'],
  ['weather', 'expected', { do: ['#wxp'] }],
  ['rounds', 'rounds'],
  ['past-round', 'rounds', { do: ['text=Add a past round'] }],
  ['ghin', 'round-r0', { do: ['[data-act=ghin]'] }],
  ['setup-solo', 'play', { do: [press('game', 'solo')] }],
  ['setup-stroke', 'play', { do: [press('game', 'solo'), press('group', 1), team] }],
  ['setup-scramble', 'play', { do: [press('game', 'scramble'), team] }],
  ['setup-two-teams', 'play', { do: [press('game', 'scramble'), press('vs', 1), team] }],
  ['setup-best', 'play', { do: [press('game', 'best'), team] }],
  ['setup-alt', 'play', { do: [press('game', 'alt'), partner] }],
  ['setup-live', 'play', { do: [press('game', 'best'), press('phones', 'all')] }],
  ['setup-empty', 'play', { do: [press('game', 'scramble')] }],
  ['add-player', 'play', { do: [press('game', 'scramble'), '[data-act=newmate]'] }],
  ['hole-partner', 'play', { live: ['best', 'mid'], do: ['.whos button >> nth=2'] }],
  ['hole-partner-big', 'play', { live: ['best', 'big'], do: ['.whos button >> nth=2'] }],
  ['hole-other-player', 'play', { live: ['stroke', 'mid'], do: ['.whos button >> nth=2'] }],
  ['player-card', 'play', { live: ['stroke', 'mid'], do: ['text=Scorecard', '.lead .item >> nth=1'] }],
  ['insights-duel', 'insights'],
  ['insights-by-round', 'insights', { docs: justStarted, do: [press('insby', 'round')] }],
  ['insights-by-course', 'insights', { do: [press('insby', 'course')] }],
  ['insights-start', 'insights', { docs: justStarted }],
];
for (const game of ['solo', 'scramble', 'best', 'alt', 'stroke', 'duel']) {
  for (const how of ['new', 'mid', 'big', 'end']) screens.push([`hole-${game}-${how}`, 'play', { live: [game, how] }]);
  screens.push([`card-${game}`, 'play', { live: [game, 'mid'], do: ['text=Scorecard'] }]);
  screens.push([`penalties-${game}`, 'play', { live: [game, 'big'], do: ['[data-act=pens]'] }]);
}
for (const how of ['new', 'mid', 'big', 'end']) {
  screens.push([`their-score-${how}`, 'play', { live: ['duel', how], do: ['[data-v=foe]'] }]);
}
for (const id of ['r0', 'r1', 'r2', 'r3', 'r9']) {
  screens.push([`round-${id}`, `round-${id}`]);
  screens.push([`round-insights-${id}`, `round-${id}`, { do: ['[data-act=insof]'] }]);
}
for (const tab of ['shots', 'misses', 'putting', 'trend', 'team']) {
  screens.push([`insights-${tab}`, 'insights', { do: [press('tab', tab)] }]);
}
for (const metric of ['hcp', 'putts', 'gir', 'fir']) {
  screens.push([`trend-${metric}`, 'insights', { do: [(page) => page.selectOption('#metric', metric)] }]);
}

const wanted = ([name]) => !only || new RegExp(only).test(name);
const list = screens.filter(wanted);

suite(`${list.length} screens, ${size}`, async ({ open, ok, out }) => {
  let next = 0;
  const worker = async () => {
    const page = await open({ ...SIZES[size], docs: seed });
    while (next < list.length) {
      const [name, hash, { live, docs = seed, do: steps = [] } = {}] = list[next++];
      try {
        await page.restart({ ...docs, ...(live ? { 'rounds/lv': lives(live[0], live[1] || 'mid') } : {}) }, '#' + hash);
        await page.waitForSelector('main > :not(.wait)');
        await page.evaluate(() => document.fonts.ready);
        for (const step of steps) await (typeof step === 'string' ? page.click(step) : step(page));
        await page.waitForTimeout(400);
        for (const problem of await page.evaluate(layout)) ok(false, `${name}: ${problem}`);
        await page.screenshot({ path: `${out}/${size}-${name}.png` });
      } catch (error) {
        ok(false, `${name}: ${String(error).slice(0, 200)}`);
      }
    }
  };
  const signedOut = async () => {
    const doors = [['sign-front'], ['sign-up', 'text=Create account'], ['sign-in', 'text=Log in']].filter(wanted);
    if (!doors.length) return;
    const page = await open({ ...SIZES[size], signedIn: false });
    for (const [name, press] of doors) {
      await page.restart(null, '');
      await page.waitForSelector('.doors');
      if (press) await page.click(press);
      await page.waitForTimeout(400);
      for (const problem of await page.evaluate(layout)) ok(false, `${name}: ${problem}`);
      await page.screenshot({ path: `${out}/${size}-${name}.png` });
    }
  };
  await Promise.all([signedOut(), ...Array.from({ length: PAGES_AT_ONCE }, worker)]);
});
