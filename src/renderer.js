const api = window.threads;
const list = document.getElementById('list');
const capture = document.getElementById('capture');
const STATES = ['running', 'waiting', 'parked', 'done'];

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

function render(threads) {
  list.replaceChildren();
  if (!threads.length) list.append(el('li', { className: 'empty', textContent: 'Nothing in flight. Use the capture shortcut anywhere.' }));
  for (const t of threads) {
    const li = el('li', { className: `${t.state}${t.rungAt ? ' alert' : ''}` });
    const dot = el('span', { className: 'dot' });
    dot.style.background = `var(--${t.state})`;
    const title = el('span', { className: 'title', textContent: (t.rungAt ? '🔔 ' : '') + t.title, title: 'Click: I touched this (resets idle timer)' });
    title.onclick = () => api.touch(t.id);
    li.append(el('div', { className: 'row' }, dot, title));

    const meta = [t.state, `touched ${ago(Date.now() - t.touchedAt)}`];
    if (t.pid) meta.push(`watching pid ${t.pid}`);
    if (t.app) meta.push(`in ${t.app.name}${t.app.window ? ` — ${t.app.window}` : ''}`);
    if (t.state === 'parked' && t.note) meta.push(`↳ ${t.note}`);
    li.append(el('div', { className: 'meta', textContent: meta.join(' · ') }));

    const actions = el('div', { className: 'actions' });
    for (const s of STATES) {
      const b = el('button', { textContent: s, className: s === t.state ? 'on' : '' });
      b.onclick = () => (s === 'parked' ? askNote(li, t) : api.setState(t.id, s));
      actions.append(b);
    }
    const up = el('button', { textContent: '↑', title: 'Higher priority' });
    up.onclick = () => api.move(t.id, -1);
    const down = el('button', { textContent: '↓', title: 'Lower priority' });
    down.onclick = () => api.move(t.id, 1);
    const del = el('button', { textContent: '✕', title: 'Delete' });
    del.onclick = () => api.remove(t.id);
    const link = el('button', { textContent: '📎', title: 'Link to the app you were last in' });
    link.onclick = () => api.link(t.id);
    actions.append(up, down, link, del);
    if (t.app) {
      const jump = el('button', { textContent: `↗ ${t.app.name}`, title: 'Jump back to this app' });
      jump.onclick = () => api.jump(t.id);
      actions.prepend(jump);
    }
    li.append(actions);
    list.append(li);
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
api.onHotkey(k => { capture.placeholder = `What's in flight?  (${k || 'no shortcut'})  #pid 123`; });
api.onCapture(() => { capture.focus(); capture.select(); });
setInterval(() => render(last), 30_000);

capture.onkeydown = e => {
  if (e.key === 'Enter') { api.add(capture.value); capture.value = ''; }
  if (e.key === 'Escape') api.hide();
};
document.getElementById('hide').onclick = () => api.hide();
