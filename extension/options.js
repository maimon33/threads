const $ = id => document.getElementById(id);
$('save').onclick = async () => {
  const [port, token] = $('code').value.trim().split(':');
  if (!port || !token) { $('status').textContent = 'That does not look like a pairing code.'; return; }
  await chrome.storage.local.set({ conn: { port: Number(port), token } });
  $('status').textContent = `Saved. Threads app: ${await chrome.runtime.sendMessage({ type: 'health' })}`;
};
