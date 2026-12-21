const test = require('node:test');
const assert = require('node:assert');
const { parseCapture, newThread, checkBells, needsAttention } = require('../src/threads');

test('parseCapture pulls tags out of the title', () => {
  assert.deepStrictEqual(parseCapture('deploy staging #pid 4242 #idle 5'),
    { title: 'deploy staging', pid: 4242, url: null, idleMin: 5 });
});

test('a pinned pid starts as waiting, plain capture as running', () => {
  assert.strictEqual(newThread('build #pid 1').state, 'waiting');
  assert.strictEqual(newThread('think about X').state, 'running');
});

test('bell rings once when a watched process exits', () => {
  const t = newThread('build #pid 99', 0);
  const rings = checkBells([t], 1000, () => false);
  assert.strictEqual(rings[0].reason, 'process finished');
  assert.strictEqual(t.state, 'running');
  assert.strictEqual(checkBells([t], 2000, () => false).length, 0);
  assert.strictEqual(needsAttention([t]), 1);
});

test('bell rings for idle running thread, not for parked', () => {
  const run = newThread('a #idle 1', 0);
  const park = { ...newThread('b #idle 1', 0), state: 'parked' };
  assert.strictEqual(checkBells([run, park], 30_000).length, 0);
  const rings = checkBells([run, park], 61_000);
  assert.deepStrictEqual(rings.map(r => r.t.title), ['a']);
});
