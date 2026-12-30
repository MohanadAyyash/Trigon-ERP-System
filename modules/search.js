// Global search (the "Search… / Ctrl K" box): GET /api/search?q= finds records of every kind the user may open, by number, name, date,
// payroll month or amount (total with VAT, amount without VAT or open balance, to the fils). Each kind is checked with the same rules as
// its own section: the role (lib/acl.js can GET), the projects of site roles (no amounts for them), the documents' own entity rules and
// the office administrator's restricted persons (lib/restricted.js). Read only: nothing is stored or audited.
const MONTHS = [['january', 'jan', 'يناير', 'كانون الثاني'], ['february', 'feb', 'فبراير', 'شباط'], ['march', 'mar', 'مارس', 'اذار'], ['april', 'apr', 'ابريل', 'نيسان'],
  ['may', 'مايو', 'ايار'], ['june', 'jun', 'يونيو', 'حزيران'], ['july', 'jul', 'يوليو', 'تموز'], ['august', 'aug', 'اغسطس', 'اب'], ['september', 'sep', 'sept', 'سبتمبر', 'ايلول'],
  ['october', 'oct', 'اكتوبر', 'تشرين الاول'], ['november', 'nov', 'نوفمبر', 'تشرين الثاني'], ['december', 'dec', 'ديسمبر', 'كانون الاول']];
const PER_KIND = 8, MAX = 60;

// lower case; Arabic letter variants folded (أ إ آ ٱ → ا, ة → ه, ى → ي, ؤ → و, ئ → ي), diacritics and tatweel removed, Arabic-Indic digits → 0-9
function norm(s) {
  return String(s ?? '').toLowerCase()
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0))
    .replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ').trim();
}
// a money amount typed in the query ("12,500", "AED 12,500.00", "١٢٥٠٠ درهم"), or null
function amountOf(qn) {
  const t = qn.replace(/\baed\b|درهم|dhs?\b/g, '').replace(/[,\s٬]/g, '').replace(/٫/g, '.');
  return /^\d+(\.\d{1,2})?$/.test(t) && +t > 0 ? +t : null;
}
// a month typed in the query ("2026-10", "10/2026", "October 2026", "رواتب أكتوبر"), as YYYY-MM, or null
function monthOf(qn, thisYear) {
  let m = /\b(\d{4})-(\d{1,2})\b/.exec(qn); if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${String(+m[2]).padStart(2, '0')}`;
  m = /\b(\d{1,2})\/(\d{4})\b/.exec(qn); if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${String(+m[1]).padStart(2, '0')}`;
  const words = qn.split(' ');
  for (let i = 0; i < 12; i++) if (MONTHS[i].some(n => n.includes(' ') ? qn.includes(n) : words.includes(n))) {
    const y = /\b(20\d\d)\b/.exec(qn); return `${y ? y[1] : thisYear}-${String(i + 1).padStart(2, '0')}`;
  }
  return null;
}

