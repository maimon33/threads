// Feeds the real strip and settings pages with demo data, for screenshots. Not used by the app.
const { contextBridge, ipcRenderer } = require('electron');
const demo = ipcRenderer.sendSync('demo-data');
const noop = () => {};
const API = ['add', 'setState', 'touch', 'seen', 'remove', 'move', 'link', 'jump', 'startDefaults', 'startItem', 'chooseFolder', 'openItem', 'removeItem', 'mute', 'onHotkey', 'recordHotkey', 'setHotkey', 'onOfferLogin', 'answerLogin', 'pinTab', 'rename', 'openSettings', 'getSettings', 'setSetting', 'copy', 'onAppearance', 'hide', 'expand', 'onMode', 'onThreads', 'onCapture'];
contextBridge.exposeInMainWorld('threads', {
  ...Object.fromEntries(API.map(k => [k, noop])),
  onThreads: fn => setTimeout(() => fn(demo.threads)),
  onAppearance: fn => fn(demo.appearance),
  onHotkey: fn => fn('CommandOrControl+Shift+Space'),
  onMode: fn => demo.mode && setTimeout(() => fn(demo.mode)),
  getSettings: async () => demo.settings,
});
