#!/usr/bin/env node
// threads: report what your terminal is doing to the Threads app.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readConnection } = require('../src/connection');
const { createRunner } = require('./runner');
const { fmtDuration } = require('./util');
const detectors = require('./detectors');

// The Mac app's bin/threads wrapper runs this file inside Electron; anything we start must not inherit that mode.
delete process.env.ELECTRON_RUN_AS_NODE;
const SELF = process.env.THREADS_BIN ? JSON.stringify(process.env.THREADS_BIN) : `${JSON.stringify(process.execPath)} ${JSON.stringify(__filename)}`;
const isClaudeHook = h => /threads(\.js)?"? claude-hook/.test(h.command);

const HELP = `threads — send terminal activity to the Threads app

  threads watch [options] -- <command...>   run a command and ring on exit, prompts, errors, tests, stalls
      --title T          thread title (default: the command)
      --match TEXT       ring when output contains TEXT or /regex/flags (repeatable)
      --silence SEC      ring after SEC seconds without output (default 300)
      --max-mem MB       ring when the process tree uses more memory (default 4096)
      --off ID           turn a detector off (repeatable; see "threads detectors")
  threads pin [title]                       pin this terminal tab; with the shell hook, long commands here ring
  threads event --key K --level L [--title T] [--message M] [--kind K] [--create] [--exit CODE --duration SEC] [--stdin]
  threads shell-init zsh|bash               print the shell hook; add  eval "$(threads shell-init zsh)"  to ~/.zshrc
  threads claude-hook                       Claude Code hook (reads hook JSON on stdin): pins the session's tab, rings when it needs you or finishes
  threads install-claude-hooks              add claude-hook to ~/.claude/settings.json (keeps your other hooks, makes a backup)
  threads uninstall-claude-hooks            remove those hooks again
  threads pair                              print the browser extension pairing code
  threads detectors                         list terminal detectors
`;

const BUNDLES = { 'com.anthropic.claudefordesktop': 'Claude', 'com.googlecode.iterm2': 'iTerm', 'com.apple.Terminal': 'Terminal', 'com.microsoft.VSCode': 'Visual Studio Code', 'com.todesktop.230313mzl4w4u92': 'Cursor' };
const TERMINALS = { Apple_Terminal: 'Terminal', 'iTerm.app': 'iTerm', vscode: 'Visual Studio Code', WezTerm: 'WezTerm', ghostty: 'Ghostty', WarpTerminal: 'Warp', Hyper: 'Hyper', tmux: null };

function parseFlags(args, repeatable = []) {
  const flags = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) { flags._.push(a); continue; }
    const name = a.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase());
    const next = args[i + 1];
    const value = next === undefined || next.startsWith('--') ? true : (i++, next);
    if (repeatable.includes(name)) (flags[name] ||= []).push(value);
    else flags[name] = value;
  }
  return flags;
}

