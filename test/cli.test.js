const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CLI = path.join(__dirname, '..', 'cli', 'threads.js');
const BIN = '/Applications/Threads.app/Contents/Resources/bin/threads';
const run = (env, ...args) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

test('shell hook calls the app wrapper when run from the packaged app', () => {
  assert.match(run({ THREADS_BIN: BIN }, 'shell-init', 'zsh'), new RegExp(`threads\\(\\) \\{ "${BIN}" `));
  assert.ok(run({ THREADS_BIN: '' }, 'shell-init', 'zsh').includes(`"${CLI}"`));
});

for (const bin of ['', BIN]) {
  test(`Claude hooks install once and uninstall (${bin ? 'packaged' : 'source'})`, () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-home-'));
    const file = path.join(home, '.claude', 'settings.json');
    const env = { HOME: home, THREADS_BIN: bin };
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'mine' }] }] } }));
    run(env, 'install-claude-hooks');
    run(env, 'install-claude-hooks');
    const installed = JSON.parse(fs.readFileSync(file, 'utf8')).hooks;
    assert.strictEqual(installed.Stop.length, 2);
    assert.strictEqual(installed.SessionStart.length, 1);
    run(env, 'uninstall-claude-hooks');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).hooks, { Stop: [{ hooks: [{ type: 'command', command: 'mine' }] }] });
    fs.rmSync(home, { recursive: true });
  });
}
