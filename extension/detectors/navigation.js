export default {
  id: 'navigation',
  description: 'The tab moved to another URL (rings), or its title changed (recorded only).',
  setup(api) {
    chrome.tabs.onUpdated.addListener(async (tabId, change) => {
      if (!(change.url || change.title) || !(await api.getPin(tabId))) return;
      if (change.url) api.emit(tabId, { kind: 'navigation', level: 'changed', message: `went to ${change.url}` });
      else api.emit(tabId, { kind: 'title', level: 'info', message: `title: ${change.title}` });
    });
  },
};