let warned = false;
async function send(ev) {
  const conn = readConnection();
  try {
    if (!conn) throw new Error('not running');
    const res = await fetch(`http://127.0.0.1:${conn.port}/v1/events`, {
      method: 'POST', headers: { authorization: `Bearer ${conn.token}`, 'content-type': 'application/json' }, body: JSON.stringify(ev),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    if (!warned) process.stderr.write(`\n[threads] could not reach the Threads app (${e.message}); is it running?\n`);
    warned = true;
  }
}

const focusApp = () => {
  const name = TERMINALS[process.env.TERM_PROGRAM] ?? process.env.TERM_PROGRAM;
  const bundleId = process.env.__CFBundleIdentifier;
  return name || bundleId ? { app: { name: name || BUNDLES[bundleId] || bundleId.split('.').pop(), bundleId } } : undefined;
};

// The terminal tab a process runs in, found by walking up its parents (hooks run without a TTY of their own).
function ancestorTty(pid = process.pid) {
  for (let i = 0; i < 20 && pid > 1; i++) {
    try {
      const [ppid, tty] = execFileSync('ps', ['-o', 'ppid=,tty=', '-p', String(pid)], { encoding: 'utf8' }).trim().split(/\s+/);
      if (tty && tty !== '??' && tty !== '?') return tty.startsWith('/dev/') ? tty : `/dev/${tty}`;
      pid = Number(ppid);
    } catch { return null; }
  }
  return null;
}

function ttyName() {
  try { return execFileSync('tty', { stdio: ['inherit', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; }
}

// Sum CPU % and RSS of a process and all its descendants (macOS/Linux).
function sampleTree(rootPid) {
  if (process.platform === 'win32') return null;
  try {
    const rows = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,%cpu=,rss='], { encoding: 'utf8' })
      .trim().split('\n').map(l => l.trim().split(/\s+/).map(Number));
    const tree = new Set([rootPid]);
    for (let grew = true; grew;) {
      grew = false;
      for (const [pid, ppid] of rows) if (tree.has(ppid) && !tree.has(pid)) { tree.add(pid); grew = true; }
    }
    const mine = rows.filter(([pid]) => tree.has(pid));
    return { cpu: mine.reduce((s, r) => s + r[2], 0), rssMB: mine.reduce((s, r) => s + r[3], 0) / 1024 };
  } catch { return null; }
}

function spawnWatched(cmd, onOutput) {
  const usePty = process.stdin.isTTY && !process.env.THREADS_NO_PTY && process.platform !== 'win32';
  if (!usePty) {
    const child = spawn(cmd[0], cmd.slice(1), { stdio: ['inherit', 'pipe', 'pipe'], shell: process.platform === 'win32' });
    child.stdout.on('data', d => { process.stdout.write(d); onOutput(d.toString()); });
    child.stderr.on('data', d => { process.stderr.write(d); onOutput(d.toString()); });
    return { child, stop: () => {} };
  }
  // `script` keeps a real TTY (colors, prompts, progress bars) and copies everything to a log we tail.
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'threads-')), 'out.log');
  fs.writeFileSync(log, '');
  const q = s => `'${s.replace(/'/g, `'\\''`)}'`;
  const child = process.platform === 'darwin'
    ? spawn('script', ['-q', '-F', log, ...cmd], { stdio: 'inherit' })
    : spawn('script', ['-q', '-f', '-e', '-c', cmd.map(q).join(' '), log], { stdio: 'inherit' });
  const fd = fs.openSync(log, 'r');
  let pos = 0;
  const buf = Buffer.alloc(64 * 1024);
  const drain = () => {
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, pos)) > 0; pos += n) onOutput(buf.toString('utf8', 0, n));
  };
  const timer = setInterval(drain, 200);
  return { child, stop: () => { clearInterval(timer); drain(); fs.closeSync(fd); fs.rmSync(path.dirname(log), { recursive: true, force: true }); } };
}

async function watch(args) {
  const split = args.indexOf('--');
  const cmd = split >= 0 ? args.slice(split + 1) : [];
  if (!cmd.length) { console.error('usage: threads watch [options] -- <command...>'); process.exit(2); }
  const f = parseFlags(split >= 0 ? args.slice(0, split) : [], ['match', 'off']);
  const opts = { match: f.match || [], silence: Number(f.silence) || 300, maxMem: Number(f.maxMem) || 4096 };
  const key = `watch:${os.hostname()}:${process.pid}`;
  const title = f.title || cmd.join(' ');
  const base = { key, title, source: 'terminal', focus: focusApp() };
  const pending = [];
  const emit = e => pending.push(send({ ...base, ...e }));

  await send({ ...base, kind: 'start', level: 'info', state: 'running', message: `started: ${title}`, create: true });
  const runner = createRunner({ detectors: detectors.filter(d => !(f.off || []).includes(d.id)), opts, emit });
  const { child, stop } = spawnWatched(cmd, text => runner.feed(text));
  const tick = setInterval(() => runner.tick(Date.now(), sampleTree(child.pid)), 1000);
  process.on('SIGINT', () => {});
  child.on('error', e => console.error(`[threads] ${e.message}`));
  child.on('exit', async (code, signal) => {
    clearInterval(tick);
    stop();
    runner.exit({ code: code ?? 1, signal });
    await Promise.all(pending);
    process.exit(code ?? 1);
  });
}

async function event(args) {
  const f = parseFlags(args);
  if (f.stdin) {
    const input = fs.readFileSync(0, 'utf8');
    try { const j = JSON.parse(input); f.message ||= j.message || j.title || j.hook_event_name; } catch { f.message ||= input.trim(); }
  }
  let level = f.level;
  let message = f.message === true ? '' : f.message;
  if (f.exit !== undefined) {
    const code = Number(f.exit), took = fmtDuration(Number(f.duration || 0) * 1000);
    if (code === 130) return;
    level ||= code === 0 ? 'done' : 'failed';
    message ||= code === 0 ? `✓ finished in ${took}` : `✗ exit ${code} after ${took}`;
  }
  if (!f.key || !level) { console.error('threads event needs --key and --level (or --exit)'); process.exit(2); }
  await send({ key: f.key, title: f.title, level, kind: f.kind || 'event', message: message || '', source: f.source || 'cli', create: !!f.create, focus: focusApp() });
}

async function pin(args) {
  const tty = ttyName();
  if (!tty) { console.error('threads pin must run inside a terminal'); process.exit(2); }
  const title = args.join(' ') || `${TERMINALS[process.env.TERM_PROGRAM] || 'terminal'} ${path.basename(tty)}`;
  await send({ key: `shell:${tty}`, title, source: 'shell', kind: 'pin', level: 'info', message: 'pinned', create: true, focus: focusApp() });
  console.log(`Pinned "${title}". With the shell hook, commands here that run 10s+ will ring.`);
}

function shellInit([shell = path.basename(process.env.SHELL || 'zsh')]) {
  const send = (ttyExpr, bg) => `${SELF} event --source shell --kind exit --key "shell:${ttyExpr}" --title "$_threads_cmd" --exit $code --duration $d >/dev/null 2>&1 ${bg}`;
  if (shell === 'zsh') {
    console.log(`zmodload zsh/datetime
_threads_preexec() { _threads_cmd="$1"; _threads_start=$EPOCHSECONDS; }
_threads_precmd() {
  local code=$?; [[ -z $_threads_start ]] && return
  local d=$((EPOCHSECONDS - _threads_start)); unset _threads_start
  (( d >= \${THREADS_MIN_SECONDS:-10} )) && ${send('$TTY', '&!')}
}
autoload -Uz add-zsh-hook; add-zsh-hook preexec _threads_preexec; add-zsh-hook precmd _threads_precmd
threads() { ${SELF} "$@"; }`);
  } else if (shell === 'bash') {
    console.log(`_threads_tty=$(tty)
_threads_preexec() { [[ -n $_threads_start || $BASH_COMMAND == _threads_precmd* ]] && return; _threads_cmd=$BASH_COMMAND; _threads_start=$SECONDS; }
_threads_precmd() {
  local code=$?; [[ -z $_threads_start ]] && return
  local d=$((SECONDS - _threads_start)); unset _threads_start
  (( d >= \${THREADS_MIN_SECONDS:-10} )) && (${send('$_threads_tty', '&')})
}
trap '_threads_preexec' DEBUG
PROMPT_COMMAND="_threads_precmd\${PROMPT_COMMAND:+;$PROMPT_COMMAND}"
threads() { ${SELF} "$@"; }`);
  } else { console.error('supported shells: zsh, bash'); process.exit(2); }
}

const CLAUDE_EVENTS = {
  SessionStart: { kind: 'pin', level: 'info', state: 'running', message: 'Claude Code session started' },
  UserPromptSubmit: { kind: 'agent', level: 'info', state: 'running', message: 'working on your prompt' },
  PostToolUse: { kind: 'agent', level: 'info', state: 'running', message: 'working', create: false },
  Notification: { kind: 'agent', level: 'needs-you', state: 'waiting' },
  Stop: { kind: 'agent', level: 'done', state: 'waiting', message: 'Claude finished, your turn' },
  SessionEnd: { kind: 'agent', level: 'info', state: 'done', message: 'session ended', create: false },
};

async function claudeHook() {
  let input = {};
  try { input = JSON.parse(fs.readFileSync(0, 'utf8')); } catch {}
  const spec = CLAUDE_EVENTS[input.hook_event_name];
  if (!spec) return;
  const tty = ancestorTty();
  const focus = { ...focusApp(), ...(tty && { tty }) };
  warned = true;
  await send({
    key: tty ? `shell:${tty}` : `claude:${input.session_id}`,
    title: `Claude: ${path.basename(input.cwd || process.cwd())}`,
    source: 'agent', create: true, focus, ...spec,
    message: spec.message || input.message || 'Claude needs you',
  });
}

function installClaudeHooks() {
  const file = path.join(os.homedir(), '.claude', 'settings.json');
  const command = `${SELF} claude-hook`;
  let settings = {};
  if (fs.existsSync(file)) {
    settings = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.copyFileSync(file, `${file}.threads-backup`);
  }
  settings.hooks ||= {};
  for (const name of Object.keys(CLAUDE_EVENTS)) {
    const groups = settings.hooks[name] ||= [];
    const already = groups.some(g => g.hooks?.some(isClaudeHook));
    if (!already) groups.push({ hooks: [{ type: 'command', command }] });
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  console.log(`Added Threads hooks for ${Object.keys(CLAUDE_EVENTS).join(', ')} to ${file}. New Claude Code sessions will pin their tab.`);
}

function uninstallClaudeHooks() {
  const file = path.join(os.homedir(), '.claude', 'settings.json');
  if (!fs.existsSync(file)) return;
  const settings = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [name, groups] of Object.entries(settings.hooks || {})) {
    const kept = groups
      .map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !isClaudeHook(h)) }))
      .filter(g => g.hooks.length);
    if (kept.length) settings.hooks[name] = kept; else delete settings.hooks[name];
  }
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  console.log(`Removed Threads hooks from ${file}.`);
}

const commands = {
  watch, event, pin,
  'uninstall-claude-hooks': uninstallClaudeHooks,
  'claude-hook': claudeHook,
  'install-claude-hooks': installClaudeHooks,
  'shell-init': shellInit,
  pair: () => { const c = readConnection(); if (!c) { console.error('Threads app is not running'); process.exit(1); } console.log(`${c.port}:${c.token}`); },
  detectors: () => detectors.forEach(d => console.log(`${d.id.padEnd(10)} ${d.description}`)),
};

const [name, ...rest] = process.argv.slice(2);
if (!commands[name]) { process.stdout.write(HELP); process.exit(name ? 2 : 0); }
Promise.resolve(commands[name](rest));
