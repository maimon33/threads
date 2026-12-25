const STATES = ['running', 'waiting', 'parked', 'done'];
const DEFAULT_IDLE_MIN = 25;

function parseCapture(line, idleMin = DEFAULT_IDLE_MIN) {
  const t = { pid: null, url: null, idleMin };
  const start = line.match(/#start(?:\s+(.*))?$/);
  const title = line
    .replace(/#start(\s.*)?$/, '')
    .replace(/#pid\s+(\d+)/, (_, v) => { t.pid = Number(v); return ''; })
    .replace(/#url\s+(\S+)/, (_, v) => { t.url = v; return ''; })
    .replace(/#idle\s+(\d+)/, (_, v) => { t.idleMin = Number(v); return ''; })
    .replace(/\s+/g, ' ')
    .trim();
  return { ...t, title: title || start?.[1]?.trim() || '', ...(start && { start: (start[1] || '').trim() }) };
}

function newThread(line, now = Date.now(), idleMin) {
  const p = parseCapture(line, idleMin);
  return {
    id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: p.title,
    state: p.pid ? 'waiting' : 'running',
    note: '',
    pid: p.pid,
    url: p.url,
    idleMin: p.idleMin,
    touchedAt: now,
    rungAt: null,
  };
}

function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// Returns the threads that should ring now, with a reason, and marks them rung.
function checkBells(threads, now = Date.now(), isAlive = pidAlive) {
  const rings = [];
  for (const t of threads) {
    if (t.state === 'done' || t.state === 'parked' || t.rungAt) continue;
    if (t.pid && !isAlive(t.pid)) {
      t.pid = null;
      t.state = 'running';
      rings.push({ t, reason: 'process finished' });
    } else if (now - t.touchedAt > t.idleMin * 60_000) {
      rings.push({ t, reason: t.state === 'running' ? `idle ${t.idleMin} min` : `waiting ${t.idleMin} min` });
    } else continue;
    t.rungAt = now;
  }
  return rings;
}

function needsAttention(threads) {
  return threads.filter(t => t.rungAt && t.state !== 'done').length;
}

module.exports = { STATES, parseCapture, newThread, checkBells, needsAttention, pidAlive };
