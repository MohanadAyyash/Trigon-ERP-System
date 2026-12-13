// Office administrator (role office_admin): what she prepares, what she only views, what is refused, and the "Restricted persons"
// whose personal money she never sees (by default: the administrator accounts and their linked employees) — on the API, exports,
// printable documents, notes, documents and payroll totals. The administrator still sees everything.
//   node --no-warnings test-office-admin.js      Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-oa-'));
delete process.env.SELF_APPROVER_USERNAME;
const { server, ctx } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + JSON.stringify(r.j)); return r.j; };
  const no = (r, m = '', re) => { assert.ok(r.s >= 400, m + ' expected a refusal, got ' + r.s + ' ' + String(r.t).slice(0, 200)); if (re) assert.match(JSON.stringify(r.j), re, m); return r.j; };
  const sessions = {};
  const as = async (u, fn) => { const keep = cookie; cookie = sessions[u] || ''; try { return await fn(); } finally { sessions[u] = cookie; cookie = keep; } };
  const WPS = { person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' };
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Test Contracting' })); sessions.boss = cookie;
    ok(await call('PUT', 'settings', { trn: '100123456700003' }));
    const prj = ok(await call('POST', 'projects', { name: 'Test Tower', status: 'active' })).id;
    const client = ok(await call('POST', 'parties', { name: 'Test Client LLC', type: 'client' })).id;
    const supplier = ok(await call('POST', 'parties', { name: 'Test Supplier LLC', type: 'supplier' })).id;
    const EB = ok(await call('POST', 'employees', { name: 'Boss Person', join_date: '2025-01-01', basic: 77777, housing: 11111, ...WPS })).id;    // the administrator's own record
    const EO = ok(await call('POST', 'employees', { name: 'Office Person', join_date: '2025-01-01', basic: 4000, ...WPS })).id;
    const EW = ok(await call('POST', 'employees', { name: 'Worker Person', join_date: '2025-01-01', basic: 2000, project_id: prj, ...WPS })).id;
    const EA = ok(await call('POST', 'employees', { name: 'Accounts Person', join_date: '2025-01-01', basic: 6000, ...WPS })).id;
    const uid = async n => ok(await call('GET', 'users')).find(u => u.username === n).id;
    ok(await call('PUT', `users/${await uid('boss')}`, { employee_id: EB }));
    ok(await call('POST', 'users', { username: 'office', password: 'pass1234', role: 'office_admin', employee_id: EO }));
    ok(await call('POST', 'users', { username: 'acc', password: 'pass1234', role: 'accountant', employee_id: EA }));
    for (const u of ['office', 'acc']) { cookie = ''; ok(await call('POST', 'login', { username: u, password: 'pass1234' })); sessions[u] = cookie; }
    cookie = sessions.boss;
    const inv = ok(await call('POST', 'invoices', { client_id: client, project_id: prj, date: '2026-10-01', due_date: '2026-10-31', items: [{ description: 'Works', qty: 1, rate: 1000 }] })).id;
    ok(await call('POST', 'payroll/generate', { month: '2026-10' }));
    const bossLine = ok(await call('GET', 'payroll?month=2026-10')).find(r => r.employee_id === EB);
    assert.ok(bossLine, 'the administrator prepares his own line');
    ok(await call('POST', 'hr/loans', { employee_id: EB, amount: 3000, instalments: 3, start_month: '2026-11', date: '2026-10-05', reason: 'test' })).id;
    const fullTotal = ok(await call('GET', 'payroll?month=2026-10')).reduce((s, r) => s + (r.net || 0), 0);

    // ================= allowed: she prepares and follows up =================
    await as('office', async () => {
      const p = ok(await call('POST', 'parties', { name: 'New Supplier Test', type: 'supplier' })).id;
      ok(await call('PUT', `parties/${p}`, { phone: '0500000000' }));
      const q = ok(await call('POST', 'quotes', { client_id: client, project_name: 'Test Tower', date: '2026-10-02', items: [{ description: 'Item', qty: 1, rate: 500 }] })).id;
      ok(await call('PUT', `quotes/${q}`, { notes: 'draft' }));
      no(await call('POST', `quotes/${q}/convert`, {}), 'converting a quotation');
      ok(await call('POST', 'tenders', { title: 'Test Tender', client_id: client, due_date: '2026-11-01' }));
      const po = ok(await call('POST', 'purchase_orders', { party_id: supplier, project_id: prj, date: '2026-10-03', items: [{ description: 'Cement', qty: 10, rate: 20 }] })).id;
      ok(await call('PUT', `purchase_orders/${po}`, { notes: 'deliver Monday' }));
      assert.equal((await call('POST', `purchase_orders/${po}/receive`, {})).s, 403, 'receiving goods records the supplier bill');
      assert.equal((await call('POST', `purchase_orders/${po}/approve`, {})).s, 403, 'approving a PO');
      ok(await call('POST', 'rfqs', { title: 'Steel RFQ', project_id: prj, items: [{ description: 'Rebar', qty: 1 }] }));
      const ne = ok(await call('POST', 'employees', { name: 'New Hire Test', join_date: '2026-10-01', basic: 99999, iban: WPS.iban, passport_expiry: '2030-01-01' })).id;
      const neRow = ok(await call('GET', `employees/${ne}`)); assert.ok(!neRow.basic && !neRow.iban, 'pay and bank details are not hers to set');
      ok(await call('PUT', `employees/${EW}`, { passport_expiry: '2031-01-01', basic: 1 }));
      assert.equal(ok(await call('GET', `employees/${EW}`)).basic, 2000, 'her change of salary is ignored');
      ok(await call('POST', 'hr/leave', { employee_id: EW, type: 'annual', start_date: '2026-12-01', end_date: '2026-12-03' }));
      const lv = ok(await call('GET', 'hr/leave')).find(l => l.employee_id === EW);
      assert.equal((await call('PUT', `hr/leave/${lv.id}/decide`, { status: 'approved' })).s, 403, 'she does not approve leave');
      ok(await call('POST', 'tasks', { title: 'Renew trade licence' }));
      ok(await call('POST', 'notes', { entity: 'invoice', entity_id: inv, body: 'Called the client, payment next week' }));
      // payroll: view and prepare, never approve / pay / bank file
      ok(await call('GET', 'payroll?month=2026-10'));
      const wl = ok(await call('GET', 'payroll?month=2026-10')).find(r => r.employee_id === EW);
      ok(await call('PUT', `payroll/${wl.id}`, { bonus: 100 }));
      ok(await call('POST', 'payroll/refresh', { month: '2026-10' }));
      for (const [m, u, b] of [['POST', 'payroll/finalize', { month: '2026-10' }], ['POST', 'payroll/pay', { month: '2026-10' }], ['GET', 'payroll/sif?month=2026-10'], ['DELETE', `payroll/${wl.id}`]])
        assert.equal((await call(m, u, b)).s, 403, `${m} ${u}`);
    });

    // ================= view only =================
    await as('office', async () => {
      for (const u of ['projects', 'invoices', `invoices/${inv}`, 'stock_items', 'equipment', 'hire', 'aging/receivable', `statement/${client}`]) ok(await call('GET', u), u);
      for (const [m, u, b] of [['POST', 'projects', { name: 'X' }], ['PUT', `projects/${prj}`, { name: 'Y' }], ['POST', 'invoices', { client_id: client, items: [] }], ['PUT', `invoices/${inv}`, { notes: 'x' }],
        ['POST', `invoices/${inv}/email`, { to: 'client@example.test' }], ['POST', 'stock_items', { name: 'x' }], ['POST', 'equipment', { name: 'x' }]])
        assert.equal((await call(m, u, b)).s, 403, `${m} ${u}`);
      assert.equal((await call('GET', `statement/${supplier}`)).s, 403, 'supplier statement');
      assert.equal((await call('GET', 'aging/payable')).s, 403, 'payables');
    });

    // ================= refused =================
    await as('office', async () => {
      for (const u of ['accounts', 'journal_entries', 'financials?from=2026-01-01&to=2026-12-31', 'ledger', 'cashflow', 'bank', 'bank_accounts', 'cheques', 'bank_guarantees', 'payments', 'bills',
        'vat', 'corporate-tax', 'partners', 'partner_txns', 'users', 'audit', 'dashboard', 'project-summary', 'staff_statements', 'petty_topups', 'export/journal', 'export/trial_balance', 'export/bills'])
        assert.equal((await call('GET', u)).s, 403, `GET ${u}`);
      for (const [m, u, b] of [['POST', 'payments', { kind: 'in', amount: 10 }], ['POST', 'bills', { party_id: supplier, amount: 10 }], ['POST', 'journal_entries', {}], ['PUT', 'settings', { company_name: 'X' }],
        ['POST', 'users', { username: 'x', password: 'pass1234', role: 'admin' }], ['DELETE', `parties/${supplier}`], ['DELETE', `employees/${EW}`], ['POST', `invoices/${inv}/void`, {}],
        ['POST', 'petty_custody/handover', { employee_id: EO, amount: 10 }], ['POST', 'hr/loans', { employee_id: EW, amount: 100, instalments: 1 }], ['POST', 'partners', { name: 'x' }]])
        assert.equal((await call(m, u, b)).s, 403, `${m} ${u}`);
      const st = ok(await call('GET', 'settings')); assert.ok(!('restricted_persons' in st) && !('restricted' in st), 'the list itself is for the administrator');
    });

    // ================= restricted persons: nothing of his money reaches her =================
    const leak = (what, x) => { const t = typeof x === 'string' ? x : JSON.stringify(x); assert.ok(!/77777|11111/.test(t), `${what} shows the administrator's salary`); };
    await as('office', async () => {
      const emps = ok(await call('GET', 'employees')); leak('employees list', emps);
      const b = emps.find(e => e.id === EB); assert.ok(b && b.name === 'Boss Person' && b.restricted && !b.iban && !b.basic, 'his record: the name, not the money');
      assert.ok(emps.find(e => e.id === EW).basic === 2000, 'other employees: as before');
      leak('employee record', ok(await call('GET', `employees/${EB}`)));
      const rows = ok(await call('GET', 'payroll?month=2026-10')); leak('payroll', rows);
      assert.ok(!rows.some(r => r.employee_id === EB), 'his payroll line is not listed');
      const herTotal = rows.reduce((s, r) => s + (r.net || 0), 0);
      assert.ok(Math.abs(fullTotal + 100 - bossLine.net - herTotal) < 0.01, `payroll totals exclude his line (${herTotal})`);
      leak('payroll check', ok(await call('GET', 'payroll/check?month=2026-10')));
      assert.equal((await call('PUT', `payroll/${bossLine.id}`, { bonus: 5 })).s, 404, 'his line cannot be edited');
      assert.equal((await call('GET', `employees/${EB}/gratuity`)).s, 404, 'his end-of-service');
      assert.equal((await call('GET', `doc/payslips/${bossLine.id}`)).s, 404, 'his payslip');
      assert.equal((await call('GET', `doc/employee_statement/${EB}`)).s, 403, 'staff statements are not hers at all');
      const loans = ok(await call('GET', 'hr/loans')); assert.ok(!JSON.stringify(loans).includes(`"employee_id":${EB}`), 'his advances');
      const ex = await call('GET', 'export/payroll?month=2026-10'); assert.equal(ex.s, 200); leak('payroll export', ex.t); assert.ok(!ex.t.includes('Boss Person'), 'payroll export');
      const ee = await call('GET', 'export/employees'); assert.equal(ee.s, 200); leak('employees export', ee.t);
      assert.equal((await call('GET', `notes?entity=employee&id=${EB}`)).s, 403, 'notes on his record');
      assert.equal((await call('POST', 'notes', { entity: 'employee', entity_id: EB, body: 'x' })).s, 403, 'notes on his record');
      assert.equal((await call('POST', 'letters', { employee_id: EB, type: 'salary_certificate' })).s >= 400, true, 'letters for him');
      assert.equal((await call('POST', 'hr/offboarding', { employee_id: EB, last_day: '2026-12-31', reason: 'resignation' })).s >= 400, true, 'his offboarding');
      for (const u of ['approvals', 'hr/requests', 'letters']) leak(u, (await call('GET', u)).t);
    });
    // his employee documents: identity papers yes (expiry follow-up), contract / salary papers no
    const up = async (doc_type, name) => ok(await call('POST', 'documents', { entity: 'employee', entity_id: EB, name, doc_type, data: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 test').toString('base64') })).id;
    const dPass = await up('passport', 'passport.pdf'), dCon = await up('mohre_contract', 'contract.pdf');
    await as('office', async () => {
      const ds = ok(await call('GET', `documents?entity=employee&entity_id=${EB}`)).map(d => d.id);
      assert.ok(ds.includes(dPass) && !ds.includes(dCon), `his documents: identity only (${ds})`);
      assert.equal((await call('GET', `documents/${dCon}/download`)).s, 404, 'his contract');
    });

    // ================= the administrator's petty cash: visible, entries as drafts for his approval =================
    ok(await call('POST', 'petty_custody/handover', { employee_id: EB, date: '2026-10-05', amount: 1000, method: 'cash', note: 'admin custody' }));
    const claimId = await as('office', async () => {
      const pc = ok(await call('GET', 'petty_custody'));
      assert.ok(pc.custodians.some(c => +c.id === EB), 'she sees the administrator\'s custody'); assert.equal(pc.float, null, 'not the office float');
      no(await call('POST', 'expense_claims', { employee_id: EB, date: '2026-10-06', description: 'Own money', amount: 50, paid_from: 'own' }), 'a reimbursement owed to him');
      no(await call('POST', 'expense_claims', { employee_id: EW, date: '2026-10-06', description: 'Other custody', amount: 50, paid_from: 'custody' }), 'another person\'s custody');
      const id = ok(await call('POST', 'expense_claims', { employee_id: EB, date: '2026-10-06', description: 'Printer paper', amount: 100, vat_amount: 5, category: 'other', paid_from: 'custody' })).id;
      const cl = ok(await call('GET', `expense_claims/${id}`)); assert.equal(cl.status, 'pending');
      assert.equal((await call('POST', `expense_claims/${id}/decide`, { status: 'approved' })).s, 403, 'she never approves');
      return id;
    });
    const pend = ok(await call('GET', 'expense_claims?status=pending')).rows.find(r => r.id === claimId);
    assert.ok(pend && pend.paid_from === 'custody', 'the administrator sees it waiting for his approval');

    // ================= draft supplier bills: no ledger effect until the administrator approves =================
    const billsBefore = ok(await call('GET', 'bills')).length;
    const draft = await as('office', async () => {
      const id = ok(await call('POST', 'bill-drafts', { party_id: supplier, project_id: prj, date: '2026-10-07', description: 'Blocks', amount: 1000, vat_amount: 50, reference: 'SUP-1' })).id;
      ok(await call('PUT', `bill-drafts/${id}`, { amount: 1200, vat_amount: 60 }));
      assert.equal((await call('POST', `bill-drafts/${id}/approve`, {})).s, 403, 'she never approves');
      const w = ok(await call('POST', 'bill-drafts', { party_id: supplier, amount: 10 })).id; ok(await call('DELETE', `bill-drafts/${w}`));
      assert.equal(ok(await call('GET', 'bill-drafts')).find(d => d.id === w).status, 'withdrawn');
      return id;
    });
    assert.equal(ok(await call('GET', 'bills')).length, billsBefore, 'a draft is not a bill');
    await as('acc', async () => assert.equal((await call('POST', `bill-drafts/${draft}/approve`, {})).s, 403, 'the administrator approves'));
    const ap = ok(await call('POST', `bill-drafts/${draft}/approve`, {}));
    const bill = ok(await call('GET', 'bills')).find(b => b.id === ap.bill_id); assert.ok(bill && bill.amount === 1200 && bill.vat_amount === 60, 'approved → a normal supplier bill');
    no(await call('POST', `bill-drafts/${draft}/approve`, {}), 'approved twice');

    // ================= payment-reminder drafts =================
    const rd = await as('office', async () => {
      const id = ok(await call('POST', 'reminder-drafts', { invoice_id: inv, to_email: 'client@example.test', message: 'Kind reminder' })).id;
      assert.equal((await call('POST', `reminder-drafts/${id}/send`, {})).s, 403, 'she does not send');
      return id;
    });
    assert.equal(ok(await call('GET', 'reminder-drafts')).find(r => r.id === rd).status, 'draft');

    // ================= the administrator: everything as before =================
    const be = ok(await call('GET', `employees/${EB}`)); assert.equal(be.basic, 77777); assert.ok(be.iban && !be.restricted);
    assert.ok(ok(await call('GET', 'payroll?month=2026-10')).some(r => r.employee_id === EB));
    const s0 = ok(await call('GET', 'settings')).restricted; assert.ok(s0 && !s0.configured && s0.employees.includes(EB), 'default: the administrators');

    // ================= the setting =================
    no(await call('PUT', 'settings', { restricted_persons: { employees: [999999] } }), 'unknown employee');
    ok(await call('PUT', 'settings', { restricted_persons: { employees: [EW], users: [] } }));
    await as('office', async () => {
      const emps = ok(await call('GET', 'employees'));
      assert.ok(emps.find(e => e.id === EW).restricted && !emps.find(e => e.id === EW).basic, 'the person listed is hidden');
      assert.equal(emps.find(e => e.id === EB).basic, 77777, 'once set, only those listed');
    });
    ok(await call('PUT', 'settings', { restricted_persons: '' }));
    await as('office', async () => assert.ok(ok(await call('GET', `employees/${EB}`)).restricted, 'back to the default'));
    await as('office', async () => assert.equal((await call('PUT', 'settings', { restricted_persons: '' })).s, 403));

    console.log('✔ office administrator: prepares (parties, quotations, POs, employees without pay, leave, payroll draft, draft bills, reminders, petty cash for approval); views projects / invoices / stock; refused ledger, bank, VAT, partners, approve / post / pay / void / delete, users, settings; restricted persons hidden on API, payroll totals, exports, documents, notes, payslips; administrator unchanged');
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { server.close(); setTimeout(() => process.exit(), 100).unref(); }
});
