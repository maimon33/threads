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

for (const [platform, file] of [['darwin', '.bash_profile'], ['linux', '.bashrc']]) {
  test(`a line in bash has your aliases, without what ${file} prints`, { skip: !hasBash }, () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-test-'));
    fs.writeFileSync(path.join(home, file), "echo 'error: noisy startup'; echo 'error: noisy' >&2; alias hey='echo aliased'\n");
    const r = spawnSync('bash', lineArgs('/bin/bash', 'hey "it\'s" | cat; exit 3', platform), { encoding: 'utf8', env: { ...process.env, HOME: home } });
    assert.strictEqual(r.stdout, "aliased it's\n");
    assert.doesNotMatch(r.stderr, /noisy/);
    assert.strictEqual(r.status, 3);
    fs.rmSync(home, { recursive: true });
  });
}
