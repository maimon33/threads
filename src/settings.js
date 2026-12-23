const api = window.threads;
const $ = id => document.getElementById(id);
const DEFAULTS = { theme: 'system', accent: '#30d158', opacity: 100, fontSize: 13, width: 340, position: 'top-right', bubbleShape: 'circle', bubbleSize: 44 };
const UNITS = { opacity: '%', fontSize: 'px', width: 'px', bubbleSize: 'px' };

function showOutput(id) {
  const out = document.querySelector(`output[for=${id}]`);
  if (out) out.textContent = $(id).value + UNITS[id];
}

function fillAppearance(a) {
  for (const el of document.querySelectorAll('[data-look]')) { el.value = a[el.id]; showOutput(el.id); }
}

(async () => {
  const s = await api.getSettings();
  $('hotkey').textContent = Accel.pretty(s.hotkey);
  $('login').checked = s.login;
  $('idleMin').value = s.idleMin;
  $('claudeCommand').value = s.claudeCommand;
  $('sound').checked = s.sound;
  $('quiet').checked = !!s.quietHours;
  $('quietStart').value = s.quietHours?.start || '22:00';
  $('quietEnd').value = s.quietHours?.end || '08:00';
  $('pairing').textContent = s.pairing || 'Threads event server is not running';
  $('copy').disabled = !s.pairing;
  fillAppearance(s.appearance);
})();

for (const el of document.querySelectorAll('[data-look]')) {
  el.addEventListener('input', () => {
    showOutput(el.id);
    api.setSetting(`appearance.${el.id}`, el.type === 'range' ? Number(el.value) : el.value);
  });
}

$('reset').onclick = () => {
  fillAppearance(DEFAULTS);
  for (const [k, v] of Object.entries(DEFAULTS)) api.setSetting(`appearance.${k}`, v);
};
$('login').onchange = () => api.setSetting('login', $('login').checked);
$('sound').onchange = () => api.setSetting('sound', $('sound').checked);
$('claudeCommand').onchange = () => api.setSetting('claudeCommand', $('claudeCommand').value.trim() || 'claude');
$('idleMin').onchange = () => { const n = Number($('idleMin').value); if (n >= 1) api.setSetting('idleMin', n); };
const saveQuiet = () => api.setSetting('quietHours', $('quiet').checked ? { start: $('quietStart').value, end: $('quietEnd').value } : null);
for (const id of ['quiet', 'quietStart', 'quietEnd']) $(id).onchange = saveQuiet;
$('copy').onclick = () => { api.copy($('pairing').textContent); $('copy').textContent = 'Copied'; };

let recording = false;
$('hotkey').onclick = () => { recording = true; api.recordHotkey(true); $('hotkey').textContent = 'Press keys…'; };
api.onHotkey(k => { $('hotkey').textContent = Accel.pretty(k); });
window.addEventListener('keydown', e => {
  if (!recording) return;
  e.preventDefault();
  const acc = e.key === 'Escape' ? null : Accel.toAccelerator(e);
  if (e.key !== 'Escape' && !acc) return;
  recording = false;
  if (acc) api.setHotkey(acc); else api.recordHotkey(false);
}, true);
