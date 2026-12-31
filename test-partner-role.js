// Partner (role partner): a read-only account for the company's partners. Reads every accounts screen (ledger, trial balance, financial
// statements, banks, VAT, partners' accounts, projects with their money, invoices, bills) and prints / exports it; changes nothing.
// Staff pay and each employee's petty cash / expense claims only in totals (through the ledger), never per employee.
//   node --no-warnings test-partner-role.js      Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-partner-'));
delete process.env.SELF_APPROVER_USERNAME;
const { server, ctx } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + String(r.t).slice(0, 300)); return r.j; };
  const no = (r, m = '') => { assert.ok(r.s === 403 || r.s === 401, m + ' expected a refusal, got ' + r.s + ' ' + String(r.t).slice(0, 200)); };
  const WPS = { person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' };
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Test Contracting' })); const boss = cookie;
    ok(await call('PUT', 'settings', { trn: '100123456700003' }));
    const prj = ok(await call('POST', 'projects', { name: 'Test Tower', status: 'active', contract_value: 500000 })).id;
    const client = ok(await call('POST', 'parties', { name: 'Test Client LLC', type: 'client' })).id;
    const supplier = ok(await call('POST', 'parties', { name: 'Test Supplier LLC', type: 'supplier' })).id;
    const emp = ok(await call('POST', 'employees', { name: 'Worker Person', join_date: '2025-01-01', basic: 2345, project_id: prj, ...WPS })).id;
    const inv = ok(await call('POST', 'invoices', { client_id: client, project_id: prj, date: '2026-10-01', due_date: '2026-10-31', items: [{ description: 'Works', qty: 1, rate: 1000 }] })).id;
    const bill = ok(await call('POST', 'bills', { party_id: supplier, project_id: prj, date: '2026-10-02', category: 'materials', amount: 400, vat_amount: 20, total: 420 })).id;
    ok(await call('POST', 'partners', { name: 'Partner One' }));
    ok(await call('POST', 'payroll/generate', { month: '2026-10' }));
    // a partner account: created by the administrator like any other role
    ok(await call('POST', 'users', { username: 'partner1', password: 'pass1234', role: 'partner' }), 'the administrator creates a partner account');
    const before = ctx.db.prepare('SELECT COUNT(*) n FROM audit_log').get().n;
    cookie = ''; ok(await call('POST', 'login', { username: 'partner1', password: 'pass1234' }));

    // ---- reads every accounts screen ----
    const tb = ok(await call('GET', 'ledger'), 'general ledger'); assert.ok(Array.isArray(tb.lines || tb) || typeof tb === 'object');
    ok(await call('GET', 'financials?from=2026-01-01&to=2026-12-31'), 'financial statements');
    ok(await call('GET', 'accounts'), 'chart of accounts'); ok(await call('GET', 'journal_entries'), 'journal entries');
    ok(await call('GET', 'bank_accounts'), 'bank accounts'); ok(await call('GET', 'partners'), 'partners');
    ok(await call('GET', 'vat?from=2026-10-01&to=2026-12-31'), 'VAT report'); ok(await call('GET', 'dashboard'), 'dashboard');
    ok(await call('GET', 'cashflow'), 'cash flow'); ok(await call('GET', 'aging'), 'ageing');
    assert.ok(ok(await call('GET', 'invoices')).some(x => x.id === inv), 'sales invoices');
    assert.ok(ok(await call('GET', 'bills')).some(x => x.id === bill), 'supplier bills');
    assert.equal(ok(await call('GET', `projects/${prj}`)).contract_value, 500000, 'a project with its money (not stripped like a site role)');
    ok(await call('GET', 'export/trial_balance?to=2026-12-31'), 'exports the trial balance');
    ok(await call('GET', 'export/vat?from=2026-10-01&to=2026-12-31'), 'exports VAT');
    const pay = ok(await call('GET', 'ledger?account=2200'));
    assert.ok(!JSON.stringify(pay).includes('Worker Person'), 'salaries reach the ledger as monthly totals, without names');
    console.log('✔ reads: ledger, statements, chart, journals, banks, partners, VAT, dashboard, cash flow, ageing, invoices, bills, projects with money, exports');

    // ---- never per employee: pay, HR, petty cash, expense claims ----
    for (const u of ['employees', `employees/${emp}`, 'payroll?month=2026-10', 'staff_statements', 'petty_custody', 'petty_requests', 'expense_claims', 'leave_requests', 'users', 'export/payroll', 'export/employees', `doc/payslips/${emp}`, 'audit', 'zoho/status'])
      no(await call('GET', u), u);
    console.log('✔ refused: employees, payroll, payslips, employee statements, petty cash and expense claims per employee, HR, users, audit, Zoho');

    // ---- changes nothing ----
    no(await call('POST', 'invoices', { client_id: client, project_id: prj, date: '2026-10-05', items: [{ description: 'X', qty: 1, rate: 1 }] }), 'new invoice');
    no(await call('PUT', `invoices/${inv}`, { notes: 'x' }), 'change invoice'); no(await call('DELETE', `bills/${bill}`), 'delete bill');
    no(await call('POST', 'journal_entries', { date: '2026-10-03', memo: 'x', lines: [{ account: '1000', debit: 1 }, { account: '4000', credit: 1 }] }), 'journal');
    no(await call('POST', 'payments', { party_id: client, amount: 10, date: '2026-10-04' }), 'payment');
    no(await call('PUT', `projects/${prj}`, { name: 'Renamed' }), 'project'); no(await call('POST', 'partners', { name: 'Sneaky' }), 'partner');
    no(await call('POST', `invoices/${inv}/void`, {}), 'void'); no(await call('PUT', 'settings', { trn: '1' }), 'settings');
    no(await call('POST', 'users', { username: 'x', password: 'pass1234', role: 'admin' }), 'users');
    no(await call('POST', 'tasks', { title: 'x' }), 'tasks');
    assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM audit_log').get().n, before, 'nothing changed by the partner: no audit entry');
    ok(await call('POST', 'password', { current: 'pass1234', password: 'pass5678' }), 'their own password');
    console.log('✔ changes nothing: invoices, bills, journals, payments, projects, partners, void, settings, users, tasks (own password only)');

    cookie = boss; ok(await call('GET', 'payroll?month=2026-10'), 'the administrator still sees everything');
    console.log('PARTNER ROLE TESTS PASSED'); process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
