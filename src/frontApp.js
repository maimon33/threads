const { execFile } = require('child_process');

const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 2000 }, (e, out) => res(e ? '' : out)));

// macOS only for now: the frontmost app's name and bundle path, plus its window title when Accessibility is granted.
async function frontApp(withWindow = true) {
  if (process.platform !== 'darwin') return null;
  const asn = (await run('lsappinfo', ['front'])).trim();
  const info = await run('lsappinfo', ['info', '-only', 'name', '-only', 'bundlepath', asn]);
  const name = info.match(/^"(.+?)"/)?.[1];
  if (!name) return null;
  const bundle = info.match(/bundle path="(.+?)"/)?.[1] || null;
  const window = withWindow && (await run('osascript', ['-e',
    'tell application "System Events" to tell (first process whose frontmost is true) to get name of front window'])).trim();
  return { name, bundle, window: window || null };
}

function openApp(link) {
  execFile('open', link.bundle ? [link.bundle] : link.bundleId ? ['-b', link.bundleId] : ['-a', link.name]);
}

module.exports = { frontApp, openApp };
