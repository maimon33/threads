// No output for a while, but the process is still alive: maybe stuck, maybe waiting.
const { fmtDuration } = require('../util');

module.exports = {
  id: 'silence',
  description: 'No output for --silence seconds (default 300) while the process is still running.',
  create: ({ silence = 300 }) => {
    let firedFor = null;
    return {
      onOutput() {
        if (firedFor === null) return;
        firedFor = null;
        return [{ level: 'info', state: 'running', message: 'output again' }];
      },
      onTick(ctx) {
        const quiet = ctx.now - ctx.lastOutputAt;
        if (quiet < silence * 1000 || firedFor === ctx.lastOutputAt) return;
        firedFor = ctx.lastOutputAt;
        return [{ level: 'needs-you', message: `no output for ${fmtDuration(quiet)}` }];
      },
    };
  },
};
