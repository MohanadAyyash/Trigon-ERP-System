// Attachments: contracts, licences, invoices from suppliers, employee papers… with expiry tracking.
const { READERS, OPS, FIN, SITE } = require('../lib/acl');
const OA = 'office_admin';
// a restricted person's papers the office administrator may see: identity, medical & insurance, leave, training & HSE — never contracts,
// payroll, letters (salary certificates), offboarding or untyped files (lib/restricted.js)
const { hrTarget } = require('../lib/hrdocs');
const OA_SEES = ['01 Identity', '03 Medical & Insurance', '04 Leave', '08 Training & HSE'];
const ENTITIES = {                     // entity: [read roles, write roles]
  project: [[...READERS, 'qs', ...SITE, 'procurement', OA], [...OPS, 'qs', 'site_engineer']], party: [[...READERS, OA], [...OPS, OA]], bill: [READERS, FIN], invoice: [[...READERS, OA], FIN],
  purchase_order: [[...READERS, 'procurement', 'storekeeper', OA], [...OPS, 'procurement', OA]], subcontract: [[...READERS, 'qs', 'procurement'], [...OPS, 'qs']],
  client_pc: [[...READERS, 'qs'], [...OPS, 'qs']],
  employee: [['admin', 'accountant', 'hr', OA], ['admin', 'hr', OA]], expense_claim: [['admin', 'accountant', 'manager'], ['admin', 'accountant', 'manager']], company: [['admin', 'accountant', 'hr', OA, 'partner'], ['admin', 'accountant', OA]],
};
const MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const MAX = 8 * 1024 * 1024;
// the structured document type of an attachment (chosen from a fixed list; decides its SharePoint folder). Empty = not chosen (older
// attachments: the folder is then inferred from the free-text category); anything not on the list is stored as 'other'.
const DOC_TYPE_KEYS = ['drawing', 'delivery_note', 'supplier_invoice', 'contract', 'rfi', 'submittal', 'hse', 'site_photo', 'other'];
// an employee's attachments use the HR types instead (lib/hrdocs.js: they decide the folder in the HR library)
const { HR_DOC_TYPE_KEYS } = require('../lib/hrdocs');
const normDocType = (v, entity) => { if (v == null || String(v).trim() === '') return null; const k = String(v).trim().toLowerCase(), keys = entity === 'employee' ? HR_DOC_TYPE_KEYS : DOC_TYPE_KEYS; return keys.includes(k) ? k : 'other'; };
// what the audit log keeps of an employee's file: its number and type only (a file name can carry a passport or Emirates ID number)
const auditName = (entity, name, docType) => entity === 'employee' ? `type ${docType || 'none'}` : name;

