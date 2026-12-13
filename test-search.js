// Global search (GET /api/search?q=): numbers, names, amounts, months, Arabic spelling variants, and the role rules (no record a
// user could not open in its section, no amounts for site roles, nothing of a restricted person's pay for the office administrator).
//   node --no-warnings test-search.js      Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-search-'));
const { server } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + JSON.stringify(r.j)); return r.j; };
  const sessions = {};
  const as = async (u, fn) => { const keep = cookie; cookie = sessions[u] || ''; try { return await fn(); } finally { sessions[u] = cookie; cookie = keep; } };
  const find = async q => ok(await call('GET', 'search?q=' + encodeURIComponent(q)), q).hits;
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Test Contracting' })); sessions.boss = cookie;
    ok(await call('PUT', 'settings', { trn: '100123456700003' }));
    const client = ok(await call('POST', 'parties', { name: 'Gulfstone Testing LLC', type: 'client' })).id;
    const client2 = ok(await call('POST', 'parties', { name: 'مؤسسة النخبة للتجربة', type: 'client' })).id;
    const supplier = ok(await call('POST', 'parties', { name: 'Blockworks Test Supply', type: 'supplier' })).id;
    const P1 = ok(await call('POST', 'projects', { name: 'Harbour Villa Test', client_id: client, status: 'active' })).id;
    const P2 = ok(await call('POST', 'projects', { name: 'Desert Office Test', client_id: client2, status: 'active' })).id;
    // 12,500.00 with VAT: 11,904.76 + 595.24 (5%)
    const inv1 = ok(await call('POST', 'invoices', { project_id: P1, date: '2026-10-05', items: [{ description: 'Works', qty: 1, rate: 11904.76 }] })).id;
    const inv2 = ok(await call('POST', 'invoices', { project_id: P2, date: '2026-10-06', items: [{ description: 'Works', qty: 1, rate: 3000 }] })).id;
    const invNo = ok(await call('GET', `invoices/${inv1}`)).number;
    const bill = ok(await call('POST', 'bills', { party_id: supplier, project_id: P2, date: '2026-10-07', description: 'Blocks', amount: 12000, vat_amount: 500 })).id;
    const po = ok(await call('POST', 'purchase_orders', { party_id: supplier, project_id: P2, date: '2026-10-08', vat_pct: 0, items: [{ description: 'Cement', qty: 1, rate: 12500 }] })).id;
    const EB = ok(await call('POST', 'employees', { name: 'Boss Person', join_date: '2025-01-01', basic: 31415 })).id;
    const EA = ok(await call('POST', 'employees', { name: 'أحمد التجربة', join_date: '2025-01-01', basic: 2000, project_id: P1 })).id;
    const EO = ok(await call('POST', 'employees', { name: 'Office Person', join_date: '2025-01-01', basic: 4000 })).id;
    const users = ok(await call('GET', 'users')); ok(await call('PUT', `users/${users[0].id}`, { employee_id: EB }));
    ok(await call('POST', 'payroll/generate', { month: '2026-10' }));
    for (const [u, role, e] of [['site1', 'site_engineer', null], ['view1', 'viewer', null], ['office', 'office_admin', EO]]) ok(await call('POST', 'users', { username: u, password: 'pass1234', role, ...(e ? { employee_id: e } : {}) }));
    const sid = ok(await call('GET', 'users')).find(u => u.username === 'site1').id; ok(await call('PUT', `users/${sid}`, { projects: [P1] }));
    for (const u of ['site1', 'view1', 'office']) { cookie = ''; ok(await call('POST', 'login', { username: u, password: 'pass1234' })); sessions[u] = cookie; }
    cookie = sessions.boss;

    // ---- by number, by name
    let h = await find(invNo);
    assert.equal(h[0].kind, 'invoice'); assert.equal(h[0].id, inv1); assert.deepEqual(h[0].open, { type: 'invoice', id: inv1 }); assert.equal(h[0].route, 'invoices');
    h = await find('gulfstone');
    assert.ok(h.some(x => x.kind === 'party' && x.id === client) && h.some(x => x.kind === 'invoice' && x.id === inv1) && h.some(x => x.kind === 'project' && x.id === P1), 'client name → party, its invoices and projects');
    assert.ok(!h.some(x => x.kind === 'invoice' && x.id === inv2), 'only that client');
    h = await find('مؤسسه النخبه'); assert.ok(h.some(x => x.kind === 'party' && x.id === client2), 'taa marbuta folded');
    h = await find('احمد'); assert.ok(h.some(x => x.kind === 'employee' && x.id === EA), 'hamza folded');
    h = await find('T00'); assert.ok(h.filter(x => x.kind === 'employee').length >= 3, 'employee numbers');

    // ---- by amount: invoices, bills and POs with the same amount
    for (const q of ['12500', '12,500', '١٢٥٠٠', 'AED 12,500.00']) {
      h = await find(q);
      assert.ok(h.some(x => x.kind === 'invoice' && x.id === inv1), `${q}: invoice`);
      assert.ok(h.some(x => x.kind === 'bill' && x.id === bill), `${q}: bill`);
      assert.ok(h.some(x => x.kind === 'po' && x.id === po), `${q}: purchase order`);
      assert.ok(!h.some(x => x.kind === 'invoice' && x.id === inv2), `${q}: not another amount`);
      assert.equal(h.find(x => x.kind === 'invoice').amount, 12500);
    }
    h = await find('11904.76'); assert.ok(h.some(x => x.kind === 'invoice' && x.id === inv1), 'amount without VAT');

    // ---- a payroll month
    for (const q of ['2026-10', '10/2026', 'October 2026', 'رواتب أكتوبر 2026']) {
      h = await find(q); const p = h.find(x => x.kind === 'payroll');
      assert.ok(p, `${q}: payroll month`); assert.deepEqual(p.open, { type: 'month', month: '2026-10' }); assert.equal(p.route, 'payroll');
    }

    // ---- limits
    assert.deepEqual(ok(await call('GET', 'search?q=a')).hits, [], 'one character: nothing');
    { const keep = cookie; cookie = ''; assert.equal((await call('GET', 'search?q=gulfstone')).s, 401); cookie = keep; }

    // ---- roles
    await as('site1', async () => {
      const all = [...await find('test'), ...await find('12500'), ...await find('Desert')];
      assert.ok(all.length > 0, 'the site engineer finds the own project');
      assert.ok(all.every(x => x.amount === null), 'no amounts for site roles');
      assert.ok(!all.some(x => (x.kind === 'project' && x.id === P2) || (x.kind === 'po' && x.id === po) || x.kind === 'invoice' || x.kind === 'bill' || x.kind === 'payroll'), 'no other project, no money documents');
    });
    await as('view1', async () => {
      const all = [...await find('2026-10'), ...await find('Boss')];
      assert.ok(!all.some(x => ['payroll', 'employee'].includes(x.kind)), 'a viewer cannot read payroll or employees');
    });
    await as('office', async () => {
      assert.ok(!(await find('31415')).length, 'the restricted salary finds nothing');
      const b = (await find('Boss Person')).find(x => x.kind === 'employee' && x.id === EB);
      assert.ok(b && b.amount === null && !/31415/.test(JSON.stringify(b)), 'the restricted person: name only');
      assert.ok((await find('2026-10')).some(x => x.kind === 'payroll'), 'she still finds the payroll month');
    });

    console.log('✔ global search: invoice number first, client names (Arabic spelling folded), employee numbers, amounts (commas, Arabic digits, AED, with / without VAT) across invoices, bills and POs, payroll months (ISO, MM/YYYY, month names AR/EN); site roles scoped without amounts, viewer without payroll, office administrator without restricted pay');
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { server.close(); setTimeout(() => process.exit(), 100).unref(); }
});
