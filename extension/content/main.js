// Runs the content detectors once per page. Each detector file pushes { id, description, start(pin, emit) }
// onto window.__threadsDetectors. emit({ level, message }) sends an event for this tab.
(async () => {
  if (window.__threadsStarted) return;
  window.__threadsStarted = true;
  const pin = await chrome.runtime.sendMessage({ type: 'getPin', tabId: null }).catch(() => null);
  for (const d of window.__threadsDetectors || []) {
    const emit = e => chrome.runtime.sendMessage({ type: 'event', kind: d.id, ...e });
    try { d.start(pin || {}, emit); } catch (err) { console.warn(`[threads] ${d.id}`, err); }
  }
})();
