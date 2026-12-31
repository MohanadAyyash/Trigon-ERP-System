// Company divisions (Buildings, Roads…): one company, one licence, one TRN, one set of books — the division is an operating dimension.
//  - divisions: the list (seeded: buildings / roads; the administrator renames or adds more, never deletes one in use)
//  - projects.division_id: the division a project belongs to. Everything of a project (invoices, bills, POs, payroll, end of service)
//    follows its project's division.
//  - employees.division_id: for staff with no project (office, workshop); a project worker counts in their project's division.
//  - bills.division_id: an expense with no project that belongs to one division (its yard, its pickup…). No project and no division
//    = a company overhead, shown apart. Nothing here is posted: the ledger is unchanged.
//  - GET /api/divisions/report: profit to date per division = its projects (the same figures as the Projects list) + its own expenses
//    and office payroll, with what belongs to no division shown apart, and the company total.
module.exports = ctx => {
  const { db, send, bad, audit, readBody, enrich, round, TABLES } = ctx;
  db.exec('CREATE TABLE IF NOT EXISTS divisions(id INTEGER PRIMARY KEY, code TEXT UNIQUE, name_ar TEXT NOT NULL, name_en TEXT NOT NULL, active INTEGER DEFAULT 1)');
  db.prepare("INSERT OR IGNORE INTO divisions(code,name_ar,name_en) VALUES('buildings','المباني','Buildings')").run();
  db.prepare("INSERT OR IGNORE INTO divisions(code,name_ar,name_en) VALUES('roads','الطرق','Roads')").run();
  const addCol = (t, c, d) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`); };
  const exists = id => !!db.prepare('SELECT 1 FROM divisions WHERE id=?').get(+id);
  // the generic create / edit of projects, employees and bills accept division_id: empty = none, otherwise a known division
  addCol('users', 'division_id', 'INTEGER');                              // the division a division manager runs (Settings → Users)
  for (const t of ['projects', 'employees', 'bills', 'quotes']) {          // quotes: chosen when the offer is made, before it becomes a project
    addCol(t, 'division_id', 'INTEGER');
    const T = TABLES[t], prev = T.check;
    T.cols.push('division_id'); T.num = [...(T.num || []), 'division_id'];
    T.check = r => { if (prev) prev(r); if ('division_id' in r) { r.division_id = +r.division_id || null; if (r.division_id && !exists(r.division_id)) bad('Unknown division'); } };
  }
  // the division whose SharePoint library keeps a supplier's / client's own papers (licence, TRN certificate…): empty = by its projects and
  // expenses, 'all' = a copy in each division's library, else one division. It says where files are saved, nothing else.
  addCol('parties', 'sp_division', 'TEXT');
  { const T = TABLES.parties, prev = T.check; T.cols.push('sp_division');
    T.check = r => { if (prev) prev(r); if ('sp_division' in r) { const v = String(r.sp_division ?? '').trim(); r.sp_division = v || null; if (v && v !== 'all' && !(/^\d+$/.test(v) && exists(v))) bad('Unknown division'); } }; }
  const list = () => db.prepare('SELECT * FROM divisions ORDER BY id').all();
  const NOT_COST = ['asset', 'sub_advance'];                              // as in the project figures: an asset bought or an advance paid is not a cost

  function report() {
    const divs = list(), key = id => (id && divs.some(d => d.id === id) ? id : 0);    // 0 = no division
    const row = (d) => ({ id: d ? d.id : null, code: d ? d.code : null, name_ar: d ? d.name_ar : 'بدون قسم', name_en: d ? d.name_en : 'No division',
      projects: 0, active_projects: 0, contract_value: 0, invoiced: 0, collected: 0, receivable: 0, project_cost: 0, overhead_bills: 0, overhead_payroll: 0, payable: 0 });
    const R = { 0: row(null) }; for (const d of divs) R[d.id] = row(d);
    // projects: the same figures as the Projects list (revenue invoiced, cost = bills + payroll + end of service)
    for (const p of ctx.projectRows()) {
      const r = R[key(p.division_id)];
      r.projects++; if (p.status === 'active') r.active_projects++;
      r.contract_value += p.revised_value || 0; r.invoiced += p.invoiced || 0; r.collected += p.collected || 0; r.receivable += p.receivable || 0;
      r.project_cost += p.cost || 0; r.payable += p.payable || 0;
    }
    // expenses with no project (and not split across projects): the bill's own division
    for (const b of enrich().bills) {
      if (b.project_id || (b.allocation && b.allocation.length)) continue;
      const r = R[key(b.division_id)];
      if (!NOT_COST.includes(b.category)) r.overhead_bills += b.amount || 0;
      r.payable += b.balance || 0;
    }
    // salaries not charged to any project (final payroll): the employee's division
    const pay = [
      ...db.prepare("SELECT e.division_id d, COALESCE(SUM(a.amount),0) s FROM payroll_alloc a JOIN payroll p ON p.id=a.payroll_id JOIN employees e ON e.id=p.employee_id WHERE p.status='final' AND a.project_id IS NULL GROUP BY e.division_id").all(),
      ...db.prepare("SELECT e.division_id d, COALESCE(SUM(p.gross),0) s FROM payroll p JOIN employees e ON e.id=p.employee_id WHERE p.status='final' AND p.project_id IS NULL AND NOT EXISTS (SELECT 1 FROM payroll_alloc a WHERE a.payroll_id=p.id) GROUP BY e.division_id").all()];
    for (const x of pay) R[key(x.d)].overhead_payroll += x.s || 0;
    const out = Object.values(R).map(r => {
      for (const k of Object.keys(r)) if (typeof r[k] === 'number' && !['id', 'projects', 'active_projects'].includes(k)) r[k] = round(r[k]);
      const cost = round(r.project_cost + r.overhead_bills + r.overhead_payroll), profit = round(r.invoiced - cost);
      return { ...r, cost, profit, margin: r.invoiced ? round(profit / r.invoiced * 100) : 0 };
    });
    const rows = [...out.filter(r => r.id), out.find(r => !r.id)];
    const total = { name_ar: 'إجمالي الشركة', name_en: 'Company total' };
    for (const k of ['projects', 'active_projects', 'contract_value', 'invoiced', 'collected', 'receivable', 'project_cost', 'overhead_bills', 'overhead_payroll', 'payable', 'cost', 'profit']) total[k] = round(rows.reduce((s, r) => s + r[k], 0));
    total.margin = total.invoiced ? round(total.profit / total.invoiced * 100) : 0;
    return { rows, total };
  }
  ctx.divisions = list;

  return {
    async handle(req, res, url, [a, b], me) {
      if (a !== 'divisions') return false;
      const m = req.method;
      if (m === 'GET' && b === 'report') {                                 // company money: administrator, accountant, viewer
        if (me.role === 'division_manager') {                              // a division manager: their own division's line only
          const d = (db.prepare('SELECT division_id d FROM users WHERE id=?').get(me.id) || {}).d;
          return send(res, 200, { rows: d ? report().rows.filter(r => r.id === d) : [], total: null }), true;
        }
        if (!['admin', 'accountant', 'viewer', 'partner'].includes(me.role)) return send(res, 403, { error: 'your role does not allow this action' }), true;
        return send(res, 200, report()), true;
      }
      if (m === 'GET' && !b) return send(res, 200, list()), true;
      if (me.role !== 'admin') return send(res, 403, { error: 'only the administrator manages divisions' }), true;
      if (m === 'POST' && !b) {
        const x = await readBody(req), ar = String(x.name_ar || '').trim(), en = String(x.name_en || '').trim();
        if (!ar || !en) bad('Enter the division name in Arabic and English');
        const code = String(x.code || en).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
        if (!code) bad('Enter an English name with letters or digits');
        if (db.prepare('SELECT 1 FROM divisions WHERE code=?').get(code)) bad('A division with this name already exists');
        const r = db.prepare('INSERT INTO divisions(code,name_ar,name_en) VALUES(?,?,?)').run(code, ar.slice(0, 60), en.slice(0, 60));
        audit(req, 'create', 'divisions', Number(r.lastInsertRowid), en);
        return send(res, 200, { id: Number(r.lastInsertRowid) }), true;
      }
      if (m === 'PUT' && /^\d+$/.test(b || '')) {
        const cur = db.prepare('SELECT * FROM divisions WHERE id=?').get(+b); if (!cur) return send(res, 404, { error: 'not found' }), true;
        const x = await readBody(req), ar = 'name_ar' in x ? String(x.name_ar || '').trim() : cur.name_ar, en = 'name_en' in x ? String(x.name_en || '').trim() : cur.name_en;
        if (!ar || !en) bad('Enter the division name in Arabic and English');
        const active = 'active' in x ? (x.active ? 1 : 0) : cur.active;
        db.prepare('UPDATE divisions SET name_ar=?, name_en=?, active=? WHERE id=?').run(ar.slice(0, 60), en.slice(0, 60), active, cur.id);
        audit(req, 'update', 'divisions', cur.id, `${en}${active ? '' : ' (inactive)'}`);
        return send(res, 200, { ok: 1 }), true;
      }
      if (m === 'DELETE' && /^\d+$/.test(b || '')) {
        const id = +b; if (!exists(id)) return send(res, 404, { error: 'not found' }), true;
        if (['projects', 'employees', 'bills'].some(t => db.prepare(`SELECT 1 FROM ${t} WHERE division_id=?`).get(id)) || db.prepare('SELECT 1 FROM parties WHERE sp_division=?').get(String(id)) || ['quotes', 'rfqs'].some(t => db.prepare(`SELECT 1 FROM ${t} WHERE division_id=?`).get(id))) bad('This division is in use — make it inactive instead');
        db.prepare('DELETE FROM divisions WHERE id=?').run(id); audit(req, 'delete', 'divisions', id);
        return send(res, 200, { ok: 1 }), true;
      }
      return send(res, 404, { error: 'not found' }), true;
    },
  };
};
