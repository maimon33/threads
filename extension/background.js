// Background service worker: keeps the list of pinned tabs, runs background detectors,
// injects content detectors into pinned tabs, and talks to the Threads app on 127.0.0.1.
import detectors from './detectors/index.js';

const CONTENT_FILES = ['content/detectors/text.js', 'content/detectors/login.js', 'content/detectors/ci.js', 'content/detectors/change.js', 'content/main.js'];
const get = async k => (await chrome.storage.local.get(k))[k];
const getPins = async () => (await get('pins')) || {};

async function post(event) {
  const conn = await get('conn');
  if (!conn) return;
  try {
    await fetch(`http://127.0.0.1:${conn.port}/v1/events`, {
      method: 'POST', headers: { authorization: `Bearer ${conn.token}`, 'content-type': 'application/json' }, body: JSON.stringify(event),
    });
  } catch { /* app not running */ }
}

async function emit(tabId, e) {
  const pin = (await getPins())[tabId];
  if (!pin) return;
  const tab = await chrome.tabs.get(Number(tabId)).catch(() => null);
  await post({ key: pin.key, title: pin.title, source: 'browser', create: true, focus: { tab: { tabId: Number(tabId), windowId: tab?.windowId } }, ...e });
}

const api = {
  getPin: async tabId => (await getPins())[tabId] || null,
  emit,
  post,
};

for (const d of detectors) d.setup(api);

async function inject(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: CONTENT_FILES }).catch(() => {});
}

async function pin(tab, opts) {
  const pins = await getPins();
  pins[tab.id] = { key: `tab:${tab.id}:${Date.now()}`, title: opts.title || tab.title, appear: opts.appear || [], disappear: opts.disappear || [] };
  await chrome.storage.local.set({ pins });
  await emit(tab.id, { kind: 'pin', level: 'info', message: `pinned ${tab.url}` });
  await inject(tab.id);
}

async function unpin(tabId) {
  const pins = await getPins();
  delete pins[tabId];
  await chrome.storage.local.set({ pins });
}

chrome.webNavigation.onCompleted.addListener(async d => { if (d.frameId === 0 && (await api.getPin(d.tabId))) inject(d.tabId); });
chrome.tabs.onRemoved.addListener(async tabId => {
  if (!(await api.getPin(tabId))) return;
  await emit(tabId, { kind: 'closed', level: 'changed', message: 'tab closed' });
  await unpin(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === 'event' && sender.tab) return emit(sender.tab.id, { kind: msg.kind, level: msg.level, message: msg.message });
    if (msg.type === 'pin') return pin(msg.tab, msg);
    if (msg.type === 'unpin') return unpin(msg.tabId);
    if (msg.type === 'getPin') return api.getPin(msg.tabId ?? sender.tab?.id);
    if (msg.type === 'health') {
      const conn = await get('conn');
      if (!conn) return 'not paired';
      try { return (await fetch(`http://127.0.0.1:${conn.port}/v1/health`, { headers: { authorization: `Bearer ${conn.token}` } })).ok ? 'connected' : 'bad pairing code'; }
      catch { return 'Threads app not running'; }
    }
  })().then(reply);
  return true;
});

// Commands from the app (e.g. "focus this tab" when you click a bell). Long-poll; an alarm restarts it if the worker slept.
let polling = false;
async function pollCommands() {
  if (polling) return;
  polling = true;
  try {
    for (;;) {
      const conn = await get('conn');
      if (!conn) break;
      const res = await fetch(`http://127.0.0.1:${conn.port}/v1/commands?client=extension`, { headers: { authorization: `Bearer ${conn.token}` } });
      if (!res.ok) break;
      for (const cmd of await res.json()) {
        if (cmd.type === 'focus-tab') {
          const tab = await chrome.tabs.update(cmd.tabId, { active: true }).catch(() => null);
          if (tab) await chrome.windows.update(tab.windowId, { focused: true });
        }
      }
    }
  } catch { /* app not running */ }
  polling = false;
}

chrome.alarms.create('threads-poll', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'threads-poll') pollCommands(); });
chrome.storage.onChanged.addListener(c => { if (c.conn) pollCommands(); });
pollCommands();
