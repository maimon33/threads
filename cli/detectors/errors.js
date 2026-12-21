// Common error markers. Rings at most once a minute so a stack trace is one bell, not fifty.
const ERRORS = [
  /^(error|fatal)\b[:\s]/i, /\b(Error|Exception):\s/, /^Traceback \(most recent call last\)/, /^panic:/,
  /Segmentation fault|core dumped/, /^npm ERR!/, /\bBUILD FAILED\b/, /command not found/, /permission denied/i,
  /\bOOMKilled\b|out of memory/i,
];
const EVERY_MS = 60_000;

module.exports = {
  id: 'errors',
  description: 'Error markers in output: "Error:", tracebacks, panics, segfaults, npm ERR!, BUILD FAILED, OOM.',
  ERRORS,
  create: () => {
    let last = -Infinity;
    return {
      onLine(line, ctx) {
        if (ctx.now - last < EVERY_MS || !ERRORS.some(r => r.test(line))) return;
        last = ctx.now;
        return [{ level: 'failed', message: line.slice(0, 160) }];
      },
    };
  },
};
