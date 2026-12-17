// The Windows desktop app (desktop/): its settings, the link rules that keep its window on the ERP, and the launcher that
// starts the ERP server on this PC. Electron itself is not needed: these parts are plain Node.
//   node --no-warnings test-desktop.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), net = require('net');
const config = require('./desktop/lib/config.js'), local = require('./desktop/lib/localserver.js');

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-desktop-'));
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const started = [];
process.on('exit', () => { for (const s of started) try { s.stop(); } catch { /* best effort */ } });

(async () => {
  // ---- plain http only inside the office ----
  for (const h of ['localhost', '127.0.0.1', '10.0.0.5', '172.16.1.1', '172.31.255.1', '192.168.1.20', 'office-pc', 'server.local', '::1', '[fd00::1]'])
    assert.equal(config.isPrivateHost(h), true, h);
  for (const h of ['erp.example.com', '8.8.8.8', '172.32.0.1', '192.169.0.1', '', '2001:db8::1'])
    assert.equal(config.isPrivateHost(h), false, h);

  const n = s => config.normalizeServerUrl(s);
  assert.equal(n('office-pc:3000').url, 'http://office-pc:3000', 'a computer name gets http');
  assert.equal(n('192.168.1.20:3000/').url, 'http://192.168.1.20:3000');
  assert.equal(n('erp.example.com').url, 'https://erp.example.com', 'an internet name gets https');
  assert.equal(n('https://erp.example.com/some/page?x=1').url, 'https://erp.example.com', 'only the origin is kept');
  assert.ok(n('http://erp.example.com').error, 'plain http to the internet is refused');
  assert.ok(n('http://8.8.8.8:3000').error, 'plain http to a public address is refused');
  assert.ok(n('ftp://office-pc').error);
  assert.ok(n('https://user:pass@erp.example.com').error, 'no credentials in the address');
  assert.ok(n('').error && n('').error.ar && n('').error.en, 'errors in both languages');
  assert.ok(n('javascript:alert(1)').error);

  // ---- the ERP folder ----
  assert.equal(config.checkErpFolder(__dirname).folder, path.resolve(__dirname));
  assert.ok(config.checkErpFolder(T).error, 'a folder without server.js is refused');
  assert.ok(config.checkErpFolder('').error);

  // ---- settings: saved only when valid, checked again when read ----
  const file = path.join(T, 'cfg', 'settings.json');
  assert.ok(config.load(file).error, 'no settings yet: setup is shown');
  assert.ok(config.save(file, { mode: 'remote', serverUrl: 'http://erp.example.com' }).error);
  assert.ok(!fs.existsSync(file), 'invalid settings are not written');
  let r = config.save(file, { mode: 'remote', serverUrl: 'office-pc:3000', erpFolder: '/x', openAtLogin: 'yes', extra: 1 });
  assert.ok(!r.error);
  assert.deepEqual(config.load(file).config, { mode: 'remote', serverUrl: 'http://office-pc:3000', erpFolder: '', openAtLogin: false, extra: 1 });
  r = config.save(file, { mode: 'local', erpFolder: __dirname, openAtLogin: true });
  assert.deepEqual(config.load(file).config, { mode: 'local', erpFolder: path.resolve(__dirname), serverUrl: '', openAtLogin: true });
  fs.writeFileSync(file, JSON.stringify({ mode: 'remote', serverUrl: 'http://8.8.8.8' }));
  assert.ok(config.load(file).error, 'a hand-edited unsafe address is refused on start');
  fs.writeFileSync(file, '{not json');
  assert.ok(config.load(file).error, 'a damaged file shows setup');
  assert.ok(config.validate({ mode: 'other' }).error);

  // ---- links: the ERP and the Microsoft sign-in stay in the app, the rest goes to the browser ----
  const O = 'http://127.0.0.1:3000';
  assert.equal(config.linkTarget('http://127.0.0.1:3000/#/invoices', O), 'app');
  assert.equal(config.linkTarget('http://127.0.0.1:3000/api/doc/invoices/1/pdf', O), 'app');
  assert.equal(config.linkTarget('https://login.microsoftonline.com/tenant/oauth2/v2.0/authorize?x=1', O), 'app');
  assert.equal(config.linkTarget('http://login.microsoftonline.com/x', O), 'external', 'sign-in only over https');
  assert.equal(config.linkTarget('http://127.0.0.1:3001/', O), 'external', 'another port is another site');
  assert.equal(config.linkTarget('http://localhost:3000/', O), 'external', 'same port, other origin');
  assert.equal(config.linkTarget('https://www.example.com/', O), 'external');
  assert.equal(config.linkTarget('mailto:someone@example.com', O), 'external');
  for (const u of ['file:///C:/Windows/system32/calc.exe', 'javascript:alert(1)', 'ms-settings:', 'data:text/html,x', 'not a url'])
    assert.equal(config.linkTarget(u, O), 'block', u);
  assert.equal(config.linkTarget('http://127.0.0.1:3000/', ''), 'external', 'before connecting, nothing is the ERP');

  // ---- the launcher starts the real ERP on this PC only, reuses a running one, and stops only its own ----
  const port = await freePort(), dataDir = path.join(T, 'data');
  const env = { ...process.env, PORT: String(port), DATA_DIR: dataDir, HOST: '0.0.0.0', ELECTRON_RUN_AS_NODE: '1' };
  assert.equal(local.erpPort(__dirname, env), port, 'the port comes from the ERP folder\'s scripts/port.js');
  const se = local.serverEnv(env, port);
  assert.equal(se.HOST, '127.0.0.1', 'this PC only'); assert.equal(se.ELECTRON_RUN_AS_NODE, undefined); assert.equal(se.DATA_DIR, dataDir);

  let logText = '';
  const s1 = await local.start({ folder: __dirname, nodeBin: process.execPath, env, log: t => { logText += t; } });
  started.push(s1);
  assert.equal(s1.owned, true); assert.equal(s1.url, `http://127.0.0.1:${port}`);
  assert.equal(await local.healthy(port), true, 'the ERP answers');
  assert.ok(fs.existsSync(path.join(dataDir, 'erp.db')), 'its data is in DATA_DIR');
  const s2 = await local.start({ folder: __dirname, nodeBin: process.execPath, env });
  assert.equal(s2.owned, false, 'an already-running ERP is used, not started twice');
  await s2.stop();
  assert.equal(await local.healthy(port), true, 'stopping the reused one leaves it running');
  await s1.stop();
  assert.equal(await local.healthy(port), false, 'the app stops the server it started');
  assert.ok(/running/i.test(logText), 'server output goes to the log');

  // ---- Node.js missing ----
  await assert.rejects(local.start({ folder: __dirname, nodeBin: path.join(T, 'no-such-node'), env: { ...env, PORT: String(await freePort()) } }), e => e.code === 'NO_NODE');

  // ---- a server that does not start: an error with its output, not a hang ----
  const bad = path.join(T, 'bad'); fs.mkdirSync(bad);
  fs.writeFileSync(path.join(bad, 'server.js'), 'console.error("fixture: cannot open the database"); process.exit(1);');
  await assert.rejects(local.start({ folder: bad, nodeBin: process.execPath, env: { ...env, PORT: String(await freePort()) }, startTimeoutMs: 5000 }),
    e => e.code === 'START_FAILED' && /cannot open the database/.test(e.message));

  // ---- a server that stops later is restarted (as Trigon-Start.bat does) ----
  const flaky = path.join(T, 'flaky'); fs.mkdirSync(flaky);
  fs.writeFileSync(path.join(flaky, 'server.js'), `
    const fs = require('fs'), n = +(fs.existsSync('runs') ? fs.readFileSync('runs', 'utf8') : 0) + 1; fs.writeFileSync('runs', String(n));
    require('http').createServer((q, s) => s.end(JSON.stringify({ ok: true, db: 'ok' }))).listen(+process.env.PORT, process.env.HOST);
    if (n === 1) setTimeout(() => process.exit(3), 300);`);
  const fport = await freePort(), statuses = [];
  assert.equal(local.erpPort(flaky, { PORT: String(fport) }), fport, 'a folder without scripts/port.js still uses PORT, never a fixed 3000');
  assert.equal(local.erpPort(flaky, {}), 3000);
  const s3 = await local.start({ folder: flaky, nodeBin: process.execPath, env: { ...env, PORT: String(fport) }, restartDelayMs: 100, onStatus: s => statuses.push(s) });
  started.push(s3);
  for (let i = 0; i < 50 && !statuses.includes('running'); i++) await sleep(100);
  assert.deepEqual(statuses, ['restarting', 'running']);
  assert.equal(fs.readFileSync(path.join(flaky, 'runs'), 'utf8'), '2');
  assert.equal(await local.healthy(fport), true, 'answers again after the restart');
  await s3.stop();
  await sleep(200);
  assert.equal(fs.readFileSync(path.join(flaky, 'runs'), 'utf8'), '2', 'no restart after the app stops it');
  assert.equal(await local.healthy(fport), false);

  // ---- packaging: the app ships only its own files, with exact versions ----
  const pkg = require('./desktop/package.json');
  for (const [k, v] of Object.entries(pkg.devDependencies)) assert.match(v, /^\d+\.\d+\.\d+$/, `${k} is pinned`);
  assert.deepEqual(pkg.dependencies, undefined, 'no runtime dependencies');
  assert.ok(fs.existsSync(path.join(__dirname, 'desktop', 'package-lock.json')));
  const main = fs.readFileSync(path.join(__dirname, 'desktop', 'main.js'), 'utf8');
  assert.ok(/contextIsolation: true/.test(main) && /sandbox: true/.test(main) && /nodeIntegration: false/.test(main), 'ERP pages get no Node access');
  assert.ok(!/DatabaseSync|node:sqlite|erp\.db/.test(main + fs.readFileSync(path.join(__dirname, 'desktop', 'lib', 'localserver.js'), 'utf8')), 'the app never opens the database itself');

  fs.rmSync(T, { recursive: true, force: true });
  console.log('desktop app tests passed');
})().catch(e => { console.error(e); process.exit(1); });
