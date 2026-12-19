// Employee documents in SharePoint (modules/m365hr.js): one folder per employee in the separate HR library, created once and renamed with the
// employee, HR document types → sub-folders, the ERP's HR papers saved by themselves, the same queue / retry as project files, the folder link
// for the HR group only, nothing in the projects library, Teams or the logs, and a dry-run migration. Local mocks of Entra and Graph; fake
// identities and data only; no internet.
//   node --no-warnings test-m365-hr.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), http = require('http'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-m365hr-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
for (const k of Object.keys(process.env)) if (k.startsWith('M365_') || k.startsWith('AUTH_')) delete process.env[k];
process.env.TRUST_PROXY = '1'; delete process.env.SECURE_COOKIES;
process.env.M365_SYNC_NO_WORKER = '1';          // the test drives the queue itself (ctx.m365SyncTick)

const { server, ctx } = require('./server.js');
const TENANT = '11111111-2222-3333-4444-555555555555', CLIENT = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', SECRET = 'test-client-secret-NOT-REAL-hr';
const SITE = 'contoso.sharepoint.com,0f0f0f0f-1111-2222-3333-444444444444,5e5e5e5e-1111-2222-3333-444444444444';
const DRIVE = 'b!ProjectsDrive_ForTests-1', HR_DRIVE = 'b!HrDrive_ForTests-2', OTHER_DRIVE = 'b!OtherDrive_ForTests-3';
const LIB = { [DRIVE]: 'Trigon ERP Documents - Trigon Civil Projects', [HR_DRIVE]: 'Trigon ERP Documents - HR', [OTHER_DRIVE]: 'Shared Documents' };
const KEY = crypto.randomBytes(32).toString('base64'), TEAMS_SIG = 'fake-teams-signature-hr';
ctx.pdf = async html => Buffer.from(`%PDF-1.4\n% fake ${crypto.createHash('sha256').update(String(html)).digest('hex')}\n%%EOF\n`);
const FAKE_PASSPORT_NO = 'X0000001';            // an obviously fake "ID number" in a file name: must never reach a log

