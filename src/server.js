// Local-only HTTP API that watchers report to. No Electron imports, so it is testable with plain Node.
//   POST /v1/events     body: an event (see events.js)       -> { ok, threadId }
//   GET  /v1/commands   long-poll for commands (e.g. focus a browser tab) -> [ ...commands ]
//   GET  /v1/health
// Every request needs `Authorization: Bearer <token>`.
const http = require('http');

const PORTS = [47321, 47322, 47323, 47324, 47325];
const POLL_MS = 25_000;

function startServer({ token, onEvent, ports = PORTS }) {
  const queues = new Map();
  const waiters = new Map();

  const queue = c => queues.get(c) || (queues.set(c, []), queues.get(c));
  function sendCommand(client, cmd) {
    queue(client).push(cmd);
    const w = waiters.get(client);
    if (w) { waiters.delete(client); w(); }
  }

  const server = http.createServer((req, res) => {
    const reply = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.headers.authorization !== `Bearer ${token}`) return reply(401, { error: 'bad token' });
    const url = new URL(req.url, 'http://x');

    if (req.method === 'GET' && url.pathname === '/v1/health') return reply(200, { ok: true });

    if (req.method === 'GET' && url.pathname === '/v1/commands') {
      const client = url.searchParams.get('client') || 'default';
      const flush = () => { const q = queue(client).splice(0); reply(200, q); };
      if (queue(client).length) return flush();
      const timer = setTimeout(() => { waiters.delete(client); flush(); }, POLL_MS);
      waiters.set(client, () => { clearTimeout(timer); flush(); });
      req.on('close', () => clearTimeout(timer));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/events') {
      let body = '';
      req.on('data', c => { body += c; if (body.length > 64_000) req.destroy(); });
      req.on('end', () => {
        try {
          const ev = JSON.parse(body);
          if (!ev.key || !ev.level) return reply(400, { error: 'key and level are required' });
          reply(200, { ok: true, threadId: onEvent(ev)?.id ?? null });
        } catch (e) { reply(400, { error: e.message }); }
      });
      return;
    }
    reply(404, { error: 'not found' });
  });

  return new Promise((resolve, reject) => {
    const tryPort = i => {
      if (i >= ports.length) return reject(new Error('no free port for the Threads event server'));
      const failed = () => { server.off('listening', ok); tryPort(i + 1); };
      const ok = () => { server.off('error', failed); resolve({ port: ports[i], server, sendCommand }); };
      server.once('error', failed).once('listening', ok).listen(ports[i], '127.0.0.1');
    };
    tryPort(0);
  });
}

module.exports = { startServer };
