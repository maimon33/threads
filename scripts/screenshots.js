// Renders the real UI with demo data and writes README images to docs/screenshots/.
//   npx electron scripts/screenshots.js
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');
const fs = require('fs');
const path = require('path');

const SCALE = 2;
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const SRC = path.join(__dirname, '..', 'src');
const min = m => Date.now() - m * 60_000;
const APPEARANCE = { theme: 'system', accent: '#30d158', opacity: 100, fontSize: 13, width: 340, position: 'top-right', bubbleShape: 'circle', bubbleSize: 44 };

const THREADS = [
  { id: '1', title: 'Claude: payments-service', state: 'waiting', autoState: 'waiting', level: 'needs-you', rungAt: min(1), touchedAt: min(1), idleMin: 25,
    focus: { app: { name: 'iTerm' }, tty: '/dev/ttys004' }, events: [{ at: min(1), kind: 'agent', level: 'needs-you', message: 'Claude needs your permission to use Bash' }] },
  { id: '2', title: 'Deploy api to staging', state: 'running', autoState: 'running', touchedAt: min(3), idleMin: 25,
    focus: { app: { name: 'iTerm' }, tty: '/dev/ttys002' }, events: [{ at: min(3), kind: 'progress', level: 'info', message: 'rolling out 3/5 pods' }],
    items: [
      { id: 'a', type: 'terminal', command: 'npm run dev', cwd: '~/api', open: true, state: 'running', message: 'started', at: min(12) },
      { id: 'b', type: 'agent', command: 'watch the rollout', cwd: '~/api', open: true, state: 'waiting', message: 'Claude finished, your turn', at: min(2) },
      { id: 'c', type: 'terminal', command: 'npm test', cwd: '~/api', open: false, state: null, message: 'closed', at: min(30) },
    ] },
  { id: '3', title: 'PR #482: rate limiter', state: 'waiting', autoState: 'waiting', level: 'done', touchedAt: min(12), idleMin: 25,
    focus: { tab: { tabId: 1 } }, events: [{ at: min(12), kind: 'ci', level: 'done', message: 'CI/deploy passed' }] },
  { id: '4', title: 'npm test (web)', state: 'done', autoState: 'done', level: 'done', touchedAt: min(18), idleMin: 25,
    events: [{ at: min(18), kind: 'exit', level: 'done', message: '✓ finished in 2m14s' }] },
  { id: '5', title: 'Why is prod p99 slow?', state: 'parked', stateLocked: true, note: 'check the redis pool size next', touchedAt: min(95), idleMin: 25 },
];

const shots = [
  { name: 'strip-dark', page: 'index.html', theme: 'dark', size: [340, 330], expand: [] },
  { name: 'strip-light-expanded', page: 'index.html', theme: 'light', size: [340, 470], expand: ['2'] },
  { name: 'settings-dark', page: 'settings.html', theme: 'dark', size: [440, 800] },
  { name: 'bubble', page: 'index.html', theme: 'dark', size: [44, 44], mode: 'bubble', threads: THREADS },
];

let current;
ipcMain.on('demo-data', e => {
  e.returnValue = { threads: current.threads || THREADS, appearance: APPEARANCE, mode: current.mode,
    settings: { appearance: APPEARANCE, hotkey: 'CommandOrControl+Shift+Space', login: false, sound: true, idleMin: 25, claudeCommand: 'claude',
      quietHours: { start: '22:00', end: '08:00' }, pairing: '47321:3f9c…e1a7' } };
});

async function capture(shot) {
  current = shot;
  nativeTheme.themeSource = shot.theme;
  const win = new BrowserWindow({ width: shot.size[0] * SCALE, height: shot.size[1] * SCALE, show: false, frame: false, transparent: shot.mode === 'bubble',
    backgroundColor: shot.mode === 'bubble' ? '#00000000' : shot.theme === 'dark' ? '#1c1c1e' : '#f9f9fb',
    webPreferences: { offscreen: true, preload: path.join(__dirname, 'demo-preload.js') } });
  await win.loadFile(path.join(SRC, shot.page));
  win.webContents.setZoomFactor(SCALE);
  await new Promise(r => setTimeout(r, 300));
  for (const id of shot.expand || []) {
    await win.webContents.executeJavaScript(`(() => { const t = [...document.querySelectorAll('#list li .title')][${THREADS.findIndex(t => t.id === id)}]; t.click(); })()`);
  }
  await new Promise(r => setTimeout(r, 900));
  const img = await win.webContents.capturePage();
  win.destroy();
  return img;
}

app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const images = {};
  for (const shot of shots) {
    images[shot.name] = (await capture(shot)).toDataURL();
    fs.writeFileSync(path.join(OUT, `${shot.name}.png`), Buffer.from(images[shot.name].split(',')[1], 'base64'));
  }
  // Hero: the shots composed on a backdrop, rendered at 2x.
  const hero = new BrowserWindow({ width: 1280 * SCALE, height: 720 * SCALE, show: false, frame: false, webPreferences: { offscreen: true } });
  const html = fs.readFileSync(path.join(__dirname, 'hero.html'), 'utf8').replace(/\{\{(\w[\w-]*)\}\}/g, (_, k) => images[k]);
  await hero.loadURL(`data:text/html;base64,${Buffer.from(html).toString('base64')}`);
  hero.webContents.setZoomFactor(SCALE);
  await new Promise(r => setTimeout(r, 800));
  fs.writeFileSync(path.join(OUT, 'hero.png'), (await hero.webContents.capturePage()).toPNG());
  console.log(`wrote ${shots.length + 1} images to ${OUT}`);
  app.quit();
});
