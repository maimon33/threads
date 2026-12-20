export default {
  id: 'audio',
  description: 'Audio or video in the tab started or stopped playing.',
  setup(api) {
    chrome.tabs.onUpdated.addListener(async (tabId, change) => {
      if (change.audible === undefined || !(await api.getPin(tabId))) return;
      api.emit(tabId, { kind: 'audio', level: 'changed', message: change.audible ? 'started playing' : 'stopped playing' });
    });
  },
};
