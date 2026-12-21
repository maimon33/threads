const IGNORE = ['net::ERR_ABORTED'];

export default {
  id: 'http',
  description: 'The page returned an HTTP error (4xx/5xx) or failed to load (DNS, connection, certificate).',
  setup(api) {
    chrome.webRequest.onCompleted.addListener(async d => {
      if (d.statusCode >= 400 && (await api.getPin(d.tabId))) api.emit(d.tabId, { kind: 'http', level: 'failed', message: `HTTP ${d.statusCode} ${d.url}` });
    }, { urls: ['<all_urls>'], types: ['main_frame'] });
    chrome.webRequest.onErrorOccurred.addListener(async d => {
      if (!IGNORE.includes(d.error) && (await api.getPin(d.tabId))) api.emit(d.tabId, { kind: 'http', level: 'failed', message: `${d.error} ${d.url}` });
    }, { urls: ['<all_urls>'], types: ['main_frame'] });
  },
};
