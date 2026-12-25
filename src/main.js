const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, Notification, nativeImage, shell, screen, clipboard, nativeTheme, dialog } = require('electron');
const crypto = require('crypto');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { newThread, parseCapture, checkBells, needsAttention } = require('./threads');
const { frontApp, openApp } = require('./frontApp');
const { applyEvent } = require('./events');
const { startServer } = require('./server');
const { writeConnection } = require('./connection');
const loginItem = require('./loginItem');
const { terminalFor, frontTab, focusTab } = require('./terminalTabs');
const { newItem, closeItem, syncThread } = require('./items');
const { ttySession, alivePids } = require('./ttySession');
const start = require('./start');

const HOTKEYS = ['CommandOrControl+Shift+Space', 'Control+Alt+Space', 'CommandOrControl+Shift+.', 'Alt+Shift+T'];
const dataFile = () => path.join(app.getPath('userData'), 'threads.json');
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const SELF = ['Electron', 'threads', 'Threads'];

let threads = [];
let win, settingsWin, tray, stripBounds, hotkey, lastApp = null, lastTerminal = null, captureApp = null, settings = {}, eventServer = null;
const APPEARANCE = { theme: 'system', accent: '#30d158', opacity: 100, fontSize: 13, width: 340, position: 'top-right', bubbleShape: 'circle', bubbleSize: 44 };
const look = () => ({ ...APPEARANCE, ...settings.appearance });
const SOUNDS = { changed: 'Pop', done: 'Glass', failed: 'Basso', 'needs-you': 'Ping' };

const saveSettings = () => fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2), { mode: 0o600 });

function playSound(level) {
  if (settings.sound === false) return;
  if (process.platform === 'darwin') execFile('afplay', [`/System/Library/Sounds/${SOUNDS[level] || 'Ping'}.aiff`]);
  else shell.beep();
}

async function jump(t) {
  const app = t.focus?.app || t.app;
  if (t.focus?.tty && await focusTab(app?.name, t.focus.tty)) return;
  if (t.focus?.tab && eventServer) {
    eventServer.sendCommand('extension', { type: 'focus-tab', tabId: t.focus.tab.tabId, windowId: t.focus.tab.windowId });
  } else if (t.focus?.app || t.app) openApp(t.focus?.app || t.app);
}

async function jumpItem(item) {
  const a = item?.tab?.app;
  if (a && !await focusTab(a.name, item.tab.tty)) openApp(a);
}

const OPEN_TIMEOUT = 60_000;
const findItem = (id, itemId) => {
  const t = threads.find(x => x.id === id);
  return { t, item: t?.items?.find(i => i.id === itemId) };
};

async function openItem(t, item) {
  const userData = app.getPath('userData');
  Object.assign(item, { open: true, tab: null, state: null, message: 'opening', at: Date.now() });
  if (t.state === 'done') Object.assign(t, { state: 'running', stateLocked: false });
  t.touchedAt = Date.now();
  changed();
  let r;
  try {
    const file = start.writeLauncher({ userData, threadId: t.id, item, claude: settings.claudeCommand || 'claude' });
    r = await start.openLauncher(file, lastTerminal);
  } catch (e) { r = { error: e.message }; }
  if (r.error) closeItem(t, item, Date.now(), `could not open: ${r.error.slice(0, 160)}`);
  else item.app = r.app;
  changed();
}

const expandHome = p => (p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : p);

function startItem(id, { type, command, cwd }) {
  const t = threads.find(x => x.id === id);
  if (!t) return { error: 'That thread is gone' };
  if (!start.supported()) return { error: 'Start does not support Windows yet' };
  const dir = expandHome((cwd || '').trim() || os.homedir());
  try { if (!fs.statSync(dir).isDirectory()) throw 0; } catch { return { error: `No such folder: ${dir}` }; }
  const item = newItem({ type, command: (command || '').replace(/[\r\n]+/g, ' ').trim(), cwd: dir });
  (t.items ||= []).push(item);
  settings.startFolder = dir;
  saveSettings();
  openItem(t, item);
  return {};
}

