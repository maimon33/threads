// Opt-in "start at login". Packaged builds use Electron's login items. A dev checkout (electron + this folder)
// needs its own launcher on macOS and Linux, because the OS login item can't pass the app folder as an argument.
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LABEL = 'io.github.maimon33.threads';
const appDir = path.join(__dirname, '..');

function launcherFile() {
  if (app.isPackaged || process.platform === 'win32') return null;
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'autostart', 'threads.desktop');
}

function launcherContent() {
  if (process.platform === 'darwin') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>${process.execPath}</string><string>${appDir}</string></array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`;
  }
  return `[Desktop Entry]\nType=Application\nName=Threads\nExec="${process.execPath}" "${appDir}"\nX-GNOME-Autostart-enabled=true\n`;
}

function isEnabled() {
  const file = launcherFile();
  return file ? fs.existsSync(file) : app.getLoginItemSettings({ path: process.execPath, args: app.isPackaged ? [] : [appDir] }).openAtLogin;
}

function setEnabled(on) {
  const file = launcherFile();
  if (!file) return app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: app.isPackaged ? [] : [appDir] });
  if (on) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, launcherContent()); }
  else fs.rmSync(file, { force: true });
}

module.exports = { isEnabled, setEnabled };
