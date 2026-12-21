// A percentage (download, build, upload) that stops moving.
const STALL_MS = 60_000;

module.exports = {
  id: 'progress',
  description: 'A progress percentage that has not moved for 60s.',
  create: () => {
    let pct = null, since = 0, fired = false;
    return {
      onOutput(text, ctx) {
        const all = [...text.matchAll(/(\d{1,3}(?:\.\d+)?)\s?%/g)];
        if (!all.length) return;
        const p = Number(all.at(-1)[1]);
        if (p !== pct) { pct = p; since = ctx.now; fired = false; }
      },
      onTick(ctx) {
        if (pct === null || pct >= 100 || fired || ctx.now - since < STALL_MS) return;
        fired = true;
        return [{ level: 'needs-you', message: `progress stuck at ${pct}%` }];
      },
    };
  },
};