// Notices tabs that opened and tabs that closed.
function checkItems() {
  const open = threads.flatMap(t => (t.items || []).filter(i => i.open).map(item => ({ t, item })));
  if (!open.length) return;
  let dirty = false;
  for (const { t, item } of open) {
    if (item.tab) continue;
    const tab = start.readTab(app.getPath('userData'), item.id);
    if (tab) { item.tab = { ...tab, app: item.app }; if (!item.state) item.message = 'open'; dirty = true; }
    else if (Date.now() - item.at > OPEN_TIMEOUT) { closeItem(t, item, Date.now(), 'the terminal did not open'); dirty = true; }
  }
  const tabs = open.filter(({ item }) => item.tab);
  const alive = alivePids(tabs.map(({ item }) => item.tab));
  for (const { t, item } of tabs) if (!alive.has(item.tab.pid)) { closeItem(t, item); dirty = true; }
  if (dirty) changed();
}

function onEvent(ev) {
  const { thread, item, bell } = applyEvent(threads, ev, settings, Date.now(), newThread);
  if (!thread) return null;
  if (bell) {
    if (!bell.silent) playSound(bell.level);
    const n = new Notification({ title: `🔔 ${thread.title}`, body: ev.message || ev.kind, silent: true });
    n.on('click', () => (item ? jumpItem(item) : jump(thread)));
    n.show();
  }
  changed();
  return thread;
}

function load() {
  try { threads = JSON.parse(fs.readFileSync(dataFile(), 'utf8')); } catch { threads = []; }
  for (const t of threads) if (t.rungAt && (t.level === 'done' || t.level === 'changed')) t.rungAt = null;
}

function save() {
  fs.writeFileSync(dataFile(), JSON.stringify(threads, null, 2));
}

function changed() {
  save();
  win?.webContents.send('threads', threads);
  updateTray();
}

function updateTray() {
  const open = threads.filter(t => t.state !== 'done');
  const alert = needsAttention(threads);
  tray.setTitle(alert ? ` ● ${alert}` : ` ${open.length}`);
  tray.setToolTip(`Threads: ${open.length} open, ${alert} need you`);
  const top = open.slice(0, 3).map(t => ({
    label: `${t.rungAt ? '🔔 ' : ''}[${t.state}] ${t.title}`,
    click: () => showWin(),
  }));
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(top.length ? top : [{ label: 'No open threads', enabled: false }]),
    { type: 'separator' },
    { label: 'Quick capture', accelerator: hotkey, click: () => showWin(true) },
    { label: 'Pin current terminal tab', click: pinTerminalTab },
    { label: stripBounds ? 'Show strip' : 'Collapse to bubble', click: () => (stripBounds ? showWin() : collapse()) },
    { type: 'separator' },
    { label: 'Settings…', accelerator: 'CommandOrControl+,', click: openSettings },
    { label: 'Quit', role: 'quit' },
  ]));
}

function bubbleBounds(strip) {
  const size = look().bubbleSize, pos = look().position;
  return { x: pos.endsWith('left') ? strip.x : strip.x + strip.width - size,
    y: pos.startsWith('bottom') ? strip.y + strip.height - size : strip.y, width: size, height: size };
}

function collapse() {
  if (stripBounds) return;
  stripBounds = win.getBounds();
  win.setResizable(false);
  win.setBounds(bubbleBounds(stripBounds));
  win.webContents.send('mode', 'bubble');
  updateTray();
}

function placeStrip() {
  const { workArea: a } = screen.getPrimaryDisplay();
  const { width, position } = look(), height = (stripBounds || win.getBounds()).height, m = 20;
  const bounds = { width, height, x: position.endsWith('left') ? a.x + m : a.x + a.width - width - m,
    y: position.startsWith('bottom') ? a.y + a.height - height - m : a.y + m };
  if (stripBounds) { stripBounds = bounds; win.setBounds(bubbleBounds(bounds)); } else win.setBounds(bounds);
}

function applyAppearance(reposition = false) {
  const l = look();
  nativeTheme.themeSource = l.theme;
  win.setOpacity(l.opacity / 100);
  win.webContents.send('appearance', l);
  if (reposition) placeStrip();
}

const publicSettings = () => ({
  appearance: look(), hotkey, login: loginItem.isEnabled(), sound: settings.sound !== false,
  idleMin: settings.idleMin || 25, claudeCommand: settings.claudeCommand || 'claude', quietHours: settings.quietHours || null,
  pairing: eventServer ? `${eventServer.port}:${settings.token}` : null,
});