module.exports = ctx => {
  const { db, send, bad, audit, readBody, today } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY, entity TEXT, entity_id INTEGER DEFAULT 0, category TEXT, name TEXT, mime TEXT, size INTEGER, data BLOB, expiry_date TEXT, uploaded_by TEXT, created TEXT)`);
  if (!db.prepare('PRAGMA table_info(documents)').all().some(x => x.name === 'doc_type')) db.exec('ALTER TABLE documents ADD COLUMN doc_type TEXT');
  ctx.DOC_TYPE_KEYS = DOC_TYPE_KEYS; ctx.normDocType = normDocType;
  // a division manager has the project manager's rights on files, on their own division's records (inScope below)
  const allowed = (role, entity, write) => { if (role === 'division_manager') role = 'manager'; return !!ENTITIES[entity] && (role === 'admin' || ENTITIES[entity][write ? 1 : 0].includes(role)); };
  ctx.docAllowed = allowed;                                                  // (the same rule for Microsoft 365 copies of attachments)
  // global search (modules/search.js): may this user see this document in the documents list?
  // a project-limited user (site roles, the project manager): the files of their own projects' records only; a supplier's / client's own
  // papers (licence, TRN certificate) are not project money and stay visible
  const inScope = (me, entity, id) => {
    const sc = ctx.siteScope ? ctx.siteScope(me) : null; if (!sc || entity === 'party') return true;
    if (entity === 'expense_claim') { const c = db.prepare('SELECT employee_id FROM expense_claims WHERE id=?').get(+id); return !!c && sc.emps.has(c.employee_id); }
    const pid = ctx.recordProject ? ctx.recordProject(entity, id) : null; return pid != null && sc.projects.has(+pid);
  };
  ctx.docVisible = (me, r) => inScope(me, r.entity, r.entity_id) && allowed(me.role, r.entity, false) && (!(r.entity === 'employee' && ctx.restricted && ctx.restricted.hide(me, r.entity_id)) || (!!r.doc_type && OA_SEES.includes(hrTarget(r.doc_type)[0])));
  return {
    async handle(req, res, url, [a, b, c], me) {
      if (a !== 'documents') return false;
      const m = req.method;
      const R = ctx.restricted, seen = r => !(r.entity === 'employee' && R && R.hide(me, r.entity_id)) || (!!r.doc_type && OA_SEES.includes(hrTarget(r.doc_type)[0]));
      if (m === 'GET' && !b) {
        const entity = url.searchParams.get('entity'), eid = +url.searchParams.get('entity_id') || 0;
        if (entity) { if (!allowed(me.role, entity, false)) return send(res, 403, { error: 'your role does not allow this action' }), true; }
        const rows = db.prepare(`SELECT id,entity,entity_id,category,doc_type,name,mime,size,expiry_date,uploaded_by,created FROM documents ${entity ? 'WHERE entity=? AND entity_id=?' : ''} ORDER BY id DESC`).all(...(entity ? [entity, eid] : []));
        return send(res, 200, rows.filter(r => allowed(me.role, r.entity, false) && seen(r) && inScope(me, r.entity, r.entity_id))), true;
      }
      if (m === 'POST' && !b) {
        const body = await readBody(req, 12e6);
        if (!allowed(me.role, body.entity, true)) return send(res, 403, { error: 'your role does not allow this action' }), true;
        if (!inScope(me, body.entity, body.entity_id)) return send(res, 403, { error: 'this project is not assigned to you' }), true;
        const f = ctx.parseDataUrl(body.data);
        if (!f || !MIMES.includes(f.mime)) bad('Unsupported file type (PDF, images, Word, Excel, text)');
        if (f.buf.length > MAX) bad('File is larger than 8 MB');
        const name = String(body.name || 'file').replace(/[\r\n"\\/]/g, '_').slice(0, 120);
        const r = db.prepare('INSERT INTO documents(entity,entity_id,category,doc_type,name,mime,size,data,expiry_date,uploaded_by,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
          .run(body.entity, +body.entity_id || 0, body.category || '', normDocType(body.doc_type, body.entity), name, f.mime, f.buf.length, f.buf, body.expiry_date || null, me.username, today());
        audit(req, 'upload', 'documents', Number(r.lastInsertRowid), `${body.entity} ${body.entity_id || ''}: ${auditName(body.entity, name, normDocType(body.doc_type, body.entity))}`);
        return send(res, 200, { id: Number(r.lastInsertRowid) }), true;
      }
      const d = db.prepare('SELECT * FROM documents WHERE id=?').get(+b);
      if (!d || !seen(d) || !inScope(me, d.entity, d.entity_id)) return send(res, 404, { error: 'not found' }), true;
      if (m === 'GET' && c === 'download') {
        if (!allowed(me.role, d.entity, false)) return send(res, 403, { error: 'your role does not allow this action' }), true;
        res.writeHead(200, { 'Content-Type': d.mime, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`, 'Content-Security-Policy': "default-src 'none'; sandbox" });
        return res.end(Buffer.from(d.data)), true;
      }
      if (!allowed(me.role, d.entity, true)) return send(res, 403, { error: 'your role does not allow this action' }), true;
      if (m === 'PUT') {
        const body = await readBody(req);
        db.prepare('UPDATE documents SET category=?, doc_type=?, expiry_date=?, name=? WHERE id=?').run(body.category ?? d.category, body.doc_type !== undefined ? normDocType(body.doc_type, d.entity) : d.doc_type, body.expiry_date || null, String(body.name || d.name).replace(/[\r\n"\\/]/g, '_'), d.id);
        return send(res, 200, { ok: 1 }), true;
      }
      if (m === 'DELETE') { db.prepare('DELETE FROM documents WHERE id=?').run(d.id); audit(req, 'delete', 'documents', d.id, auditName(d.entity, d.name, d.doc_type)); return send(res, 200, { ok: 1 }), true; }
      return false;
    },
  };
};
