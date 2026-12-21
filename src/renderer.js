const api = window.threads;
const list = document.getElementById('list');
const capture = document.getElementById('capture');
const STATES = ['running', 'waiting', 'parked', 'done'];
const STATE_TIPS = {
  running: "I'm working on this now",
  waiting: 'Blocked on someone or something',
  parked: 'Set aside, with a "where was I?" note',
  done: 'Finished',
};

const ago = ms => {
  const m = Math.round(ms / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`;
};

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function askNote(li, t) {
  const input = el('input', { className: 'note', placeholder: 'Where was I? (Enter to park)', value: t.note || '' });
  input.onkeydown = e => {
    if (e.key === 'Enter') api.setState(t.id, 'parked', input.value);
    if (e.key === 'Escape') input.remove();
  };
  li.append(input);
  input.focus();
}

const expanded = new Set();
let editing = false, clickTimer;

function rename(t, titleEl) {
  editing = true;
  const input = el('input', { className: 'rename', value: t.title });
  const done = save => {
    if (!editing) return;
    editing = false;
    if (save && input.value.trim() && input.value.trim() !== t.title) api.rename(t.id, input.value.trim());
    else render(last);
  };
  input.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
  input.onblur = () => done(true);
  titleEl.replaceWith(input);
  input.focus();
  input.select();
}

function render(threads) {
  if (editing) return;
  list.replaceChildren();
  if (!threads.length) list.append(el('li', { className: 'empty', textContent: 'Nothing in flight. Use the capture shortcut anywhere.' }));
  const q = document.body.classList.contains('capturing') ? capture.value.replace(/#\w+\s+\S+/g, '').trim().toLowerCase() : '';
  const shown = threads.filter(t => !q || t.title.toLowerCase().includes(q));
  if (q && !shown.length) list.append(el('li', { className: 'empty', textContent: 'No match. Press Enter to add it as a new thread.' }));
  for (const t of shown) {
    const li = el('li', { className: `${t.state}${t.rungAt ? ' alert' : ''}` });
    const dot = el('span', { className: 'dot' });
    dot.style.background = t.rungAt && t.level ? `var(--lvl-${t.level})` : `var(--${t.state})`;
    const title = el('span', { className: 'title', textContent: (t.rungAt ? '🔔 ' : '') + t.title, title: 'Click: show options · Double-click: rename' });
    title.onclick = () => {
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => {
        expanded.has(t.id) ? expanded.delete(t.id) : expanded.add(t.id);
        api.touch(t.id);
      }, 250);
    };
    title.ondblclick = () => { clearTimeout(clickTimer); rename(t, title); };
    li.append(el('div', { className: 'row' }, dot, title));
    list.append(li);
    if (!expanded.has(t.id)) continue;

    const meta = [t.state, `touched ${ago(Date.now() - t.touchedAt)}`];
    if (t.pid) meta.push(`watching pid ${t.pid}`);
    if (t.app) meta.push(`in ${t.app.name}${t.app.window ? ` — ${t.app.window}` : ''}`);
    if (t.state === 'parked' && t.note) meta.push(`↳ ${t.note}`);
    li.append(el('div', { className: 'meta', textContent: meta.join(' · ') }));
    const last = t.events?.[0];
    if (last) {
      const mute = el('button', { textContent: '🔕', title: `Stop ringing for "${last.kind}" on this thread` });
      mute.onclick = () => api.mute(t.id, last.kind);
      const line = el('div', { className: `event lvl-${last.level}`, textContent: `${last.kind}: ${last.message} · ${ago(Date.now() - last.at)} ` });
      if (last.level !== 'info' && !t.mute?.includes(last.kind)) line.append(mute);
      li.append(line);
    }

    const actions = el('div', { className: 'actions' });
    for (const s of STATES) {
      const b = el('button', { textContent: s, className: s === t.state ? 'on' : '', title: STATE_TIPS[s] });
      b.onclick = () => (s === 'parked' ? askNote(li, t) : api.setState(t.id, s));
      actions.append(b);
    }
    const up = el('button', { textContent: '↑', title: 'Move up: higher priority' });
    up.onclick = () => api.move(t.id, -1);
    const down = el('button', { textContent: '↓', title: 'Move down: lower priority' });
    down.onclick = () => api.move(t.id, 1);
    const del = el('button', { textContent: '✕', title: 'Delete this thread' });
    del.onclick = () => api.remove(t.id);
    const link = el('button', { textContent: '📎', title: 'Link to the app you were last in' });
    link.onclick = () => api.link(t.id);
    const ren = el('button', { textContent: '✎', title: 'Rename this thread' });
    ren.onclick = () => rename(t, title);
    actions.append(ren, up, down, link, del);
    const target = t.focus?.tab ? 'tab' : t.focus?.tty ? `${(t.focus.app || {}).name || 'terminal'} tab` : (t.focus?.app || t.app)?.name;
    if (target) {
      const jump = el('button', { textContent: `↗ ${target}`, title: 'Go back to the tab or app this thread is linked to' });
      jump.onclick = () => api.jump(t.id);
      actions.prepend(jump);
    }
    li.append(actions);
  }
}

const bubble = document.getElementById('bubble');
bubble.onclick = () => api.expand();

function renderBubble(threads) {
  bubble.textContent = threads.filter(t => t.state !== 'done').length;
  bubble.classList.toggle('alert', threads.some(t => t.rungAt && t.state !== 'done'));
}

let last = [];
api.onThreads(threads => { last = threads; render(threads); renderBubble(threads); });
api.onMode(mode => document.body.classList.toggle('bubble', mode === 'bubble'));
const hotkeyBtn = document.getElementById('hotkey');
const isMac = navigator.platform.startsWith('Mac');
const pretty = k => !k ? 'no shortcut' : !isMac ? k.replace('CommandOrControl', 'Ctrl') :
  k.replace(/CommandOrControl\+|Command\+/, '⌘').replace('Control+', '⌃').replace('Alt+', '⌥').replace('Shift+', '⇧');
let currentHotkey = null, recording = false;

api.onHotkey(k => {
  currentHotkey = k;
  hotkeyBtn.textContent = `⌨ ${pretty(k)}`;
  capture.placeholder = `Find, or type a new thread + Enter  (${pretty(k)})`;
});

const KEYS = { Space: 'Space', Enter: 'Return', Tab: 'Tab', Backspace: 'Backspace', ArrowUp: 'Up', ArrowDown: 'Down',
  ArrowLeft: 'Left', ArrowRight: 'Right', Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'",
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };

function toAccelerator(e) {
  const key = KEYS[e.code] || e.code.match(/^(?:Key|Digit)(.)$/)?.[1] || e.code.match(/^F\d{1,2}$/)?.[0];
  if (!key) return null;
  const mods = [e.metaKey && (isMac ? 'Command' : 'Super'), e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!mods.length && !/^F\d/.test(key)) return null;
  return [...mods, key].join('+');
}

hotkeyBtn.onclick = () => {
  recording = true;
  api.recordHotkey(true);
  hotkeyBtn.textContent = 'Press keys…';
};

window.addEventListener('keydown', e => {
  if (!recording) return;
  e.preventDefault();
  e.stopPropagation();
  const acc = e.key === 'Escape' ? null : toAccelerator(e);
  if (e.key !== 'Escape' && !acc) return;
  recording = false;
  if (acc) api.setHotkey(acc); else api.recordHotkey(false);
  hotkeyBtn.textContent = `⌨ ${pretty(acc || currentHotkey)}`;
}, true);
function openCapture() {
  document.body.classList.add('capturing');
  capture.focus();
  capture.select();
}

function closeCapture() {
  capture.value = '';
  document.body.classList.remove('capturing');
  render(last);
}

api.onCapture(openCapture);
document.getElementById('find').onclick = () => (document.body.classList.contains('capturing') ? closeCapture() : openCapture());
capture.oninput = () => render(last);
capture.onblur = () => { if (!capture.value.trim()) closeCapture(); };
setInterval(() => render(last), 30_000);

capture.onkeydown = e => {
  if (e.key === 'Enter') { api.add(capture.value); closeCapture(); }
  if (e.key === 'Escape') { if (capture.value) closeCapture(); else api.hide(); }
};
document.getElementById('hide').onclick = () => api.hide();
document.getElementById('pin-tab').onclick = () => api.pinTab();

const offer = document.getElementById('offer');
api.onOfferLogin(() => { offer.hidden = false; });
for (const [id, yes] of [['offer-yes', true], ['offer-no', false], ['offer-close', false]]) {
  document.getElementById(id).onclick = () => { api.answerLogin(yes); offer.hidden = true; };
}
