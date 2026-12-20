const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('threads', {
  add: line => ipcRenderer.send('add', line),
  setState: (id, state, note) => ipcRenderer.send('state', id, state, note),
  touch: id => ipcRenderer.send('touch', id),
  remove: id => ipcRenderer.send('remove', id),
  move: (id, dir) => ipcRenderer.send('move', id, dir),
  link: id => ipcRenderer.send('link', id),
  jump: id => ipcRenderer.send('jump', id),
  mute: (id, kind) => ipcRenderer.send('mute', id, kind),
  onHotkey: fn => ipcRenderer.on('hotkey', (_, k) => fn(k)),
  recordHotkey: on => ipcRenderer.send('recording', on),
  setHotkey: k => ipcRenderer.send('set-hotkey', k),
  onOfferLogin: fn => ipcRenderer.on('offer-login', fn),
  answerLogin: yes => ipcRenderer.send('login-offer', yes),
  pinTab: () => ipcRenderer.send('pin-tab'),
  rename: (id, title) => ipcRenderer.send('rename', id, title),
  hide: () => ipcRenderer.send('hide'),
  expand: () => ipcRenderer.send('expand'),
  onMode: fn => ipcRenderer.on('mode', (_, mode) => fn(mode)),
  onThreads: fn => ipcRenderer.on('threads', (_, list) => fn(list)),
  onCapture: fn => ipcRenderer.on('capture', fn),
});
