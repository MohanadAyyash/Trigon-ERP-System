// Employee number (Employee No.): "T" + sequence, given by the server when the employee is added, never reused, admin-only correction.
//   node --no-warnings test-employee-no.js
// Starts from a database made before the feature (employees without a number) to check the migration. Fake names only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { DatabaseSync } = require('node:sqlite');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-empno-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';

// ---- an "old" database: the employees table exactly as server.js creates it, without employee_no, with ids 1, 2 and 4 ----
{
  const create = /CREATE TABLE IF NOT EXISTS employees\([\s\S]*?\);/.exec(fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8'))[0];
  const d = new DatabaseSync(path.join(process.env.DATA_DIR, 'erp.db'));
  d.exec(create);
  assert.ok(!d.prepare('PRAGMA table_info(employees)').all().some(c => c.name === 'employee_no'), 'the old table has no employee number');
  for (const [id, name] of [[1, 'Fake Worker One'], [2, 'Fake Worker Two'], [4, 'Fake Worker Four']]) d.prepare('INSERT INTO employees(id, name) VALUES(?, ?)').run(id, name);
  d.close();
}

const { server, ctx } = require('./server.js');
const dbFile = path.join(process.env.DATA_DIR, 'erp.db');
const q = (sql, ...a) => { const d = new DatabaseSync(dbFile, { readOnly: true }); try { return d.prepare(sql).all(...a); } finally { d.close(); } };

server.listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  let ip = 0; const xff = () => `198.51.100.${(++ip % 250) + 1}`;
  const call = async (m, u, b, ck = '') => { const r = await fetch(base + '/api/' + u, { method: m, headers: { 'Content-Type': 'application/json', cookie: ck, 'X-Forwarded-For': xff() }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
  const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${String(r.t).slice(0, 300)}`); return r.j; };
  const login = async u => { const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': xff() }, body: JSON.stringify({ username: u, password: 'secret12' }) }); assert.equal(r.status, 200, u); return 'sid=' + /sid=([a-f0-9]+)/.exec(r.headers.get('set-cookie'))[1]; };
  const no = id => q('SELECT employee_no FROM employees WHERE id=?', id)[0].employee_no;
  const seq = () => q('SELECT last FROM employee_no_seq WHERE id=1')[0].last;
  try {
    // ---- migration: existing employees numbered in id order; the counter stands on the last one; running it again changes nothing ----
    assert.deepEqual(q('SELECT id, employee_no FROM employees ORDER BY id').map(r => [r.id, r.employee_no]), [[1, 'T001'], [2, 'T002'], [4, 'T003']]);
    assert.equal(seq(), 3);
    ctx.numberEmployees(); ctx.numberEmployees();
    assert.deepEqual(q('SELECT employee_no FROM employees ORDER BY id').map(r => r.employee_no), ['T001', 'T002', 'T003'], 'running the migration again changes nothing');
    assert.equal(seq(), 3);

    ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Test Co' }));
    const admin = await login('admin');
    ok(await call('POST', 'users', { username: 'hrx', password: 'secret12', role: 'hr' }, admin));
    const hr = await login('hrx');
    const add = async (name, extra = {}, ck = admin) => ok(await call('POST', 'employees', { name, join_date: '2026-01-01', basic: 1000, ...extra }, ck), 'add ' + name).id;

    // ---- new employees: the next numbers in order; a number sent by the browser / API is ignored ----
    const a = await add('Fake A'), b = await add('Fake B', { employee_no: 'T999' });
    assert.equal(no(a), 'T004'); assert.equal(no(b), 'T005', 'a number sent with the request is ignored');
    assert.equal(ok(await call('GET', `employees/${a}`, null, admin)).employee_no, 'T004', 'GET /api/employees/:id returns it');
    assert.ok(ok(await call('GET', 'employees', null, admin)).some(e => e.id === b && e.employee_no === 'T005'), 'GET /api/employees returns it');

    // ---- added at the same moment: never the same number twice, no gaps ----
    const ids = await Promise.all(Array.from({ length: 12 }, (_, i) => add(`Fake Parallel ${i}`, {}, i % 2 ? hr : admin)));
    const nos = ids.map(no).sort();
    assert.equal(new Set(nos).size, 12, 'no duplicates');
    assert.deepEqual(nos, Array.from({ length: 12 }, (_, i) => `T${String(6 + i).padStart(3, '0')}`), 'consecutive, no gaps');

    // ---- a deleted employee's number is never given again ----
    const last = ids.find(id => no(id) === 'T017');
    ok(await call('DELETE', `employees/${last}`, null, admin));
    assert.equal(no(await add('Fake After Delete')), 'T018', 'the deleted T017 is not reused');

    // ---- editing: forms send the number back unchanged (fine); only an administrator may change it ----
    ok(await call('PUT', `employees/${a}`, { name: 'Fake A Renamed', employee_no: 'T004' }, hr), 'unchanged number with another edit');
    assert.equal(no(a), 'T004');
    { const r = await call('PUT', `employees/${a}`, { employee_no: 'T050' }, hr); assert.equal(r.s, 403); assert.equal(no(a), 'T004', 'non-administrator cannot change it'); }
    { const r = await call('PUT', `employees/${a}`, { name: 'Fake A Again', employee_no: 'T050' }, hr); assert.equal(r.s, 403); assert.equal(q('SELECT name FROM employees WHERE id=?', a)[0].name, 'Fake A Renamed', 'nothing of a refused edit is saved'); }
    for (const [v, why] of [['T005', 'used by another employee'], ['T017', 'given before (deleted)'], ['X12', 'format'], ['T12', 'format'], ['T0050', 'format'], ['', 'empty']]) {
      const r = await call('PUT', `employees/${a}`, { employee_no: v }, admin); assert.equal(r.s, 400, `${v}: ${why} → ${r.t}`); assert.equal(no(a), 'T004');
    }
    ok(await call('PUT', `employees/${a}`, { employee_no: 't050' }, admin), 'administrator correction');
    assert.equal(no(a), 'T050');
    const au = q("SELECT user, detail FROM audit_log WHERE action='employee-no' AND tbl='employees' AND rec=?", a);
    assert.equal(au.length, 1); assert.equal(au[0].user, 'admin'); assert.match(au[0].detail, /T004 → T050/, 'old and new value in the audit log');
    assert.equal(no(await add('Fake After Correction')), 'T051', 'the counter moved past the corrected number');
    // the old number of the corrected employee is not given again either
    { const r = await call('PUT', `employees/${b}`, { employee_no: 'T004' }, admin); assert.equal(r.s, 400); }

    // ---- T1000 after T999, nothing breaks ----
    { const d = new DatabaseSync(dbFile); d.prepare('UPDATE employee_no_seq SET last=998 WHERE id=1').run(); d.close(); }
    assert.equal(no(await add('Fake 999')), 'T999'); assert.equal(no(await add('Fake 1000')), 'T1000');

    // ---- the database itself refuses an empty number or a duplicate ----
    { const d = new DatabaseSync(dbFile);
      assert.throws(() => d.prepare('UPDATE employees SET employee_no=NULL WHERE id=?').run(a), /cannot be empty/);
      assert.throws(() => d.prepare("UPDATE employees SET employee_no='T001' WHERE id=?").run(a), /UNIQUE/);
      d.close(); }

    // ---- search by number finds the employee (Employees screen search) ----
    const list = ok(await call('GET', 'employees', null, admin));
    assert.equal(list.filter(e => JSON.stringify(e).toLowerCase().includes('t050')).map(e => e.id).join(), String(a));

    // ---- where it shows: screens' data, payslip, letters, statement, portal, leave, payroll ----
    const has = (txt, what) => assert.ok(String(txt).includes('T050'), `${what} shows the employee number`);
    ok(await call('POST', 'payroll/generate', { month: '2026-01' }, admin));
    const pr = ok(await call('GET', 'payroll?month=2026-01', null, admin)).find(r => r.employee_id === a); assert.equal(pr.employee_no, 'T050', 'payroll rows');
    { const r = await call('GET', `doc/payslips/${pr.id}`, null, admin); assert.equal(r.s, 200); has(r.t, 'payslip'); assert.match(r.t, /Employee No\./); }
    for (const type of ['salary_certificate', 'noc']) {
      const lt = ok(await call('POST', 'hr/letters', { type, employee_id: a, purpose: 'bank' }, admin));
      const r = await call('GET', `doc/letter/${lt.id}`, null, admin); assert.equal(r.s, 200); has(r.t, type); assert.match(r.t, /الرقم الوظيفي T050/, type + ' (Arabic)');
    }
    assert.equal(ok(await call('GET', 'hr/letters', null, admin)).find(l => l.employee_id === a).employee_no, 'T050', 'letters list');
    ok(await call('POST', 'hr/leave', { employee_id: a, type: 'annual', start_date: '2026-02-01', end_date: '2026-02-02' }, admin));
    assert.equal(ok(await call('GET', 'hr/leave', null, admin)).find(l => l.employee_id === a).employee_no, 'T050', 'leave list');
    assert.equal(ok(await call('GET', 'hr/balances', null, admin)).find(l => l.employee_id === a).employee_no, 'T050', 'leave balances');
    assert.ok(ok(await call('GET', 'attendance?date=2026-01-05', null, admin)).roster.some(r => r.id === a && r.employee_no === 'T050'), 'attendance roster');
    assert.equal(ok(await call('GET', 'staff_statements', null, admin)).rows.find(r => r.id === a).employee_no, 'T050', 'statements list');
    assert.equal(ok(await call('GET', `staff_statements/${a}?to=2026-12-31`, null, admin)).employee.employee_no, 'T050', 'statement');
    { const r = await call('GET', `doc/employee_statement/${a}?to=2026-12-31`, null, admin); assert.equal(r.s, 200); has(r.t, 'printed statement'); }
    ok(await call('POST', 'users', { username: 'worker', password: 'secret12', role: 'employee', employee_id: a }, admin));
    const worker = await login('worker');
    assert.equal(ok(await call('GET', 'me', null, worker)).employee.employee_no, 'T050', 'My portal');

    console.log('employee number tests passed');
    process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
