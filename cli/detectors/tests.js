// Test-runner summary lines (jest, vitest, mocha, pytest, go test, cargo test, node --test, rspec, ...).
const FAILED = [
  /\b(\d+) (failed|failing|failures?)\b/i, /^FAIL\b/, /^--- FAIL:/, /test result: FAILED/, /ℹ fail [1-9]/,
];
const PASSED = [/\b(\d+) (passed|passing)\b/i, /^ok\s+\S+\s+[\d.]+s$/, /test result: ok/, /ℹ pass \d+/, /\b0 failures\b/];

module.exports = {
  id: 'tests',
  description: 'Test summary lines: "3 failed", "FAIL", "test result: ok", "12 passed".',
  FAILED, PASSED,
  create: () => ({
    onLine(line) {
      if (/\b0 (failed|failing|failures?)\b/i.test(line)) return [{ level: 'done', message: `tests: ${line.trim().slice(0, 120)}` }];
      if (FAILED.some(r => r.test(line))) return [{ level: 'failed', message: `tests: ${line.trim().slice(0, 120)}` }];
      if (PASSED.some(r => r.test(line))) return [{ level: 'info', message: `tests: ${line.trim().slice(0, 120)}` }];
    },
  }),
};