function setSetting(key, value) {
  if (key === 'login') { loginItem.setEnabled(value); settings.loginOffered = true; }
  else if (key.startsWith('appearance.')) {
    const k = key.slice(11);
    settings.appearance = { ...settings.appearance, [k]: value };
    applyAppearance(['width', 'position', 'bubbleSize'].includes(k));
  } else settings[key] = value;
  saveSettings();
  updateTray();
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) return settingsWin.focus();
  settingsWin = new BrowserWindow({ width: 440, height: 640, title: 'Threads Settings', alwaysOnTop: true, minimizable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  settingsWin.loadFile(path.join(__dirname, 'settings.html'));
  if (process.platform === 'darwin') app.focus({ steal: true });
}

function setHotkey(preferred, explicit = false) {
  globalShortcut.unregisterAll();
  const order = [preferred, ...(explicit && hotkey ? [hotkey] : HOTKEYS.filter(k => k !== preferred))];
  hotkey = order.find(k => { try { return globalShortcut.register(k, onHotkey); } catch { return false; } });
  if (hotkey !== preferred) {
    new Notification({ title: 'Threads', body: `${preferred} is taken by another app or not allowed. Using ${hotkey || 'no shortcut'} instead.` }).show();
  }
  if (explicit || hotkey !== preferred) { settings.hotkey = hotkey; saveSettings(); }
  win?.webContents.send('hotkey', hotkey);
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('hotkey', hotkey);
  if (tray) updateTray();
}

async function onHotkey() {
  const a = await frontApp(false);
  fs.appendFileSync(path.join(app.getPath('userData'), 'hotkey.log'), `${new Date().toISOString()} fired in ${a?.name}\n`);
  captureApp = a && !SELF.includes(a.name) ? a : lastApp;
  showWin(true);
}

async function pinTerminalTab() {
  const a = lastApp;
  if (!terminalFor(a?.name)) {
    return new Notification({ title: 'Threads', body: 'Click into an iTerm2 or Terminal tab first, then pin it.' }).show();
  }
  const tab = await frontTab(a.name);
  if (tab.error) return new Notification({ title: 'Threads could not read the tab', body: tab.error.slice(0, 200) }).show();
  onEvent({ key: `shell:${tab.tty}`, session: ttySession(tab.tty) || undefined, title: tab.title || `${a.name} ${tab.tty}`, source: 'shell', kind: 'pin', level: 'info',
    message: `pinned ${tab.tty}`, create: true, focus: { app: { name: a.name, bundle: a.bundle }, tty: tab.tty } });
  showWin();
}

async function trackFrontApp() {
  if (win?.isFocused()) return;
  const a = await frontApp(false);
  if (a && !SELF.includes(a.name)) lastApp = a;
  if (terminalFor(a?.name)) lastTerminal = a.name;
}

function showWin(capture = false) {
  if (!stripBounds) stripBounds = win.getBounds();
  win.setResizable(true);
  win.setBounds(stripBounds);
  stripBounds = null;
  win.webContents.send('mode', 'strip');
  win.show();
  if (process.platform === 'darwin') app.focus({ steal: true });
  win.focus();
  if (capture) win.webContents.send('capture');
  updateTray();
}

function createWindow() {
  win = new BrowserWindow({
    width: look().width, height: 460,
    frame: false, transparent: true, alwaysOnTop: true, closable: false, resizable: true, skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.setVisibleOnAllWorkspaces(true);
  win.loadFile(path.join(__dirname, 'index.html'));
  placeStrip();
  win.webContents.on('did-finish-load', () => {
    applyAppearance();
    win.webContents.send('threads', threads);
    win.webContents.send('hotkey', hotkey);
    if (!settings.loginOffered && !loginItem.isEnabled()) win.webContents.send('offer-login');
  });
}

function ring() {
  for (const { t, reason } of checkBells(threads)) {
    playSound(reason === 'process finished' ? 'done' : 'needs-you');
    const n = new Notification({ title: `🔔 ${t.title}`, body: reason, silent: true });
    n.on('click', () => jump(t));
    n.show();
    changed();
  }
}

const update = (id, fn) => {
  const t = threads.find(x => x.id === id);
  if (!t) return;
  fn(t);
  t.touchedAt = Date.now();
  t.rungAt = null;
  changed();
};

ipcMain.on('add', (_, line) => {
  if (!line.trim()) return;
  const t = { ...newThread(line, Date.now(), settings.idleMin), app: captureApp || lastApp };
  threads.unshift(t);
  captureApp = null;
  changed();
  const { start: command } = parseCapture(line);
  if (!command) return;
  const { error } = startItem(t.id, { type: 'terminal', command, cwd: settings.startFolder });
  if (error) new Notification({ title: 'Threads could not start it', body: error }).show();
});
ipcMain.on('link', (_, id) => update(id, t => { t.app = lastApp; }));
ipcMain.on('jump', (_, id) => { const t = threads.find(x => x.id === id); if (t) { jump(t); update(id, () => {}); } });
ipcMain.handle('start-defaults', (_, id) => ({ cwd: threads.find(t => t.id === id)?.items?.at(-1)?.cwd || settings.startFolder || os.homedir() }));
ipcMain.handle('start-item', (_, id, what) => startItem(id, what));
ipcMain.handle('choose-folder', async (_, from) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: expandHome(from || '~') });
  return r.canceled ? null : r.filePaths[0];
});
// ↗ on an open item goes to its tab; on a closed one it opens it again.
ipcMain.on('open-item', (_, id, itemId) => {
  const { t, item } = findItem(id, itemId);
  if (!item) return;
  if (item.open) jumpItem(item); else openItem(t, item);
  t.rungAt = null;
  changed();
});
ipcMain.on('remove-item', (_, id, itemId) => {
  const { t, item } = findItem(id, itemId);
  if (!item) return;
  t.items = t.items.filter(i => i !== item);
  start.forget(app.getPath('userData'), itemId);
  syncThread(t);
  changed();
});
ipcMain.on('mute', (_, id, kind) => update(id, t => { t.mute = [...new Set([...(t.mute || []), kind])]; }));
ipcMain.on('state', (_, id, state, note) => update(id, t => {
  t.stateLocked = state !== 'auto';
  t.state = state === 'auto' ? t.autoState || 'running' : state;
  if (note !== undefined) t.note = note;
}));
ipcMain.on('seen', (_, id) => { const t = threads.find(x => x.id === id); if (t) { t.rungAt = null; changed(); } });
ipcMain.on('touch', (_, id) => update(id, () => {}));
ipcMain.on('remove', (_, id) => { for (const i of threads.find(t => t.id === id)?.items || []) start.forget(app.getPath('userData'), i.id); threads = threads.filter(t => t.id !== id); changed(); });
ipcMain.on('move', (_, id, dir) => {
  const i = threads.findIndex(t => t.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= threads.length) return;
  [threads[i], threads[j]] = [threads[j], threads[i]];
  changed();
});
ipcMain.on('hide', collapse);
ipcMain.on('expand', () => showWin());
ipcMain.on('pin-tab', pinTerminalTab);
ipcMain.on('rename', (_, id, title) => update(id, t => { t.title = title; }));
ipcMain.on('recording', (_, on) => { if (on) globalShortcut.unregisterAll(); else setHotkey(hotkey); });
ipcMain.on('set-hotkey', (_, k) => setHotkey(k, true));
ipcMain.on('open-settings', openSettings);
ipcMain.handle('get-settings', publicSettings);
ipcMain.on('set-setting', (_, k, v) => setSetting(k, v));
ipcMain.on('copy', (_, text) => clipboard.writeText(text));
ipcMain.on('login-offer', (_, yes) => { if (yes) loginItem.setEnabled(true); settings.loginOffered = true; saveSettings(); updateTray(); });

app.whenReady().then(() => {
  load();
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'trayTemplate.png'));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  try { settings = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch {}
  createWindow();
  updateTray();
  if (!settings.token) { settings.token = crypto.randomBytes(24).toString('hex'); saveSettings(); }
  setHotkey(settings.hotkey || HOTKEYS[0]);
  startServer({ token: settings.token, onEvent }).then(s => {
    eventServer = s;
    writeConnection(app.getPath('userData'), { port: s.port, token: settings.token });
    updateTray();
  }, e => new Notification({ title: 'Threads', body: e.message }).show());
  setInterval(trackFrontApp, 2_000);
  setInterval(ring, 15_000);
  setInterval(checkItems, 2_000);
  ring();
});

app.on('activate', () => showWin());
app.on('before-quit', () => win?.destroy());
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', e => e.preventDefault());
