const test = require('node:test');
const assert = require('node:assert');
const { applyEvent } = require('../src/events');
const { newThread, parseCapture } = require('../src/threads');
const { newItem, closeItem, syncThread } = require('../src/items');
const { runLine } = require('../src/start');

const setup = () => {
  const t = newThread('ship it', 0);
  const [a, b] = [newItem({ type: 'terminal', command: 'npm run dev', cwd: '/x' }, 0), newItem({ type: 'agent', cwd: '/x' }, 0)];
  t.items = [a, b];
  const threads = [t];
  const send = (item, o, at = 0) => applyEvent(threads, { key: 'watch:1', kind: 'k', message: 'm', create: true, threadId: t.id, itemId: item.id, ...o }, {}, at, newThread);
  return { t, a, b, threads, send };
};

test('events from a started terminal reach its thread and item, not a new thread', () => {
  const { t, a, b, threads, send } = setup();
  const r = send(a, { level: 'info', state: 'running' });
  assert.strictEqual(threads.length, 1);
  assert.strictEqual(r.item, a);
  assert.deepStrictEqual([a.state, b.state, t.state], ['running', null, 'running']);
});

test('the thread shows its most urgent item, and one item moving on does not hide another', () => {
  const { t, a, b, send } = setup();
  send(b, { level: 'needs-you' });
  send(a, { level: 'info', state: 'running' }, 20_000);
  assert.strictEqual(t.state, 'waiting');
  assert.ok(t.rungAt !== null, 'still highlighted for the other item');
  send(b, { level: 'info', state: 'running' }, 40_000);
  assert.deepStrictEqual([t.state, t.rungAt], ['running', null]);
});

test('a finished command leaves the thread open, for you to act on', () => {
  const { t, a, send } = setup();
  send(a, { level: 'done', state: 'done' });
  assert.deepStrictEqual([a.state, t.state], ['done', 'waiting']);
});

test('closing or removing the urgent item clears the highlight; a manual state stays', () => {
  const { t, a, send } = setup();
  send(a, { level: 'failed' });
  closeItem(t, a, 5);
  assert.deepStrictEqual([a.open, a.state, t.rungAt], [false, null, null]);
  t.stateLocked = true; t.state = 'parked';
  t.items = t.items.slice(1);
  syncThread(t);
  assert.strictEqual(t.state, 'parked');
});

test('events cannot change what an item runs', () => {
  const { a, b, send } = setup();
  send(a, { level: 'info', command: 'evil', cwd: '/evil', type: 'agent', agentSession: 'abcdefgh1234' });
  assert.deepStrictEqual([a.command, a.cwd, a.type, a.session], ['npm run dev', '/x', 'terminal', undefined]);
  send(b, { level: 'info', agentSession: "x'; rm -rf ~; '" });
  assert.strictEqual(b.session, undefined);
  send(b, { level: 'info', agentSession: '0f8fad5b-d9cb-469f-a165-70867728950e' });
  assert.strictEqual(runLine(b, { settingsPath: '/s' }), "claude --settings '/s' --resume '0f8fad5b-d9cb-469f-a165-70867728950e'");
});

test('a new tab on a reused TTY does not touch the old tab’s thread', () => {
  const threads = [];
  const ev = (title, session, create = true) => applyEvent(threads, { key: 'shell:/dev/ttys003', title, session, level: 'info', kind: 'pin', create,
    focus: { tty: '/dev/ttys003', app: { name: 'iTerm' } } }, {}, 0, newThread).thread;
  const old = ev('api', '100');
  assert.strictEqual(ev('x', '100'), old);
  assert.strictEqual(ev('website', '200', false), null);
  assert.strictEqual(old.focus.tty, undefined, 'the old tab is gone, so there is nothing to jump to');
  const fresh = ev('website', '200');
  assert.notStrictEqual(fresh, old);
  assert.deepStrictEqual(threads.map(t => t.title), ['website', 'api']);
});

test('#start takes the rest of the line', () => {
  assert.deepStrictEqual((({ title, start, idleMin }) => ({ title, start, idleMin }))(parseCapture('ship it #idle 5 #start npm run dev -- --port 3')), { title: 'ship it', start: 'npm run dev -- --port 3', idleMin: 5 });
  assert.strictEqual(parseCapture('#start make').title, 'make');
  assert.strictEqual(parseCapture('plain').start, undefined);
});

test('commands and prompts are quoted', () => {
  assert.strictEqual(runLine({ type: 'terminal', command: "echo 'hi' | cat" }), `threads run 'echo '\\''hi'\\'' | cat'`);
  assert.strictEqual(runLine({ type: 'agent', command: '--fix $(x)' }, { claude: 'c', settingsPath: '/a b' }), "c --settings '/a b' -- '--fix $(x)'");
});
