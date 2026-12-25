// What Threads puts into shells and Claude Code so they report back. Shared by the CLI and the app.
const fs = require('fs');
const path = require('path');

const CLI = path.join(__dirname, '..', 'cli', 'threads.js');
const shq = s => `'${String(s).replace(/'/g, `'\\''`)}'`;

// Runs the CLI from any shell. The packaged Mac app has a wrapper for this (build/threads), because users may have no Node.
function selfCommand() {
  const wrapper = process.env.THREADS_BIN || (process.resourcesPath && path.join(process.resourcesPath, 'bin', 'threads'));
  if (wrapper && (process.env.THREADS_BIN || fs.existsSync(wrapper))) return JSON.stringify(wrapper);
  return `${process.versions.electron ? 'env ELECTRON_RUN_AS_NODE=1 ' : ''}${JSON.stringify(process.execPath)} ${JSON.stringify(CLI)}`;
}

// Arguments that run one line with your aliases. In bash we load your startup file silently ourselves (macOS users keep
// theirs in .bash_profile), so that an error it prints is not taken for the command failing.
function lineArgs(shell, line, platform = process.platform) {
  if (!/(^|\/)bash$/.test(shell)) return ['-ic', line];
  const files = platform === 'darwin' ? '~/.bash_profile ~/.bash_login ~/.profile ~/.bashrc' : '~/.bashrc';
  return ['--rcfile', '/dev/null', '-ic', `for f in ${files}; do [ -r "$f" ] && { . "$f"; break; }; done >/dev/null 2>&1; unset f\n${line}`];
}

function shellInit(shell) {
  const run = selfCommand();
  const send = (ttyExpr, bg) => `${run} event --source shell --kind exit --key "shell:${ttyExpr}" --title "$_threads_cmd" --exit $code --duration $d >/dev/null 2>&1 ${bg}`;
  // `threads run` and `threads watch` report their own exit.
  if (shell === 'zsh') return `zmodload zsh/datetime
_threads_preexec() { [[ $1 == threads\\ (run|watch)\\ * ]] && return; _threads_cmd="$1"; _threads_start=$EPOCHSECONDS; }
_threads_precmd() {
  local code=$?; [[ -z $_threads_start ]] && return
  local d=$((EPOCHSECONDS - _threads_start)); unset _threads_start
  (( d >= \${THREADS_MIN_SECONDS:-10} )) && ${send('$TTY', '&!')}
}
autoload -Uz add-zsh-hook; add-zsh-hook preexec _threads_preexec; add-zsh-hook precmd _threads_precmd
threads() { ${run} "$@"; }`;
  if (shell === 'bash') return `_threads_tty=$(tty)
_threads_preexec() { [[ -n $_threads_start || $BASH_COMMAND == _threads_precmd* || $BASH_COMMAND == threads\\ run\\ * || $BASH_COMMAND == threads\\ watch\\ * ]] && return; _threads_cmd=$BASH_COMMAND; _threads_start=$SECONDS; }
_threads_precmd() {
  local code=$?; [[ -z $_threads_start ]] && return
  local d=$((SECONDS - _threads_start)); unset _threads_start
  (( d >= \${THREADS_MIN_SECONDS:-10} )) && (${send('$_threads_tty', '&')})
}
trap '_threads_preexec' DEBUG
[[ $PROMPT_COMMAND == *_threads_precmd* ]] || PROMPT_COMMAND="_threads_precmd\${PROMPT_COMMAND:+;$PROMPT_COMMAND}"
threads() { ${run} "$@"; }`;
  return null;
}

const CLAUDE_EVENTS = {
  SessionStart: { kind: 'pin', level: 'info', state: 'running', message: 'Claude Code session started' },
  UserPromptSubmit: { kind: 'agent', level: 'info', state: 'running', message: 'working on your prompt' },
  PostToolUse: { kind: 'agent', level: 'info', state: 'running', message: 'working', create: false },
  Notification: { kind: 'agent', level: 'needs-you', state: 'waiting' },
  Stop: { kind: 'agent', level: 'done', state: 'waiting', message: 'Claude finished, your turn' },
  SessionEnd: { kind: 'agent', level: 'info', state: 'done', message: 'session ended', create: false },
};

const claudeHookCommand = () => `${selfCommand()} claude-hook`;
const claudeSettings = () => ({ hooks: Object.fromEntries(Object.keys(CLAUDE_EVENTS).map(name => [name, [{ hooks: [{ type: 'command', command: claudeHookCommand() }] }]])) });

module.exports = { shq, selfCommand, lineArgs, shellInit, CLAUDE_EVENTS, claudeHookCommand, claudeSettings };
