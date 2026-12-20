// A login wall or expired session showed up after the page was pinned.
(window.__threadsDetectors ||= []).push({
  id: 'login',
  description: 'A password field or "session expired / sign in again" message appears.',
  start(pin, emit) {
    const WALL = /session (has )?expired|you('ve| have) been (signed|logged) out|(sign|log) ?in (again|to continue)|timed out due to inactivity/i;
    const visible = el => el.offsetParent !== null;
    const check = () => [...document.querySelectorAll('input[type=password]')].some(visible) || WALL.test(document.body.innerText);
    let was = check(), timer;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const now = check();
        if (now && !was) emit({ level: 'needs-you', message: 'login or session timeout' });
        was = now;
      }, 1500);
    }).observe(document.body, { subtree: true, childList: true });
  },
});
