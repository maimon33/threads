// A TTY name is reused by later tabs, so it does not identify a tab by itself. Its session leader (one process per TTY,
// alive exactly as long as the tab) does.
const { execFileSync } = require('child_process');

const ps = args => { try { return execFileSync('ps', args, { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return e.stdout || ''; } };
const rows = out => out.trim().split('\n').map(l => l.trim().split(/\s+/)).filter(r => r.length > 1);

function ttySession(tty) {
  if (process.platform === 'win32' || !/^\/dev\/[\w/]+$/.test(tty || '')) return null;
  const leader = rows(ps(['-t', tty.slice(5), '-o', 'pid=,stat='])).find(([, stat]) => stat.includes('s'));
  return leader ? leader[0] : null;
}

// Which of these { pid, tty } are still running on the same TTY. Returns a Set of pids.
function alivePids(tabs) {
  if (!tabs.length) return new Set();
  const seen = new Map(rows(ps(['-o', 'pid=,tty=', '-p', tabs.map(t => t.pid).join(',')])));
  return new Set(tabs.filter(t => seen.get(String(t.pid)) === t.tty.slice(5)).map(t => t.pid));
}

module.exports = { ttySession, alivePids };
