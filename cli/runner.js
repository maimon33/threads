// Feeds a process's output, clock ticks and exit to every detector and passes their events to `emit`.
const { stripAnsi } = require('./util');

function createRunner({ detectors, opts = {}, emit, now = Date.now() }) {
  const instances = detectors.map(d => ({ id: d.id, ...d.create(opts) }));
  const ctx = { startedAt: now, lastOutputAt: now, now, lastLine: '', recentLines: [], proc: null };

  const fire = (inst, events) => {
    for (const e of events || []) emit({ kind: inst.id, ...e });
  };

  return {
    ctx,
    feed(raw, at = Date.now()) {
      Object.assign(ctx, { now: at, lastOutputAt: at });
      const text = stripAnsi(raw);
      const parts = (ctx.lastLine + text).split('\n');
      ctx.lastLine = parts.pop();
      ctx.recentLines = [...ctx.recentLines, ...parts].slice(-20);
      for (const inst of instances) {
        if (inst.onOutput) fire(inst, inst.onOutput(text, ctx));
        if (inst.onLine) for (const line of parts) fire(inst, inst.onLine(line, ctx));
      }
    },
    tick(at = Date.now(), proc = null) {
      Object.assign(ctx, { now: at, proc });
      for (const inst of instances) if (inst.onTick) fire(inst, inst.onTick(ctx));
    },
    exit(result, at = Date.now()) {
      ctx.now = at;
      if (ctx.lastLine) for (const inst of instances) if (inst.onLine) fire(inst, inst.onLine(ctx.lastLine, ctx));
      for (const inst of instances) if (inst.onExit) fire(inst, inst.onExit(result, ctx));
    },
  };
}

module.exports = { createRunner };
