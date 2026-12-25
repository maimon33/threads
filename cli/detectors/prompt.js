// A line that stops without a newline and looks like a question means the process waits for you.
const PROMPTS = [
  /password[^:\n]*:\s*$/i, /passphrase[^:\n]*:\s*$/i, /\[sudo\]/i, /verification code:?\s*$/i,
  /\[y\/n\]|\(y\/n\)|\[yes\/no\]|\(yes\/no(\/\[fingerprint\])?\)/i,
  /continue\?\s*$/i, /proceed\?\s*$/i, /are you sure/i, /press (any key|enter|return)/i,
  /do you want to/i, /overwrite\b.*\?\s*$/i, /enter [^:\n]+:\s*$/i, /\?\s*›?\s*$/,
  /❯\s*1\.\s*yes/i, /allow (once|always)/i, /waiting for (your )?(input|approval|confirmation)/i,
];
const SETTLE_MS = 700;

module.exports = {
  id: 'prompt',
  description: 'Prompt waiting for input: passwords, sudo, SSH passphrases, y/N questions, agent approval prompts.',
  PROMPTS,
  create: () => {
    let fired = false;
    return {
      onOutput() {
        if (!fired) return;
        fired = false;
        return [{ level: 'info', state: 'running', message: 'running again' }];
      },
      onTick(ctx) {
        if (fired || ctx.now - ctx.lastOutputAt < SETTLE_MS) return;
        const line = ctx.lastLine.trim() || ctx.recentLines.slice(-3).join('\n');
        if (!PROMPTS.some(r => r.test(line))) return;
        fired = true;
        return [{ level: 'needs-you', message: `waiting for input: ${line.split('\n').pop().slice(0, 120)}` }];
      },
    };
  },
};
