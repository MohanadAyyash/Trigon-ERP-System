// One SharePoint library per division (modules/m365business.js): the files of buildings and roads go to their own libraries, company
// overheads to a third one, a supplier's papers under <project>/Suppliers/<supplier>; a record whose division changes takes its copy along.
// Local mocks of Entra and Graph, fake PDF engine, fake data only; no internet.
//   node --no-warnings test-m365-divisions.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), http = require('http'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-m365div-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
for (const k of Object.keys(process.env)) if (k.startsWith('M365_') || k.startsWith('AUTH_')) delete process.env[k];
process.env.TRUST_PROXY = '1'; delete process.env.SECURE_COOKIES; process.env.M365_SYNC_NO_WORKER = '1';
const { server, ctx } = require('./server.js');
const { DatabaseSync } = require('node:sqlite');
const TENANT = '11111111-2222-3333-4444-555555555555', SITE = 'contoso.sharepoint.com,0f0f0f0f-1111-2222-3333-444444444444,5e5e5e5e-1111-2222-3333-444444444444';
const ROADS = 'b!RoadsLibrary', BLD = 'b!BuildingsLibrary', OVER = 'b!OverheadLibrary';
ctx.pdf = async html => Buffer.from(`%PDF-1.4 ${crypto.createHash('sha256').update(String(html)).digest('hex')}`);

