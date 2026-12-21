const started = new Map();
const SLOW_MS = 3000;

export default {
  id: 'load',
  description: 'Page finished loading (when it took over 3s or the tab is in the background).',
  setup(api) {
    chrome.webNavigation.onBeforeNavigate.addListener(d => { if (d.frameId === 0) started.set(d.tabId, d.timeStamp); });
    chrome.webNavigation.onCompleted.addListener(async d => {
      if (d.frameId !== 0 || !(await api.getPin(d.tabId))) return;
      const took = d.timeStamp - (started.get(d.tabId) ?? d.timeStamp);
      const tab = await chrome.tabs.get(d.tabId);
      if (took < SLOW_MS && tab.active) return;
      api.emit(d.tabId, { kind: 'load', level: 'done', message: `loaded in ${(took / 1000).toFixed(1)}s` });
    });
  },
};