module.exports = ctx => {
  const { db, send, enrich, round, can, today } = ctx;
  ctx.searchNorm = norm;

  function search(me, raw) {
    const q = String(raw || '').trim().slice(0, 80), qn = norm(q);
    if (qn.replace(/\s/g, '').length < 2) return [];
    const amount = amountOf(qn), month = monthOf(qn, today().slice(0, 4));
    // the words that must all appear (month names, "رواتب / payroll" and currency words are not required for a month / amount query)
    const STOP = new Set(['رواتب', 'راتب', 'الرواتب', 'كشف', 'payroll', 'salaries', 'salary', 'aed', 'درهم']);
    const words = qn.split(' ').filter(w => w && !STOP.has(w));
    const sc = ctx.siteScope(me), money = !sc || sc.money;            // site roles never see amounts (as in their sections); the project manager sees those of their projects
    const read = res => can(me.role, 'GET', res);
    const inScope = pid => !sc || (pid != null && sc.projects.has(+pid));
    const offer = x => inScope(x.project_id) || (!!sc && sc.division != null && x.project_id == null && x.division_id === sc.division);   // a quotation / RFQ of their division, not yet a project
    const near = v => amount != null && v != null && Math.abs(+v - amount) < 0.005;
    const out = [];
    // rank: 0 exact number / reference, 1 amount, 2 starts with, 3 contains; -1 = no match
    const rank = (refs, text, amounts = []) => {
      const r = refs.map(norm).filter(Boolean);
      if (r.includes(qn)) return 0;
      if (amounts.some(near)) return 1;
      const t = norm([...refs, ...text].join(' '));
      if (!words.length || !words.every(w => t.includes(w))) return -1;
      return r.some(x => x.startsWith(qn)) || t.startsWith(qn) ? 2 : 3;
    };
    const add = (kind, rows, f) => {
      const hits = [];
      for (const row of rows) { const h = f(row); if (h && h.rank >= 0) hits.push(h); }
      hits.sort((x, y) => x.rank - y.rank || String(y.date || '').localeCompare(String(x.date || '')) || y.id - x.id);
      for (const h of hits.slice(0, PER_KIND)) { const { rank: r, ...rest } = h; out.push({ kind, ...rest, amount: money ? rest.amount ?? null : null, r }); }
    };

    const e = enrich(), party = id => e.parties[id]?.name || '';
    if (read('invoices')) add('invoice', e.invoices.filter(i => inScope(i.project_id)), i => ({ id: i.id, rank: rank([i.number], [i.client_name, i.project_name, i.date], [i.total, i.subtotal, i.balance]),
      title: i.number, sub: [i.client_name, i.project_name].filter(Boolean).join(' · '), date: i.date, amount: i.total, route: 'invoices', open: { type: 'invoice', id: i.id } }));
    if (read('quotes')) add('quote', e.quotes.filter(offer), x => ({ id: x.id, rank: rank([x.number], [x.client_name, x.project_name, x.date], [x.total, x.subtotal]),
      title: x.number, sub: [x.client_name, x.project_name].filter(Boolean).join(' · '), date: x.date, amount: x.total, route: 'quotes', open: { type: 'quote', id: x.id } }));
    if (read('bills')) add('bill', e.bills.filter(b => inScope(b.project_id)), b => ({ id: b.id, rank: rank([b.reference], [b.party_name, b.description, b.project_name, b.date], [b.total, b.amount, b.balance]),
      title: b.reference || b.description || `#${b.id}`, sub: [b.party_name, b.reference ? b.description : '', b.project_name].filter(Boolean).join(' · '), date: b.date, amount: b.total, route: 'bills', open: { type: 'bill', id: b.id } }));
    if (read('payments')) add('payment', e.payments.filter(p => !sc || (sc.money && inScope(p.project_id))), p => ({ id: p.id, rank: rank([p.reference], [p.party_name, p.ref_label, p.notes, p.date], [p.amount]),
      title: p.reference || p.ref_label || `#${p.id}`, tag: p.kind === 'in' ? 'in' : 'out', sub: [p.party_name, p.ref_label].filter(Boolean).join(' · '), date: p.date, amount: p.amount, route: 'payments', open: { type: 'row', id: p.id } }));
    if (read('purchase_orders') && ctx.poView) add('po', db.prepare('SELECT * FROM purchase_orders').all().filter(p => inScope(p.project_id)).map(ctx.poView), p => ({ id: p.id,
      rank: rank([p.number], [p.supplier_name, p.project_name, p.notes, p.date], [p.total, p.subtotal]), title: p.number, sub: [p.supplier_name, p.project_name].filter(Boolean).join(' · '), date: p.date, amount: p.total, route: 'po', open: { type: 'row', id: p.id } }));
    if (read('rfqs')) add('rfq', db.prepare('SELECT id, number, date, project_id, division_id, description FROM rfqs').all().filter(offer), r => ({ id: r.id,
      rank: rank([r.number], [r.description, e.projects[r.project_id]?.name, r.date]), title: r.number || `#${r.id}`, sub: [r.description, e.projects[r.project_id]?.name].filter(Boolean).join(' · '), date: r.date, amount: null, route: 'rfq', open: { type: 'row', id: r.id } }));
    if (read('subcontracts')) add('subcontract', db.prepare('SELECT id, project_id, party_id, description, contract_value FROM subcontracts').all().filter(s => inScope(s.project_id)), s => ({ id: s.id,
      rank: rank([], [party(s.party_id), s.description, e.projects[s.project_id]?.name], [s.contract_value]), title: party(s.party_id) || `#${s.id}`, sub: [s.description, e.projects[s.project_id]?.name].filter(Boolean).join(' · '), date: null, amount: s.contract_value, route: 'subcontracts', open: { type: 'row', id: s.id } }));
    if (read('projects')) add('project', Object.values(e.projects).filter(p => inScope(p.id)), p => ({ id: p.id, rank: rank([p.code], [p.name, party(p.client_id), p.location]),
      title: [p.code, p.name].filter(Boolean).join(' '), sub: [party(p.client_id), p.location].filter(Boolean).join(' · '), date: p.start_date, amount: null, route: `projects/${p.id}`, open: { type: 'route' } }));
    if (read('parties') && !sc) add('party', Object.values(e.parties), p => ({ id: p.id, rank: rank([p.trn], [p.name, p.email, p.phone]),
      title: p.name, tag: p.type, sub: [p.trn ? 'TRN ' + p.trn : '', p.phone].filter(Boolean).join(' · '), date: null, amount: null, route: 'parties', open: { type: 'row', id: p.id } }));
    // employees: name, number, designation only, never pay (so a restricted person is found by name, nothing of his money)
    if (read('employees')) add('employee', db.prepare('SELECT id, employee_no, name, designation, nationality, status, project_id FROM employees').all().filter(x => !sc || sc.emps.has(x.id)), x => ({ id: x.id, rank: rank([x.employee_no], [x.name, x.designation, x.nationality]),
      title: x.name, sub: [x.employee_no, x.designation].filter(Boolean).join(' · '), date: null, amount: null, route: 'employees', open: { type: 'row', id: x.id } }));
    if (read('payroll') && !sc) {
      const months = db.prepare('SELECT month, COUNT(*) n, MIN(status) st FROM payroll GROUP BY month ORDER BY month DESC').all();
      add('payroll', months, m => ({ id: +m.month.replace('-', ''), rank: month === m.month ? 0 : m.month.startsWith(qn) ? 2 : -1,
        title: m.month, tag: m.st === 'final' ? 'final' : 'draft', sub: '', date: `${m.month}-01`, amount: null, route: 'payroll', open: { type: 'month', month: m.month } }));
    }
    if (read('tenders')) add('tender', db.prepare('SELECT id, title, client_id, client_name, stage, value, submission_date, project_id FROM tenders').all().filter(t => !sc || inScope(t.project_id)), t => ({ id: t.id,
      rank: rank([], [t.title, t.client_name || party(t.client_id), t.stage], [t.value]), title: t.title, sub: [t.client_name || party(t.client_id), t.stage].filter(Boolean).join(' · '), date: t.submission_date, amount: t.value, route: 'tenders', open: { type: 'row', id: t.id } }));
    if (ctx.docVisible) add('document', db.prepare('SELECT id, entity, entity_id, name, doc_type, category, expiry_date, created FROM documents').all()
      .filter(d => ctx.docVisible(me, d) && (!sc || (d.entity === 'project' && inScope(d.entity_id)))), d => ({ id: d.id, rank: rank([], [d.name, d.doc_type, d.category]),
      title: d.name, sub: [d.entity, d.doc_type || d.category].filter(Boolean).join(' · '), date: d.created, amount: null, route: 'documents', open: { type: 'row', id: d.id } }));
    if (read('tasks')) add('task', db.prepare('SELECT id, title, description, status, due_date, project_id FROM tasks WHERE parent_id IS NULL').all().filter(t => !sc || inScope(t.project_id)), t => ({ id: t.id,
      rank: rank([], [t.title, t.description]), title: t.title, tag: t.status, sub: '', date: t.due_date, amount: null, route: `tasks/${t.id}`, open: { type: 'route' } }));

    return out.sort((x, y) => x.r - y.r).slice(0, MAX).map(({ r, ...h }) => ({ ...h, amount: h.amount == null ? null : round(h.amount) }));
  }

  return {
    async handle(req, res, url, [a], me) {
      if (a !== 'search' || req.method !== 'GET') return false;
      const q = url.searchParams.get('q') || '';
      return send(res, 200, { q, hits: search(me, q) }), true;
    },
  };
};
