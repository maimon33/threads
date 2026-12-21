const { fmtDuration } = require('../util');

module.exports = {
  id: 'exit',
  description: 'Process finished: ✓ on exit 0, ✗ on a non-zero code or a signal, with how long it ran.',
  create: () => ({
    onExit({ code, signal }, ctx) {
      const took = fmtDuration(ctx.now - ctx.startedAt);
      if (signal) return [{ level: 'failed', state: 'waiting', message: `✗ killed by ${signal} after ${took}` }];
      if (code === 130) return [{ level: 'info', state: 'done', message: `interrupted after ${took}` }];
      return [code === 0
        ? { level: 'done', state: 'done', message: `✓ finished in ${took}` }
        : { level: 'failed', state: 'waiting', message: `✗ exit ${code} after ${took}` }];
    },
  }),
};