(async () => {
  const lib = { [ROADS]: new Map(), [BLD]: new Map(), [OVER]: new Map() }, ids = new Map(); let deletes = [], delMode = 'ok', seq = 0;
  const ms = http.createServer((rq, rs) => { const ch = []; rq.on('data', c => ch.push(c)); rq.on('end', () => {
    const body = Buffer.concat(ch), out = (code, j) => { rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(j === undefined ? '' : JSON.stringify(j)); }, u = new URL(rq.url, 'http://x'), p = u.pathname.replace(/^\/v1\.0/, '');
    if (u.pathname.endsWith('/token')) return out(200, { token_type: 'Bearer', expires_in: 3600, access_token: 'mock-token' });
    if (rq.headers.authorization !== 'Bearer mock-token') return out(401, {});
    let m = /^\/drives\/([^/]+)\/root:\/(.+):\/content$/.exec(p);
    if (m && rq.method === 'PUT') { const L = lib[decodeURIComponent(m[1])], f = m[2].split('/').map(decodeURIComponent).join('/'); if (!L) return out(404, {});
      const id = L.get(f) || '01ITEM' + String(++seq).padStart(6, '0'); L.set(f, id); ids.set(id, [decodeURIComponent(m[1]), f]); return out(200, { id, name: f.split('/').pop(), webUrl: `https://contoso.sharepoint.com/${id}` }); }
    m = /^\/drives\/([^/]+)\/items\/([^/]+)$/.exec(p);
    if (m && rq.method === 'DELETE') { if (delMode === '503') return out(503, {}); const at = ids.get(m[2]); if (!at || at[0] !== decodeURIComponent(m[1])) return out(404, {}); lib[at[0]].delete(at[1]); ids.delete(m[2]); deletes.push(at); rs.writeHead(204); return rs.end(); }
    m = /^\/drives\/([^/]+)$/.exec(p); if (m && lib[decodeURIComponent(m[1])]) return out(200, { id: m[1], name: 'Library ' + decodeURIComponent(m[1]).slice(2) });
    if (p.startsWith('/sites/')) return out(200, { displayName: 'Test site' });
    out(404, {}); }); });
  server.listen(0, async () => {
    await new Promise(r => ms.listen(0, r));
    const base = `http://127.0.0.1:${server.address().port}`, mb = `http://127.0.0.1:${ms.address().port}`; let ip = 0;
    const hd = ck => ({ 'Content-Type': 'application/json', cookie: ck || '', 'X-Forwarded-For': `198.51.100.${(++ip % 250) + 1}` });
    const call = async (m, u, b, ck) => { const r = await fetch(base + '/api/' + u, { method: m, headers: hd(ck), body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
    const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${String(r.t).slice(0, 300)}`); return r.j; };
    const login = async u => { const r = await fetch(base + '/api/login', { method: 'POST', headers: hd(), body: JSON.stringify({ username: u, password: 'secret12' }) }); assert.equal(r.status, 200, u); return 'sid=' + /sid=([a-f0-9]+)/.exec(r.headers.get('set-cookie'))[1]; };
    const dbf = path.join(process.env.DATA_DIR, 'erp.db'), q = (s, ...a) => { const d = new DatabaseSync(dbf); try { return d.prepare(s).all(...a); } finally { d.close(); } }, exec = (s, ...a) => { const d = new DatabaseSync(dbf); try { return Number(d.prepare(s).run(...a).lastInsertRowid); } finally { d.close(); } };
    const tick = () => ctx.m365SyncTick({ force: true }), files = d => [...lib[d].keys()].map(f => f.replace('Trigon Civil Projects/', '')).sort();
    const at = (d, re, msg) => assert.ok(files(d).some(f => re.test(f)), `${msg}: ${re} not in ${JSON.stringify(files(d))}`), not = (d, re, msg) => assert.ok(!files(d).some(f => re.test(f)), `${msg}: ${re} in ${JSON.stringify(files(d))}`);
    try {
      ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Test Co' })); const admin = await login('admin'); ok(await call('PUT', 'settings', { trn: '100123456700003' }, admin));
      const A = (m, u, b) => call(m, u, b, admin), mk = async (u, b) => ok(await A('POST', u, b), u).id;
      const divs = ok(await A('GET', 'divisions')), B = divs.find(d => d.code === 'buildings').id, R = divs.find(d => d.code === 'roads').id;
      const cl = await mk('parties', { type: 'client', name: 'Client One' }), sup = await mk('parties', { type: 'supplier', name: 'Cement Co' }), both = await mk('parties', { type: 'supplier', name: 'Shared Supplier', sp_division: 'all' }), tel = await mk('parties', { type: 'supplier', name: 'Phone Co' });
      const items = [{ description: 'Works', unit: 'no', qty: 1, rate: 100 }];
      const PB = await mk('projects', { name: 'Villa', code: 'P-1', client_id: cl, status: 'active', division_id: B }), PR = await mk('projects', { name: 'Road', code: 'P-2', client_id: cl, status: 'active', division_id: R });
      const quote = (x, st = 'sent') => mk('quotes', { client_id: cl, project_name: 'Offer', status: st, items, ...x });
      const old = await quote({ division_id: B }), oldNone = await quote({});
      const num = id => q('SELECT number FROM quotes WHERE id=?', id)[0].number.replace(/\//g, '-');
      const doc = (entity, id, name, x = {}) => mk('documents', { entity, entity_id: id, name, data: 'data:application/pdf;base64,' + Buffer.from('%PDF ' + name).toString('base64'), ...x });
      const oldLic = await doc('party', sup, 'old-licence.pdf');

      // ---- without the new settings: one library, the same folders as before ----
      Object.assign(process.env, { M365_ENABLED: '1', M365_TENANT_ID: TENANT, M365_CLIENT_ID: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', M365_CLIENT_SECRET: 'not-real', M365_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'), M365_REDIRECT_URI: `${base}/auth/microsoft/callback`,
        M365_LOGIN_BASE: mb, M365_GRAPH_BASE: mb + '/v1.0', M365_GRAPH_TIMEOUT_MS: '3000', M365_SHAREPOINT_ENABLED: '1', M365_SHAREPOINT_SITE_ID: SITE, M365_SHAREPOINT_DRIVE_ID: ROADS });
      await tick();
      assert.deepEqual(files(ROADS), [`General/Quotations/${num(old)}.pdf`, `General/Quotations/${num(oldNone)}.pdf`, 'Suppliers/Cement Co/Supplier Documents/old-licence.pdf'].sort());
      assert.equal(files(BLD).length + files(OVER).length, 0);
      console.log('✔ settings empty: one library for everything, as before');

      // ---- an unclear configuration stops saving; it never falls back to another division's library ----
      const bad = async (env, re) => { Object.assign(process.env, env); const st = ok(await A('GET', 'm365/integrations')).sharepoint; assert.equal(st.configured, false); assert.match(st.missing.join(), re); assert.deepEqual(await tick(), { skipped: 'off' }); for (const k of Object.keys(env)) delete process.env[k]; };
      await bad({ M365_SHAREPOINT_DRIVE_ID_BUILDINGS: BLD }, /OVERHEAD/);
      await bad({ M365_SHAREPOINT_DRIVE_ID_VILLAS: BLD, M365_SHAREPOINT_OVERHEAD_DRIVE_ID: OVER }, /VILLAS/);
      await bad({ M365_SHAREPOINT_DRIVE_ID_BUILDINGS: BLD, M365_SHAREPOINT_OVERHEAD_DRIVE_ID: BLD }, /used twice/);
      await bad({ M365_SHAREPOINT_DRIVE_ID_BUILDINGS: BLD, M365_SHAREPOINT_OVERHEAD_DRIVE_ID: OVER, M365_HR_DRIVE_ID: BLD }, /HR library/);
      console.log('✔ missing overhead library, unknown division, one library used twice, the HR library: saving stops with the reason');

      // ---- switched on: the copy of a buildings quotation leaves the roads library ----
      Object.assign(process.env, { M365_SHAREPOINT_DRIVE_ID_ROADS: ROADS, M365_SHAREPOINT_DRIVE_ID_BUILDINGS: BLD, M365_SHAREPOINT_OVERHEAD_DRIVE_ID: OVER });
      delMode = '503'; await tick();
      at(BLD, new RegExp(`^General/Quotations/${num(old)}\\.pdf$`), 'buildings quotation in the buildings library');
      assert.equal(deletes.length, 0); assert.equal(q('SELECT fails FROM m365_cleanup')[0].fails, 1, 'the old copy could not be removed: kept in the queue');
      delMode = 'ok'; exec("UPDATE m365_cleanup SET next_attempt_at='2000-01-01'"); await tick();
      not(ROADS, new RegExp(num(old) + '\\.pdf'), 'no buildings quotation left with roads'); assert.equal(q('SELECT COUNT(*) n FROM m365_cleanup')[0].n, 0);
      at(ROADS, new RegExp(num(oldNone) + '\\.pdf'), 'no division chosen: stays where it was'); at(ROADS, /old-licence/, 'supplier with no division: stays where it was');
      exec("UPDATE quotes SET notes='edited' WHERE id=?", oldNone); await tick(); at(ROADS, new RegExp(num(oldNone) + '\\.pdf'), 'and is updated there'); assert.equal(files(OVER).length, 0);
      ok(await A('PUT', `quotes/${oldNone}`, { ...q('SELECT * FROM quotes WHERE id=?', oldNone)[0], items, division_id: R })); const n0 = deletes.length; await tick(); assert.equal(deletes.length, n0);
      console.log('✔ switched on: the copy moves to its division\'s library, the old one goes to the recycle bin (retried when Microsoft is down); records with no division stay');

      // ---- new records, both divisions the same way ----
      const S = {};
      for (const [k, P, D] of [['b', PB, B], ['r', PR, R]]) {
        S[k] = { q: await quote({ division_id: D }), po: await mk('purchase_orders', { party_id: sup, project_id: P, status: 'sent', items, vat_pct: 5 }), bill: await mk('bills', { date: '2026-12-01', party_id: sup, project_id: P, category: 'materials', amount: 10, vat_amount: 0 }) };
        await doc('bill', S[k].bill, `bill-${k}.pdf`, { doc_type: 'supplier_invoice' }); await doc('purchase_order', S[k].po, `dn-${k}.pdf`, { doc_type: 'delivery_note' }); await doc('project', P, `plan-${k}.pdf`, { doc_type: 'drawing' });
        S[k].sc = exec("INSERT INTO subcontracts(project_id,party_id,description,contract_value,status) VALUES(?,?,'Works',100,'active')", P, sup);
        S[k].cert = exec("INSERT INTO sub_certs(number,subcontract_id,date,cumulative,retention_pct,status) VALUES(?,?,'2026-12-01',10,5,'approved')", 'SPC-' + k, S[k].sc);
        await mk('invoices', { project_id: P, items });
      }
      const none = await quote({}), phone = await mk('bills', { date: '2026-12-01', party_id: tel, category: 'other', amount: 10, vat_amount: 0 }), yard = await mk('bills', { date: '2026-12-01', party_id: tel, division_id: B, category: 'other', amount: 10, vat_amount: 0 });
      await doc('bill', phone, 'phone.pdf', { doc_type: 'supplier_invoice' }); await doc('bill', yard, 'yard.pdf', { doc_type: 'supplier_invoice' });
      const lic = await doc('party', both, 'shared-licence.pdf', { doc_type: 'other' });
      await tick(); await tick(); await tick();
      for (const [k, L, O, pf] of [['b', BLD, ROADS, 'P-1 - Villa'], ['r', ROADS, BLD, 'P-2 - Road']]) {
        at(L, new RegExp(`^General/Quotations/${num(S[k].q)}\\.pdf$`), 'quotation'); not(O, new RegExp(`Quotations/${num(S[k].q)}\\.pdf$`), 'quotation');
        for (const f of ['Suppliers/Cement Co/Purchase Orders/', `Suppliers/Cement Co/Supplier Invoices/bill-${k}.pdf`, `Suppliers/Cement Co/Delivery Notes/dn-${k}.pdf`, 'Suppliers/Cement Co/Contracts/', `Suppliers/Cement Co/Payment Certificates/SPC-${k}.pdf`, `Drawings/plan-${k}.pdf`, 'Invoices/']) at(L, new RegExp(`^${pf}/${f}`), 'own library');
        not(O, new RegExp(`^${pf}`), 'nothing of this project in the other division');
      }
      at(OVER, new RegExp(`^General/Quotations/${num(none)}\\.pdf`), 'a new quotation with no division: the management library, never a division\'s');
      at(OVER, /^General\/Suppliers\/Phone Co\/Supplier Invoices\/phone\.pdf$/, 'company overhead'); at(BLD, /^General\/Suppliers\/Phone Co\/Supplier Invoices\/yard\.pdf$/, 'expense of one division');
      for (const L of [BLD, ROADS]) at(L, /^General\/Suppliers\/Shared Supplier\/Documents\/shared-licence\.pdf$/, 'supplier of every division: a copy in each'); not(OVER, /shared-licence/, 'supplier of every division');
      at(BLD, /old-licence/, 'supplier now working for both divisions (by its projects)'); at(ROADS, /old-licence/, 'supplier now working for both divisions');
      const before = JSON.stringify([ROADS, BLD, OVER].map(files)), d0 = deletes.length, r0 = await tick(); assert.equal(r0.queued, 0); assert.equal(JSON.stringify([ROADS, BLD, OVER].map(files)), before); assert.equal(deletes.length, d0);
      console.log('✔ quotations, orders, expenses, subcontracts, certificates, drawings and invoices: each division its own library, suppliers inside the project, overheads apart; stable afterwards');

      // ---- the supplier's division is chosen; a project changes division ----
      assert.equal((await A('PUT', `parties/${both}`, { sp_division: '999' })).s, 400); ok(await A('PUT', `parties/${both}`, { sp_division: String(B) })); await tick(); await tick();
      at(BLD, /shared-licence/, 'chosen division'); not(ROADS, /shared-licence/, 'the copy of the other division is removed'); assert.equal(q("SELECT COUNT(*) n FROM m365_documents WHERE entity LIKE 'documents%' AND entity_id=?", lic)[0].n, 1);
      exec('UPDATE projects SET division_id=? WHERE id=?', B, PR); for (let i = 0; i < 4; i++) await tick();
      not(ROADS, /^P-2/, 'a project given to the other division takes its files along'); at(BLD, /^P-2 - Road\/Drawings\/plan-r\.pdf$/, 'moved'); exec('UPDATE projects SET division_id=? WHERE id=?', R, PR); for (let i = 0; i < 4; i++) await tick(); not(BLD, /^P-2/, 'and back');
      console.log('✔ choosing a supplier\'s division or changing a project\'s division moves the copies, both ways');

      // ---- a division manager gets nothing of another division through the Microsoft 365 panel ----
      ok(await A('POST', 'users', { username: 'divm', password: 'secret12', role: 'division_manager' })); const uid = q("SELECT id FROM users WHERE username='divm'")[0].id; ok(await A('PUT', `users/${uid}`, { division_id: B })); const dm = await login('divm');
      ok(await call('GET', `m365/documents/quotes/${S.b.q}`, undefined, dm)); ok(await call('GET', `m365/documents/purchase_orders/${S.b.po}`, undefined, dm));
      for (const [e, id] of [['quotes', S.r.q], ['quotes', none], ['purchase_orders', S.r.po]]) assert.equal((await call('GET', `m365/documents/${e}/${id}`, undefined, dm)).s, 404, `${e} of another division`);
      const attR = q("SELECT id FROM documents WHERE name='dn-r.pdf'")[0].id, attB = q("SELECT id FROM documents WHERE name='dn-b.pdf'")[0].id;
      assert.equal((await call('GET', `m365/attachments/${attR}`, undefined, dm)).s, 404, 'attachment of a roads order'); assert.deepEqual(ok(await call('GET', `m365/attachments/${attB}`, undefined, dm)).target, ['P-1 - Villa', 'Suppliers', 'Cement Co', 'Delivery Notes']);
      const t = ok(await A('POST', 'm365/sharepoint/test', {})); assert.deepEqual(Object.keys(t.libraries).sort(), ['buildings', 'overhead', 'roads']);
      console.log('✔ division manager: own division only; the connection test reads every library');
      console.log('\nALL SHAREPOINT DIVISION TESTS PASSED'); process.exitCode = 0;
    } catch (e) { console.error('FAIL', e); process.exitCode = 1; } finally { server.close(); ms.close(); setTimeout(() => process.exit(), 200); }
  });
})();
