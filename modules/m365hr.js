// HR documents in SharePoint: one folder per employee in a SEPARATE library (only the TRIGON HR group has access there), with a copy of the
// employee's attachments and of the HR papers the ERP makes (payslips, letters, approved leave, final settlement). Part of modules/m365business.js:
// it uses the same application token, the same queue table (m365_documents) and the same retry with growing waits.
//   - The library: M365_HR_DRIVE_ID. It must not be the projects library (M365_SHAREPOINT_DRIVE_ID), and its name in SharePoint must be
//     M365_HR_LIBRARY; both are checked before anything is written (a wrong ID never puts an employee file into another library).
//   - The folder of an employee is tied to their employee number, not to the name: "T001 - <name>" is created once; a new name renames that
//     same folder (by its SharePoint item ID). Files go in by the folder's item ID, so a rename never makes a second folder.
//   - Nothing of an employee document is ever sent to Teams, Outlook or To Do, and the logs keep only the record number and the result
//     (no file names: they can carry a passport or Emirates ID number).
'use strict';
const crypto = require('node:crypto');
const G = require('../lib/m365graph');
const { HR_FOLDERS, HR_DOC_TYPES, hrTarget } = require('../lib/hrdocs');

const LETTER_LABEL = { salary_certificate: 'Salary Certificate', employment_certificate: 'Employment Certificate', noc: 'NOC', salary_transfer: 'Salary Transfer Letter', experience: 'Experience Certificate' };
const ENTITIES = ['hr_doc', 'hr_payslip', 'hr_letter', 'hr_leave', 'hr_final'];
const isHr = entity => ENTITIES.includes(entity);
const day = v => String(v || '').slice(0, 10);

