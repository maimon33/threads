// The page content changed while you weren't looking at it.
(window.__threadsDetectors ||= []).push({
  id: 'change',
  description: 'Page text changed while the tab was in the background.',
  start(pin, emit) {
    const snap = () => document.body.innerText.slice(0, 50_000);
    let seen = snap(), fired = false;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { seen = snap(); fired = false; } });
    setInterval(() => {
      if (!document.hidden || fired) return;
      const now = snap();
      if (now !== seen) { fired = true; emit({ level: 'changed', message: 'page content changed' }); }
    }, 5000);
  },
});
