// Start: writes the script a new terminal tab runs, so the tab belongs to a thread from its first command.
// The tab gets THREADS_ID and THREADS_ITEM (inherited by everything started in it) and the shell hook, then becomes your
// normal shell. Files live in <userData>/start/.
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { shq, selfCommand, shellInit, claudeSettings } = require('./shellHooks');
const { SESSION_ID } = require('./items');
const { appDir } = require('./connection');
const { openTab } = require('./terminalTabs');

// zsh reads only this file from our folder: it hands ZDOTDIR back, so your own startup files load as usual.
const zshenv = () => `if [[ -n \${THREADS_ZDOTDIR+x} ]]; then export ZDOTDIR=$THREADS_ZDOTDIR; unset THREADS_ZDOTDIR; else unset ZDOTDIR; fi
[[ -r \${ZDOTDIR:-$HOME}/.zshenv ]] && source "\${ZDOTDIR:-$HOME}/.zshenv"
if [[ -o interactive ]]; then
${shellInit('zsh')}
if [[ -n $THREADS_RUN ]]; then
  # Types the command at the first prompt, so aliases, history and Ctrl-Z behave as if you typed it.
  typeset -g _threads_run=$THREADS_RUN
  _threads_type() {
    if (( \${+widgets[_threads_line_init]} )); then
      zle -A _threads_line_init zle-line-init; zle -D _threads_line_init; zle zle-line-init
    else _threads_type() { :; }; fi
    BUFFER=$_threads_run; unset _threads_run; zle accept-line
  }
  _threads_first() {
    add-zsh-hook -d precmd _threads_first
    (( \${+widgets[zle-line-init]} )) && zle -A zle-line-init _threads_line_init
    zle -N zle-line-init _threads_type
  }
  add-zsh-hook precmd _threads_first
fi
unset THREADS_RUN
fi
`;

const bashrc = () => `if [ "$(uname)" = Darwin ]; then
  for f in ~/.bash_profile ~/.bash_login ~/.profile; do [ -r "$f" ] && { . "$f"; break; }; done
elif [ -r ~/.bashrc ]; then . ~/.bashrc; fi
${shellInit('bash')}
if [ -n "$THREADS_RUN" ]; then
  _threads_run=$THREADS_RUN
  _threads_precmd_first() { [ -z "$_threads_run" ] && return; local c=$_threads_run; unset _threads_run; history -s "$c"; printf '$ %s\\n' "$c"; eval "$c"; }
  PROMPT_COMMAND+=$'\\n_threads_precmd_first' # a newline, since yours may already end in ;
fi
unset THREADS_RUN
`;

// The line typed in the new tab. Commands go through \`threads run\` for prompts, errors, tests and exit codes.
// Claude Code gets our hooks for this session only, whether or not they are installed.
function runLine(item, { claude = 'claude', settingsPath } = {}) {
  if (item.type !== 'agent') return item.command ? `threads run ${shq(item.command)}` : '';
  const base = `${claude} --settings ${shq(settingsPath)}`;
  if (item.session && SESSION_ID.test(item.session)) return `${base} --resume ${shq(item.session)}`;
  return item.command ? `${base} ${item.command.startsWith('-') ? '-- ' : ''}${shq(item.command)}` : base;
}

function launcher({ threadId, item, dir, home, line }) {
  const tab = path.join(dir, `${item.id}.tab`);
  return `#!/bin/sh
export THREADS_ID=${shq(threadId)} THREADS_ITEM=${shq(item.id)} THREADS_RUN=${shq(line)}
${home ? `export THREADS_HOME=${shq(home)}\n` : ''}cd ${shq(item.cwd)} || echo "Threads: could not open the folder"
echo "$$ $(tty)" > ${shq(`${tab}.tmp`)} && mv ${shq(`${tab}.tmp`)} ${shq(tab)}
: "\${SHELL:=/bin/sh}"
case "$SHELL" in
  */zsh)
    [ -n "\${ZDOTDIR+x}" ] && export THREADS_ZDOTDIR="$ZDOTDIR"
    export ZDOTDIR=${shq(path.join(dir, 'zsh'))}
    exec "$SHELL" -l -i ;;
  */bash) exec "$SHELL" --init-file ${shq(path.join(dir, 'bashrc'))} -i ;;
  *)
    unset THREADS_RUN
    ${item.type === 'agent' ? `"$SHELL" -ic ${shq(line)}` : item.command ? `${selfCommand()} run ${shq(item.command)}` : ':'}
    exec "$SHELL" -i ;;
esac
`;
}

function writeLauncher({ userData, threadId, item, claude }) {
  const dir = path.join(userData, 'start');
  fs.mkdirSync(path.join(dir, 'zsh'), { recursive: true, mode: 0o700 });
  const settingsPath = path.join(dir, 'claude-settings.json');
  const put = (file, text) => fs.writeFileSync(file, text, { mode: 0o600 });
  put(path.join(dir, 'zsh', '.zshenv'), zshenv());
  put(path.join(dir, 'bashrc'), bashrc());
  put(settingsPath, JSON.stringify(claudeSettings(), null, 2));
  fs.rmSync(path.join(dir, `${item.id}.tab`), { force: true });
  const file = path.join(dir, `${item.id}.sh`);
  put(file, launcher({ threadId, item, dir, home: userData === appDir() ? null : userData, line: runLine(item, { claude, settingsPath }) }));
  return file;
}

// The tab reports its shell's pid and TTY here as soon as it opens.
function readTab(userData, id) {
  try {
    const [pid, tty] = fs.readFileSync(path.join(userData, 'start', `${id}.tab`), 'utf8').trim().split(' ');
    return Number(pid) && tty?.startsWith('/dev/') ? { pid: Number(pid), tty } : null;
  } catch { return null; }
}

function forget(userData, id) {
  for (const ext of ['sh', 'tab']) fs.rmSync(path.join(userData, 'start', `${id}.${ext}`), { force: true });
}

const supported = () => process.platform !== 'win32';
const has = cmd => new Promise(res => execFile('which', [cmd], e => res(!e)));

// Opens the launcher in a new tab. Returns { app } or { error }.
async function openLauncher(file, lastTerminal) {
  if (process.platform === 'darwin') return openTab(lastTerminal, `exec /bin/sh ${shq(file)}`);
  for (const cmd of ['x-terminal-emulator', 'xterm']) {
    if (!await has(cmd)) continue;
    spawn(cmd, ['-e', '/bin/sh', file], { detached: true, stdio: 'ignore' }).unref();
    return { app: null };
  }
  return { error: 'No terminal found (tried x-terminal-emulator and xterm)' };
}

module.exports = { bashrc, runLine, launcher, writeLauncher, readTab, forget, openLauncher, supported };
