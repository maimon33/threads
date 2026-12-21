// macOS: read and focus the exact tab of iTerm2 or Terminal by its TTY. macOS asks once for permission to control the terminal.
const { execFile } = require('child_process');

const APPS = [
  { match: /iterm/i, id: 'com.googlecode.iterm2',
    front: 'tell current session of current window to return (tty as text) & linefeed & (name as text)',
    focus: tty => `repeat with w in windows
  repeat with t in tabs of w
    repeat with s in sessions of t
      if tty of s is "${tty}" then
        select w
        select t
        select s
        activate
        return true
      end if
    end repeat
  end repeat
end repeat` },
  { match: /^terminal$/i, id: 'com.apple.Terminal',
    front: 'tell selected tab of front window to return (tty as text) & linefeed & (name of front window as text)',
    focus: tty => `repeat with w in windows
  repeat with t in tabs of w
    if tty of t is "${tty}" then
      set selected of t to true
      set index of w to 1
      activate
      return true
    end if
  end repeat
end repeat` },
];

const terminalFor = name => (process.platform === 'darwin' && name ? APPS.find(a => a.match.test(name)) : null);

const tell = (t, body) => new Promise(res => execFile('osascript', ['-e', `tell application id "${t.id}"\n${body}\nend tell`],
  { timeout: 30000 }, (e, out, err) => res(e ? { error: (err || e.message).trim() } : { out: out.trim() })));

async function frontTab(appName) {
  const t = terminalFor(appName);
  if (!t) return { error: `${appName || 'That app'} is not iTerm2 or Terminal` };
  const r = await tell(t, t.front);
  if (r.error) return r;
  const [tty, title] = r.out.split('\n');
  return { tty, title };
}

async function focusTab(appName, tty) {
  const t = terminalFor(appName);
  if (!t || !/^\/dev\/\w+$/.test(tty)) return false;
  return (await tell(t, t.focus(tty))).out === 'true';
}

module.exports = { terminalFor, frontTab, focusTab };
