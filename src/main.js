const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, Notification, nativeImage, shell, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const { newThread, checkBells, needsAttention } = require('./threads');

const HOTKEY = 'CommandOrControl+Shift+Space';
const dataFile = () => path.join(app.getPath('userData'), 'threads.json');

let threads = [];
let win, tray, stripBounds;
const BUBBLE = 44;

function load() {
  try { threads = JSON.parse(fs.readFileSync(dataFile(), 'utf8')); } catch { threads = []; }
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
    { label: 'Quick capture', accelerator: HOTKEY, click: () => showWin(true) },
    { label: stripBounds ? 'Show strip' : 'Collapse to bubble', click: () => (stripBounds ? showWin() : collapse()) },
    { type: 'separator' },
    { label: 'Quit', role: 'quit' },
  ]));
}

function collapse() {
  if (stripBounds) return;
  stripBounds = win.getBounds();
  win.setResizable(false);
  win.setBounds({ x: stripBounds.x + stripBounds.width - BUBBLE, y: stripBounds.y, width: BUBBLE, height: BUBBLE });
  win.webContents.send('mode', 'bubble');
  updateTray();
}

function showWin(capture = false) {
  if (!stripBounds) stripBounds = win.getBounds();
  win.setResizable(true);
  win.setBounds(stripBounds);
  stripBounds = null;
  win.webContents.send('mode', 'strip');
  win.show();
  win.focus();
  if (capture) win.webContents.send('capture');
  updateTray();
}

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    width: 340, height: 460,
    x: workArea.x + workArea.width - 360, y: workArea.y + 20,
    frame: false, transparent: true, alwaysOnTop: true, closable: false, resizable: true, skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.setVisibleOnAllWorkspaces(true);
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('did-finish-load', () => win.webContents.send('threads', threads));
}

function ring() {
  for (const { t, reason } of checkBells(threads)) {
    shell.beep();
    new Notification({ title: `🔔 ${t.title}`, body: reason }).show();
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

ipcMain.on('add', (_, line) => { if (line.trim()) { threads.unshift(newThread(line)); changed(); } });
ipcMain.on('state', (_, id, state, note) => update(id, t => { t.state = state; if (note !== undefined) t.note = note; }));
ipcMain.on('touch', (_, id) => update(id, () => {}));
ipcMain.on('remove', (_, id) => { threads = threads.filter(t => t.id !== id); changed(); });
ipcMain.on('move', (_, id, dir) => {
  const i = threads.findIndex(t => t.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= threads.length) return;
  [threads[i], threads[j]] = [threads[j], threads[i]];
  changed();
});
ipcMain.on('hide', collapse);
ipcMain.on('expand', () => showWin());

app.whenReady().then(() => {
  load();
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'trayTemplate.png'));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  createWindow();
  updateTray();
  globalShortcut.register(HOTKEY, () => showWin(true));
  setInterval(ring, 15_000);
  ring();
});

app.on('activate', () => showWin());
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', e => e.preventDefault());
