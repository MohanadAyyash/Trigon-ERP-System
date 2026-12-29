// Division manager (role division_manager): every project of their division (Settings → Users → Division), its staff with each
// employee's pay, the division's own expenses and its line of the division report — nothing of another division or company-wide, and no
// payroll action or bank file. Without a division set they see nothing. The administrator still sees everything.
//   node --no-warnings test-division-manager.js      Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-dm-'));
delete process.env.SELF_APPROVER_USERNAME;
const { server, ctx } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* html */ } return { s: r.status, j, t }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + String(r.t).slice(0, 300)); return r.j; };
  const sessions = {};
  const as = async (u, fn) => { const keep = cookie; cookie = sessions[u] || ''; try { return await fn(); } finally { sessions[u] = cookie; cookie = keep; } };
  // what belongs to the roads division or to the company: never shown to the buildings division manager
  const SECRET = ['Roads Site', 'ROADSONLY', 'COMPANYONLY', 'Road Worker', 'Road Clerk', 'Head Office Person', '98765', '87654', '76543', '65432', '13579', '7777'];
  const clean = (r, what) => { for (const x of SECRET) assert.ok(!r.t.includes(x), `${what}: shows "${x}" — ${r.t.slice(0, 300)}`); };
  const WPS = { person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' };
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Test Contracting' })); sessions.boss = cookie;
    ok(await call('PUT', 'settings', { trn: '100123456700003', mohre_id: '1234567890123', employer_routing: '302620122', employer_iban: 'AE070331234567890123456' }));
    const divs = ok(await call('GET', 'divisions')), BLD = divs.find(d => d.code === 'buildings').id, RD = divs.find(d => d.code === 'roads').id;
    const client = ok(await call('POST', 'parties', { name: 'Test Client LLC', type: 'client' })).id, sup = ok(await call('POST', 'parties', { name: 'Test Supplier LLC', type: 'supplier' })).id;
    const pB = ok(await call('POST', 'projects', { name: 'Villa Site', client_id: client, division_id: BLD, contract_value: 100000 })).id;
    const pR = ok(await call('POST', 'projects', { name: 'Roads Site', client_id: client, division_id: RD, contract_value: 9876500 })).id;
    const emp = (name, x) => call('POST', 'employees', { name, join_date: '2026-01-01', ...WPS, ...x });
    const EM = ok(await emp('Division Head', { basic: 15000, division_id: BLD })).id;                 // the division manager's own record
    const EB = ok(await emp('Villa Worker', { basic: 2000, project_id: pB })).id;
    const EBO = ok(await emp('Villa Clerk', { basic: 4321, division_id: BLD })).id;
    const ER = ok(await emp('Road Worker', { basic: 7777, project_id: pR })).id;
    ok(await emp('Road Clerk', { basic: 7777, division_id: RD }));
    ok(await emp('Head Office Person', { basic: 7777 }));
    const items = rate => [{ description: 'Works', qty: 1, rate }];
    const invB = ok(await call('POST', 'invoices', { client_id: client, project_id: pB, date: '2026-10-01', due_date: '2026-10-31', items: items(1000) })).id;
    ok(await call('POST', 'invoices', { client_id: client, project_id: pR, date: '2026-10-01', due_date: '2026-10-31', items: items(98765) }));
    const bill = x => call('POST', 'bills', { date: '2026-10-02', party_id: sup, category: 'materials', vat_amount: 0, ...x });
    const bB = ok(await bill({ project_id: pB, amount: 2000, description: 'Villa cement' })).id;
    ok(await bill({ project_id: pR, amount: 87654, description: 'ROADSONLY asphalt' }));
    const oB = ok(await bill({ division_id: BLD, amount: 1200, description: 'Buildings yard' })).id;
    const oR = ok(await bill({ division_id: RD, amount: 76543, description: 'ROADSONLY yard' })).id;
    const oC = ok(await bill({ amount: 65432, description: 'COMPANYONLY rent' })).id;
    const payOB = ok(await call('POST', 'payments', { kind: 'out', date: '2026-10-03', amount: 600, method: 'bank', bill_id: oB })).id;
    const payOR = ok(await call('POST', 'payments', { kind: 'out', date: '2026-10-03', amount: 13579, method: 'bank', bill_id: oR })).id;
    ok(await call('POST', 'payroll/generate', { month: '2026-10' }));
    const qtB = ok(await call('POST', 'quotes', { client_id: client, date: '2026-10-04', project_name: 'Villa offer', division_id: BLD, items: items(500) })).id;
    const qtR = ok(await call('POST', 'quotes', { client_id: client, date: '2026-10-04', project_name: 'ROADSONLY offer', division_id: RD, items: items(98765) })).id;
    const clB = ok(await call('POST', 'expense_claims', { employee_id: EBO, date: '2026-10-06', description: 'Villa taxi', amount: 40, paid_from: 'own' })).id;
    const clR = ok(await call('POST', 'expense_claims', { employee_id: ER, date: '2026-10-06', description: 'Road taxi', amount: 40, paid_from: 'own' })).id;

    const rqR = ok(await call('POST', 'rfqs', { description: 'ROADSONLY kerbs', division_id: RD })).id, rqC = ok(await call('POST', 'rfqs', { description: 'COMPANYONLY paper' })).id;
    assert.equal((await call('POST', 'rfqs', { description: 'x', division_id: 999 })).s, 400, 'unknown division');
    // ---- an existing project manager account is upgraded to division manager ----
    ok(await call('POST', 'users', { username: 'abdx', password: 'pass1234', role: 'manager', employee_id: EM }));
    const uid = ok(await call('GET', 'users')).find(u => u.username === 'abdx').id;
    ok(await call('PUT', `users/${uid}`, { role: 'division_manager' }));
    cookie = ''; ok(await call('POST', 'login', { username: 'abdx', password: 'pass1234' })); sessions.abdx = cookie; cookie = sessions.boss;
    await as('abdx', async () => {                                        // no division set yet: nothing (fail closed)
      assert.deepEqual(ok(await call('GET', 'projects')), []); assert.deepEqual(ok(await call('GET', 'employees')), []); assert.deepEqual(ok(await call('GET', 'invoices')), []);
    });
    assert.equal((await call('PUT', `users/${uid}`, { division_id: 999 })).s, 400, 'unknown division');
    ok(await call('PUT', `users/${uid}`, { division_id: BLD }));
    assert.equal(ok(await call('GET', 'users')).find(u => u.id === uid).division_id, BLD);

    await as('abdx', async () => {
      for (const u of ['projects', 'project-summary', 'invoices', 'bills', 'payments', 'employees', 'payroll?month=2026-10', 'expense_claims', 'divisions/report', 'documents', 'purchase_orders', `projects/${pB}/contract`])
        clean(await call('GET', u), u);
      assert.deepEqual(ok(await call('GET', 'projects')).map(p => p.id), [pB], 'every project of the division');
      assert.deepEqual(ok(await call('GET', 'invoices')).map(i => i.id), [invB]);
      assert.deepEqual(ok(await call('GET', 'quotes')).map(q => q.id), [qtB], 'their division\'s quotes, before they are projects');
      ok(await call('GET', `quotes/${qtB}`)); { const r = await call('GET', `quotes/${qtR}`); assert.ok(r.s >= 400 || r.j === null, 'not another division\'s quote'); clean(r, 'quote of roads'); }
      assert.deepEqual(ok(await call('GET', 'bills')).map(b => b.id).sort(), [bB, oB].sort(), 'the division\'s project bills and its own expenses');
      assert.deepEqual(ok(await call('GET', 'payments')).map(p => p.id), [payOB], 'payments of the division\'s own expenses');
      assert.deepEqual(ok(await call('GET', 'employees')).map(e => e.id).sort(), [EM, EB, EBO].sort(), 'the projects\' crews and the division\'s office staff');
      assert.equal(ok(await call('GET', `employees/${EBO}`)).basic, 4321, 'each employee\'s pay (the owner\'s decision)');
      const pay = ok(await call('GET', 'payroll?month=2026-10'));
      assert.deepEqual(pay.map(r => r.employee_id).sort(), [EM, EB, EBO].sort(), 'payroll lines of their staff only');
      assert.deepEqual(ok(await call('GET', 'expense_claims')).rows.map(c => c.id), [clB]);
      const rep = ok(await call('GET', 'divisions/report')); assert.deepEqual(rep.rows.map(r => r.id), [BLD], 'their division\'s line only'); assert.equal(rep.total, null);
      ok(await call('GET', `bills/${oB}`)); ok(await call('GET', `payments/${payOB}`));
      for (const u of [`projects/${pR}`, `employees/${ER}`, `bills/${oR}`, `bills/${oC}`, `payments/${payOR}`]) { const r = await call('GET', u); assert.ok(r.s >= 400 || r.j === null, `${u}: ${r.s} ${r.t.slice(0, 120)}`); clean(r, u); }
      for (const u of ['dashboard', 'cashflow', 'cheques', 'aging/receivable', 'bank_accounts', 'tenders', 'payroll/check?month=2026-10', 'payroll/sif?month=2026-10', 'export/employees', 'ledger', 'partners'])
        assert.equal((await call('GET', u)).s, 403, u);
      for (const [m, u, b] of [['POST', 'payroll/generate', { month: '2026-11' }], ['POST', 'payroll/finalize', { month: '2026-10' }], ['PUT', `employees/${EB}`, { basic: 9999 }], ['POST', 'employees', { name: 'X' }], ['POST', 'bills', { party_id: sup, amount: 1 }], ['POST', 'payments', { kind: 'out', amount: 1, bill_id: oB }]])
        assert.equal((await call(m, u, b)).s, 403, `${m} ${u}`);
      // a new project stays in their division; never one of another division
      const np = ok(await call('POST', 'projects', { name: 'New Villa' })).id;
      assert.equal(ctx.db.prepare('SELECT division_id FROM projects WHERE id=?').get(np).division_id, BLD, 'a new project is in their division');
      assert.equal((await call('POST', 'projects', { name: 'Other', division_id: RD })).s, 403, 'a project of another division');
      assert.equal((await call('PUT', `projects/${pB}`, { division_id: RD })).s, 403, 'moving a project out of the division');
      ok(await call('POST', 'purchase_orders', { party_id: sup, project_id: pB, date: '2026-10-07', items: items(10) }), 'a PO of a division project');
      // quotations before a project: drafts of their own division; sending, awarding and deleting are the administrator's
      const nq = ok(await call('POST', 'quotes', { client_id: client, project_name: 'New villa offer', items: items(700) }), 'a new quotation').id, one = id => ctx.db.prepare('SELECT * FROM quotes WHERE id=?').get(id);
      assert.equal(one(nq).division_id, BLD, 'takes their division'); assert.equal(one(nq).status, 'draft'); assert.match(one(nq).number, /^TC/);
      ok(await call('PUT', `quotes/${nq}`, { notes: 'checked', items: items(750), division_id: '' })); assert.equal(one(nq).division_id, BLD); assert.equal(one(nq).notes, 'checked');
      for (const [m, u, b] of [['POST', 'quotes', { client_id: client, items: items(1), division_id: RD }], ['PUT', `quotes/${nq}`, { division_id: RD }], ['PUT', `quotes/${qtR}`, { notes: 'x' }], ['POST', `quotes/${qtR}/revise`, {}], ['POST', 'quotes', { client_id: client, items: items(1), project_id: pR }],
        ['POST', `quotes/${nq}/convert`, {}], ['POST', `quotes/${nq}/share`, {}], ['POST', `quotes/${nq}/email`, { to: 'a@example.com' }], ['DELETE', `quotes/${nq}`]]) assert.equal((await call(m, u, b)).s, 403, `${m} ${u} ${JSON.stringify(b)}`);
      assert.equal((await call('POST', 'quotes', { client_id: client, items: items(1), status: 'sent' })).s, 400, 'not sent by them'); assert.equal((await call('PUT', `quotes/${nq}`, { status: 'accepted' })).s, 400, 'not accepted by them'); assert.equal(one(nq).status, 'draft');
      ctx.db.prepare("UPDATE quotes SET status='sent', share_token='SECRETTOKEN' WHERE id=?").run(nq);
      assert.ok(!(await call('GET', `quotes/${nq}`)).t.includes('SECRETTOKEN'), 'never the client\'s acceptance link');
      assert.equal((await call('PUT', `quotes/${nq}`, { items: items(1) })).s, 400, 'a sent quotation is fixed'); const rv = ok(await call('POST', `quotes/${nq}/revise`, {})); assert.match(rv.number, /-R$/); assert.equal(one(rv.id).status, 'draft'); assert.equal(one(rv.id).division_id, BLD);
      assert.equal((await call('GET', `doc/quotes/${nq}`)).s, 200, 'prints their offer'); { const r = await call('GET', `doc/quotes/${qtR}`); assert.equal(r.s, 403); clean(r, 'print of a roads quote'); }
      const hit = await call('GET', 'search?q=offer'); assert.ok(hit.t.includes('New villa offer'), hit.t.slice(0, 200)); clean(hit, 'search');
      // RFQs before a project
      const rq = ok(await call('POST', 'rfqs', { description: 'Villa blocks', items: [{ description: 'Blocks', unit: 'no', qty: 10 }], quotes: [{ party_id: sup, rates: [2] }] }), 'a new RFQ').id;
      assert.equal(ctx.db.prepare('SELECT division_id d FROM rfqs WHERE id=?').get(rq).d, BLD); ok(await call('PUT', `rfqs/${rq}`, { description: 'Villa blocks 20 cm', project_id: '' })); ok(await call('GET', `doc/rfqs/${rq}`));
      assert.deepEqual(ok(await call('GET', 'rfqs')).map(r => r.id), [rq], 'their division\'s RFQs only'); for (const id of [rqR, rqC]) { const r = await call('PUT', `rfqs/${id}`, { description: 'x' }); assert.equal(r.s, 403); assert.equal((await call('GET', `doc/rfqs/${id}`)).s, 403); }
      assert.equal((await call('POST', 'rfqs', { description: 'x', division_id: RD })).s, 403); assert.equal((await call('POST', 'rfqs', { description: 'x', project_id: pR })).s, 403);
      { const r = await call('POST', `rfqs/${rq}/award`, { party_id: sup }); assert.equal(r.s, 400); assert.match(r.t, /project/i); } ok(await call('PUT', `rfqs/${rq}`, { project_id: pB })); ok(await call('POST', `rfqs/${rq}/award`, { party_id: sup }), 'awarded once it has a project');
      // staff approvals: their division's staff only
      assert.ok((await call('POST', `expense_claims/${clR}/decide`, { status: 'approved' })).s >= 400, 'another division\'s worker');
      assert.ok((await call('POST', `expense_claims/${clB}/decide`, { status: 'approved' })).s >= 400, 'their limit is not set yet: the administrator approves');
    });
    assert.ok(!ctx.staffApproval.approverIds(10, EBO).includes(uid), 'no limit set: not asked');
    ok(await call('PUT', 'settings', { staff_approval_division_limit: '30' }));
    await as('abdx', async () => assert.ok((await call('POST', `expense_claims/${clB}/decide`, { status: 'approved' })).s >= 400, 'above their limit'));
    ok(await call('PUT', 'settings', { staff_approval_division_limit: '500' }));
    await as('abdx', async () => ok(await call('POST', `expense_claims/${clB}/decide`, { status: 'approved' }), 'their division\'s clerk, within their limit'));
    assert.ok(ctx.staffApproval.approverIds(10, EBO).includes(uid), 'told about their own staff\'s requests');
    assert.ok(!ctx.staffApproval.approverIds(600, EBO).includes(uid), 'not above their limit');
    assert.ok(!ctx.staffApproval.approverIds(10, ER).includes(uid), 'not about another division\'s');
    // the screens of a division manager (skipped where no Chromium is installed, e.g. CI)
    let browser = null; try { browser = await require(process.env.PLAYWRIGHT_PATH || 'playwright').chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }); } catch { browser = null; }
    if (browser) try {
      const site = base.replace('/api/', ''), c2 = await browser.newContext(); await c2.addCookies([{ name: 'sid', value: sessions.abdx.split('=')[1], url: site }]);
      const pg = await c2.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); });
      await pg.goto(site + '/#quotes'); await pg.waitForSelector('#add'); await pg.click('#add'); await pg.waitForSelector('#save');
      assert.equal(await pg.$('[name=status]'), null); assert.equal(await pg.$('.overlay [name=division_id]'), null);
      await pg.selectOption('[name=client_id]', String(client)); await pg.fill('[name=project_name]', 'From the screen'); await pg.fill('#items [data-k=description]', 'Works'); await pg.fill('#items [data-k=rate]', '55'); await pg.click('#save');
      await pg.waitForSelector('tr.click:has-text("From the screen")'); const sq = ctx.db.prepare("SELECT * FROM quotes WHERE project_name='From the screen'").get(); assert.equal(sq.division_id, BLD); assert.equal(sq.status, 'draft');
      await pg.click('tr.click:has-text("From the screen")'); await pg.waitForSelector('#revise'); for (const b of ['#conv', '#share', '#mail', '#del']) assert.equal(await pg.$(b), null, b + ' is the administrator\'s'); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '-quote.png' });
      await pg.click('#cancel'); ctx.db.prepare("UPDATE quotes SET status='sent' WHERE id=?").run(sq.id); await pg.reload(); await pg.click('tr.click:has-text("From the screen")'); await pg.waitForSelector('#revise'); assert.equal(await pg.$('#save'), null, 'a sent quotation is read only');
      await pg.click('#cancel'); await pg.goto(site + '/#rfq'); await pg.waitForSelector('#add'); await pg.click('#add'); await pg.waitForSelector('#mx'); assert.equal(await pg.$('.overlay [name=division_id]'), null); await pg.fill('[name=description]', 'RFQ from the screen'); await pg.click('#save');
      await pg.waitForSelector('tr.click:has-text("RFQ from the screen")'); assert.equal(ctx.db.prepare("SELECT division_id d FROM rfqs WHERE description='RFQ from the screen'").get().d, BLD); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '-rfq.png' });
      const c3 = await browser.newContext(); await c3.addCookies([{ name: 'sid', value: sessions.boss.split('=')[1], url: site }]); const p3 = await c3.newPage(); p3.on('pageerror', e => errs.push(e.message));
      await p3.goto(site + '/#rfq'); await p3.waitForSelector('#add'); await p3.click('#add'); await p3.waitForSelector('.overlay [name=division_id]'); await p3.goto(site + '/#quotes'); await p3.reload(); await p3.waitForSelector('tr.click'); await p3.click('tr.click:has-text("From the screen")'); for (const b of ['#save', '#conv', '#share', '#mail', '#del', '[name=status]']) await p3.waitForSelector(b);
      assert.deepEqual(errs, []); console.log('  browser: quotation and RFQ screens of a division manager work; the administrator keeps every button');
    } finally { await browser.close(); } else console.log('  (browser check skipped: no Chromium here)');
    // the administrator: everything, both divisions
    assert.equal(ok(await call('GET', 'projects')).length, 3); assert.equal(ok(await call('GET', 'divisions/report')).rows.length, 3);
    console.log('division manager: all checks passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { server.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
});
