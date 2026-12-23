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

test('claude-hook pins on SessionStart and rings on Notification', () => withServer(async ({ port }, events) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-test-'));
  writeConnection(home, { port, token: 't0k' });
  const cli = path.join(__dirname, '..', 'cli', 'threads.js');
  const hook = input => new Promise(res => {
    const p = execFile(process.execPath, [cli, 'claude-hook'], { env: { ...process.env, THREADS_HOME: home } }, res);
    p.stdin.end(JSON.stringify({ session_id: 's1', cwd: '/work/api', ...input }));
  });
  await hook({ hook_event_name: 'SessionStart' });
  await hook({ hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' });
  await hook({ hook_event_name: 'PostToolUse' });
  await hook({ hook_event_name: 'PreToolUse' });
  assert.deepStrictEqual(events.map(e => `${e.kind}:${e.level}:${e.state}:${e.title}`), ['pin:info:running:Claude: api', 'agent:needs-you:waiting:Claude: api', 'agent:info:running:Claude: api']);
  assert.strictEqual(events[1].message, 'Claude needs your permission to use Bash');
  assert.ok(events.every(e => e.key === events[0].key));
  assert.deepStrictEqual(events.map(e => e.create), [true, true, false]);
}));

test('install-claude-hooks keeps existing hooks and is idempotent', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-home-'));
  fs.mkdirSync(path.join(home, '.claude'));
  const file = path.join(home, '.claude', 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ model: 'x', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'mine' }] }] } }));
  const cli = path.join(__dirname, '..', 'cli', 'threads.js');
  const run = () => new Promise(res => execFile(process.execPath, [cli, 'install-claude-hooks'], { env: { ...process.env, HOME: home } }, res));
  await run();
  await run();
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.strictEqual(s.model, 'x');
  assert.strictEqual(s.hooks.Stop.length, 2);
  assert.strictEqual(s.hooks.Stop[0].hooks[0].command, 'mine');
  assert.strictEqual(s.hooks.SessionStart.length, 1);
  assert.strictEqual(s.hooks.PostToolUse.length, 1);
  assert.ok(fs.existsSync(`${file}.threads-backup`));
  await new Promise(res => execFile(process.execPath, [cli, 'uninstall-claude-hooks'], { env: { ...process.env, HOME: home } }, res));
  const after = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepStrictEqual(after.hooks, { Stop: [{ hooks: [{ type: 'command', command: 'mine' }] }] });
});

test('reports the port it really got when the first is taken', async () => {
  const opts = { token: 't', onEvent: () => null, ports: [47391, 47392] };
  const a = await startServer(opts), b = await startServer(opts);
  assert.deepStrictEqual([a.port, b.port], [47391, b.server.address().port]);
  assert.strictEqual(b.port, 47392);
  a.server.close(); b.server.close();
});
