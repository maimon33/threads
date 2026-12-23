// Items: the terminals and agents a thread started. Pure, tested.
//   { id, type: 'terminal' | 'agent', command, cwd, open, tab: { app, pid, tty }, state, message, at, session }
//   state   running | waiting | done | failed | needs-you | null (open, nothing to report)
//   session Claude Code session id, so a closed agent can be resumed
// `command`, `cwd` and `type` come only from the user. Events must never set them: the API may not launch things.
const crypto = require('crypto');

const TYPES = ['terminal', 'agent'];
const URGENT = ['needs-you', 'failed'];
const SESSION_ID = /^[A-Za-z0-9][\w-]{7,63}$/;

const newItem = ({ type, command = '', cwd }, now = Date.now()) => {
  if (!TYPES.includes(type)) throw new Error(`unknown item type ${type}`);
  return { id: crypto.randomBytes(6).toString('hex'), type, command, cwd, open: true, tab: null, state: null, message: 'opening', at: now };
};

const isUrgent = i => i.open && URGENT.includes(i.state);

// The thread's state as its open items tell it, most urgent first. null: they have nothing to say.
function stateFromItems(items = []) {
  const states = items.filter(i => i.open).map(i => i.state);
  if (states.some(s => URGENT.includes(s))) return 'waiting';
  if (states.includes('running')) return 'running';
  return states.some(Boolean) ? 'waiting' : null; // everything finished: your turn
}

function applyToItem(item, ev, now) {
  if (item.type === 'agent' && SESSION_ID.test(ev.agentSession || '')) item.session = ev.agentSession;
  if (!item.open) return;
  item.state = URGENT.includes(ev.level) ? ev.level : ev.state || (ev.level === 'done' ? 'done' : item.state);
  item.message = ev.message || ev.kind;
  item.at = now;
}

// Recomputes the thread after an item changed on its own (closed, removed, failed to open).
function syncThread(t) {
  const auto = stateFromItems(t.items);
  if (auto) { t.autoState = auto; if (!t.stateLocked) t.state = auto; }
  if (!(t.items || []).some(isUrgent)) t.rungAt = null;
}

function closeItem(t, item, now = Date.now(), message = 'closed') {
  Object.assign(item, { open: false, tab: null, state: null, message, at: now });
  syncThread(t);
}

module.exports = { TYPES, SESSION_ID, newItem, isUrgent, stateFromItems, applyToItem, syncThread, closeItem };
