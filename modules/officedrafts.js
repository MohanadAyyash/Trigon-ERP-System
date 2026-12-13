// Drafts prepared by the office administrator (role office_admin) for the administrator / accounts to act on:
//  - draft supplier bills (bill_drafts): no ledger effect at all while pending. The administrator approves one, and only then a normal
//    supplier bill is created (the same columns as POST /api/bills; dated in an open period). Rejected / withdrawn drafts stay as a record.
//  - payment-reminder e-mail drafts on sales invoices (reminder_drafts): written by her, sent by the administrator or the accountant
//    through the same e-mail as "Email invoice → payment reminder".
// Roles (lib/acl.js): bill-drafts and reminder-drafts are open to FIN and office_admin; approve / reject / send are refused to
// office_admin by the role rules, and approving a bill is for the administrator only (checked here).
module.exports = ctx => {
  const { db, send, bad, audit, readBody, enrich, today, round } = ctx;
  db.exec(`
  CREATE TABLE IF NOT EXISTS bill_drafts(id INTEGER PRIMARY KEY, date TEXT, party_id INTEGER, project_id INTEGER, category TEXT, description TEXT,
    amount REAL DEFAULT 0, vat_amount REAL DEFAULT 0, reference TEXT, status TEXT DEFAULT 'pending', bill_id INTEGER, note TEXT,
    created_by INTEGER, created_name TEXT, created_at TEXT, decided_by INTEGER, decided_name TEXT, decided_at TEXT);
  CREATE TABLE IF NOT EXISTS reminder_drafts(id INTEGER PRIMARY KEY, invoice_id INTEGER, to_email TEXT, message TEXT, status TEXT DEFAULT 'draft',
    created_by INTEGER, created_name TEXT, created_at TEXT, sent_by INTEGER, sent_name TEXT, sent_at TEXT);`);
  const stamp = () => new Date().toISOString();
  const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
  const num = v => { const n = +v; return Number.isFinite(n) ? round(n) : NaN; };

  function billFields(x, cur = {}) {
    const r = { ...cur };
    for (const k of ['date', 'party_id', 'project_id', 'category', 'description', 'amount', 'vat_amount', 'reference']) if (k in x) r[k] = x[k] === '' ? null : x[k];
    r.date = r.date || today();
    if (!isDate(r.date)) bad('date must be a date (YYYY-MM-DD)');
    r.party_id = +r.party_id || null; r.project_id = +r.project_id || null;
    const p = r.party_id && db.prepare('SELECT type FROM parties WHERE id=?').get(r.party_id);
    if (!p) bad('Choose the supplier');
    if (r.project_id && !db.prepare('SELECT 1 FROM projects WHERE id=?').get(r.project_id)) bad('Unknown project');
    r.amount = num(r.amount); r.vat_amount = num(r.vat_amount || 0);
    if (!(r.amount > 0)) bad('Enter the bill amount (before VAT)');
    if (!(r.vat_amount >= 0)) bad('VAT amount cannot be negative');
    r.description = String(r.description || '').trim().slice(0, 500); r.category = r.category ? String(r.category).slice(0, 80) : null;
    r.reference = r.reference ? String(r.reference).trim().slice(0, 80) : null;
    return r;
  }
  const billView = () => {
    const e = enrich();
    return db.prepare('SELECT * FROM bill_drafts ORDER BY id DESC LIMIT 500').all().map(d => ({ ...d,
      party_name: e.parties[d.party_id]?.name || '', project_name: d.project_id ? db.prepare('SELECT name FROM projects WHERE id=?').get(d.project_id)?.name || '' : '', total: round((d.amount || 0) + (d.vat_amount || 0)) }));
  };
  const remView = () => {
    const inv = Object.fromEntries(enrich().invoices.map(i => [i.id, i]));
    return db.prepare('SELECT * FROM reminder_drafts ORDER BY id DESC LIMIT 500').all().map(r => {
      const i = inv[r.invoice_id] || {};
      return { ...r, invoice_number: i.number || '', client_name: i.client_name || '', balance: i.balance ?? null, due_date: i.due_date || null };
    });
  };

  return {
    async handle(req, res, url, [a, b, c], me) {
      const m = req.method;
      // ---------------- draft supplier bills ----------------
      if (a === 'bill-drafts') {
        if (m === 'GET') return send(res, 200, billView()), true;
        if (m === 'POST' && !b) {
          const r = billFields(await readBody(req));
          const id = Number(db.prepare(`INSERT INTO bill_drafts(date,party_id,project_id,category,description,amount,vat_amount,reference,status,created_by,created_name,created_at)
            VALUES(?,?,?,?,?,?,?,?,'pending',?,?,?)`).run(r.date, r.party_id, r.project_id, r.category, r.description, r.amount, r.vat_amount, r.reference, me.id, me.username, stamp()).lastInsertRowid);
          audit(req, 'create', 'bill_drafts', id, `draft bill ${r.reference || ''} AED ${r.amount}`);
          return send(res, 200, { id }), true;
        }
        const d = b && db.prepare('SELECT * FROM bill_drafts WHERE id=?').get(+b);
        if (!d) return send(res, 404, { error: 'not found' }), true;
        if (d.status !== 'pending') bad(`This draft is already ${d.status}`);
        const mine = d.created_by === me.id;
        if (m === 'PUT' && !c) {
          if (!mine && me.role !== 'admin') return send(res, 403, { error: 'Only the person who entered the draft or the administrator can change it' }), true;
          const r = billFields(await readBody(req), d);
          db.prepare('UPDATE bill_drafts SET date=?,party_id=?,project_id=?,category=?,description=?,amount=?,vat_amount=?,reference=? WHERE id=?')
            .run(r.date, r.party_id, r.project_id, r.category, r.description, r.amount, r.vat_amount, r.reference, d.id);
          audit(req, 'update', 'bill_drafts', d.id, '');
          return send(res, 200, { ok: 1 }), true;
        }
        if (m === 'DELETE' && !c) {                                           // withdraw: kept as a record, never removed
          if (!mine && me.role !== 'admin') return send(res, 403, { error: 'Only the person who entered the draft or the administrator can withdraw it' }), true;
          db.prepare("UPDATE bill_drafts SET status='withdrawn',decided_by=?,decided_name=?,decided_at=? WHERE id=?").run(me.id, me.username, stamp(), d.id);
          audit(req, 'withdraw', 'bill_drafts', d.id, '');
          return send(res, 200, { ok: 1 }), true;
        }
        if (m === 'POST' && (c === 'approve' || c === 'reject')) {
          if (me.role !== 'admin') return send(res, 403, { error: 'Draft bills are approved by the administrator' }), true;
          const x = await readBody(req).catch(() => ({})), note = String((x && x.note) || '').slice(0, 300);
          if (c === 'reject') {
            db.prepare("UPDATE bill_drafts SET status='rejected',note=?,decided_by=?,decided_name=?,decided_at=? WHERE id=?").run(note, me.id, me.username, stamp(), d.id);
            audit(req, 'reject', 'bill_drafts', d.id, note);
            return send(res, 200, { ok: 1 }), true;
          }
          if (ctx.periodClosed && ctx.periodClosed(d.date)) bad(`The accounting period is closed for ${d.date} — change the draft's date to the open period before approving it`);
          const r = billFields(d, d);                                          // checked again: the supplier / project may have changed since
          let billId;
          ctx.tx(() => {
            billId = Number(db.prepare('INSERT INTO bills(date,party_id,project_id,category,description,amount,vat_amount,reference) VALUES(?,?,?,?,?,?,?,?)')
              .run(r.date, r.party_id, r.project_id, r.category, r.description, r.amount, r.vat_amount, r.reference).lastInsertRowid);
            const u = db.prepare("UPDATE bill_drafts SET status='approved',bill_id=?,note=?,decided_by=?,decided_name=?,decided_at=? WHERE id=? AND status='pending'").run(billId, note, me.id, me.username, stamp(), d.id);
            if (!u.changes) bad('This draft was changed meanwhile — reload');
          });
          audit(req, 'create', 'bills', billId, `${r.description || r.reference || ''} (from draft ${d.id} by ${d.created_name || ''})`);
          audit(req, 'approve', 'bill_drafts', d.id, `bill ${billId}`);
          return send(res, 200, { ok: 1, bill_id: billId }), true;
        }
        return false;
      }
      // ---------------- payment-reminder drafts ----------------
      if (a === 'reminder-drafts') {
        if (m === 'GET') return send(res, 200, remView()), true;
        const inv = id => enrich().invoices.find(i => i.id === +id);
        const fields = (x, cur = {}) => {
          const to = String(x.to_email ?? cur.to_email ?? '').trim(), message = String(x.message ?? cur.message ?? '').slice(0, 4000);
          if (!ctx.validEmail(to)) bad('Enter a valid email address');
          return { to, message };
        };
        if (m === 'POST' && !b) {
          const x = await readBody(req), i = inv(x.invoice_id);
          if (!i || i.voided || i.kind === 'credit_note') bad('Choose an issued sales invoice');
          const f = fields(x);
          const id = Number(db.prepare("INSERT INTO reminder_drafts(invoice_id,to_email,message,status,created_by,created_name,created_at) VALUES(?,?,?,'draft',?,?,?)")
            .run(i.id, f.to, f.message, me.id, me.username, stamp()).lastInsertRowid);
          audit(req, 'create', 'reminder_drafts', id, `invoice ${i.number}`);
          return send(res, 200, { id }), true;
        }
        const d = b && db.prepare('SELECT * FROM reminder_drafts WHERE id=?').get(+b);
        if (!d) return send(res, 404, { error: 'not found' }), true;
        if (d.status !== 'draft') bad(`This reminder is already ${d.status}`);
        const mine = d.created_by === me.id, boss = ['admin', 'accountant'].includes(me.role);
        if (m === 'PUT' && !c) {
          if (!mine && !boss) return send(res, 403, { error: 'forbidden' }), true;
          const f = fields(await readBody(req), d);
          db.prepare('UPDATE reminder_drafts SET to_email=?,message=? WHERE id=?').run(f.to, f.message, d.id);
          return send(res, 200, { ok: 1 }), true;
        }
        if (m === 'DELETE' && !c) {
          if (!mine && !boss) return send(res, 403, { error: 'forbidden' }), true;
          db.prepare("UPDATE reminder_drafts SET status='cancelled' WHERE id=?").run(d.id);
          audit(req, 'cancel', 'reminder_drafts', d.id, '');
          return send(res, 200, { ok: 1 }), true;
        }
        if (m === 'POST' && c === 'send') {
          if (!boss) return send(res, 403, { error: 'Reminders are sent by the administrator or the accountant' }), true;
          const e = enrich(), doc = e.invoices.find(i => i.id === d.invoice_id);
          if (!doc || doc.voided) bad('The invoice is no longer open');
          const st = ctx.getSettings(), html = ctx.docHtml({ kind: 'invoices', doc: { ...doc, client_trn: e.parties[doc.client_id]?.trn }, settings: st, message: d.message, reminder: true });
          let attachments = [];
          try { attachments = [{ filename: `${doc.number}.pdf`, mime: 'application/pdf', content: await ctx.pdf(ctx.renderPage('invoices', doc.id, me).html) }]; } catch { /* no browser available: the HTML body only */ }
          const sig = ctx.signature(me), full = html + sig.html;
          await ctx.sendMail(ctx.mailCfg(), { to: d.to_email, subject: `Payment reminder — Invoice ${doc.number} — ${st.company_name || ''}`, html: full, text: ctx.toText(full), attachments, inline: sig.inline });
          db.prepare("UPDATE reminder_drafts SET status='sent',sent_by=?,sent_name=?,sent_at=? WHERE id=?").run(me.id, me.username, stamp(), d.id);
          audit(req, 'email', 'invoices', doc.id, `${doc.number} to ${d.to_email} (reminder, drafted by ${d.created_name || ''})`);
          return send(res, 200, { ok: 1 }), true;
        }
        return false;
      }
      return false;
    },
  };
};
