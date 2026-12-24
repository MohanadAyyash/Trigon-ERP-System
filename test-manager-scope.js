// Project manager (role manager): an employee like the others. They see the money of the projects assigned to them in Users (contract,
// invoices, receipts, purchases, subcontracts of those projects) and nothing company-wide: no dashboard totals, cash flow, cheques,
// guarantees, ageing, statements, tenders, banks, and no quotation / bill / purchase order / payment that belongs to another project or to
// none. Checked on the API (lists, single records, writes, printed documents, attachments, search) — the administrator and the accountant
// still see everything.
//   node --no-warnings test-manager-scope.js      Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-pm-'));
delete process.env.SELF_APPROVER_USERNAME;
const { server, ctx } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* html */ } return { s: r.status, j, t }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + String(r.t).slice(0, 300)); return r.j; };
  const sessions = {};
  const as = async (u, fn) => { const keep = cookie; cookie = sessions[u] || ''; try { return await fn(); } finally { sessions[u] = cookie; cookie = keep; } };
  // what belongs to the other project or to the company: names and amounts that must never reach the project manager
  const SECRET = ['Bravo Site', 'COMPANYONLY', '98765', '87654', '76543', '65432', '43210', '32109', '21098', '54321', '13579'];
  const clean = (r, what) => { for (const x of SECRET) assert.ok(!r.t.includes(x), `${what}: shows "${x}" — ${r.t.slice(0, 300)}`); };
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Test Contracting' })); sessions.boss = cookie;
    ok(await call('PUT', 'settings', { trn: '100123456700003' }));
    const A = ok(await call('POST', 'projects', { name: 'Alpha Site', status: 'active', contract_value: 500000 })).id;
    const B = ok(await call('POST', 'projects', { name: 'Bravo Site', status: 'active', contract_value: 9876500 })).id;
    const client = ok(await call('POST', 'parties', { name: 'Test Client LLC', type: 'client' })).id;
    const supplier = ok(await call('POST', 'parties', { name: 'Test Supplier LLC', type: 'supplier' })).id;
    const EM = ok(await call('POST', 'employees', { name: 'Manager Person', join_date: '2025-01-01', basic: 9000, project_id: A })).id;
    const EA = ok(await call('POST', 'employees', { name: 'Alpha Worker', join_date: '2025-01-01', basic: 2000, project_id: A })).id;
    const EB = ok(await call('POST', 'employees', { name: 'Bravo Worker', join_date: '2025-01-01', basic: 2000, project_id: B })).id;
    ok(await call('POST', 'users', { username: 'pmgr', password: 'pass1234', role: 'manager', employee_id: EM }));
    ok(await call('POST', 'users', { username: 'acc', password: 'pass1234', role: 'accountant' }));
    const uid = async n => ok(await call('GET', 'users')).find(u => u.username === n).id;
    const pmId = await uid('pmgr');
    for (const u of ['pm', 'acc']) { cookie = ''; ok(await call('POST', 'login', { username: u === 'pm' ? 'pmgr' : u, password: 'pass1234' })); sessions[u] = cookie; }
    cookie = sessions.boss;

    // ---- the company's records: one project the manager runs, one they don't, and some with no project ----
    const items = rate => [{ description: 'Works', qty: 1, rate }];
    const invA = ok(await call('POST', 'invoices', { client_id: client, project_id: A, date: '2026-10-01', due_date: '2026-10-31', items: items(1000) })).id;
    const invB = ok(await call('POST', 'invoices', { client_id: client, project_id: B, date: '2026-10-01', due_date: '2026-10-31', items: items(98765) })).id;
    ok(await call('POST', 'payments', { kind: 'in', date: '2026-10-02', amount: 500, method: 'bank', invoice_id: invA }));
    const payB = ok(await call('POST', 'payments', { kind: 'in', date: '2026-10-02', amount: 54321, method: 'bank', invoice_id: invB })).id;
    const billA = ok(await call('POST', 'bills', { date: '2026-10-03', party_id: supplier, project_id: A, description: 'Alpha cement', amount: 2000, vat_amount: 100 })).id;
    const billB = ok(await call('POST', 'bills', { date: '2026-10-03', party_id: supplier, project_id: B, description: 'Bravo steel', amount: 87654, vat_amount: 0 })).id;
    const billCo = ok(await call('POST', 'bills', { date: '2026-10-03', party_id: supplier, description: 'COMPANYONLY office rent', amount: 76543, vat_amount: 0 })).id;
    const payCo = ok(await call('POST', 'payments', { kind: 'out', date: '2026-10-04', amount: 13579, method: 'bank', bill_id: billCo })).id;
    const qA = ok(await call('POST', 'quotes', { client_id: client, project_id: A, date: '2026-10-01', items: items(300) })).id;
    ctx.db.prepare('UPDATE quotes SET project_id=? WHERE id=?').run(A, qA);   // a quotation becomes the project's when it is converted
    const qCo = ok(await call('POST', 'quotes', { client_id: client, project_name: 'COMPANYONLY new lead', date: '2026-10-01', items: items(65432) })).id;
    const poA = ok(await call('POST', 'purchase_orders', { party_id: supplier, project_id: A, date: '2026-10-03', items: items(200) })).id;
    const poB = ok(await call('POST', 'purchase_orders', { party_id: supplier, project_id: B, date: '2026-10-03', items: items(43210) })).id;
    const poCo = ok(await call('POST', 'purchase_orders', { party_id: supplier, date: '2026-10-03', notes: 'COMPANYONLY', items: items(32109) })).id;
    const subB = ok(await call('POST', 'subcontracts', { project_id: B, party_id: supplier, description: 'Bravo kerbs', contract_value: 21098, status: 'active' })).id;
    const certB = ok(await call('POST', 'sub_certs', { subcontract_id: subB, date: '2026-10-05', cumulative: 2109.8 })).id;
    ok(await call('POST', 'fixed_assets', { name: 'COMPANYONLY pickup', purchase_date: '2026-01-10', cost: 87654, salvage: 0, life_years: 5, status: 'active' }));
    ok(await call('POST', 'tenders', { title: 'COMPANYONLY tender', client_id: client, value: 65432 }));
    const docB = ok(await call('POST', 'documents', { entity: 'bill', entity_id: billB, name: 'COMPANYONLY-bravo.pdf', data: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 x').toString('base64') })).id;
    const docA = ok(await call('POST', 'documents', { entity: 'bill', entity_id: billA, name: 'alpha.pdf', data: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 x').toString('base64') })).id;
    const clA = ok(await call('POST', 'expense_claims', { employee_id: EA, date: '2026-10-06', description: 'Alpha taxi', amount: 40, paid_from: 'own' })).id;
    const clB = ok(await call('POST', 'expense_claims', { employee_id: EB, date: '2026-10-06', description: 'Bravo taxi', amount: 21.098, paid_from: 'own' })).id;

    // ---- the payments list carries the project (of its invoice / bill), for everyone ----
    const pays = ok(await call('GET', 'payments'));
    assert.equal(pays.find(p => p.id === payB).project_id, B, 'a receipt carries its invoice\'s project');
    assert.equal(pays.find(p => p.id === payCo).project_id, null, 'a payment of an overhead bill carries no project');

    // ---- no project assigned yet: the manager sees no project money at all (fail closed) ----
    await as('pm', async () => {
      assert.deepEqual(ok(await call('GET', 'invoices')), [], 'no projects: no invoices');
      assert.deepEqual(ok(await call('GET', 'projects')), [], 'no projects: no projects');
      assert.deepEqual(ok(await call('GET', 'payments')), [], 'no projects: no payments');
    });
    ok(await call('PUT', `users/${pmId}`, { projects: [A] }));

    await as('pm', async () => {
      // lists: own project only, nothing of the other project or of the company
      for (const u of ['invoices', 'bills', 'payments', 'quotes', 'purchase_orders', 'subcontracts', 'sub_certs', 'projects', 'project-summary', 'fixed_assets', 'rfqs',
        'documents', 'expense_claims', 'petty_requests', 'spend-approvals', 'parties', `projects/${A}`, `projects/${A}/contract`, `project-summary/manday?month=2026-10&project_id=${A}`])
        clean(await call('GET', u), u);
      assert.deepEqual(ok(await call('GET', 'invoices')).map(i => i.id), [invA], 'own project\'s invoice');
      assert.deepEqual(ok(await call('GET', 'bills')).map(i => i.id), [billA], 'own project\'s bill');
      assert.deepEqual(ok(await call('GET', 'quotes')).map(i => i.id), [qA], 'own project\'s quotation');
      assert.deepEqual(ok(await call('GET', 'purchase_orders')).map(i => i.id), [poA], 'own project\'s purchase order');
      assert.equal(ok(await call('GET', 'payments')).length, 1, 'own project\'s receipt only');
      assert.deepEqual(ok(await call('GET', 'project-summary')).map(p => p.id), [A], 'project summary: own project only');
      assert.deepEqual(ok(await call('GET', 'documents')).map(d => d.id), [docA], 'attachments: own project\'s records only');
      assert.deepEqual(ok(await call('GET', 'expense_claims')).rows.map(c => c.id), [clA], 'claims of their own crew only');
      // single records of the other project or of the company
      for (const u of [`invoices/${invB}`, `bills/${billB}`, `bills/${billCo}`, `payments/${payB}`, `payments/${payCo}`, `quotes/${qCo}`, `purchase_orders/${poB}`, `purchase_orders/${poCo}`,
        `subcontracts/${subB}`, `sub_certs/${certB}`, `sc-agreement/${subB}`, `projects/${B}`, `projects/${B}/contract`, `documents/${docB}/download`, `doc/invoices/${invB}`, `doc/quotes/${qCo}`, `doc/purchase_orders/${poCo}`]) {
        const r = await call('GET', u); assert.ok(r.s >= 400 || r.j === null, `${u}: expected nothing, got ${r.s} ${r.t.slice(0, 200)}`); clean(r, u);
      }
      ok(await call('GET', `invoices/${invA}`)); ok(await call('GET', `doc/invoices/${invA}`)); ok(await call('GET', `documents/${docA}/download`));
      // company-wide money: refused
      for (const u of ['dashboard', 'cashflow', 'cheques', 'aging/receivable', `statement/${client}`, 'bank_accounts', 'bank_guarantees', 'tenders', 'petty_custody', 'project-summary/manday?month=2026-10', 'export/invoices'])
        assert.equal((await call('GET', u)).s, 403, u);
      // search: no hit from the other project or the company, and amounts of their own project
      for (const q of ['98765', '87654', 'COMPANYONLY', 'Bravo']) { const h = ok(await call('GET', 'search?q=' + q)); clean({ t: JSON.stringify(h.hits) }, 'search ' + q); }
      assert.ok(ok(await call('GET', 'search?q=1050')).hits.some(h => h.kind === 'invoice' && h.amount === 1050), 'their own invoice is found by its amount');
      // writes: their own project only — never a purchase order / quotation of another project or with no project
      assert.equal((await call('POST', 'purchase_orders', { party_id: supplier, date: '2026-10-07', items: items(10) })).s, 403, 'a PO with no project');
      assert.equal((await call('POST', 'purchase_orders', { party_id: supplier, project_id: B, date: '2026-10-07', items: items(10) })).s, 403, 'a PO of another project');
      assert.equal((await call('POST', 'quotes', { client_id: client, date: '2026-10-07', items: items(10) })).s, 403, 'a quotation with no project');
      assert.equal((await call('PUT', `purchase_orders/${poCo}`, { notes: 'x' })).s, 403, 'changing a company PO');
      assert.equal((await call('PUT', `purchase_orders/${poA}`, { project_id: B })).s, 403, 'moving their PO to another project');
      assert.equal((await call('POST', 'sub_certs', { subcontract_id: subB, date: '2026-10-08', cumulative: 5000 })).s, 403, 'a certificate of another project\'s subcontract');
      assert.equal((await call('POST', 'spend-approvals', { kind: 'payment', ref_id: billA })).s, 400, 'supplier payments are not theirs to ask for');
      assert.equal((await call('POST', 'documents', { entity: 'bill', entity_id: billB, name: 'x.pdf', data: 'data:application/pdf;base64,JVBERi0=' })).s, 403, 'attaching to another project\'s record');
      ok(await call('POST', 'purchase_orders', { party_id: supplier, project_id: A, date: '2026-10-07', items: items(10) }), 'a PO of their own project');
      ok(await call('PUT', `purchase_orders/${poA}`, { notes: 'deliver Monday' }), 'changing their own PO');
      // staff approvals: the crew of their own projects only
      assert.equal((await call('POST', `expense_claims/${clB}/decide`, { status: 'approved' })).s >= 400, true, 'a claim of another project\'s worker');
      ok(await call('POST', `expense_claims/${clA}/decide`, { status: 'approved' }), 'a claim of their own worker');
    });
    // notifications for approvals go to the managers of the employee's project only
    assert.ok(ctx.staffApproval.approverIds(10, EA).includes(pmId), 'told about their own worker\'s request');
    assert.ok(!ctx.staffApproval.approverIds(10, EB).includes(pmId), 'not told about another project\'s worker');

    // ---- the administrator and the accountant still see everything ----
    for (const u of ['boss', 'acc']) await as(u, async () => {
      assert.equal(ok(await call('GET', 'invoices')).length, 2, `${u}: all invoices`);
      const ok0 = ok(await call('GET', 'bills')); assert.ok([billA, billB, billCo].every(id => ok0.some(b => b.id === id)), `${u}: all bills`);
      ok(await call('GET', 'dashboard')); ok(await call('GET', 'cashflow')); ok(await call('GET', 'cheques'));
    });
    console.log('manager scope: all checks passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { server.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
});
