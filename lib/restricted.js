// Restricted persons: people whose personal money the office administrator (role office_admin) must never see — salary and
// allowances, bank details, payroll lines, payslips, staff statements, expense claims / reimbursements, advances, end-of-service.
// Configured by the administrator in Settings ("Restricted persons": employees and / or user accounts); when it was never set,
// every administrator account and the employee linked to it. Their name stays visible where it is an approver or the petty-cash
// custodian, and their petty-cash custody stays open to the office administrator (she enters expenses against it, for approval).
// Enforced on the server: every place that can return such data asks `hide(me, employeeId)` / filters with `filter(me, rows)`.
'use strict';
const MONEY_COLS = ['basic', 'housing', 'other_allowance', 'transport', 'bank_name', 'routing_code', 'iban'];

module.exports = ctx => {
  const { db, getSettings } = ctx;
  const ints = a => [...new Set((Array.isArray(a) ? a : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
  // what is stored: {"employees":[…],"users":[…]} (empty / missing = never set → the administrators)
  function stored() {
    const raw = String(getSettings().restricted_persons || '').trim();
    if (!raw) return null;
    try { const v = JSON.parse(raw); return { employees: ints(v.employees), users: ints(v.users) }; } catch { return null; }
  }
  // the people, resolved: employees listed + the employees of the users listed (and of every administrator when never set)
  function people() {
    const s = stored(), users = s ? s.users : db.prepare("SELECT id FROM users WHERE role='admin'").all().map(u => u.id);
    const emps = new Set(s ? s.employees : []);
    for (const u of users) { const e = db.prepare('SELECT employee_id FROM users WHERE id=?').get(u)?.employee_id; if (e) emps.add(+e); }
    return { employees: emps, users: new Set(users), configured: !!s };
  }
  const applies = me => !!me && me.role === 'office_admin';
  // is this employee's (or user's) money hidden from `me`?
  const hide = (me, employeeId) => applies(me) && employeeId != null && people().employees.has(+employeeId);
  const hideUser = (me, userId) => applies(me) && userId != null && (people().users.has(+userId) || hide(me, db.prepare('SELECT employee_id FROM users WHERE id=?').get(+userId)?.employee_id));
  // rows of anything that belongs to an employee (payroll, claims, loans…): those of restricted persons left out
  const filter = (me, rows, key = 'employee_id') => { if (!applies(me)) return rows; const p = people().employees; return rows.filter(r => !r || !p.has(+r[key])); };
  // an employee record as the office administrator sees it: the money fields of a restricted person removed
  const employee = (me, e) => { if (!e || !hide(me, e.id)) return e; const o = { ...e }; for (const k of MONEY_COLS) delete o[k]; o.restricted = true; return o; };
  // whose petty-cash custody the office administrator works with: her own and the administrators' (she enters expenses against it, for approval)
  const custodians = me => new Set([me && me.employee_id ? +me.employee_id : null, ...db.prepare("SELECT employee_id FROM users WHERE role='admin' AND employee_id IS NOT NULL").all().map(u => +u.employee_id)].filter(Boolean));
  // the employee a printable document belongs to (payslip, letter, statement, petty cash receipt…), or null
  function docOwner(kind, id) {
    const one = (sql) => { try { return db.prepare(sql).get(+id)?.e ?? null; } catch { return null; } };
    return { payslips: () => one('SELECT employee_id e FROM payroll WHERE id=?'), letter: () => one('SELECT employee_id e FROM letters WHERE id=?'),
      employee_statement: () => +id, leave_approval: () => one('SELECT employee_id e FROM leave_requests WHERE id=?'),
      custody_receipt: () => one('SELECT employee_id e FROM petty_topups WHERE id=?') }[kind]?.() ?? null;
  }
  // the value for Settings (administrators): what is set, and who it resolves to
  function settingView() {
    const p = people();
    return { configured: p.configured, employees: [...p.employees], users: [...p.users],
      unlinked_admins: db.prepare("SELECT id, username FROM users WHERE role='admin' AND employee_id IS NULL").all() };
  }
  // validate what the administrator sends: lists of existing employee / user IDs (an empty object = back to the default)
  function normalize(v) {
    if (v == null || v === '') return '';
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    const out = { employees: ints(o.employees), users: ints(o.users) };
    for (const e of out.employees) if (!db.prepare('SELECT 1 FROM employees WHERE id=?').get(e)) throw Object.assign(new Error(`Unknown employee #${e}`), { status: 400 });
    for (const u of out.users) if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(u)) throw Object.assign(new Error(`Unknown user #${u}`), { status: 400 });
    return JSON.stringify(out);
  }
  return { MONEY_COLS, applies, people, hide, hideUser, filter, employee, custodians, docOwner, settingView, normalize };
};
