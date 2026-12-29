// The pricing folder of a quotation in SharePoint (modules/m365pricing.js): made once per offer in the pricing library of its division, an
// existing one is linked, never renamed / moved / deleted; shown on the quotation and on its project. Local mocks, fake data, no internet.
//   node --no-warnings test-m365-pricing.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), http = require('http'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-m365pr-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
for (const k of Object.keys(process.env)) if (k.startsWith('M365_') || k.startsWith('AUTH_')) delete process.env[k];
process.env.TRUST_PROXY = '1'; delete process.env.SECURE_COOKIES; process.env.M365_SYNC_NO_WORKER = '1';
const { server, ctx } = require('./server.js');
const { PRICING_FOLDERS } = require('./modules/m365pricing');
ctx.pdf = async () => Buffer.from('%PDF-1.4');
const SITE = 'contoso.sharepoint.com,0f0f0f0f-1111-2222-3333-444444444444,5e5e5e5e-1111-2222-3333-444444444444', MAIN = 'b!MainLibrary', PR = 'b!PricingRoads', PB = 'b!PricingBuildings';

(async () => {
  let seq = 0, mode = 'ok', other = [];
  const items = new Map([[PR, []], [PB, []]].map(([d, l]) => [d, l])), add = (d, parent, name) => { const x = { id: '01FOLDER' + String(++seq).padStart(5, '0'), name, parent, folder: {}, webUrl: `https://contoso.sharepoint.com/${encodeURIComponent(name)}` }; items.get(d).push(x); return x; };
  const ms = http.createServer((rq, rs) => { const ch = []; rq.on('data', c => ch.push(c)); rq.on('end', () => {
    const out = (code, j) => { rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(j)); }, u = new URL(rq.url, 'http://x'), p = u.pathname.replace(/^\/v1\.0/, '');
    if (u.pathname.endsWith('/token')) return out(200, { expires_in: 3600, access_token: 'mock' });
    let m = /^\/drives\/([^/]+)\/root:\/.+:\/content$/.exec(p); if (m) return out(200, { id: '01FILE' + ++seq, name: 'x.pdf', webUrl: 'https://contoso.sharepoint.com/x' });
    m = /^\/drives\/([^/]+)\/(root|items\/([^/:]+))\/children$/.exec(p); const d = m && decodeURIComponent(m[1]);
    if (m && !items.has(d)) return out(404, {}); if (m && mode === '503') return out(503, {});
    if (m && rq.method === 'GET') { const all = items.get(d).filter(x => !x.parent), at = +(u.searchParams.get('$skiptoken') || 0); return out(200, { value: all.slice(at, at + 2), ...(all.length > at + 2 ? { '@odata.nextLink': `http://127.0.0.1:${ms.address().port}/v1.0${p}?$skiptoken=${at + 2}` } : {}) }); }   // two per page
    if (m && rq.method === 'POST') { const b = JSON.parse(Buffer.concat(ch).toString()), par = m[3] || null; if (mode === 'sub503' && par && b.name.startsWith('04')) return out(503, {});
      if (items.get(d).some(x => x.parent === par && x.name === b.name)) return out(409, {}); return out(201, add(d, par, b.name)); }
    m = /^\/drives\/([^/]+)\/items\/([^/:]+):\/(.+)$/.exec(p); if (m && rq.method === 'GET') { const x = items.get(decodeURIComponent(m[1])).find(x => x.parent === m[2] && x.name === decodeURIComponent(m[3])); return x ? out(200, x) : out(404, {}); }
    if (rq.method !== 'GET') other.push(rq.method + ' ' + p); out(404, {}); }); });
  server.listen(0, async () => {
    await new Promise(r => ms.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`, mb = `http://127.0.0.1:${ms.address().port}`; let ip = 0;
    const hd = ck => ({ 'Content-Type': 'application/json', cookie: ck || '', 'X-Forwarded-For': `198.51.100.${(++ip % 250) + 1}` });
    const call = async (m, u, b, ck) => { const r = await fetch(base + '/api/' + u, { method: m, headers: hd(ck), body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
    const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${String(r.t).slice(0, 300)}`); return r.j; };
    const login = async u => { const r = await fetch(base + '/api/login', { method: 'POST', headers: hd(), body: JSON.stringify({ username: u, password: 'secret12' }) }); assert.equal(r.status, 200); return 'sid=' + /sid=([a-f0-9]+)/.exec(r.headers.get('set-cookie'))[1]; };
    const db = ctx.db, tick = () => ctx.m365SyncTick({ force: true }), tops = d => items.get(d).filter(x => !x.parent).map(x => x.name).sort(), subs = (d, name) => { const f = items.get(d).find(x => !x.parent && x.name === name); return items.get(d).filter(x => x.parent === f.id).map(x => x.name).sort(); };
    try {
      ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Test Co' })); const admin = await login('admin'), A = (m, u, b) => call(m, u, b, admin);
      const divs = ok(await A('GET', 'divisions')), B = divs.find(d => d.code === 'buildings').id, R = divs.find(d => d.code === 'roads').id, cl = ok(await A('POST', 'parties', { type: 'client', name: 'Client L.L.C' })).id;
      const quote = async x => ok(await A('POST', 'quotes', { client_id: cl, project_name: 'Offer', items: [{ description: 'W', qty: 1, rate: 10 }], ...x })).id, get = (k, id, ck = admin) => call('GET', `m365/pricing/${k}/${id}`, undefined, ck);
      const oldLinked = await quote({ number: 'TC26/12-ABC', division_id: B }), oldNone = await quote({ number: 'TC26/12-OLD', division_id: B });
      add(PB, null, 'Something else'); add(PB, null, 'TC26-12-ABC2 - Another offer'); add(PB, null, 'Zebra'); const theirs = add(PB, null, 'TC26-12-ABC - Villa named by hand');
      Object.assign(process.env, { M365_ENABLED: '1', M365_TENANT_ID: '11111111-2222-3333-4444-555555555555', M365_CLIENT_ID: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', M365_CLIENT_SECRET: 'not-real', M365_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'), M365_REDIRECT_URI: `${base}/auth/microsoft/callback`,
        M365_LOGIN_BASE: mb, M365_GRAPH_BASE: mb + '/v1.0', M365_GRAPH_TIMEOUT_MS: '3000', M365_SHAREPOINT_ENABLED: '1', M365_SHAREPOINT_SITE_ID: SITE, M365_SHAREPOINT_DRIVE_ID: MAIN });
      const n0 = seq; await tick(); assert.equal(seq, n0, 'off: nothing made'); assert.deepEqual(ok(await get('quotes', oldNone)), { on: false, can_create: true });
      for (const [k, v] of [['M365_PRICING_DRIVE_ID_VILLAS', PB], ['M365_PRICING_DRIVE_ID_BUILDINGS', MAIN]]) { process.env[k] = v; const s = ok(await A('GET', 'm365/integrations')); assert.equal(s.pricing.on, false); assert.deepEqual(s.pricing.missing, [k]); assert.equal(s.sharepoint.configured, true, 'the saving of documents is not affected'); await tick(); assert.equal(seq, n0); delete process.env[k]; }
      console.log('✔ off by default; an unknown division or the library of the ERP documents is refused, without stopping the saving of documents');

      Object.assign(process.env, { M365_PRICING_DRIVE_ID_ROADS: PR, M365_PRICING_DRIVE_ID_BUILDINGS: PB }); await tick();
      assert.equal(seq, n0, 'quotations from before: nothing is made by itself'); let v = ok(await get('quotes', oldLinked)); assert.equal(v.name, theirs.name); assert.equal(v.status, 'ready'); assert.equal(items.get(PB).filter(x => x.parent === theirs.id).length, 0, 'nothing touched inside');
      assert.equal(ok(await get('quotes', oldNone)).status, 'none'); v = ok(await A('POST', `m365/pricing/quotes/${oldNone}`, {})); assert.equal(v.name, 'TC26-12-OLD - Offer'); assert.deepEqual(subs(PB, v.name), PRICING_FOLDERS);
      console.log('✔ earlier quotations: the folder that exists is linked as it is (all pages searched, exact number); a missing one is made only when asked');

      const q1 = await quote({ number: 'TC26/12-NEW', division_id: B, project_name: 'Villa No. 5 / Al Barsha South First' }), q2 = await quote({ number: 'TC26/12-RD', division_id: R, project_name: 'Access road' }), q3 = await quote({ number: 'TC26/12-NODIV' });
      assert.equal(ok(await get('quotes', q3)).status, 'no_division'); mode = 'sub503'; await tick(); mode = 'ok'; assert.equal(ok(await get('quotes', q1)).status, 'failed');
      db.exec("UPDATE m365_pricing_folders SET next_attempt_at='2000-01-01' WHERE status='failed'"); await tick();
      const NAME = 'TC26-12-NEW - Villa No 5 - Al Barsha South First'; assert.deepEqual(tops(PB).filter(n => /NEW/.test(n)), [NAME], 'made once, continued after the failure'); assert.deepEqual(subs(PB, NAME), PRICING_FOLDERS); assert.deepEqual(tops(PR), ['TC26-12-RD - Access road']); assert.deepEqual(subs(PR, tops(PR)[0]), PRICING_FOLDERS);
      const n1 = seq; await tick(); await tick(); assert.equal(seq, n1, 'stable');
      const rev = ok(await A('POST', `quotes/${q1}/revise`, {})).id; await tick(); assert.equal(seq, n1, 'a revision shares the folder'); assert.equal(ok(await get('quotes', rev)).name, NAME);
      db.prepare("UPDATE quotes SET number='TC26/12-RD9', project_name='Renamed' WHERE id=?").run(q2); await tick(); assert.equal(seq, n1, 'a corrected number or name keeps the folder'); assert.equal(ok(await get('quotes', q2)).name, 'TC26-12-RD - Access road');
      db.prepare('UPDATE quotes SET division_id=? WHERE id=?').run(R, q3); await tick(); assert.ok(tops(PR).includes('TC26-12-NODIV - Offer'), 'made once the division is chosen');
      console.log('✔ new quotations: one folder with 01–06 in the library of the division; continued after a failure; revisions share it; no second folder');

      const pj = ok(await A('POST', `quotes/${rev}/convert`, {})).project_id; assert.equal(ok(await get('projects', pj)).name, NAME, 'linked to the project');
      ok(await A('POST', 'users', { username: 'divm', password: 'secret12', role: 'division_manager' })); db.prepare("UPDATE users SET division_id=? WHERE username='divm'").run(B);
      ok(await A('POST', 'users', { username: 'site1', password: 'secret12', role: 'site_engineer' })); const dm = await login('divm'), site = await login('site1');
      ok(await get('projects', pj, dm)); assert.equal(ok(await get('quotes', oldLinked, dm)).can_create, true); assert.equal((await get('quotes', q2, dm)).s, 404, 'another division'); assert.equal((await call('POST', `m365/pricing/quotes/${q2}`, {}, dm)).s, 404); assert.equal((await get('projects', pj, site)).s, 403);
      const mine = ok(await call('POST', 'quotes', { client_id: cl, project_name: 'By the division manager', items: [{ description: 'W', qty: 1, rate: 1 }] }, dm)).id; await tick(); assert.match(ok(await get('quotes', mine, dm)).name, /By the division manager$/); assert.ok(tops(PB).some(n => /By the division manager$/.test(n)));
      assert.deepEqual(other, [], 'never a rename, move or delete');
      console.log('✔ the project shows the folder of its quotation; a division manager sees and makes only their own; never a rename, move or delete');
      console.log('\nALL PRICING FOLDER TESTS PASSED'); process.exitCode = 0;
    } catch (e) { console.error('FAIL', e); process.exitCode = 1; } finally { server.close(); ms.close(); setTimeout(() => process.exit(), 200); }
  });
})();
