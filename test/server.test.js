const test = require('node:test');
const assert = require('node:assert');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('../src/server');
const { writeConnection } = require('../src/connection');

let nextPort = 47390;
async function withServer(fn) {
  const events = [];
  const s = await startServer({ token: 't0k', onEvent: e => { events.push(e); return { id: 'x' }; }, ports: [nextPort++, nextPort++] });
  try { await fn(s, events); } finally { s.server.closeAllConnections(); s.server.close(); }
}

test('server rejects a bad token and accepts events', () => withServer(async ({ port }, events) => {
  const post = (token, body) => fetch(`http://127.0.0.1:${port}/v1/events`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  assert.strictEqual((await post('nope', { key: 'k', level: 'done' })).status, 401);
  assert.strictEqual((await post('t0k', { key: 'k' })).status, 400);
  assert.deepStrictEqual(await (await post('t0k', { key: 'k', level: 'done' })).json(), { ok: true, threadId: 'x' });
  assert.strictEqual(events.length, 1);
}));

test('long-poll delivers commands', () => withServer(async ({ port, sendCommand }) => {
  const poll = fetch(`http://127.0.0.1:${port}/v1/commands?client=extension`, { headers: { authorization: 'Bearer t0k' } }).then(r => r.json());
  setTimeout(() => sendCommand('extension', { type: 'focus-tab', tabId: 7 }), 50);
  assert.deepStrictEqual(await poll, [{ type: 'focus-tab', tabId: 7 }]);
}));

test('threads watch reports start, output and exit end to end', () => withServer(async ({ port }, events) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-test-'));
  writeConnection(home, { port, token: 't0k' });
  const cli = path.join(__dirname, '..', 'cli', 'threads.js');
  const code = await new Promise(res => execFile(process.execPath,
    [cli, 'watch', '--title', 'demo', '--', 'sh', '-c', 'echo "2 failed"; exit 3'],
    { env: { ...process.env, THREADS_HOME: home, THREADS_NO_PTY: '1' } }, e => res(e ? e.code : 0)));
  assert.strictEqual(code, 3);
  assert.deepStrictEqual(events.map(e => `${e.kind}:${e.level}`), ['start:info', 'tests:failed', 'exit:failed']);
  assert.ok(events.every(e => e.title === 'demo' && e.key === events[0].key));
}));
