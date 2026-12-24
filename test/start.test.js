const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { bashrc } = require('../src/start');
const { lineArgs } = require('../src/shellHooks');

const hasBash = process.platform !== 'win32' && spawnSync('bash', ['-c', ':']).status === 0;

for (const own of ['', 'true', 'true;', 'true; ']) {
  test(`bash runs the started command once with PROMPT_COMMAND="${own}"`, { skip: !hasBash }, () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-test-'));
    fs.writeFileSync(path.join(home, 'rc'), bashrc());
    const r = spawnSync('bash', ['--init-file', path.join(home, 'rc'), '-i'], { input: 'true\ntrue\n', encoding: 'utf8',
      env: { ...process.env, HOME: home, PROMPT_COMMAND: own, THREADS_RUN: 'echo ran >> "$HOME/out"' } });
    assert.doesNotMatch(r.stderr, /syntax error/);
    assert.strictEqual(fs.readFileSync(path.join(home, 'out'), 'utf8'), 'ran\n');
    fs.rmSync(home, { recursive: true });
  });
}

test('bash on macOS runs a line as a login shell, so .bash_profile aliases work', () => {
  assert.deepStrictEqual(lineArgs('/bin/bash', 'x', 'darwin'), ['-lic', 'x']);
  assert.deepStrictEqual(lineArgs('/bin/zsh', 'x', 'darwin'), ['-ic', 'x']);
  assert.deepStrictEqual(lineArgs('/bin/bash', 'x', 'linux'), ['-ic', 'x']);
});
