// Zoho: expenses sent the old way (before "new types sent from" existed) brought onto the new rules on request: node --no-warnings test-zoholegacy.js
// Old way: an expense without a supplier went to Zoho paid from the first cash account, whatever paid it in Trigon (here: the
// petty cash an employee holds, 1030). Once the administrator sets "new types sent from" and asks for it, the expenses dated from
// then on follow the new rules: the same Zoho expense is paid through Trigon's account (updated in place), and one paid on another
// date becomes a sundry-supplier bill with its payment (the old expense is deleted in Zoho and the bill is sent).
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-zoholegacy-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1';
const zoho = require('./tools/zoho-mock.js')();
process.env.ZOHO_CLIENT_ID = zoho.CLIENT_ID; process.env.ZOHO_CLIENT_SECRET = zoho.CLIENT_SECRET;
const { server, ctx } = require('./server.js');
ctx.db.prepare("UPDATE zoho_config SET value='0' WHERE key='gate_required'").run();   // the send engine itself (the gate is tested in test-zohoacct.js)

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; };
  const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${JSON.stringify(r.j).slice(0, 300)}`); return r.j; };
  await new Promise(r => zoho.srv.listen(0, r)); process.env.ZOHO_ACCOUNTS_URL = zoho.accountsUrl;
  const RANGE = { from: '2026-11-01', to: '2026-12-31' };
  try {
    ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Trigon' }));
    ok(await call('PUT', 'settings', { trn: '100123456700003' }));
    const WPS = { person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' };
    const E = ok(await call('POST', 'employees', { name: 'Site Foreman', join_date: '2025-01-01', basic: 2500, ...WPS })).id;
    ok(await call('POST', 'petty_custody/handover', { employee_id: E, date: '2026-11-08', amount: 1000, method: 'cash' }));
    // paid from the petty cash on its own date, and one dated before the hand-over (paid from the petty cash on the hand-over day)
    const c1 = ok(await call('POST', 'expense_claims', { employee_id: E, date: '2026-11-09', description: 'Nails', amount: 300, vat_amount: 0, paid_from: 'custody' })).id;
    const c2 = ok(await call('POST', 'expense_claims', { employee_id: E, date: '2026-11-06', description: 'Water', amount: 50, vat_amount: 0, paid_from: 'custody' })).id;
    ok(await call('POST', `expense_claims/${c1}/decide`, { status: 'approved' }));
    ok(await call('POST', `expense_claims/${c2}/decide`, { status: 'approved', settle_later: true }));
    const bill = c => ctx.db.prepare('SELECT bill_id FROM expense_claims WHERE id=?').get(c).bill_id, b1 = bill(c1), b2 = bill(c2);

    // ---- the old way: no "new types sent from" → both go to Zoho as expenses paid from the first cash account
    ok(await call('POST', 'zoho/connect', { code: '1000.code.one' }));
    zoho.T.bankaccounts.push({ account_id: 'Z1030', account_name: 'Employee Cash Custody', account_type: 'cash', is_active: true });
    ok(await call('PUT', 'zoho/mapping', { kind: 'account', local_key: 'acct:1030', zoho_id: 'Z1030' }));
    ok(await call('PUT', 'zoho/config', { enabled: '1', start: '2026-11-01', post: '0' }));
    ok(await call('POST', 'zoho/sync', RANGE));
    const row = b => ctx.db.prepare("SELECT * FROM zoho_sync WHERE kind='bill' AND local_id=?").get(b);
    const e1 = row(b1), e2 = row(b2);
    assert.equal(e1.zoho_type, 'expense'); assert.equal(e2.zoho_type, 'expense');
    const zexp = id => zoho.T.expenses.find(x => x.expense_id === id);
    assert.equal(zexp(e1.zoho_id).paid_through_account_id, '2002', 'old way: paid from the first cash account, not from the custody');

    // ---- "new types sent from" set: a normal send leaves the old-way expenses alone (history is not rewritten on its own)
    ok(await call('PUT', 'zoho/config', { start_v2: '2026-11-01' }));
    ok(await call('POST', 'zoho/sync', RANGE));
    assert.equal(zexp(e1.zoho_id).paid_through_account_id, '2002', 'not changed without the explicit request');

    // ---- the explicit request: a dry run first (nothing changes), then for real
    const real = ok(await call('POST', 'zoho/migrate-legacy', { dry_run: false }));
    assert.deepEqual(real.plan.map(p => [p.bill_id, p.action]), [[b1, 'update'], [b2, 'resend']]);
    const again = ok(await call('POST', 'zoho/migrate-legacy', {}));
    assert.equal(again.dry_run, true); assert.equal(again.plan.length, 0, 'nothing old-way is left after the run');
    const r1 = row(b1);
    assert.equal(r1.zoho_type, 'expense2', 'same-day expense: kept, now on the new rules'); assert.equal(r1.zoho_id, e1.zoho_id, 'the same Zoho expense');
    assert.ok(!zexp(e2.zoho_id), 'the expense paid on another date was deleted in Zoho');
    assert.equal(row(b2), undefined, 'and its row cleared, to be sent again');
    ok(await call('POST', 'zoho/sync', RANGE));
    assert.equal(zexp(e1.zoho_id).paid_through_account_id, 'Z1030', 'updated in place: paid through the custody (1030), as in Trigon');
    const r2 = row(b2); assert.ok(r2 && r2.zoho_id && r2.zoho_type === 'bill', 'sent again as a sundry-supplier bill: ' + JSON.stringify(r2));
    const zb = zoho.T.bills.find(x => x.bill_id === r2.zoho_id); assert.ok(zb, 'the bill is in Zoho');
    const vp = zoho.T.vendorpayments.find(v => (v.bills || []).some(x => x.bill_id === zb.bill_id));
    assert.ok(vp, 'with its payment'); assert.equal(vp.paid_through_account_id, 'Z1030', 'paid from the custody, on the hand-over day'); assert.equal(vp.date, '2026-11-08');
    assert.equal(zoho.T.expenses.length, 1, 'no duplicate expense');
    console.log('✔ old-way expenses: left alone by a normal send; on request the same-day one is updated in place (custody 1030), the other re-sent as a bill + payment');

    // ---- a dry run never changes anything; a closed period is never touched
    ok(await call('PUT', 'zoho/config', { start_v2: '' }));
    const c3 = ok(await call('POST', 'expense_claims', { employee_id: E, date: '2026-11-10', description: 'Tape', amount: 20, vat_amount: 0, paid_from: 'custody' })).id;
    ok(await call('POST', `expense_claims/${c3}/decide`, { status: 'approved' }));
    ok(await call('POST', 'zoho/sync', RANGE)); const b3 = bill(c3), e3 = row(b3); assert.equal(e3.zoho_type, 'expense');
    ok(await call('PUT', 'zoho/config', { start_v2: '2026-11-01' }));
    const calls = zoho.calls.length, d = ok(await call('POST', 'zoho/migrate-legacy', {}));
    assert.deepEqual(d.plan.map(p => [p.bill_id, p.action]), [[b3, 'update']]); assert.equal(zoho.calls.length, calls, 'dry run: no call to Zoho');
    assert.equal(row(b3).zoho_type, 'expense', 'dry run: nothing changed');
    ctx.db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('lock_date','2026-11-30')").run();
    const lk = ok(await call('POST', 'zoho/migrate-legacy', { dry_run: false }));
    assert.deepEqual(lk.plan.map(p => [p.bill_id, p.action]), [[b3, 'skip']]); assert.equal(row(b3).zoho_type, 'expense', 'closed period: left as it is');
    console.log('✔ dry run lists exactly what would change and calls nothing; a closed period is never touched');
    // ---- a bill dated before the range sent, paid inside it (paid from the petty cash later): its payment is not marked "part of a
    // Zoho expense" for good while the bill is not in Zoho; once the range covers the bill (a sundry-supplier bill), the payment follows
    ctx.db.prepare("DELETE FROM settings WHERE key='lock_date'").run();
    ok(await call('PUT', 'zoho/config', { start: '2026-11-20', start_v2: '' }));
    ok(await call('POST', 'petty_custody/handover', { employee_id: E, date: '2026-11-22', amount: 500, method: 'cash' }));
    const c4 = ok(await call('POST', 'expense_claims', { employee_id: E, date: '2026-11-15', description: 'Paint', amount: 900, vat_amount: 0, paid_from: 'custody' })).id;
    ok(await call('POST', `expense_claims/${c4}/decide`, { status: 'approved', settle_later: true }));
    const b4 = bill(c4), p4 = ctx.db.prepare('SELECT payment_id FROM expense_claims WHERE id=?').get(c4).payment_id;
    ok(await call('POST', 'zoho/sync', {}));
    const pr = () => ctx.db.prepare("SELECT * FROM zoho_sync WHERE kind='payment' AND local_id=?").get(p4);
    assert.equal(row(b4), undefined, 'the bill is before the range: not sent');
    assert.notEqual((pr() || {}).status, 'included', 'its payment is not marked as part of a Zoho expense: ' + JSON.stringify(pr()));
    ok(await call('PUT', 'zoho/config', { start: '2026-11-01', start_v2: '2026-11-01' }));
    ok(await call('POST', 'zoho/sync', {}));
    const r4 = row(b4); assert.equal(r4.zoho_type, 'bill', 'now sent as a sundry-supplier bill');
    assert.equal(pr().status, 'ok', 'and its payment follows it: ' + JSON.stringify(pr()));
    assert.ok(zoho.T.vendorpayments.some(v => (v.bills || []).some(x => x.bill_id === r4.zoho_id)), 'the vendor payment is in Zoho');
    // an old row marked "included" while its bill is now a Zoho bill (as left by earlier versions) is re-evaluated and sent
    ok(await call('POST', 'petty_custody/handover', { employee_id: E, date: '2026-11-25', amount: 500, method: 'cash' }));
    const c5 = ok(await call('POST', 'expense_claims', { employee_id: E, date: '2026-11-16', description: 'Brushes', amount: 300, vat_amount: 0, paid_from: 'custody' })).id;
    ok(await call('POST', `expense_claims/${c5}/decide`, { status: 'approved', settle_later: true }));
    const p5 = ctx.db.prepare('SELECT payment_id FROM expense_claims WHERE id=?').get(c5).payment_id;
    ctx.db.prepare("INSERT INTO zoho_sync(kind,local_id,status,error,zoho_type) VALUES('payment',?,'included','paid expense — already in Zoho as an expense','expense')").run(p5);
    ok(await call('POST', 'zoho/sync', {}));
    assert.equal(ctx.db.prepare("SELECT status FROM zoho_sync WHERE kind='payment' AND local_id=?").get(p5).status, 'ok', 'a stale "included" row is re-evaluated once its bill is a Zoho bill');
    console.log('✔ a payment whose bill is not in Zoho yet waits for it (never "included" for good); a stale "included" row is sent once its bill is a Zoho bill');
    console.log('ZOHO LEGACY EXPENSE TESTS PASSED');
  } catch (e) { console.error('FAIL', e); process.exitCode = 1; }
  finally { server.close(); zoho.srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); }
});
