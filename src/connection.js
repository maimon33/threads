// Where the running app writes { port, token } so the CLI can find it. Mirrors Electron's userData path for app "threads".
const os = require('os');
const path = require('path');
const fs = require('fs');

function appDir() {
  if (process.env.THREADS_HOME) return process.env.THREADS_HOME;
  const home = os.homedir();
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'threads');
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'threads');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'threads');
}

const connectionFile = (dir = appDir()) => path.join(dir, 'connection.json');

function writeConnection(dir, conn) {
  fs.writeFileSync(connectionFile(dir), JSON.stringify(conn), { mode: 0o600 });
}

function readConnection() {
  try { return JSON.parse(fs.readFileSync(connectionFile(), 'utf8')); } catch { return null; }
}

module.exports = { appDir, connectionFile, writeConnection, readConnection };
