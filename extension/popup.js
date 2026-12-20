const $ = id => document.getElementById(id);
const lines = id => $(id).value.split('\n').map(s => s.trim()).filter(Boolean);

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pin = await chrome.runtime.sendMessage({ type: 'getPin', tabId: tab.id });
  $('title').value = pin?.title || tab.title;
  $('appear').value = (pin?.appear || []).join('\n');
  $('disappear').value = (pin?.disappear || []).join('\n');
  if (pin) { $('heading').textContent = 'This tab is pinned'; $('pin').textContent = 'Update'; $('unpin').hidden = false; }
  $('status').textContent = `Threads app: ${await chrome.runtime.sendMessage({ type: 'health' })}`;

  $('pin').onclick = async () => {
    await chrome.runtime.sendMessage({ type: 'pin', tab: { id: tab.id, title: tab.title, url: tab.url }, title: $('title').value, appear: lines('appear'), disappear: lines('disappear') });
    window.close();
  };
  $('unpin').onclick = async () => { await chrome.runtime.sendMessage({ type: 'unpin', tabId: tab.id }); window.close(); };
})();
