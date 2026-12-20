// Text you chose when pinning: ring when it appears ("In stock", "Done") or disappears ("Processing…").
(window.__threadsDetectors ||= []).push({
  id: 'text',
  description: 'Text you choose appears or disappears on the page.',
  start(pin, emit) {
    const appear = pin.appear || [], disappear = pin.disappear || [];
    if (!appear.length && !disappear.length) return;
    const has = t => document.body.innerText.toLowerCase().includes(t.toLowerCase());
    const state = new Map([...appear, ...disappear].map(t => [t, has(t)]));
    let timer;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        for (const t of appear) if (!state.get(t) && has(t)) emit({ level: 'needs-you', message: `"${t}" appeared` });
        for (const t of disappear) if (state.get(t) && !has(t)) emit({ level: 'needs-you', message: `"${t}" is gone` });
        for (const t of state.keys()) state.set(t, has(t));
      }, 1000);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  },
});
