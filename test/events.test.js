const test = require('node:test');
const assert = require('node:assert');
const { applyEvent, inQuietHours, GROUP_MS } = require('../src/events');
const { newThread } = require('../src/threads');

const ev = (o = {}) => ({ key: 'k', title: 'build', source: 'terminal', kind: 'exit', level: 'done', message: 'ok', create: true, ...o });

test('creates a thread only when asked', () => {
  const threads = [];
  assert.strictEqual(applyEvent(threads, ev({ create: false }), {}, 0, newThread).thread, null);
  const { thread, bell } = applyEvent(threads, ev(), {}, 0, newThread);
  assert.strictEqual(thread.key, 'k');
  assert.deepStrictEqual(bell, { level: 'done', silent: false });
});

test('info is recorded but never rings', () => {
  const threads = [];
  const { thread, bell } = applyEvent(threads, ev({ level: 'info' }), {}, 0, newThread);
  assert.strictEqual(bell, null);
  assert.strictEqual(thread.events.length, 1);
});

test('a burst of events gives one bell', () => {
  const threads = [];
  assert.ok(applyEvent(threads, ev({ level: 'failed' }), {}, 0, newThread).bell);
  assert.strictEqual(applyEvent(threads, ev({ level: 'failed' }), {}, GROUP_MS - 1, newThread).bell, null);
  assert.ok(applyEvent(threads, ev({ level: 'failed' }), {}, GROUP_MS * 3, newThread).bell);
});

test('needs-you moves the thread to waiting; muted kinds stay silent', () => {
  const threads = [];
  const { thread } = applyEvent(threads, ev({ level: 'needs-you', kind: 'prompt' }), {}, 0, newThread);
  assert.strictEqual(thread.state, 'waiting');
  thread.mute = ['errors'];
  assert.strictEqual(applyEvent(threads, ev({ level: 'failed', kind: 'errors' }), {}, 60_000, newThread).bell, null);
});

test('quiet hours wrap past midnight and make the bell silent', () => {
  const q = { start: '22:00', end: '08:00' };
  assert.ok(inQuietHours(q, new Date(2026, 0, 1, 23, 30)));
  assert.ok(inQuietHours(q, new Date(2026, 0, 1, 7, 59)));
  assert.ok(!inQuietHours(q, new Date(2026, 0, 1, 12, 0)));
  const at = new Date(2026, 0, 1, 23, 0).getTime();
  assert.strictEqual(applyEvent([], ev(), { quietHours: q }, at, newThread).bell.silent, true);
});

test('watcher states apply until the user picks one by hand', () => {
  const threads = [];
  const { thread } = applyEvent(threads, ev({ level: 'needs-you', state: 'waiting' }), {}, 0, newThread);
  assert.strictEqual(thread.state, 'waiting');
  assert.ok(thread.rungAt !== null);
  applyEvent(threads, ev({ level: 'info', state: 'running' }), {}, 20_000, newThread);
  assert.strictEqual(thread.state, 'running');
  assert.strictEqual(thread.rungAt, null, 'moving on clears the needs-you highlight');
  thread.state = 'parked';
  thread.stateLocked = true;
  applyEvent(threads, ev({ level: 'done', state: 'done' }), {}, 40_000, newThread);
  assert.strictEqual(thread.state, 'parked');
  assert.strictEqual(thread.autoState, 'done');
});

test('done events ring but do not leave a red highlight', () => {
  const threads = [];
  const { thread, bell } = applyEvent(threads, ev({ level: 'done', state: 'done' }), {}, 0, newThread);
  assert.ok(bell);
  assert.strictEqual(thread.rungAt == null, true);
  assert.strictEqual(thread.state, 'done');
});
