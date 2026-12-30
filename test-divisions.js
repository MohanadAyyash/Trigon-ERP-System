// Company divisions (Buildings, Roads…): the list, the division of projects / employees / expenses with no project, and the profit-to-date
// report per division (its projects + its own expenses and office salaries; what has no division apart; the company total).
//   node --no-warnings test-divisions.js      Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-div-'));
const { server } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* not json */ } return { s: r.status, j, t }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + String(r.t).slice(0, 300)); return r.j; };
  const sessions = {};
  const as = async (u, fn) => { const keep = cookie; cookie = sessions[u] || ''; try { return await fn(); } finally { sessions[u] = cookie; cookie = keep; } };
  const WPS = { person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' };
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Test Contracting' })); sessions.boss = cookie;
    ok(await call('PUT', 'settings', { trn: '100123456700003', mohre_id: '1234567890123', employer_routing: '302620122', employer_iban: 'AE070331234567890123456' }));
    for (const [u, role] of [['acc', 'accountant'], ['view1', 'viewer'], ['pmgr', 'manager']]) ok(await call('POST', 'users', { username: u, password: 'pass1234', role }));
    for (const u of ['acc', 'view1', 'pmgr']) { cookie = ''; ok(await call('POST', 'login', { username: u, password: 'pass1234' })); sessions[u] = cookie; }
    cookie = sessions.boss;

    // ---- the list: Buildings and Roads are there from the start ----
    const divs = ok(await call('GET', 'divisions'));
    const BLD = divs.find(d => d.code === 'buildings').id, RD = divs.find(d => d.code === 'roads').id;
    assert.equal(divs.find(d => d.id === BLD).name_ar, 'المباني'); assert.equal(divs.find(d => d.id === RD).name_en, 'Roads');
    await as('pmgr', async () => assert.equal(ok(await call('GET', 'divisions')).length, 2, 'every staff role reads the list (forms)'));
    await as('acc', async () => assert.equal((await call('POST', 'divisions', { name_ar: 'س', name_en: 'X' })).s, 403, 'only the administrator manages divisions'));
    const MAR = ok(await call('POST', 'divisions', { name_ar: 'البحري', name_en: 'Marine' })).id;
    assert.equal((await call('POST', 'divisions', { name_ar: 'بحري', name_en: 'Marine' })).s, 400, 'no duplicate');
    ok(await call('PUT', `divisions/${MAR}`, { name_en: 'Marine works', active: false }));
    assert.equal(ok(await call('GET', 'divisions')).find(d => d.id === MAR).active, 0);

    // ---- records carry a division; an unknown one is refused ----
    const client = ok(await call('POST', 'parties', { name: 'Test Client LLC', type: 'client' })).id, sup = ok(await call('POST', 'parties', { name: 'Test Supplier LLC', type: 'supplier' })).id;
    assert.equal((await call('POST', 'projects', { name: 'Bad', division_id: 999 })).s, 400, 'unknown division');
    const pB = ok(await call('POST', 'projects', { name: 'Villa', client_id: client, division_id: BLD, contract_value: 100000 })).id;
    const pR = ok(await call('POST', 'projects', { name: 'Road link', client_id: client, division_id: RD, contract_value: 200000 })).id;
    const pN = ok(await call('POST', 'projects', { name: 'Old job', client_id: client, contract_value: 50000 })).id;
    assert.equal(ok(await call('GET', `projects/${pB}`)).division_id, BLD);
    ok(await call('PUT', `projects/${pN}`, { division_id: '' })); assert.equal(ok(await call('GET', `projects/${pN}`)).division_id, null, 'empty = no division');
    const inv = (p, rate) => call('POST', 'invoices', { project_id: p, date: '2026-10-01', due_date: '2026-10-31', items: [{ description: 'Works', qty: 1, rate }] });
    ok(await inv(pB, 30000)); ok(await inv(pR, 50000)); ok(await inv(pN, 10000));
    const bill = (x) => call('POST', 'bills', { date: '2026-10-02', party_id: sup, category: 'materials', description: 'x', vat_amount: 0, ...x });
    ok(await bill({ project_id: pB, amount: 12000 })); ok(await bill({ project_id: pR, amount: 20000 })); ok(await bill({ project_id: pN, amount: 4000 }));
    ok(await bill({ division_id: RD, amount: 3000, description: 'Roads yard rent' }));       // a division's own expense
    ok(await bill({ amount: 1500, description: 'Head office rent' }));                       // a company overhead
    ok(await bill({ division_id: BLD, amount: 9000, category: 'asset', description: 'Pickup' }));   // an asset is not a cost (as on the Projects page)
    const off = ok(await call('POST', 'employees', { name: 'Office Engineer', join_date: '2026-01-01', basic: 6000, division_id: BLD, ...WPS })).id;
    assert.equal(ok(await call('GET', `employees/${off}`)).division_id, BLD);
    ok(await call('POST', 'payroll/generate', { month: '2026-10' }));
    ok(await call('POST', 'payroll/finalize', { month: '2026-10' }));
    assert.equal((await call('DELETE', `divisions/${BLD}`)).s, 400, 'a division in use is not deleted');

    // ---- the report: each division = its projects + its own expenses and office salaries ----
    const rep = ok(await call('GET', 'divisions/report'));
    const R = Object.fromEntries(rep.rows.map(r => [r.id || 0, r]));
    assert.equal(R[BLD].invoiced, 30000); assert.equal(R[BLD].project_cost, 12000); assert.equal(R[BLD].overhead_bills, 0, 'the pickup is an asset');
    assert.equal(R[BLD].overhead_payroll, 6000, 'the office engineer\'s salary'); assert.equal(R[BLD].profit, 12000); assert.equal(R[BLD].margin, 40);
    assert.equal(R[RD].invoiced, 50000); assert.equal(R[RD].project_cost, 20000); assert.equal(R[RD].overhead_bills, 3000); assert.equal(R[RD].profit, 27000);
    assert.equal(R[0].invoiced, 10000); assert.equal(R[0].project_cost, 4000); assert.equal(R[0].overhead_bills, 1500, 'company overhead'); assert.equal(R[0].profit, 4500);
    assert.equal(R[MAR].projects, 0, 'an inactive division still has its row');
    assert.equal(rep.total.invoiced, 90000); assert.equal(rep.total.profit, 12000 + 27000 + 4500);
    assert.equal(rep.total.contract_value, 350000); assert.equal(R[BLD].projects, 1);
    // the same project figures as the Projects page
    const ps = ok(await call('GET', 'project-summary'));
    assert.equal(R[RD].project_cost, ps.find(p => p.id === pR).cost);
    await as('view1', async () => ok(await call('GET', 'divisions/report'), 'viewer reads it'));
    await as('acc', async () => ok(await call('GET', 'divisions/report'), 'accountant reads it'));
    await as('pmgr', async () => assert.equal((await call('GET', 'divisions/report')).s, 403, 'company figures: not the project manager\'s'));

    // ---- the division chosen at the top of the page (?_division=): lists only, never reports ----
    const D = (u, d) => `${u}${u.includes('?') ? '&' : '?'}_division=${d}`;
    const names = async (u, d, k = 'name') => ok(await call('GET', D(u, d))).map(r => r[k]).sort();
    assert.deepEqual(await names('projects', BLD), ['Villa']); assert.deepEqual(await names('projects', RD), ['Road link']);
    assert.deepEqual(await names('project-summary', BLD), ['Villa'], 'the Projects page list');
    assert.deepEqual((await names('invoices', BLD, 'project_id')), [pB]);
    assert.deepEqual(ok(await call('GET', D('bills', RD))).map(b => +b.amount).sort((x, y) => x - y), [3000, 20000], 'its projects\' bills and its own expenses; not the company overhead');
    assert.deepEqual(ok(await call('GET', D('employees', BLD))).map(e => e.id), [off], 'its office staff');
    assert.deepEqual(ok(await call('GET', D('payroll?month=2026-10', BLD))).map(r => r.employee_id), [off]);
    assert.equal(ok(await call('GET', D('payroll?month=2026-10', RD))).length, 0);
    assert.equal(ok(await call('GET', D('parties', BLD))).length, 2, 'clients and suppliers are not a division matter');
    assert.equal(ok(await call('GET', 'bills')).length, 6, 'without a choice: everything');
    assert.deepEqual(ok(await call('GET', D('divisions/report', BLD))), rep, 'a report is never cut down');
    { const r = await fetch(base + D('invoices', BLD), { headers: { cookie } }); assert.equal(r.headers.get('x-division-applied'), '1', 'the page is told the list was filtered');
      const r2 = await fetch(base + D('divisions/report', BLD), { headers: { cookie } }); assert.equal(r2.headers.get('x-division-applied'), null, 'and when it was not'); }
    await as('pmgr', async () => assert.equal(ok(await call('GET', D('bills', RD))).length, 0, 'a project-limited user keeps their own scope'));

    // ---- a quote carries its division from the start; the project made from it keeps it ----
    const qt = (x) => call('POST', 'quotes', { client_id: client, date: '2026-10-03', items: [{ description: 'Works', qty: 1, rate: 1000 }], ...x });
    assert.equal((await qt({ division_id: 999 })).s, 400, 'unknown division on a quote');
    const qB = ok(await qt({ project_name: 'Villa 2', division_id: BLD })).id, qR = ok(await qt({ project_name: 'Road 2', division_id: RD })).id, qN = ok(await qt({ project_name: 'Any' })).id;
    assert.equal(ok(await call('GET', `quotes/${qB}`)).division_id, BLD);
    assert.deepEqual(ok(await call('GET', D('quotes', BLD))).map(q => q.id), [qB], 'a quote shows under its division before it is a project');
    assert.deepEqual(ok(await call('GET', D('quotes', RD))).map(q => q.id), [qR]);
    assert.equal(ok(await call('GET', 'quotes')).length >= 3, true, 'All: every quote'); void qN;
    const npj = ok(await call('POST', `quotes/${qB}/convert`)).project_id;
    assert.equal(ok(await call('GET', `projects/${npj}`)).division_id, BLD, 'the project keeps the quote\'s division');
    assert.deepEqual(ok(await call('GET', D('quotes', BLD))).map(q => q.id), [qB], 'still under its division once converted');

    // ---- in the browser: the choice at the top, and the filters on a list (skipped where no Chromium is installed, e.g. CI) ----
    let browser = null; try { browser = await require(process.env.PLAYWRIGHT_PATH || 'playwright').chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }); } catch { browser = null; }
    if (browser) {
      try {
        for (let i = 0; i < 4; i++) ok(await bill({ project_id: pB, amount: 100 + i, date: `2026-11-0${i + 1}` }));
        const ctx2 = await browser.newContext(); await ctx2.addCookies([{ name: 'sid', value: sessions.boss.split('=')[1], url: base.replace('/api/', '') }]);
        const pg = await ctx2.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
        await pg.goto(base.replace('/api/', '/#bills'));
        // the app can re-render / navigate once more after the first load (boot, hash route): let it settle first
        await pg.waitForLoadState('networkidle'); await pg.waitForSelector('#divsel'); await pg.waitForSelector('.flt');
        // retry an evaluation that lands on an execution context destroyed by such a late navigation (busy machines, parallel test runs)
        const ctxGone = e => /Execution context was destroyed|Cannot find context|navigation/i.test(String(e && e.message));
        const retryEval = async fn => { const until = Date.now() + 15000; for (;;) { try { return await fn(); } catch (e) { if (!ctxGone(e) || Date.now() > until) throw e; await pg.waitForLoadState('domcontentloaded').catch(() => {}); await new Promise(r => setTimeout(r, 100)); } } };
        const rowsShown = () => retryEval(() => pg.$$eval('#main .tw > table > tbody > tr', t => t.filter(r => r.style.display !== 'none').length));
        const expectRows = async (n, msg) => { try { await retryEval(() => pg.waitForFunction(n => [...document.querySelectorAll('#main .tw > table > tbody > tr')].filter(r => r.style.display !== 'none').length === n, n, { timeout: 15000 })); } catch { /* reported below */ } assert.equal(await rowsShown(), n, msg); };
        await expectRows(10, 'all bills');
        await pg.selectOption('#divsel', String(BLD)); await pg.waitForSelector('#divnote');
        await expectRows(6, 'Buildings: the villa\'s bills and the division\'s own (the pickup)');
        assert.match(await pg.textContent('#divnote'), /المباني|Buildings/);
        await pg.fill('.flt [data-f=from]', '2026-11-02'); await pg.dispatchEvent('.flt [data-f=from]', 'input');
        await expectRows(3, 'date range on the list');
        await pg.click('.flt [data-f=x]'); await expectRows(6, 'filters cleared');
        const projSel = await pg.$$eval('.flt select', ss => { const s = ss.find(x => [...x.options].some(o => o.textContent === 'Villa')); return s ? s.dataset.f : null; });
        assert.ok(projSel, 'a choice for the Project column');
        await pg.selectOption(`.flt [data-f=${projSel}]`, { label: 'Villa' }); await pg.dispatchEvent(`.flt [data-f=${projSel}]`, 'input');
        await expectRows(5, 'one project chosen'); await pg.click('.flt [data-f=x]');
        await pg.goto(base.replace('/api/', '/#vat')); await pg.waitForSelector('#divnote');
        assert.match(await pg.textContent('#divnote'), /للشركة كلها|company-wide/, 'a report says it is company-wide');
        assert.deepEqual(errs, []);
        console.log('  browser: division choice and list filters work');
      } finally { await browser.close(); }
    } else console.log('  (browser check skipped: no Chromium here)');

    // ---- delete an unused division ----
    ok(await call('DELETE', `divisions/${MAR}`));
    assert.ok(!ok(await call('GET', 'divisions')).some(d => d.id === MAR));
    console.log('divisions: all checks passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { server.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
});
