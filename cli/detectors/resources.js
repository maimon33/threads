// CPU or memory of the whole process tree. ctx.proc is sampled by the runner: { cpu: percent, rssMB }.
const CPU_PCT = 90, CPU_MS = 60_000;

module.exports = {
  id: 'resources',
  description: `Process tree above ${CPU_PCT}% CPU for a minute, or above --max-mem MB (default 4096).`,
  create: ({ maxMem = 4096 }) => {
    let hotSince = null, cpuFired = false, memFired = false;
    return {
      onTick(ctx) {
        if (!ctx.proc) return;
        const out = [];
        if (ctx.proc.cpu >= CPU_PCT) hotSince ??= ctx.now; else { hotSince = null; cpuFired = false; }
        if (hotSince !== null && !cpuFired && ctx.now - hotSince >= CPU_MS) {
          cpuFired = true;
          out.push({ level: 'needs-you', message: `burning CPU: ${Math.round(ctx.proc.cpu)}% for a minute` });
        }
        if (!memFired && ctx.proc.rssMB >= maxMem) {
          memFired = true;
          out.push({ level: 'needs-you', message: `using ${Math.round(ctx.proc.rssMB)} MB of memory` });
        }
        return out;
      },
    };
  },
};
