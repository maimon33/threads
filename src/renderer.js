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

const START = {
  terminal: { icon: '⌨', name: 'Terminal', placeholder: 'Command, or empty for a shell', tip: 'Open a terminal tab that belongs to this thread, and run a command in it' },
  agent: { icon: '✳', name: 'Claude Code', placeholder: 'Prompt (optional)', tip: 'Open Claude Code in a terminal tab that belongs to this thread' },
};
const ITEM_STATES = { running: 'running', waiting: 'your turn', done: 'finished', failed: 'failed', 'needs-you': 'needs you' };

async function startForm(t, type, group) {
  editing = true;
  const { cwd } = await api.startDefaults(t.id);
  const command = el('input', { placeholder: START[type].placeholder, spellcheck: false });
  const folder = el('input', { value: cwd, title: 'Folder to start in', spellcheck: false });
  const error = el('div', { className: 'event lvl-failed' });
  const close = () => { editing = false; render(last); };
  const go = async () => {
    const r = await api.startItem(t.id, { type, command: command.value, cwd: folder.value });
    if (r.error) error.textContent = r.error; else close();
  };
  const button = (text, tip, onclick) => Object.assign(el('button', { textContent: text, title: tip }), { onclick });
  const form = el('div', { className: 'start-form' }, command,
    el('div', { className: 'group' }, folder, button('📁', 'Choose a folder', async () => { folder.value = await api.chooseFolder(folder.value) || folder.value; })),
    el('div', { className: 'group' }, button(`▶ ${START[type].name}`, 'Start it (Enter)', go), button('Cancel', 'Esc', close)), error);
  form.onkeydown = e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') go();
    if (e.key === 'Escape') close();
  };
  group.replaceWith(form);
  command.focus();
}

function itemRow(t, item) {
  const state = item.open ? ITEM_STATES[item.state] || item.message : item.message;
  const dot = el('span', { className: 'dot' });
  const color = { 'needs-you': 'lvl-needs-you', failed: 'lvl-failed', running: 'running', waiting: 'waiting' }[item.state] || 'done';
  dot.style.background = `var(--${color})`;
  const name = item.command || START[item.type].name;
  const open = el('button', { textContent: item.open ? '↗' : '▶', title: item.open ? 'Go to this tab' : item.session ? 'Resume this Claude Code session in a new tab' : 'Open it again in a new tab' });
  open.onclick = () => api.openItem(t.id, item.id);
  const drop = el('button', { textContent: '✕', title: "Take it off this thread (doesn't close the tab)" });
  drop.onclick = () => api.removeItem(t.id, item.id);
  return el('div', { className: 'item', title: `${START[item.type].name} in ${item.cwd}\n${item.message} · ${ago(Date.now() - item.at)}` },
    dot, el('span', { className: 'name', textContent: `${START[item.type].icon} ${name}` }), el('span', { className: 'hint', textContent: state }), open, drop);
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
        t.rungAt ? api.seen(t.id) : render(last);
      }, 250);
    };
    title.ondblclick = () => { clearTimeout(clickTimer); rename(t, title); };
    li.append(el('div', { className: 'row' }, dot, title));
    list.append(li);
    if (!expanded.has(t.id)) continue;

    const details = el('div', { className: 'details' });
    const label = text => el('span', { className: 'label', textContent: text });
    const btn = (text, tip, onclick) => Object.assign(el('button', { textContent: text, title: tip }), { onclick });

    const status = [`last activity ${ago(Date.now() - t.touchedAt)}`];
    if (t.state === 'running') status.push(`rings if idle ${t.idleMin}m`);
    if (t.pid) status.push(`watching pid ${t.pid}`);
    details.append(el('div', { className: 'meta', textContent: status.join(' · ') }));
    if (t.state === 'parked' && t.note) details.append(el('div', { className: 'meta', textContent: `↳ ${t.note}` }));
    const latest = t.events?.[0];
    if (latest) {
      const line = el('div', { className: `event lvl-${latest.level}`, textContent: `${latest.message || latest.kind} · ${ago(Date.now() - latest.at)} ` });
      if (latest.level !== 'info' && !t.mute?.includes(latest.kind)) line.append(btn('🔕', `Stop ringing for "${latest.kind}" events on this thread`, () => api.mute(t.id, latest.kind)));
      details.append(line);
    }

    const state = el('select', { title: 'Auto: Threads sets the state from what it sees (exit codes, prompts, Claude). Picking a state yourself overrides that until you choose Auto again.' });
    const detected = t.autoState ? ` (${t.autoState})` : '';
    state.append(el('option', { value: 'auto', textContent: `Auto${detected}` }), ...STATES.map(s => el('option', { value: s, textContent: s[0].toUpperCase() + s.slice(1), title: STATE_TIPS[s] })));
    state.value = t.stateLocked ? t.state : 'auto';
    state.onchange = () => (state.value === 'parked' ? askNote(li, t) : api.setState(t.id, state.value));
    const lockNote = el('span', { className: 'hint', textContent: t.stateLocked ? '🔒 set by you' : `now ${t.state}` });
    details.append(el('div', { className: 'group' }, label('State'), state, lockNote));

    const target = t.focus?.tab ? 'browser tab' : t.focus?.tty ? `${(t.focus.app || {}).name || 'terminal'} tab` : (t.focus?.app || t.app)?.name;
    const linkGroup = el('div', { className: 'group' }, label('Linked to'));
    if (target) linkGroup.append(btn(`↗ ${target}`, 'Go back to the tab or window this thread is linked to', () => api.jump(t.id)));
    else linkGroup.append(el('span', { className: 'hint', textContent: 'nothing yet' }));
    linkGroup.append(btn('📎', 'Link this thread to the app you were in last', () => api.link(t.id)));
    details.append(linkGroup);

    for (const item of t.items || []) details.append(itemRow(t, item));
    const startGroup = el('div', { className: 'group' }, label('Start'));
    for (const type of Object.keys(START)) startGroup.append(btn(`▶ ${START[type].name}`, START[type].tip, () => startForm(t, type, startGroup)));
    details.append(startGroup);

    details.append(el('div', { className: 'group' },
      btn('⏱ Still on it', `Reset the idle timer: it rings again after ${t.idleMin} minutes without activity`, () => api.touch(t.id)),
      el('span', { className: 'spacer' }),
      btn('✎', 'Rename this thread', () => rename(t, title)),
      btn('↑', 'Move up: higher priority', () => api.move(t.id, -1)),
      btn('↓', 'Move down: lower priority', () => api.move(t.id, 1)),
      btn('✕', 'Delete this thread', () => api.remove(t.id))));
    li.append(details);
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
api.onHotkey(k => { capture.placeholder = `Find, or type a new thread + Enter  (${Accel.pretty(k)})`; });

api.onAppearance(a => {
  const root = document.documentElement.style;
  root.setProperty('--accent', a.accent);
  root.setProperty('--font-size', `${a.fontSize}px`);
  root.setProperty('--bubble-size', `${a.bubbleSize}px`);
  root.setProperty('--bubble-radius', { circle: '50%', rounded: '28%', square: '6px' }[a.bubbleShape]);
});
document.getElementById('settings').onclick = () => api.openSettings();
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
