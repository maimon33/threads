const test = require('node:test');
const assert = require('node:assert');
const { createRunner } = require('../cli/runner');
const detectors = require('../cli/detectors');

function run(opts = {}) {
  const events = [];
  const r = createRunner({ detectors, opts, emit: e => events.push(e), now: 0 });
  return { r, events, kinds: () => events.map(e => `${e.kind}:${e.level}`) };
}

test('exit codes and signals', () => {
  const done = run(); done.r.exit({ code: 0 }, 1000); assert.strictEqual(done.events[0].state, 'done');
  for (const [res, want] of [[{ code: 0 }, 'exit:done'], [{ code: 2 }, 'exit:failed'], [{ code: null, signal: 'SIGKILL' }, 'exit:failed'], [{ code: 130 }, 'exit:info']]) {
    const { r, kinds } = run();
    r.exit(res, 65_000);
    assert.deepStrictEqual(kinds(), [want]);
  }
});

test('prompt without newline rings once output settles', () => {
  const { r, kinds } = run();
  r.feed('Connecting...\nPassword: ', 1000);
  r.tick(1200);
  assert.deepStrictEqual(kinds(), []);
  r.tick(2000);
  r.tick(3000);
  assert.deepStrictEqual(kinds(), ['prompt:needs-you']);
});

test('y/N questions and agent approval prompts', () => {
  for (const text of ['Do you want to continue? [Y/n] ', '❯ 1. Yes\n  2. No\n']) {
    const { r, kinds } = run();
    r.feed(text, 0);
    r.tick(1000);
    assert.deepStrictEqual(kinds(), ['prompt:needs-you'], text);
  }
});

test('--match patterns, plain and regex', () => {
  const { r, kinds } = run({ match: ['deploy complete', '/ERR\\d+/'] });
  r.feed('step 1\nDeploy Complete!\ncode ERR42\n', 0);
  assert.deepStrictEqual(kinds(), ['keywords:needs-you', 'keywords:needs-you']);
});

test('errors ring at most once a minute', () => {
  const { r, kinds } = run();
  r.feed('Traceback (most recent call last)\nValueError: bad\n', 0);
  r.feed('Error: again\n', 30_000);
  r.feed('Error: later\n', 61_000);
  assert.deepStrictEqual(kinds(), ['errors:failed', 'errors:failed']);
});

test('test summaries', () => {
  const { r, kinds } = run();
  r.feed('Tests: 3 failed, 10 passed\n', 0);
  const ok = run();
  ok.r.feed('test result: ok. 5 passed; 0 failed\n', 0);
  assert.deepStrictEqual(kinds(), ['tests:failed']);
  assert.deepStrictEqual(ok.kinds(), ['tests:done']);
});

test('silence, stalled progress, CPU and memory', () => {
  const { r, kinds } = run({ silence: 10, maxMem: 100 });
  r.feed('downloading 42%\r', 0);
  r.tick(11_000);
  r.tick(61_000, { cpu: 99, rssMB: 50 });
  r.tick(122_000, { cpu: 99, rssMB: 200 });
  assert.deepStrictEqual(kinds().sort(), ['progress:needs-you', 'resources:needs-you', 'resources:needs-you', 'silence:needs-you'].sort());
});
