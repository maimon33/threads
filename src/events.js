// Event pipeline shared by every watcher (terminal, shell, browser, agents, your plugin).
//
// An event:
//   { key, title?, source, kind, level, message, create?, focus? }
//   key     stable id of the thing being watched ("term:ttys003:4242", "tab:17", "shell:/dev/ttys003")
//   level   one of LEVELS. "info" is recorded but never rings.
//   create  make a thread for this key if none exists (otherwise events for unknown keys are dropped)
//   state   optional: what the watcher thinks the thread's state is now (running, waiting, parked, done).
//           Applied unless the user picked a state by hand (thread.stateLocked).
//   focus   how to jump back: { app: {name, bundle} } or { tab: {tabId, windowId} }

const LEVELS = ['info', 'changed', 'done', 'failed', 'needs-you'];
const GROUP_MS = 10_000;
const KEEP_EVENTS = 20;

function inQuietHours(quiet, date = new Date()) {
  if (!quiet?.start || !quiet?.end) return false;
  const mins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const now = date.getHours() * 60 + date.getMinutes();
  const start = mins(quiet.start), end = mins(quiet.end);
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

// Mutates `threads`. Returns { thread, bell } where bell is null or { level, silent }.
function applyEvent(threads, ev, settings = {}, now = Date.now(), makeThread) {
  if (!LEVELS.includes(ev.level)) throw new Error(`unknown level ${ev.level}`);
  let t = threads.find(x => x.key === ev.key);
  if (!t) {
    if (!ev.create) return { thread: null, bell: null };
    t = { ...makeThread(ev.title || ev.key, now), key: ev.key, source: ev.source };
    threads.unshift(t);
  }
  if (ev.title && !t.title) t.title = ev.title;
  if (ev.focus) t.focus = ev.focus;
  t.touchedAt = now;
  t.events = [{ at: now, kind: ev.kind, level: ev.level, message: ev.message }, ...(t.events || [])].slice(0, KEEP_EVENTS);
  const urgent = ev.level === 'needs-you' || ev.level === 'failed';
  const auto = ev.state || (urgent ? 'waiting' : null);
  if (auto) t.autoState = auto;
  if (auto && !t.stateLocked) t.state = auto;
  // The red "needs you" highlight is only for urgent events; anything that says the thread moved on clears it.
  if (urgent) t.rungAt = now;
  else if (ev.state === 'running' || ev.state === 'done' || ev.level === 'done') t.rungAt = null;
  if (ev.level === 'info') return { thread: t, bell: null };

  t.level = ev.level;
  const muted = t.mute?.includes(ev.kind) || (t.stateLocked && t.state === 'done');
  if (muted) return { thread: t, bell: null };

  const grouped = t.lastBellAt != null && now - t.lastBellAt < GROUP_MS;
  t.lastBellAt = now;
  if (grouped) return { thread: t, bell: null };
  return { thread: t, bell: { level: ev.level, silent: inQuietHours(settings.quietHours, new Date(now)) } };
}

module.exports = { LEVELS, GROUP_MS, inQuietHours, applyEvent };
