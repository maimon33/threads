// CI, deploy and code-review status flips (GitHub, GitLab, CircleCI, Vercel, Netlify, Jenkins... by wording).
(window.__threadsDetectors ||= []).push({
  id: 'ci',
  description: 'CI/deploy turns green or red; a PR gets approved, changes requested, or a new comment.',
  start(pin, emit) {
    const RULES = [
      { re: /all checks have passed|build (succeeded|passed)|pipeline (passed|succeeded)|deploy(ment)? (succeeded|is live|ready)|workflow run succeeded/i, level: 'done', message: 'CI/deploy passed' },
      { re: /some checks were not successful|checks? failed|build failed|pipeline failed|deploy(ment)? failed|workflow run failed/i, level: 'failed', message: 'CI/deploy failed' },
      { re: /approved these changes/i, level: 'done', message: 'review approved' },
      { re: /requested changes/i, level: 'needs-you', message: 'changes requested' },
    ];
    const COMMENTS = '.timeline-comment, .js-comment, [data-testid="comment-body"], .note-body';
    const text = () => document.body.innerText;
    const matched = new Set(RULES.filter(r => r.re.test(text())));
    let comments = document.querySelectorAll(COMMENTS).length, timer;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const t = text();
        for (const r of RULES) {
          const hit = r.re.test(t);
          if (hit && !matched.has(r)) emit({ level: r.level, message: r.message });
          hit ? matched.add(r) : matched.delete(r);
        }
        const n = document.querySelectorAll(COMMENTS).length;
        if (n > comments) emit({ level: 'changed', message: `${n - comments} new comment${n - comments > 1 ? 's' : ''}` });
        comments = n;
      }, 1500);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  },
});