(async () => {
  // ---- a small fake of the Graph drive API: items with parents, folders, files with versions ----
  const mock = { items: new Map(), seq: 0, calls: [], teams: 0, mode: 'ok', tokens: new Set() };
  const kids = (drive, parent) => [...mock.items.values()].filter(i => i.drive === drive && i.parent === parent);
  const child = (drive, parent, name) => kids(drive, parent).find(i => i.name.toLowerCase() === name.toLowerCase());
  const make = (drive, parent, name, folder) => { const id = `01HRITEM${String(++mock.seq).padStart(6, '0')}`; const it = { id, drive, parent, name, folder, versions: 0, body: null }; mock.items.set(id, it); return it; };
  const pathOf = it => { const p = []; for (let x = it; x; x = x.parent ? mock.items.get(x.parent) : null) p.unshift(x.name); return p.join('/'); };
  const view = it => ({ id: it.id, name: it.name, ...(it.folder ? { folder: { childCount: 0 } } : { file: {} }), webUrl: `https://contoso.sharepoint.com/sites/hr/${pathOf(it).split('/').map(encodeURIComponent).join('/')}` });
  const ms = http.createServer((rq, rs) => { const chunks = []; rq.on('data', c => chunks.push(c)); rq.on('end', () => {
    const body = Buffer.concat(chunks), out = (code, j) => { rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(j || {})); };
    const u = new URL(rq.url, 'http://x');
    if (u.pathname === `/${TENANT}/oauth2/v2.0/token`) { const t = 'mock-app-' + crypto.randomBytes(8).toString('hex'); mock.tokens.add(t); return out(200, { token_type: 'Bearer', expires_in: 3600, access_token: t }); }
    if (u.pathname === '/teams/hook') { mock.teams++; return out(200, {}); }
    if (!u.pathname.startsWith('/v1.0/')) return out(404);
    if (!mock.tokens.has((rq.headers.authorization || '').replace(/^Bearer /, ''))) return out(401);
    const p = u.pathname.slice(5), m = rq.method; mock.calls.push({ m, p: decodeURIComponent(p) });
    if (mock.mode === '503') return out(503);
    let x;
    if ((x = /^\/drives\/([^/]+)$/.exec(p)) && m === 'GET') { const d = decodeURIComponent(x[1]); return LIB[d] ? out(200, { id: d, name: LIB[d] }) : out(404); }
    if ((x = /^\/drives\/([^/]+)\/(?:root|items\/([^/:]+))\/children$/.exec(p)) && m === 'POST') {
      const d = decodeURIComponent(x[1]), parent = x[2] ? decodeURIComponent(x[2]) : null, j = JSON.parse(body.toString() || '{}');
      if (parent && !mock.items.has(parent)) return out(404);
      if (child(d, parent, j.name)) return out(409);
      return out(201, view(make(d, parent, j.name, true)));
    }
    if ((x = /^\/drives\/([^/]+)\/(?:root|items\/([^/:]+)):\/([^:]+)$/.exec(p)) && m === 'GET') {
      const d = decodeURIComponent(x[1]), parent = x[2] ? decodeURIComponent(x[2]) : null, it = child(d, parent, decodeURIComponent(x[3]));
      return it ? out(200, view(it)) : out(404);
    }
    if ((x = /^\/drives\/([^/]+)\/items\/([^/:]+)$/.exec(p)) && m === 'PATCH') {
      const it = mock.items.get(decodeURIComponent(x[2])), j = JSON.parse(body.toString() || '{}'); if (!it) return out(404);
      if (child(it.drive, it.parent, j.name) && child(it.drive, it.parent, j.name) !== it) return out(409);
      it.name = j.name; return out(200, view(it));
    }
    // a file by path under a folder item (HR) — sub-folders on the way are made as Graph does
    if ((x = /^\/drives\/([^/]+)\/items\/([^/:]+):\/(.+):\/content$/.exec(p)) && m === 'PUT') {
      const d = decodeURIComponent(x[1]); let parent = decodeURIComponent(x[2]); if (!mock.items.has(parent)) return out(404);
      const segs = x[3].split('/').map(decodeURIComponent), file = segs.pop();
      for (const s of segs) parent = (child(d, parent, s) || make(d, parent, s, true)).id;
      const it = child(d, parent, file) || make(d, parent, file, false); it.versions++; it.body = body;
      return out(200, view(it));
    }
    // the projects library (by path from the root)
    if ((x = /^\/drives\/([^/]+)\/root:\/(.+):\/content$/.exec(p)) && m === 'PUT') {
      const d = decodeURIComponent(x[1]); let parent = null; const segs = x[2].split('/').map(decodeURIComponent), file = segs.pop();
      for (const s of segs) parent = (child(d, parent, s) || make(d, parent, s, true)).id;
      const it = child(d, parent, file) || make(d, parent, file, false); it.versions++; it.body = body;
      return out(200, view(it));
    }
    out(404);
  }); });

  server.listen(0, async () => {
    await new Promise(r => ms.listen(0, r));
    const port = server.address().port, base = `http://127.0.0.1:${port}`, mport = ms.address().port;
    let ip = 0; const xff = () => `198.51.100.${(++ip % 250) + 1}`;
    const call = async (m, u, b, ck = '') => { const r = await fetch(base + '/api/' + u, { method: m, headers: { 'Content-Type': 'application/json', cookie: ck, 'X-Forwarded-For': xff() }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
    const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${String(r.t).slice(0, 300)}`); return r.j; };
    const login = async u => { const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': xff() }, body: JSON.stringify({ username: u, password: 'secret12' }) }); assert.equal(r.status, 200, u); return 'sid=' + /sid=([a-f0-9]+)/.exec(r.headers.get('set-cookie'))[1]; };
    const db = ctx.db, q = (sql, ...a) => db.prepare(sql).all(...a);
    const tick = () => ctx.m365SyncTick({ force: true });
    const pdf = s => `data:application/pdf;base64,` + Buffer.from('%PDF-1.4 ' + s).toString('base64');
    const today = ctx.today();
    const hrFiles = () => [...mock.items.values()].filter(i => i.drive === HR_DRIVE && !i.folder).map(pathOf).sort();
    const hrFolders = () => [...mock.items.values()].filter(i => i.drive === HR_DRIVE && i.folder);
    const SUBS = ['01 Identity', '02 Contracts', '03 Medical & Insurance', '04 Leave', '05 Payroll', '06 Letters', '07 Disciplinary', '08 Training & HSE', '09 Offboarding', '99 Other'];

    try {
      ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Test Co' }));
      const admin = await login('admin');
      for (const [u, role] of [['hrboss', 'hr'], ['hrclerk', 'hr'], ['acc', 'accountant'], ['viewer', 'viewer']]) ok(await call('POST', 'users', { username: u, password: 'secret12', role }, admin));
      const cl = ok(await call('POST', 'parties', { type: 'client', name: 'Client One' }, admin)).id;
      const P1 = ok(await call('POST', 'projects', { name: 'Villa', code: 'P-101', client_id: cl, status: 'active' }, admin)).id;
      ok(await call('PUT', 'settings', { trn: '100123456700003' }, admin));
      ok(await call('POST', 'invoices', { project_id: P1, items: [{ description: 'Works', qty: 1, rate: 1000 }] }, admin));
      const E1 = ok(await call('POST', 'employees', { name: 'Test Person One', person_code: '10000000000001', basic: 1000, join_date: '2025-01-01' }, admin)).id;
      assert.equal(q('SELECT employee_no FROM employees WHERE id=?', E1)[0].employee_no, 'T001');

      // ---- configuration: the HR library must be its own library, and its name must match ----
      Object.assign(process.env, { M365_ENABLED: '1', M365_TENANT_ID: TENANT, M365_CLIENT_ID: CLIENT, M365_CLIENT_SECRET: SECRET, M365_ENCRYPTION_KEY: KEY, M365_REDIRECT_URI: `${base}/auth/microsoft/callback`,
        M365_LOGIN_BASE: `http://127.0.0.1:${mport}`, M365_GRAPH_BASE: `http://127.0.0.1:${mport}/v1.0`, M365_GRAPH_TIMEOUT_MS: '3000',
        M365_SHAREPOINT_ENABLED: '1', M365_SHAREPOINT_SITE_ID: SITE, M365_SHAREPOINT_DRIVE_ID: DRIVE,
        M365_TEAMS_WEBHOOK_URL: `http://127.0.0.1:${mport}/teams/hook?sig=${TEAMS_SIG}`, M365_TEAMS_EXTRA_HOSTS: '127.0.0.1',
        M365_HR_ENABLED: '1', M365_HR_DRIVE_ID: DRIVE, M365_HR_USERS: 'hrboss' });
      let st = ok(await call('GET', 'm365/integrations', undefined, admin)).hr;
      assert.equal(st.configured, false); assert.ok(st.missing.some(x => /not the projects library/.test(x)), 'the projects library is refused as the HR library: ' + JSON.stringify(st.missing));
      assert.equal(st.library, 'Trigon ERP Documents - HR'); assert.equal(st.group, 'TRIGON HR');
      await tick();
      assert.equal(hrFolders().length + [...mock.items.values()].filter(i => /T001/.test(i.name)).length, 0, 'nothing is made for an employee while the HR library is the projects one');
      process.env.M365_HR_DRIVE_ID = OTHER_DRIVE;               // a library with another name
      let r = await call('POST', 'm365/hr/test', {}, admin); assert.equal(r.s, 409); assert.equal(r.j.code, 'library_mismatch');
      await tick();
      assert.equal([...mock.items.values()].filter(i => i.drive === OTHER_DRIVE).length, 0, 'nothing is written into a library whose name is not the HR library');
      assert.equal(q('SELECT status FROM m365_hr_folders WHERE employee_id=?', E1)[0].status, 'failed');
      process.env.M365_HR_DRIVE_ID = HR_DRIVE;
      assert.equal(ok(await call('POST', 'm365/hr/test', {}, admin)).library_name, 'Trigon ERP Documents - HR');
      // the names come from the settings, not the code
      process.env.M365_HR_LIBRARY = 'Staff Files'; process.env.M365_HR_GROUP = 'HR TEAM';
      st = ok(await call('GET', 'm365/integrations', undefined, admin)).hr; assert.equal(st.library, 'Staff Files'); assert.equal(st.group, 'HR TEAM');
      r = await call('POST', 'm365/hr/test', {}, admin); assert.equal(r.j.code, 'library_mismatch', 'the configured library name is checked');
      delete process.env.M365_HR_LIBRARY; delete process.env.M365_HR_GROUP;
      ok(await call('POST', 'm365/hr/test', {}, admin));
      console.log('✔ the HR library: never the projects library, its name must match M365_HR_LIBRARY (checked before anything is written); names from settings');

      // ---- the employee folder and its sub-folders, created once ----
      db.prepare("UPDATE m365_hr_folders SET next_attempt_at=NULL").run();
      await tick();
      let top = hrFolders().filter(i => !i.parent);
      assert.deepEqual(top.map(i => i.name), ['T001 - Test Person One']);
      assert.deepEqual(kids(HR_DRIVE, top[0].id).map(i => i.name).sort(), SUBS);
      const f1 = q('SELECT * FROM m365_hr_folders WHERE employee_id=?', E1)[0]; assert.equal(f1.status, 'ready'); assert.equal(f1.item_id, top[0].id);
      const nFolders = hrFolders().length;
      await tick(); await tick();
      assert.equal(hrFolders().length, nFolders, 'running again makes nothing new');
      // even when the ERP forgot what it made (row lost): the folders already there are taken over, never doubled
      db.prepare('DELETE FROM m365_hr_folders').run();
      await tick();
      assert.equal(hrFolders().length, nFolders, 'no second folder or sub-folder'); assert.equal(q('SELECT item_id FROM m365_hr_folders WHERE employee_id=?', E1)[0].item_id, top[0].id);
      // a new employee gets a folder by itself
      const E2 = ok(await call('POST', 'employees', { name: 'Test Person Two', person_code: '10000000000002', basic: 1000 }, admin)).id;
      await tick();
      assert.ok(hrFolders().some(i => !i.parent && i.name === 'T002 - Test Person Two'), 'new employee → folder');
      console.log('✔ "T001 - <name>" with the 10 sub-folders, made automatically for each employee, and only once (also when repeated or when the ERP lost its note)');

      // ---- attachments go to their sub-folder by type; no type → 99 Other; same name → a new version ----
      const up = (name, doc_type, extra = {}) => call('POST', 'documents', { entity: 'employee', entity_id: E1, name, doc_type, data: pdf(name), ...extra }, admin);
      const dPass = ok(await up(`passport-${FAKE_PASSPORT_NO}.pdf`, 'passport', { category: 'Passport', expiry_date: '2030-01-01' })).id;
      const dNone = ok(await up('misc-note.pdf', '')).id;
      const dOdd = ok(await up('odd.pdf', 'drawing')).id;          // a projects type on an employee → Other
      assert.equal(q('SELECT doc_type FROM documents WHERE id=?', dOdd)[0].doc_type, 'other');
      assert.equal(q('SELECT doc_type FROM documents WHERE id=?', dNone)[0].doc_type, null);
      const dMed = ok(await up('medical.pdf', 'medical')).id;
      await tick();
      const F = 'T001 - Test Person One';
      let files = hrFiles();
      assert.ok(files.includes(`${F}/01 Identity/T001 - Passport - ${today}.pdf`), 'passport → 01 Identity: ' + JSON.stringify(files));
      assert.ok(files.includes(`${F}/99 Other/T001 - Other - ${today}.pdf`), 'no type → 99 Other');
      assert.ok(files.includes(`${F}/03 Medical & Insurance/T001 - Medical - ${today}.pdf`));
      for (const id of [dPass, dNone, dOdd, dMed]) assert.equal(q("SELECT status FROM m365_documents WHERE entity='hr_doc' AND entity_id=?", id)[0].status, 'uploaded', 'saved: ' + id);
      // two attachments with the same type and day (misc-note, odd: both "Other") are two files, not two versions of one
      const item = f => [...mock.items.values()].find(i => pathOf(i) === f), body = i => Buffer.from(i.body).toString();
      const other = item(`${F}/99 Other/T001 - Other - ${today}.pdf`), other2 = item(`${F}/99 Other/T001 - Other - ${today} (${dOdd}).pdf`);
      assert.ok(other && other2, 'each attachment is its own file: ' + JSON.stringify(files));
      assert.equal(other.versions, 1); assert.equal(other2.versions, 1);
      assert.ok(body(other).includes('misc-note.pdf') && body(other2).includes('odd.pdf'), 'the first keeps the name, the other adds its document number');
      // a third one later: the earlier two keep their names and files; the new one is a file of its own
      const dThird = ok(await up('third.pdf', 'other')).id; await tick(); files = hrFiles();
      assert.ok(files.includes(`${F}/99 Other/T001 - Other - ${today} (${dThird}).pdf`), JSON.stringify(files));
      assert.equal(files.filter(f => f.includes('/99 Other/')).length, 3);
      assert.ok(body(item(`${F}/99 Other/T001 - Other - ${today}.pdf`)).includes('misc-note.pdf'));
      assert.equal(item(`${F}/01 Identity/T001 - Passport - ${today}.pdf`).versions, 1, 'a file alone on its day is not uploaded again');
      // files saved under the old shared name are saved again under their own (the fingerprint of a shared name changes)
      db.prepare("UPDATE m365_documents SET src_fp='old-shared-name', want_fp='old-shared-name' WHERE entity='hr_doc' AND entity_id IN (?,?)").run(dOdd, dThird);
      await tick();
      for (const id of [dOdd, dThird]) assert.equal(q("SELECT status FROM m365_documents WHERE entity='hr_doc' AND entity_id=?", id)[0].status, 'uploaded', 'saved again: ' + id);
      assert.equal(item(`${F}/99 Other/T001 - Other - ${today} (${dOdd}).pdf`).versions, 2, 'saved again under its own name');
      // the expiry date stays in the ERP (alerts keep working)
      assert.equal(q('SELECT expiry_date FROM documents WHERE id=?', dPass)[0].expiry_date, '2030-01-01');
      console.log('✔ Passport → 01 Identity, no type → 99 Other, "T001 - Passport - <date>.pdf"; same type and day → "… (<doc no>).pdf", each its own file; expiry stays in the ERP');

      // ---- every kind of employee paper is in the list, in the same keys on the server and in the browser ----
      const { HR_DOC_TYPES, HR_DOC_TYPE_KEYS, hrTarget } = require('./lib/hrdocs');
      const opsJs = fs.readFileSync(path.join(__dirname, 'public', 'ops.js'), 'utf8'), hrKinds = opsJs.slice(opsJs.indexOf('const HR_KINDS'), opsJs.indexOf('const kindsOf'));
      assert.deepEqual([...hrKinds.matchAll(/\['([a-z_]+)', '/g)].map(m => m[1]), HR_DOC_TYPE_KEYS, 'the browser list (public/ops.js) has the server keys, in order');
      for (const k of ['passport', 'residence_visa', 'emirates_id', 'labour_card', 'entry_permit', 'driving_licence', 'offer_letter', 'mohre_contract', 'internal_contract', 'cv', 'education_certificate',
        'good_conduct', 'medical', 'insurance', 'iloe', 'leave', 'payslip', 'employment_certificate', 'experience_certificate', 'warning', 'disciplinary', 'training', 'hse', 'resignation', 'termination',
        'visa_cancellation', 'clearance', 'final_settlement', 'other']) assert.ok(HR_DOC_TYPES[k], 'type in the list: ' + k);
      // keys already stored on attachments keep their folder (their SharePoint copies stay where they are)
      for (const [k, f] of [['passport', '01 Identity'], ['residence_visa', '01 Identity'], ['emirates_id', '01 Identity'], ['offer_letter', '02 Contracts'], ['internal_contract', '02 Contracts'],
        ['mohre_contract', '02 Contracts'], ['medical', '03 Medical & Insurance'], ['warning', '07 Disciplinary'], ['other', '99 Other']]) assert.equal(hrTarget(k)[0], f, k);
      const dEid = ok(await up('eid.pdf', 'emirates_id')).id, dGc = ok(await up('gc.pdf', 'good_conduct')).id, dIloe = ok(await up('iloe.pdf', 'iloe')).id;
      assert.deepEqual([dEid, dGc, dIloe].map(id => q('SELECT doc_type FROM documents WHERE id=?', id)[0].doc_type), ['emirates_id', 'good_conduct', 'iloe'], 'the new types are kept, not turned into "other"');
      await tick(); files = hrFiles();
      assert.ok(files.includes(`${F}/01 Identity/T001 - Emirates ID - ${today}.pdf`), 'Emirates ID → 01 Identity: ' + JSON.stringify(files));
      assert.ok(files.includes(`${F}/02 Contracts/T001 - Good Conduct Certificate - ${today}.pdf`), 'good conduct → 02 Contracts');
      assert.ok(files.includes(`${F}/03 Medical & Insurance/T001 - ILOE - ${today}.pdf`), 'ILOE → 03 Medical & Insurance');
      console.log('✔ every employee paper type (identity, contracts, certificates, insurance, letters, disciplinary, offboarding) is offered, with the same keys on the server and in the browser');

      // ---- every kind of employee paper is in the list, in the same keys on the server and in the browser ----
      const { HR_DOC_TYPES, HR_DOC_TYPE_KEYS, hrTarget } = require('./lib/hrdocs');
      const opsJs = fs.readFileSync(path.join(__dirname, 'public', 'ops.js'), 'utf8'), hrKinds = opsJs.slice(opsJs.indexOf('const HR_KINDS'), opsJs.indexOf('const kindsOf'));
      assert.deepEqual([...hrKinds.matchAll(/\['([a-z_]+)', '/g)].map(m => m[1]), HR_DOC_TYPE_KEYS, 'the browser list (public/ops.js) has the server keys, in order');
      for (const k of ['passport', 'residence_visa', 'emirates_id', 'labour_card', 'entry_permit', 'driving_licence', 'offer_letter', 'mohre_contract', 'internal_contract', 'cv', 'education_certificate',
        'good_conduct', 'medical', 'insurance', 'iloe', 'leave', 'payslip', 'employment_certificate', 'experience_certificate', 'warning', 'disciplinary', 'training', 'hse', 'resignation', 'termination',
        'visa_cancellation', 'clearance', 'final_settlement', 'other']) assert.ok(HR_DOC_TYPES[k], 'type in the list: ' + k);
      // keys already stored on attachments keep their folder (their SharePoint copies stay where they are)
      for (const [k, f] of [['passport', '01 Identity'], ['residence_visa', '01 Identity'], ['emirates_id', '01 Identity'], ['offer_letter', '02 Contracts'], ['internal_contract', '02 Contracts'],
        ['mohre_contract', '02 Contracts'], ['medical', '03 Medical & Insurance'], ['warning', '07 Disciplinary'], ['other', '99 Other']]) assert.equal(hrTarget(k)[0], f, k);
      const dEid = ok(await up('eid.pdf', 'emirates_id')).id, dGc = ok(await up('gc.pdf', 'good_conduct')).id, dIloe = ok(await up('iloe.pdf', 'iloe')).id;
      assert.deepEqual([dEid, dGc, dIloe].map(id => q('SELECT doc_type FROM documents WHERE id=?', id)[0].doc_type), ['emirates_id', 'good_conduct', 'iloe'], 'the new types are kept, not turned into "other"');
      await tick(); files = hrFiles();
      assert.ok(files.includes(`${F}/01 Identity/T001 - Emirates ID - ${today}.pdf`), 'Emirates ID → 01 Identity: ' + JSON.stringify(files));
      assert.ok(files.includes(`${F}/02 Contracts/T001 - Good Conduct Certificate - ${today}.pdf`), 'good conduct → 02 Contracts');
      assert.ok(files.includes(`${F}/03 Medical & Insurance/T001 - ILOE - ${today}.pdf`), 'ILOE → 03 Medical & Insurance');
      console.log('✔ every employee paper type (identity, contracts, certificates, insurance, letters, disciplinary, offboarding) is offered, with the same keys on the server and in the browser');

      // ---- the ERP's HR papers: payslip (final payroll), letters, approved leave, final settlement ----
      const month = today.slice(0, 7);
      const pay = Number(db.prepare("INSERT INTO payroll(month, employee_id, gross, net, status) VALUES(?,?,1000,1000,'final')").run(month, E1).lastInsertRowid);
      db.prepare("INSERT INTO payroll(month, employee_id, gross, net, status) VALUES(?,?,900,900,'draft')").run(month, E2);   // a draft payslip: not saved
      const let1 = Number(db.prepare("INSERT INTO letters(number, type, employee_id, date, created_by) VALUES('HR/L/0001','salary_certificate',?,?,'admin')").run(E1, today).lastInsertRowid);
      const lv = Number(db.prepare("INSERT INTO leave_requests(employee_id,type,start_date,end_date,days,status,decided_by,decided_at,created) VALUES(?,'annual','2030-02-01','2030-02-05',5,'approved','admin',?,?)").run(E1, today, today).lastInsertRowid);
      db.prepare("INSERT INTO leave_requests(employee_id,type,start_date,end_date,days,status,created) VALUES(?,'annual','2030-03-01','2030-03-02',2,'pending',?)").run(E1, today);   // pending: not saved
      const eos = Number(db.prepare('INSERT INTO eos_settlements(employee_id,date,provision,gratuity,created) VALUES(?,?,0,0,?)').run(E2, today, today).lastInsertRowid);
      await tick(); await tick();
      files = hrFiles();
      assert.ok(files.includes(`${F}/05 Payroll/T001 - Payslip - ${month}.pdf`), 'payslip: ' + JSON.stringify(files));
      assert.ok(files.includes(`${F}/06 Letters/T001 - Salary Certificate - ${today}.pdf`), 'salary certificate');
      assert.ok(files.includes(`${F}/04 Leave/T001 - Leave - 2030-02-01.pdf`), 'approved leave');
      assert.ok(files.includes(`T002 - Test Person Two/09 Offboarding/T002 - Final Settlement - ${today}.pdf`), 'final settlement');
      assert.ok(!files.some(f => /T002 - Payslip/.test(f)), 'a draft payslip is not saved');
      assert.equal(files.filter(f => /04 Leave/.test(f)).length, 1, 'a pending leave is not saved');
      for (const [e, id] of [['hr_payslip', pay], ['hr_letter', let1], ['hr_leave', lv], ['hr_final', eos]]) assert.equal(q('SELECT status FROM m365_documents WHERE entity=? AND entity_id=?', e, id)[0].status, 'uploaded', e);
      console.log('✔ final payslip → 05 Payroll, letter → 06 Letters, approved leave → 04 Leave, final settlement → 09 Offboarding; drafts / pending never');

      // ---- renaming the employee renames the folder; no new folder ----
      const before = hrFolders().length, id1 = top[0].id;
      ok(await call('PUT', 'employees/' + E1, { name: 'Test Person Renamed' }, admin));
      await tick();
      top = hrFolders().filter(i => !i.parent && /^T001/.test(i.name));
      assert.deepEqual(top.map(i => [i.id, i.name]), [[id1, 'T001 - Test Person Renamed']], 'the same folder, renamed');
      assert.equal(hrFolders().length, before, 'no new folder');
      ok(await up('contract.pdf', 'mohre_contract')); await tick();
      assert.ok(hrFiles().includes(`T001 - Test Person Renamed/02 Contracts/T001 - MOHRE Contract - ${today}.pdf`), 'new files go into the renamed folder');
      assert.ok(hrFiles().includes(`T001 - Test Person Renamed/01 Identity/T001 - Passport - ${today}.pdf`), 'the files already there moved with it');
      assert.ok(q("SELECT 1 FROM audit_log WHERE action='hr-folder-renamed'").length);
      console.log('✔ renaming the employee renames the same folder (by its item ID); nothing new is made');

      // ---- nothing of an employee in the projects library, Teams or the logs ----
      const projPaths = [...mock.items.values()].filter(i => i.drive === DRIVE).map(pathOf);
      assert.ok(projPaths.some(p => /Invoices/.test(p)), 'the projects library still gets project papers: ' + JSON.stringify(projPaths));
      assert.ok(!projPaths.some(p => /T00\d|Person|Passport|Payslip|Leave|Settlement|Identity/.test(p)), 'no employee file in the projects library: ' + JSON.stringify(projPaths));
      assert.ok(!mock.calls.some(c => c.p.includes(DRIVE) && /T00\d|Identity|Payroll/.test(c.p)), 'no employee request against the projects library');
      assert.equal(mock.teams, 0, 'no Teams message about employee documents');
      const logs = JSON.stringify([q('SELECT * FROM audit_log'), q("SELECT entity, entity_id, error FROM m365_documents WHERE entity LIKE 'hr_%'")]);
      assert.ok(!logs.includes(FAKE_PASSPORT_NO), 'no file name with an ID number in the logs');
      assert.ok(q("SELECT 1 FROM audit_log WHERE action='hr-sharepoint-saved' AND detail LIKE 'hr_doc #%: saved'").length, 'the log keeps the record number and the result');
      console.log('✔ no employee file in the projects library; no Teams message; the logs keep only the record number and the result');

      // ---- the employee file's box: Open folder for the HR group only ----
      const boss = ok(await call('GET', `m365/hr/employee/${E1}`, undefined, await login('hrboss')));
      assert.equal(boss.can_open, true); assert.ok(/^https:\/\/contoso\.sharepoint\.com\//.test(boss.folder.web_url)); assert.equal(boss.folder.status, 'ready');
      assert.ok(boss.documents.saved >= 7, JSON.stringify(boss.documents));
      for (const u of ['hrclerk', 'acc', 'admin']) {
        const x = ok(await call('GET', `m365/hr/employee/${E1}`, undefined, u === 'admin' ? admin : await login(u)), u);
        assert.equal(x.can_open, false, u + ' is not in the HR group'); assert.ok(!('web_url' in x.folder), u + ' gets no folder link');
      }
      assert.equal((await call('GET', `m365/hr/employee/${E1}`, undefined, await login('viewer'))).s, 403);
      console.log('✔ the Microsoft 365 box: the folder link only for the HR group (M365_HR_USERS); others see the status only; viewers nothing');

      // ---- Microsoft down: nothing lost, saved when it is back ----
      mock.mode = '503';
      const dVisa = ok(await up('visa.pdf', 'residence_visa')).id;
      await tick();
      let d = q("SELECT * FROM m365_documents WHERE entity='hr_doc' AND entity_id=?", dVisa)[0];
      assert.equal(d.status, 'failed'); assert.ok(d.next_attempt_at, 'waiting to try again'); assert.ok(/unavailable/i.test(d.error));
      const box = ok(await call('GET', `m365/hr/employee/${E1}`, undefined, admin));
      assert.equal(box.documents.failed, 1); assert.ok(/unavailable/i.test(box.failures[0].error)); assert.equal(box.failures[0].folder, '01 Identity'); assert.ok(!JSON.stringify(box.failures).includes('visa.pdf'));
      const sync = ok(await call('GET', 'm365/sync', undefined, admin));
      assert.ok(sync.failures.filter(f => f.entity === 'hr_doc').every(f => f.file_name === null), 'the failure list shows no employee file name');
      assert.equal(q('SELECT COUNT(*) n FROM documents WHERE id=?', dVisa)[0].n, 1, 'the ERP keeps the document');
      mock.mode = 'ok';
      db.prepare("UPDATE m365_documents SET next_attempt_at=? WHERE entity='hr_doc' AND entity_id=?").run(new Date(Date.now() - 1000).toISOString(), dVisa);
      await tick();
      assert.equal(q("SELECT status FROM m365_documents WHERE entity='hr_doc' AND entity_id=?", dVisa)[0].status, 'uploaded');
      assert.ok(hrFiles().includes(`T001 - Test Person Renamed/01 Identity/T001 - Residence Visa - ${today}.pdf`));
      console.log('✔ Microsoft 365 down: the file waits in the queue (status and reason in the employee file) and is saved when it is back');

      // ---- existing papers: dry run lists, uploads nothing; the separate button queues them ----
      const old = ok(await up('old-labour-card.pdf', 'labour_card')).id;
      db.prepare("UPDATE documents SET created='2020-05-01' WHERE id=?").run(old);
      db.prepare("DELETE FROM m365_documents WHERE entity='hr_doc' AND entity_id=?").run(old);
      await tick();
      assert.equal(q("SELECT COUNT(*) n FROM m365_documents WHERE entity='hr_doc' AND entity_id=?", old)[0].n, 0, 'papers dated before HR saving started are not saved by themselves');
      const n0 = mock.calls.length, files0 = hrFiles().length;
      const plan = ok(await call('POST', 'm365/hr/migrate', { execute: false }, admin));
      assert.equal(plan.execute, false); assert.equal(plan.planned, 1, JSON.stringify(plan));
      assert.deepEqual(plan.items[0], { kind: 'hr_doc', id: old, employee_no: 'T001', target: 'Trigon ERP Documents - HR/T001 - Test Person Renamed/01 Identity/T001 - Labour Card - 2020-05-01.pdf' });
      assert.equal(mock.calls.length, n0, 'the dry run sends nothing to Microsoft'); assert.equal(hrFiles().length, files0);
      assert.equal(q("SELECT COUNT(*) n FROM m365_documents WHERE entity='hr_doc' AND entity_id=?", old)[0].n, 0, 'the dry run queues nothing');
      assert.equal((await call('POST', 'm365/hr/migrate', { execute: true }, await login('hrboss'))).s, 403, 'administrators only');
      const run = ok(await call('POST', 'm365/hr/migrate', { execute: true }, admin)); assert.equal(run.queued, 1);
      for (let i = 0; i < 100 && (await tick()).skipped === 'busy'; i++) await new Promise(ok => setTimeout(ok, 50));   // the run it started itself may still be going
      await tick();
      assert.ok(hrFiles().includes('T001 - Test Person Renamed/01 Identity/T001 - Labour Card - 2020-05-01.pdf'));
      assert.equal(ok(await call('POST', 'm365/hr/migrate', {}, admin)).planned, 0, 'nothing left to move');
      console.log('✔ migration: the dry run lists each file and its place and uploads nothing; "Run the migration" (administrators) queues them');

      assert.equal(mock.teams, 0, 'still no Teams message');
      const all = JSON.stringify([q('SELECT * FROM m365_documents'), q('SELECT * FROM m365_hr_folders'), q("SELECT * FROM audit_log WHERE tbl='m365'")]);
      for (const s of [SECRET, KEY, ...mock.tokens]) assert.ok(!all.includes(s), 'no secret or token stored');
      console.log('\nM365 HR DOCUMENTS TESTS PASSED');
      server.close(); ms.close(); process.exit(0);
    } catch (e) { console.error(e); server.close(); ms.close(); process.exit(1); }
  });
})();
