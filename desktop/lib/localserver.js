// Starts the ERP server that is installed on this PC, the way Trigon-Start.bat does: daily backup first, then
// `node server.js` in the ERP folder, listening on this PC only (127.0.0.1), restarted if it stops.
// If the server is already running (Trigon-Start.bat or the autostart shortcut), it is used as it is and left running.
// Plain Node, no Electron here, so test-desktop.js starts the real server with it.
'use strict';
const path = require('node:path'), http = require('node:http'), { spawn } = require('node:child_process');

// The port, worked out by the ERP folder's own scripts/port.js (PORT, else .env, else 3000), so the app, the server,
// Trigon-Start.bat and the updater always agree.
function erpPort(folder, env = process.env) {
  try { return require(path.join(folder, 'scripts', 'port.js')).configuredPort(folder, env); } catch { /* an older ERP folder without it */ }
  const n = Number(env.PORT || 3000);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : 3000;
}

// true when the ERP answers on this port with a working database
function healthy(port, timeoutMs = 2000) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: timeoutMs }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', d => { if (body.length < 4096) body += d; });
      res.on('end', () => { try { const j = JSON.parse(body); resolve(res.statusCode === 200 && j.ok === true && j.db === 'ok'); } catch { resolve(false); } });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// The environment for the server: the user's, without Electron's own variables (they would make node act as Electron).
function serverEnv(base, port) {
  const env = {};
  for (const [k, v] of Object.entries(base)) if (!/^ELECTRON_/i.test(k)) env[k] = v;
  env.HOST = '127.0.0.1';                    // this PC only; nothing is exposed to the network (as Trigon-Start.bat)
  env.PORT = String(port);
  return env;
}

function runOnce(nodeBin, args, cwd, env, log, timeoutMs) {
  return new Promise(resolve => {
    let p;
    try { p = spawn(nodeBin, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { log(`${args.join(' ')}: ${e.message}\n`); return resolve(false); }
    p.stdout.on('data', d => log(String(d))); p.stderr.on('data', d => log(String(d)));
    const t = setTimeout(() => p.kill(), timeoutMs);
    p.on('error', e => { log(`${args.join(' ')}: ${e.message}\n`); });
    p.on('close', code => { clearTimeout(t); resolve(code === 0); });
  });
}

/**
 * start({ folder, nodeBin = 'node', env = process.env, log = () => {}, onStatus = () => {}, startTimeoutMs = 30000 })
 * → { url, port, owned, stop() }. owned is false when an already-running server is used (then stop() leaves it running).
 * Rejects with an Error whose `code` is 'NO_NODE' (Node.js not installed) or 'START_FAILED'.
 */
async function start({ folder, nodeBin = 'node', env = process.env, log = () => {}, onStatus = () => {}, startTimeoutMs = 30000, restartDelayMs = 5000 }) {
  const port = erpPort(folder, env), url = `http://127.0.0.1:${port}`;
  if (await healthy(port)) return { url, port, owned: false, stop: async () => {} };

  const sEnv = serverEnv(env, port);
  await runOnce(nodeBin, ['--no-warnings', path.join('scripts', 'backup.js')], folder, sEnv, log, 120000);   // daily backup, as Trigon-Start.bat

  let child = null, stopping = false, recent = [], tail = '';
  const keep = s => { tail = (tail + s).slice(-2000); log(s); };
  const launch = () => new Promise((resolve, reject) => {
    const p = spawn(nodeBin, ['--no-warnings', 'server.js'], { cwd: folder, env: sEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child = p;
    p.stdout.on('data', d => keep(String(d))); p.stderr.on('data', d => keep(String(d)));
    p.on('error', e => { const err = new Error(e.code === 'ENOENT' ? 'Node.js is not installed' : e.message); err.code = e.code === 'ENOENT' ? 'NO_NODE' : 'START_FAILED'; reject(err); });
    p.on('spawn', () => resolve(p));
  });
  const supervise = p => p.on('exit', code => {
    if (stopping || child !== p) return;
    keep(`\n[desktop] the server stopped (exit code ${code}); restarting in ${restartDelayMs / 1000} s\n`);
    const now = Date.now(); recent = recent.filter(t => now - t < 120000).concat(now);
    if (recent.length > 5) { onStatus('failed', tail); return; }   // keeps crashing: stop trying, show the error
    onStatus('restarting');
    setTimeout(() => {
      if (stopping) return;
      launch().then(async q => {
        supervise(q);
        const until = Date.now() + startTimeoutMs;                     // 'running' only once it answers again
        while (!stopping && child === q && q.exitCode === null && Date.now() < until) { if (await healthy(port, 1000)) return onStatus('running'); await sleep(300); }
      }, e => onStatus('failed', e.message));
    }, restartDelayMs);
  });

  const p = await launch();
  let exited = false; p.once('exit', () => { exited = true; });
  const until = Date.now() + startTimeoutMs;
  while (!(await healthy(port, 1000))) {
    if (exited || Date.now() > until) {
      if (!exited) p.kill();
      const err = new Error(`The ERP server did not start.\n${tail}`); err.code = 'START_FAILED'; throw err;
    }
    await sleep(300);
  }
  supervise(p);

  return {
    url, port, owned: true,
    stop: () => new Promise(resolve => {
      stopping = true;
      const c = child;
      if (!c || c.exitCode !== null || c.signalCode !== null) return resolve();
      const t = setTimeout(resolve, 5000);
      c.once('exit', () => { clearTimeout(t); resolve(); });
      c.kill();
    }),
  };
}

module.exports = { start, healthy, erpPort, serverEnv };
