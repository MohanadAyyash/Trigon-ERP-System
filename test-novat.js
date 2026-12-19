// Not VAT-registered: 0% VAT by default, "Invoice" (not "Tax Invoice"), Zoho without a VAT tax: node --no-warnings test-novat.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-novat-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1';
const zoho = require('./tools/zoho-mock.js')();
process.env.ZOHO_CLIENT_ID = zoho.CLIENT_ID; process.env.ZOHO_CLIENT_SECRET = zoho.CLIENT_SECRET;
const { server, ctx } = require('./server.js');
// this suite tests the send engine itself: the READY gate of the account-provisioning workflow is tested in test-zohoacct.js
ctx.db.prepare("UPDATE zoho_config SET value='0' WHERE key='gate_required'").run();
const { docHtml } = require('./lib/docs.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; };
  const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${JSON.stringify(r.j).slice(0, 300)}`); return r.j; };
  await new Promise(r => zoho.srv.listen(0, r)); process.env.ZOHO_ACCOUNTS_URL = zoho.accountsUrl;
  try {
    ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Trigon' }));
    ok(await call('PUT', 'settings', { vat_registered: '0', trn: '' }));
    zoho.T.taxes.length = 0;                                                         // the Zoho organisation has no VAT set up
    const cl = ok(await call('POST', 'parties', { type: 'client', name: 'Client' })).id, sup = ok(await call('POST', 'parties', { type: 'supplier', name: 'Supplier' })).id;
    const p = ok(await call('POST', 'projects', { name: 'P', client_id: cl, status: 'active' })).id;
    const inv = ok(await call('POST', 'invoices', { project_id: p, date: '2026-11-05', items: [{ description: 'Works', qty: 1, rate: 1000 }] }), 'invoice without a TRN');
    const iv = ok(await call('GET', 'invoices/' + inv.id)); assert.equal(iv.vat_pct, 0); assert.equal(iv.vat, 0); assert.equal(iv.total, 1000);
    const S = ok(await call('GET', 'settings')), html = docHtml({ kind: 'invoices', doc: iv, settings: S });
    assert.ok(/>Invoice</.test(html) && !/Tax Invoice/.test(html), 'title is "Invoice", not "Tax Invoice"'); assert.ok(!/فاتورة/.test(html), 'English only unless Arabic labels are turned on');
    assert.ok(/Invoice \/ فاتورة/.test(docHtml({ kind: 'invoices', doc: iv, settings: { ...S, print_arabic: '1' } })), 'bilingual title when the setting is on');
    ok(await call('POST', 'bills', { date: '2026-11-06', party_id: sup, project_id: p, category: 'materials', description: 'Sand', amount: 200, vat_amount: 10 }));
    ok(await call('POST', 'zoho/connect', { code: '1000.code.one' }));
    ok(await call('PUT', 'zoho/config', { enabled: '1', start: '2026-11-01', post: '0' }));
    const r = ok(await call('POST', 'zoho/sync', { from: '2026-11-01', to: '2026-12-31' })); assert.equal(r.failed, 0, r.message);
    assert.ok(!zoho.T.invoices[0].line_items[0].tax_id, 'invoice sent without tax'); assert.equal(zoho.T.invoices[0].total, 1000);
    assert.equal(zoho.T.bills[0].line_items[0].rate, 210, 'supplier VAT included in the cost'); assert.ok(!zoho.T.bills[0].line_items[0].tax_id);
    console.log('✔ not VAT-registered: invoice 0% VAT titled "Invoice"; Zoho without VAT: invoice sent untaxed, supplier VAT 10 added to the cost (210)');
    // a VAT-registered company whose Zoho has no 5% tax: the bill is NOT sent with its VAT folded into the cost (the input VAT would be lost
    // without anyone noticing); it fails with a clear message, like an invoice does, and goes once UAE VAT is set up in Zoho
    ok(await call('PUT', 'settings', { vat_registered: '1', trn: '100123456700003' }));
    const sup2 = ok(await call('POST', 'parties', { type: 'supplier', name: 'Registered Supplier', trn: '100000000000003' })).id;
    const b2 = ok(await call('POST', 'bills', { date: '2026-11-07', party_id: sup2, project_id: p, category: 'materials', description: 'Gravel', amount: 300, vat_amount: 15, reference: 'GR-1' })).id;
    const r2 = ok(await call('POST', 'zoho/sync', { from: '2026-11-01', to: '2026-12-31' }));
    assert.match(r2.message, /GR-1 carries VAT 15\.00 but Zoho Books has no 5% VAT tax — set up UAE VAT in Zoho first/, 'registered: a VAT bill waits for UAE VAT in Zoho');
    assert.ok(!zoho.T.bills.some(b => b.bill_number === 'GR-1'), 'nothing sent, so the VAT is not lost in the cost'); void b2;
    console.log('✔ VAT-registered, Zoho without VAT: a bill with VAT is not sent with the VAT in its cost — it waits with "set up UAE VAT in Zoho first"');
    // UAE VAT set up in Zoho from 2026-12-01: a document dated before that first VAT period may not carry a place of supply (Zoho refuses
    // it and creates nothing) — it is sent without one; documents inside the VAT period keep it
    zoho.T.taxes.push({ tax_id: '1001', tax_name: 'Standard Rate', tax_percentage: 5, tax_type: 'tax' }); zoho.state.vatFrom = '2026-12-01';
    ok(await call('POST', 'bills', { date: '2026-11-20', party_id: sup2, project_id: p, category: 'materials', description: 'Cement (before VAT registration)', amount: 105, vat_amount: 0, reference: 'PRE-1' }));
    ok(await call('POST', 'bills', { date: '2026-12-05', party_id: sup2, project_id: p, category: 'materials', description: 'Steel', amount: 400, vat_amount: 20, reference: 'IN-1' }));
    const r3 = ok(await call('POST', 'zoho/sync', { from: '2026-11-01', to: '2026-12-31' }));
    assert.ok(!/place of supply/i.test(r3.message || ''), 'no place-of-supply error: ' + r3.message);
    const pre = zoho.T.bills.find(b => b.bill_number === 'PRE-1'), inVat = zoho.T.bills.find(b => b.bill_number === 'IN-1');
    assert.ok(pre, 'the bill dated before the first VAT period was sent'); assert.equal(pre.place_of_supply, undefined, 'without a place of supply');
    assert.ok(inVat && inVat.place_of_supply, 'a bill inside the VAT period keeps its place of supply');
    console.log('✔ documents dated before Zoho\'s first VAT period are sent without a place of supply; those inside it keep it');
    // a bill that failed to reach Zoho and is then deleted here: its row is closed (cancelled), so it is no longer an error, held or retried
    const del = ok(await call('POST', 'bills', { date: '2026-12-06', party_id: sup2, project_id: p, category: 'materials', description: 'Wrong entry', amount: 50, vat_amount: 2.5, reference: 'DEL-1' })).id;
    zoho.state.failPost = 1; zoho.state.failPath = '/bills';
    ok(await call('POST', 'zoho/sync', { from: '2026-11-01', to: '2026-12-31' })); zoho.state.failPost = 0; zoho.state.failPath = '';
    const before = ctx.db.prepare("SELECT status FROM zoho_sync WHERE kind='bill' AND local_id=?").get(del);
    assert.ok(before && ['error', 'retrying', 'blocked'].includes(before.status), 'the failed send is recorded: ' + JSON.stringify(before));
    ok(await call('DELETE', 'bills/' + del));
    const r4 = ok(await call('POST', 'zoho/sync', { from: '2026-11-01', to: '2026-12-31' }));
    const after = ctx.db.prepare("SELECT status, error FROM zoho_sync WHERE kind='bill' AND local_id=?").get(del);
    assert.equal(after.status, 'cancelled', 'closed once the bill is deleted here'); assert.match(after.error, /deleted in Trigon/);
    assert.ok(!/DEL-1/.test(r4.message || ''), 'not reported again');
    assert.ok(!zoho.T.bills.some(b => b.bill_number === 'DEL-1'), 'never sent');
    console.log('✔ a bill deleted here before it reached Zoho: its failed row is closed, not counted or retried');
    console.log('NO-VAT TESTS PASSED');
  } catch (e) { console.error('FAIL', e); process.exitCode = 1; }
  finally { server.close(); zoho.srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); }
});
