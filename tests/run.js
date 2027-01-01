// Runs every test that needs no account, a few at a time. node tests/run.js [only files matching this]
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const AT_ONCE = 3;
const only = new RegExp(process.argv[2] || '.');
const jobs = fs
  .readdirSync(__dirname)
  .filter((file) => file.endsWith('.test.js') && !['screens.test.js', 'live.test.js'].includes(file))
  .map((file) => [file])
  .concat(['full', 'safari', 'phone'].map((size) => ['screens.test.js', size]))
  .filter((job) => only.test(job.join(' ')));

// These two need no browser, and report through Node's own test runner
const plain = (file) => ['model.test.js', 'files.test.js'].includes(file);

let failed = 0;
const run = ([file, ...rest]) =>
  new Promise((resolve) => {
    const options = { stdio: plain(file) ? 'ignore' : 'inherit' };
    spawn(process.execPath, [path.join(__dirname, file), ...rest], options).on('exit', (code) => {
      if (code) failed++;
      if (plain(file)) console.log(`${code ? 'FAIL' : 'ok  '} ${file}`);
      resolve();
    });
  });

const worker = async () => {
  while (jobs.length) await run(jobs.shift());
};
Promise.all(Array.from({ length: AT_ONCE }, worker)).then(() => {
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exitCode = failed ? 1 : 0;
});