module.exports = (ctx, h) => {
  const { db } = ctx;
  const { env, now, fail, sysAudit, mark, appGraph, fpOf, retryLater, docRow, faultOn, uploadUrlOk, MAX_UPLOAD, MAX_SESSION, CHUNK } = h;
  db.exec(`CREATE TABLE IF NOT EXISTS m365_hr_folders(employee_id INTEGER PRIMARY KEY, employee_no TEXT, folder_name TEXT, drive_id TEXT, item_id TEXT, web_url TEXT,
    subfolders TEXT, status TEXT NOT NULL DEFAULT 'pending', error TEXT, fails INTEGER DEFAULT 0, next_attempt_at TEXT, updated_at TEXT)`);

  // ---------- configuration (.env, like the rest of Microsoft 365) ----------
  const list = v => String(v || '').split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
  function cfg(c) {
    const e = env();
    const hr = { enabled: e.M365_HR_ENABLED === '1', driveId: String(e.M365_HR_DRIVE_ID || '').trim(),
      library: G.safeName(e.M365_HR_LIBRARY || 'Trigon ERP Documents - HR', { max: 120, fallback: 'Trigon ERP Documents - HR' }),
      group: String(e.M365_HR_GROUP || 'TRIGON HR').trim().slice(0, 120) || 'TRIGON HR', users: list(e.M365_HR_USERS), missing: [] };
    if (hr.enabled) {
      if (!G.validDriveId(hr.driveId)) hr.missing.push('M365_HR_DRIVE_ID');
      else if (c.sp.driveId && hr.driveId === c.sp.driveId) hr.missing.push('M365_HR_DRIVE_ID (must be the HR library, not the projects library)');
      if (!c.base.enabled || !c.base.configured) hr.missing.push('Microsoft 365 (M365_*)');
    }
    hr.configured = hr.enabled && !hr.missing.length;
    hr.on = hr.configured && !h.STANDALONE && e.M365_HR_AUTO !== '0';
    return hr;
  }
  // a member of the HR group (M365_HR_USERS: ERP user names or their linked Microsoft addresses): the only ones who get the folder link
  function hrUser(me, hr) {
    if (!me || !hr.users.length) return false;
    let mail = ''; try { mail = String(db.prepare('SELECT email FROM m365_connections WHERE user_id=?').get(me.id)?.email || '').toLowerCase(); } catch { /* no link table */ }
    return hr.users.includes(String(me.username || '').toLowerCase()) || (!!mail && hr.users.includes(mail));
  }

  // ---------- the library check: the configured drive must be the HR library, never the projects one ----------
  let checked = null;
  async function library(c, hr, force = false) {
    const key = hr.driveId + '|' + hr.library + '|' + c.sp.driveId;
    if (!force && checked && checked.key === key && checked.until > Date.now()) return checked.name;
    const d = await appGraph(c, 'GET', `/drives/${G.seg(hr.driveId, G.validDriveId)}?$select=id,name`);
    const name = String((d && d.name) || '').trim();
    if (!d || d.id !== hr.driveId || name.toLowerCase() !== hr.library.toLowerCase())
      throw Object.assign(G.gerr('library_mismatch', `The library of M365_HR_DRIVE_ID is not "${hr.library}" — nothing is saved until this is corrected`), { status: 503 });
    checked = { key, name, until: Date.now() + 10 * 60e3 };
    return name;
  }

  // ---------- the employee's folder ----------
  const employee = id => db.prepare('SELECT id, name, employee_no FROM employees WHERE id=?').get(id);
  const folderName = e => G.safeName(`${e.employee_no} - ${e.name || ''}`, { max: 120, fallback: e.employee_no });
  const folderRow = id => db.prepare('SELECT * FROM m365_hr_folders WHERE employee_id=?').get(id);
  const children = (drive, parent) => parent ? `/drives/${drive}/items/${G.seg(parent, G.validItemId)}/children` : `/drives/${drive}/root/children`;
  // a folder by name under a parent: created, or the one already there taken over (created once, however often this runs)
  async function makeFolder(c, drive, parent, name) {
    try { return await appGraph(c, 'POST', children(drive, parent), { json: { name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }, idempotent: false }); }
    catch (e) {
      if (e.code !== 'conflict') throw e;
      const at = parent ? `/drives/${drive}/items/${G.seg(parent, G.validItemId)}:/${encodeURIComponent(name)}` : `/drives/${drive}/root:/${encodeURIComponent(name)}`;
      const x = await appGraph(c, 'GET', at);
      if (!x || !x.folder) throw G.gerr('conflict', 'A file with the folder\'s name is in the way in SharePoint');
      return x;
    }
  }
  // the employee folder as it should be now: created once, renamed with the employee, its sub-folders complete
  async function ensureFolder(c, hr, empId) {
    const e = employee(empId);
    if (!e || !e.employee_no) throw fail(409, 'The employee has no employee number yet', 'not_ready');
    const drive = G.seg(hr.driveId, G.validDriveId), want = folderName(e);
    db.prepare("INSERT OR IGNORE INTO m365_hr_folders(employee_id, employee_no, status, updated_at) VALUES(?,?,'pending',?)").run(e.id, e.employee_no, now());
    let f = folderRow(e.id);
    if (f.drive_id !== hr.driveId) f = { ...f, item_id: null, subfolders: null };      // another library configured: start again there
    try {
      await library(c, hr);
      if (f.item_id && f.folder_name !== want) {
        try { const x = await appGraph(c, 'PATCH', `/drives/${drive}/items/${G.seg(f.item_id, G.validItemId)}`, { json: { name: want }, idempotent: true });
          sysAudit('sharepoint-sync', 'hr-folder-renamed', e.id, `employee #${e.id} (${e.employee_no}): folder renamed`); f = { ...f, folder_name: want, web_url: G.safeWebUrl(x && x.webUrl) || f.web_url }; }
        catch (x) { if (x.code !== 'not_found') throw x; f = { ...f, item_id: null, subfolders: null }; }   // removed in SharePoint by hand: made again
      }
      if (!f.item_id) {
        const x = await makeFolder(c, drive, null, want);
        if (!x || !G.validItemId(String(x.id || ''))) throw G.gerr('bad_response', 'SharePoint did not confirm the folder');
        f = { ...f, item_id: x.id, folder_name: want, web_url: G.safeWebUrl(x.webUrl), subfolders: null };
        sysAudit('sharepoint-sync', 'hr-folder-created', e.id, `employee #${e.id} (${e.employee_no}): folder ready`);
      }
      const done = new Set((() => { try { return JSON.parse(f.subfolders || '[]'); } catch { return []; } })());
      for (const s of HR_FOLDERS) if (!done.has(s)) { await makeFolder(c, drive, f.item_id, s); done.add(s); }
      db.prepare("UPDATE m365_hr_folders SET employee_no=?, folder_name=?, drive_id=?, item_id=?, web_url=?, subfolders=?, status='ready', error=NULL, fails=0, next_attempt_at=NULL, updated_at=? WHERE employee_id=?")
        .run(e.employee_no, want, hr.driveId, f.item_id, f.web_url || null, JSON.stringify([...done]), now(), e.id);
      mark('sharepoint_hr', true);
      return folderRow(e.id);
    } catch (x) {
      const fails = (folderRow(e.id).fails || 0) + 1, msg = x.graph || x.code ? x.message : 'SharePoint folder failed';
      db.prepare("UPDATE m365_hr_folders SET item_id=?, subfolders=?, status='failed', error=?, fails=?, next_attempt_at=?, updated_at=? WHERE employee_id=?")
        .run(f.item_id || null, f.item_id ? f.subfolders || null : null, String(msg).slice(0, 200), fails, new Date(Date.now() + h.backoffMs(fails)).toISOString(), now(), e.id);
      // keep what is known (the folder ID): the next attempt continues from there and never makes a second folder
      if (f.item_id) db.prepare('UPDATE m365_hr_folders SET folder_name=COALESCE(folder_name, ?), drive_id=?, web_url=COALESCE(web_url, ?) WHERE employee_id=?').run(f.folder_name || want, hr.driveId, f.web_url || null, e.id);
      sysAudit('sharepoint-sync', 'hr-folder-failed', e.id, `employee #${e.id}: ${msg}`); mark('sharepoint_hr', false, msg);
      throw x;
    }
  }

  // ---------- what goes into the employee's folder ----------
  // each: [entity, rows, employee of a row, date of a row (for the start date), sub-folder, file name, fingerprint, printed form]
  const ext = name => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || '')); return m ? '.' + m[1].toLowerCase() : ''; };
  // an attachment's file name: "<No> - <Type> - <date>.<ext>". Several attachments with the same type, day and extension would share that name and
  // overwrite each other (only the last one visible, the others in its version history): the first (lowest ID) keeps the name, each other one
  // adds its document number, "… (<id>).<ext>". Only such a group gets the name in its fingerprint, so a single file is never uploaded again.
  const hrDocBase = (r, no) => `${no} - ${hrTarget(r.doc_type)[1]} - ${day(r.created) || 'undated'}`;
  function hrDocFile(r, no) {
    const key = hrDocBase(r, no) + ext(r.name);
    const same = db.prepare("SELECT id, doc_type, name, created FROM documents WHERE entity='employee' AND entity_id=? AND COALESCE(substr(created,1,10),'')=?").all(r.entity_id, day(r.created))
      .filter(x => hrDocBase(x, no) + ext(x.name) === key).map(x => x.id);
    const shared = same.length > 1;
    return { shared, name: `${hrDocBase(r, no)}${shared && r.id !== Math.min(...same) ? ` (${r.id})` : ''}${ext(r.name)}` };
  }
  const SOURCES = {
    hr_doc: { rows: () => db.prepare("SELECT id, entity_id, doc_type, name, mime, size, created FROM documents WHERE entity='employee'").all(), get: id => db.prepare("SELECT id, entity_id, doc_type, name, mime, size, created FROM documents WHERE id=? AND entity='employee'").get(id),
      emp: r => r.entity_id, date: r => day(r.created), sub: r => hrTarget(r.doc_type)[0],
      file: (r, no) => hrDocFile(r, no).name, fp: (r, no) => { const f = hrDocFile(r, no); return fpOf([r.id, r.entity_id, r.doc_type || null, r.size, r.mime, r.created, no, ...(f.shared ? [f.name] : [])]); },
      ok: r => r.size > 0 && r.size <= MAX_SESSION },
    hr_payslip: { rows: () => db.prepare("SELECT * FROM payroll WHERE status='final'").all(), get: id => db.prepare("SELECT * FROM payroll WHERE id=? AND status='final'").get(id),
      emp: r => r.employee_id, date: r => `${r.month}-31`, sub: () => HR_DOC_TYPES.payslip[0], file: (r, no) => `${no} - Payslip - ${r.month}.pdf`, render: 'payslips' },
    hr_letter: { rows: () => db.prepare('SELECT * FROM letters WHERE employee_id IS NOT NULL').all(), get: id => db.prepare('SELECT * FROM letters WHERE id=?').get(id),
      emp: r => r.employee_id, date: r => day(r.date), sub: () => HR_DOC_TYPES.letter[0], file: (r, no) => `${no} - ${LETTER_LABEL[r.type] || 'Letter'} - ${day(r.date)}.pdf`, render: 'letter' },
    hr_leave: { rows: () => db.prepare("SELECT * FROM leave_requests WHERE status='approved'").all(), get: id => db.prepare("SELECT * FROM leave_requests WHERE id=? AND status='approved'").get(id),
      emp: r => r.employee_id, date: r => day(r.decided_at || r.start_date), sub: () => HR_DOC_TYPES.leave[0], file: (r, no) => `${no} - Leave - ${day(r.start_date)}.pdf`, render: 'leave_approval' },
    hr_final: { rows: () => db.prepare('SELECT * FROM eos_settlements').all(), get: id => db.prepare('SELECT * FROM eos_settlements WHERE id=?').get(id),
      emp: r => r.employee_id, date: r => day(r.date || r.created), sub: () => HR_DOC_TYPES.final_settlement[0], file: (r, no) => `${no} - Final Settlement - ${day(r.date || r.created)}.pdf`,
      render: 'employee_statement', renderId: r => r.employee_id },
  };
  const has = t => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
  const fpOfRow = (s, r, no) => s.fp ? s.fp(r, no) : fpOf([r, no]);
  // every item that belongs in the HR library now: { entity, id, sub, file, fp, empId, date }
  function items() {
    const nos = new Map(db.prepare('SELECT id, employee_no FROM employees').all().map(e => [e.id, e.employee_no])), out = [];
    for (const [entity, s] of Object.entries(SOURCES)) {
      let rows; try { rows = s.rows(); } catch { continue; }           // a table of a module that is not there (older database)
      for (const r of rows) {
        const empId = s.emp(r), no = nos.get(empId);
        if (!no || (s.ok && !s.ok(r))) continue;
        out.push({ entity, id: r.id, sub: s.sub(r), file: G.safeName(s.file(r, no), { max: 120 }), fp: fpOfRow(s, r, no), empId, date: s.date(r) });
      }
    }
    return out;
  }
  // the day HR saving started: only what is dated from then on is saved by itself; older papers go through the migration
  function since() {
    let v = db.prepare("SELECT value FROM settings WHERE key='m365_hr_since'").get()?.value;
    if (!v) { v = String(env().M365_HR_AUTO_FROM || '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) v = ctx.today ? ctx.today() : now().slice(0, 10); db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run('m365_hr_since', v); }
    return v;
  }
  // put one item into the queue (or leave it: in SharePoint as it is, or already waiting)
  function want(x) {
    const m = docRow(x.entity, x.id, x.sub), t = now();
    if (m && m.src_fp === x.fp) return 0;
    if (m && m.status === 'uploading') return 0;
    if (m && m.want_fp === x.fp && ['queued', 'failed'].includes(m.status)) return 0;
    if (!m) db.prepare("INSERT OR IGNORE INTO m365_documents(entity,entity_id,doc_type,status,want_fp,next_attempt_at,fails,source,updated_at) VALUES(?,?,?,'queued',?,?,0,'auto',?)").run(x.entity, x.id, x.sub, x.fp, t, t);
    else db.prepare("UPDATE m365_documents SET status='queued', want_fp=?, next_attempt_at=?, fails=0, error=NULL, updated_at=? WHERE id=?").run(x.fp, t, t, m.id);
    return 1;
  }
  // the reconciler's HR part: every employee has a folder (or is waiting for one), and every new / changed paper is queued
  function scan(c, hr) {
    const out = { queued: 0, folders: 0 }; if (!hr.on) return out;
    const from = since(), t = now();
    for (const e of db.prepare('SELECT id, name, employee_no FROM employees WHERE employee_no IS NOT NULL').all()) {
      const f = folderRow(e.id);
      if (!f) { db.prepare("INSERT OR IGNORE INTO m365_hr_folders(employee_id, employee_no, status, next_attempt_at, updated_at) VALUES(?,?,'pending',?,?)").run(e.id, e.employee_no, t, t); out.folders++; }
      else if (f.status === 'ready' && (f.folder_name !== folderName(e) || f.drive_id !== hr.driveId)) { db.prepare("UPDATE m365_hr_folders SET status='pending', next_attempt_at=?, updated_at=? WHERE employee_id=?").run(t, t, e.id); out.folders++; }
    }
    for (const x of items()) if (x.date >= from) out.queued += want(x);
    return out;
  }
  // folders due (new employee / renamed / failed and its wait is over)
  async function folders(c, hr, limit) {
    let n = 0;
    for (const f of db.prepare("SELECT employee_id FROM m365_hr_folders WHERE status IN ('pending','failed') AND (next_attempt_at IS NULL OR next_attempt_at<=?) ORDER BY next_attempt_at LIMIT ?").all(now(), limit)) {
      try { await ensureFolder(c, hr, f.employee_id); n++; } catch { /* recorded on the folder row */ }
    }
    return n;
  }

  // ---------- upload into the employee's folder (by the folder's item ID: a rename never makes a new folder) ----------
  async function put(c, hr, folderItem, sub, name, content, mime) {
    const drive = G.seg(hr.driveId, G.validDriveId), at = `/drives/${drive}/items/${G.seg(folderItem, G.validItemId)}:/${G.encPath([sub, name])}`;
    if (content.length <= MAX_UPLOAD)
      return appGraph(c, 'PUT', `${at}:/content?@microsoft.graph.conflictBehavior=replace`, { body: content, headers: { 'Content-Type': mime || 'application/octet-stream' }, idempotent: true, timeout: 4 * G.timeoutMs() });
    const s = await appGraph(c, 'POST', `${at}:/createUploadSession`, { json: { item: { '@microsoft.graph.conflictBehavior': 'replace' } }, idempotent: false });
    if (!s || !uploadUrlOk(c, s.uploadUrl)) throw G.gerr('bad_response', 'SharePoint did not give a valid upload address');
    let item = null;
    for (let off = 0; off < content.length; off += CHUNK) {
      const end = Math.min(content.length, off + CHUNK);
      item = await G.call(s.uploadUrl, { method: 'PUT', body: content.subarray(off, end), headers: { 'Content-Range': `bytes ${off}-${end - 1}/${content.length}` }, idempotent: true, timeout: 4 * G.timeoutMs() });
    }
    return item;
  }
  // the printed form of an HR paper (the same as Print → PDF)
  async function pdfOf(s, r) {
    let pdf; try { pdf = await ctx.pdf(ctx.renderPage(s.render, s.renderId ? s.renderId(r) : r.id, h.SYS).html); } catch { throw fail(503, 'The PDF could not be made on this server (PDF engine not available)', 'pdf_unavailable'); }
    if (!Buffer.isBuffer(pdf) || !pdf.length) throw fail(503, 'The PDF could not be made', 'pdf_unavailable');
    return pdf;
  }
  // one queued HR item: rebuilt from the ERP as it is now; a removed / re-typed one leaves the queue (the copy in SharePoint stays)
  async function syncOne(c, hr, d) {
    const drop = () => d.item_id ? db.prepare("UPDATE m365_documents SET status='uploaded', want_fp=src_fp, next_attempt_at=NULL, error=NULL, updated_at=? WHERE id=?").run(now(), d.id)
      : db.prepare('DELETE FROM m365_documents WHERE id=?').run(d.id);
    if (!hr.on) return 'skipped';
    const s = SOURCES[d.entity], r = s && s.get(d.entity_id), emp = r && employee(s.emp(r));
    if (!r || !emp || !emp.employee_no || s.sub(r) !== d.doc_type || (s.ok && !s.ok(r))) return drop(), 'dropped';
    const fp = fpOfRow(s, r, emp.employee_no), name = G.safeName(s.file(r, emp.employee_no), { max: 120 });
    const took = db.prepare("UPDATE m365_documents SET status='uploading', attempts=attempts+1, updated_at=? WHERE id=? AND (status!='uploading' OR updated_at<?)").run(now(), d.id, new Date(Date.now() - 120e3).toISOString());
    if (!took.changes) return 'skipped';
    try {
      if (faultOn()) throw G.gerr('graph_unavailable', 'Microsoft 365 is unavailable — try again later (TEST FAULT: TRIGON_M365_FAULT=sharepoint)');
      const content = s.render ? await pdfOf(s, r) : Buffer.from(db.prepare('SELECT data FROM documents WHERE id=?').get(r.id)?.data || []);
      if (!content.length) throw fail(400, 'The file is empty', 'invalid_file');
      const f = await ensureFolder(c, hr, emp.id);
      const item = await put(c, hr, f.item_id, d.doc_type, name, content, s.render ? 'application/pdf' : r.mime);
      if (!item || !G.validItemId(String(item.id || ''))) throw G.gerr('bad_response', 'SharePoint did not confirm the upload');
      const sha = crypto.createHash('sha256').update(content).digest('hex');
      db.prepare("UPDATE m365_documents SET status='uploaded', error=NULL, file_name=?, site_id=NULL, drive_id=?, item_id=?, web_url=?, sha256=?, size=?, uploaded_at=?, uploaded_by=?, updated_at=?, src_fp=?, want_fp=?, fails=0, next_attempt_at=NULL, source='auto' WHERE id=?")
        .run(name, hr.driveId, item.id, G.safeWebUrl(item.webUrl), sha, content.length, now(), h.SYS.username, now(), fp, fp, d.id);
      sysAudit(h.SYS.username, 'hr-sharepoint-saved', d.entity_id, `${d.entity} #${d.entity_id}: saved`); mark('sharepoint_hr', true);
      return 'uploaded';
    } catch (e) {
      if (e.code === 'pdf_unavailable') mark('sharepoint_hr', false, e.message);
      const code = e.code || 'failed';
      sysAudit(h.SYS.username, 'hr-sharepoint-failed', d.entity_id, `${d.entity} #${d.entity_id}: failed (${code})`);
      retryLater(d.entity, d.entity_id, d.doc_type, fp, Object.assign(e, { message: e.graph || e.code ? e.message : 'SharePoint upload failed' }));
      return 'failed';
    }
  }

  // ---------- the employee file's Microsoft 365 box ----------
  function employeeStatus(me, c, empId) {
    const hr = cfg(c), e = employee(empId); if (!e) throw fail(404, 'not found');
    const f = folderRow(e.id), docs = db.prepare(`SELECT entity, entity_id, doc_type, status, error, fails, next_attempt_at, uploaded_at FROM m365_documents WHERE entity IN (${ENTITIES.map(() => '?').join(',')})`).all(...ENTITIES)
      .filter(d => { const s = SOURCES[d.entity], r = s && s.get(d.entity_id); return r && s.emp(r) === e.id; });
    const n = st => docs.filter(d => d.status === st).length, failed = docs.filter(d => d.status === 'failed');
    const open = hrUser(me, hr);
    return { enabled: hr.enabled, configured: hr.configured, on: hr.on, library: hr.library, group: hr.group, can_open: open,
      folder: f ? { status: f.status, error: f.status === 'failed' ? f.error : null, next_attempt_at: f.status === 'failed' ? f.next_attempt_at : null, ...(open ? { web_url: f.web_url || null } : {}) } : null,
      documents: { saved: n('uploaded'), queued: n('queued') + n('uploading') + failed.filter(d => d.next_attempt_at).length, failed: failed.length,
        last_saved: docs.map(d => d.uploaded_at).filter(Boolean).sort().pop() || null },
      // what failed and why (the record and the error only: no file names)
      failures: failed.slice(0, 10).map(d => ({ kind: d.entity, id: d.entity_id, folder: d.doc_type, error: d.error, next_attempt_at: d.next_attempt_at })) };
  }
  // administrators' settings screen
  function adminStatus(c) {
    const hr = cfg(c), cnt = db.prepare(`SELECT status, COUNT(*) n FROM m365_documents WHERE entity IN (${ENTITIES.map(() => '?').join(',')}) GROUP BY status`).all(...ENTITIES).reduce((o, x) => (o[x.status] = x.n, o), {});
    const fc = db.prepare('SELECT status, COUNT(*) n FROM m365_hr_folders GROUP BY status').all().reduce((o, x) => (o[x.status] = x.n, o), {});
    return { enabled: hr.enabled, configured: hr.configured, on: hr.on, missing: hr.missing, library: hr.library, group: hr.group, members: hr.users.length,
      since: db.prepare("SELECT value FROM settings WHERE key='m365_hr_since'").get()?.value || null, library_checked: !!(checked && checked.until > Date.now()), documents: cnt, folders: fc };
  }
  async function test(c) {
    const hr = cfg(c); if (!hr.configured) throw fail(503, hr.enabled ? `The HR library is not configured (${hr.missing.join(', ')})` : 'HR saving is not switched on', 'not_configured');
    try { const name = await library(c, hr, true); mark('sharepoint_hr', true); return { ok: 1, library_name: name }; }
    catch (x) { mark('sharepoint_hr', false, x.message); throw fail(x.code === 'library_mismatch' ? 409 : 502, x.graph ? x.message : 'SharePoint could not be reached', x.code); }
  }
  // existing papers: a dry run lists each file and where it would go; executing queues them (the same queue and retry as everything else)
  function migrate(c, { execute = false, limit = 2000 } = {}) {
    const hr = cfg(c), report = { started: now(), execute, ready: hr.configured, library: hr.library, planned: 0, queued: 0, unchanged: 0, items: [] };
    const nos = new Map(db.prepare('SELECT id, name, employee_no FROM employees').all().map(e => [e.id, e]));
    for (const x of items().slice(0, Math.max(1, Math.min(20000, +limit || 2000)))) {
      const m = docRow(x.entity, x.id, x.sub);
      if (m && m.status === 'uploaded' && m.src_fp === x.fp) { report.unchanged++; continue; }
      report.planned++;
      if (report.items.length < 500) report.items.push({ kind: x.entity, id: x.id, employee_no: nos.get(x.empId)?.employee_no, target: `${hr.library}/${folderName(nos.get(x.empId))}/${x.sub}/${x.file}` });
      if (execute) report.queued += want(x);
    }
    report.finished = now();
    return report;
  }

  return { cfg, isHr, ENTITIES, scan, folders, syncOne, employeeStatus, adminStatus, test, migrate, hrUser };
};
