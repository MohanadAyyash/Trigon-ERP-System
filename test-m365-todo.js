// Microsoft To Do ↔ ERP tasks (modules/m365todo.js): two-way sync of each user's own tasks with one To Do list.
//   node --no-warnings test-m365-todo.js
// A local mock of Microsoft Graph's To Do API (lists, tasks, paging, PATCH / DELETE); the Microsoft links are seeded directly
// (encrypted like modules/microsoft365.js does, tokens far from expiry). Fake identities and data only; no internet.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), http = require('http'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-m365todo-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
for (const k of Object.keys(process.env)) if (k.startsWith('M365_') || k.startsWith('AUTH_')) delete process.env[k];
process.env.TRUST_PROXY = '1'; delete process.env.SECURE_COOKIES;
process.env.M365_SYNC_NO_WORKER = '1'; process.env.M365_TODO_NO_WORKER = '1';   // the test drives the sync itself

const { server, ctx } = require('./server.js');
const { DatabaseSync } = require('node:sqlite');
const TENANT = '11111111-2222-3333-4444-555555555555', CLIENT = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', SECRET = 'test-client-secret-NOT-REAL-todo';
const KEYBUF = crypto.randomBytes(32), KEY = KEYBUF.toString('base64');
const seal = text => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEYBUF, iv), ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]); return ['v1', iv, c.getAuthTag(), ct].map((b, i) => i ? Buffer.from(b).toString('base64url') : b).join('.'); };

(async () => {
  // ---- mock Graph: per access token one mailbox with To Do lists ----
  const mock = { boxes: new Map(), prefer: [], page: 100, foreignNext: false, fail: null, calls: [] };
  const box = tok => { if (!mock.boxes.has(tok)) mock.boxes.set(tok, { lists: new Map() }); return mock.boxes.get(tok); };
  let seq = 0; const newId = p => `${p}AAMkAD${crypto.randomBytes(9).toString('base64url')}${++seq}=`;
  const ms = http.createServer((rq, rs) => { const chunks = []; rq.on('data', c => chunks.push(c)); rq.on('end', () => {
    const body = Buffer.concat(chunks).toString(), out = (code, j) => { rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(j === undefined ? '' : JSON.stringify(j)); };
    const u = new URL(rq.url, 'http://x'), tok = (rq.headers.authorization || '').replace(/^Bearer /, '');
    if (!tok.startsWith('mock-access-')) return out(401, {});
    if (!u.pathname.startsWith('/v1.0/me/todo/')) return out(404, {});
    mock.prefer.push(rq.headers.prefer || ''); mock.calls.push(`${rq.method} ${u.pathname}`);
    if (mock.fail) return out(mock.fail, {});
    const b = box(tok), p = u.pathname.slice('/v1.0/me/todo'.length).split('/').map(decodeURIComponent);   // ['', 'lists', id, 'tasks', id]
    const now = () => new Date(Date.now() + (mock.skew || 0)).toISOString();
    if (p.length === 2 && rq.method === 'GET') return out(200, { value: [...b.lists.values()].map(l => ({ id: l.id, displayName: l.displayName, wellknownListName: l.wk || 'none' })) });
    if (p.length === 2 && rq.method === 'POST') { const j = JSON.parse(body); const l = { id: newId('L'), displayName: j.displayName, tasks: new Map() }; b.lists.set(l.id, l); return out(201, { id: l.id, displayName: l.displayName }); }
    const l = b.lists.get(p[2]); if (!l) return out(404, {});
    if (p.length === 3 && rq.method === 'GET') return out(200, { id: l.id, displayName: l.displayName });
    if (p.length === 4 && rq.method === 'GET') {
      const all = [...l.tasks.values()], skip = +(u.searchParams.get('$skip') || 0), top = mock.page, pageItems = all.slice(skip, skip + top);
      const more = skip + top < all.length, port = ms.address().port;
      return out(200, { value: pageItems, ...(more ? { '@odata.nextLink': mock.foreignNext ? `http://evil.example.test/v1.0/me/todo/lists/${encodeURIComponent(l.id)}/tasks?$skip=${skip + top}` : `http://127.0.0.1:${port}/v1.0/me/todo/lists/${encodeURIComponent(l.id)}/tasks?$top=${top}&$skip=${skip + top}` } : {}) });
    }
    if (p.length === 4 && rq.method === 'POST') { const j = JSON.parse(body); const t = { id: newId('T'), status: 'notStarted', importance: 'normal', body: { content: '', contentType: 'text' }, ...j, lastModifiedDateTime: now() }; l.tasks.set(t.id, t); return out(201, t); }
    const t = l.tasks.get(p[4]); if (!t) return out(404, {});
    if (p.length === 5 && rq.method === 'PATCH') { Object.assign(t, JSON.parse(body), { lastModifiedDateTime: now() }); return out(200, t); }
    if (p.length === 5 && rq.method === 'DELETE') { l.tasks.delete(t.id); rs.writeHead(204); return rs.end(); }
    out(404, {});
  }); });

  server.listen(0, async () => {
    await new Promise(r => ms.listen(0, r));
    const port = server.address().port, base = `http://127.0.0.1:${port}`, mport = ms.address().port;
    let ip = 0; const xff = () => `198.51.100.${(++ip % 250) + 1}`;
    const call = async (m, u, b, ck = '') => { const r = await fetch(base + '/api/' + u, { method: m, headers: { 'Content-Type': 'application/json', cookie: ck, 'X-Forwarded-For': xff() }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
    const ok = (r, l) => { assert.equal(r.s, 200, `${l || ''} → ${r.s} ${String(r.t).slice(0, 300)}`); return r.j; };
    const login = async u => { const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': xff() }, body: JSON.stringify({ username: u, password: 'secret12' }) }); assert.equal(r.status, 200, u); return 'sid=' + /sid=([a-f0-9]+)/.exec(r.headers.get('set-cookie'))[1]; };
    const dbFile = path.join(process.env.DATA_DIR, 'erp.db');
    const q = (sql, ...a) => { const d = new DatabaseSync(dbFile, { readOnly: true }); try { return d.prepare(sql).all(...a); } finally { d.close(); } };
    const exec = (sql, ...a) => { const d = new DatabaseSync(dbFile); try { return d.prepare(sql).run(...a); } finally { d.close(); } };
    const uid = n => q('SELECT id FROM users WHERE username=?', n)[0].id;
    const linkMs = (name, scopes) => {                                   // what a finished Microsoft link leaves in the database
      const ts = new Date().toISOString();
      exec(`INSERT INTO m365_connections(user_id,tenant_id,microsoft_user_id,email,display_name,access_token_encrypted,refresh_token_encrypted,expires_at,created_at,updated_at,scopes) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        uid(name), TENANT, crypto.randomUUID(), `${name}@example.test`, 'Fake User', seal(`mock-access-${name}`), seal(`mock-refresh-${name}`), new Date(Date.now() + 864e5).toISOString(), ts, ts, scopes);
    };
    const list = name => { const l = [...box(`mock-access-${name}`).lists.values()][0]; return l; };
    const todoTasks = name => [...list(name).tasks.values()];
    const byTitle = (name, title) => todoTasks(name).find(t => t.title === title);
    const task = id => q('SELECT * FROM tasks WHERE id=?', id)[0];
    const sync = async ck => ok(await call('POST', 'm365/todo/sync', {}, ck), 'sync').stats;
    const later = () => new Promise(r => setTimeout(r, 15));
    const todoEdit = async (name, t, fields) => { await later(); Object.assign(t, fields, { lastModifiedDateTime: new Date().toISOString() }); };

    try {
      ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Test Co' }));
      const admin = await login('admin');
      const empId = ok(await call('POST', 'employees', { name: 'Test Worker', basic_salary: 1000 }, admin)).id;
      for (const [u, role] of [['eng', 'site_engineer'], ['emp', 'employee'], ['old', 'manager']]) ok(await call('POST', 'users', { username: u, password: 'secret12', role, ...(role === 'employee' ? { employee_id: empId } : {}) }, admin));
      const P1 = ok(await call('POST', 'projects', { name: 'Villa', code: 'PRJ-101', status: 'active' }, admin)).id;
      const P2 = ok(await call('POST', 'projects', { name: 'Tower', code: 'PRJ-202', status: 'active' }, admin)).id;
      ok(await call('PUT', 'users/' + uid('eng'), { projects: [P1] }, admin));
      const ck = { eng: await login('eng'), emp: await login('emp'), old: await login('old') };

      // ---- off by default; Microsoft 365 must be configured; the link asks Tasks.ReadWrite only when the sync is on ----
      assert.equal(ok(await call('GET', 'm365/todo', null, admin)).enabled, false);
      assert.equal((await call('POST', 'm365/todo/sync', {}, admin)).s, 503, 'switched off → 503');
      Object.assign(process.env, { M365_ENABLED: '1', M365_TENANT_ID: TENANT, M365_CLIENT_ID: CLIENT, M365_CLIENT_SECRET: SECRET, M365_ENCRYPTION_KEY: KEY, M365_REDIRECT_URI: `${base}/auth/microsoft/callback`,
        M365_LOGIN_BASE: `http://127.0.0.1:${mport}`, M365_GRAPH_BASE: `http://127.0.0.1:${mport}/v1.0`, M365_GRAPH_TIMEOUT_MS: '3000' });
      assert.ok(!ok(await call('GET', 'm365/status', null, admin)).scopes.includes('Tasks.ReadWrite'), 'sync off: no To Do permission asked');
      process.env.M365_TODO_ENABLED = '1';
      assert.ok(ok(await call('GET', 'm365/status', null, admin)).scopes.includes('Tasks.ReadWrite'), 'sync on: the link asks Tasks.ReadWrite');

      // ---- a link without Tasks.ReadWrite (made before the sync was switched on) must be renewed first ----
      assert.equal((await call('POST', 'm365/todo/connect', { new_list: 'Trigon ERP' }, admin)).j.code, 'not_linked');
      linkMs('old', 'openid profile email offline_access User.Read');
      { const s = ok(await call('GET', 'm365/todo', null, ck.old)); assert.equal(s.needs_reconnect, true); const r = await call('POST', 'm365/todo/connect', { new_list: 'X' }, ck.old); assert.equal(r.s, 409); assert.equal(r.j.code, 'consent_required'); }
      for (const n of ['admin', 'eng', 'emp']) linkMs(n, 'openid profile email offline_access User.Read Tasks.ReadWrite');

      // ---- ERP tasks before linking: only the user's own OPEN tasks go to To Do ----
      const tOpen = ok(await call('POST', 'tasks', { title: 'Submit shop drawings', description: 'Rev B', due_date: '2026-12-20', project_id: P1 }, admin)).id;   // own (created, nobody assigned)
      const tDone = ok(await call('POST', 'tasks', { title: 'Old finished job', status: 'done' }, admin)).id;
      const tEng = ok(await call('POST', 'tasks', { title: 'Check rebar', assignee_user_id: uid('eng') }, admin)).id;      // eng's, not admin's
      const tEmp = ok(await call('POST', 'tasks', { title: 'Clean site office', assignee_user_id: uid('emp') }, admin)).id;
      assert.equal((await call('POST', 'm365/todo/connect', { list_id: '../../me/sendMail' }, admin)).s, 400, 'list IDs are validated');
      const con = ok(await call('POST', 'm365/todo/connect', { new_list: 'Trigon ERP' }, admin), 'connect');
      assert.equal(con.error, null, con.error); assert.equal(con.link.list_name, 'Trigon ERP'); assert.equal(con.stats.to_todo_new, 1);
      assert.deepEqual(todoTasks('admin').map(t => t.title), ['Submit shop drawings'], 'only the own open task went to To Do');
      { const t = byTitle('admin', 'Submit shop drawings'); assert.equal(t.body.content, 'Rev B'); assert.equal(t.dueDateTime.dateTime.slice(0, 10), '2026-12-20'); assert.equal(t.status, 'notStarted');
        assert.ok(t.linkedResources[0].webUrl.endsWith(`/#tasks/${tOpen}`), 'a link back to the ERP task'); }
      assert.ok(mock.prefer.every(p => p.includes('outlook.timezone="Arabian Standard Time"')), 'dates are read in the UAE time zone');
      assert.equal(ok(await call('GET', 'm365/todo/lists', null, admin))[0].name, 'Trigon ERP');
      void tDone; void tEng;

      // ---- To Do → ERP: a new task, with "#<project code>" linking the project ----
      const L = list('admin'); await later();
      const nt = { id: 'TnewAAMk1=', title: 'Pour slab #PRJ-202 level 3', body: { content: 'Book the pump', contentType: 'text' }, dueDateTime: { dateTime: '2026-12-24T00:00:00.0000000', timeZone: 'Arabian Standard Time' }, status: 'notStarted', lastModifiedDateTime: new Date().toISOString() };
      L.tasks.set(nt.id, nt);
      L.tasks.set('TdoneAAMk1=', { id: 'TdoneAAMk1=', title: 'Finished long ago', status: 'completed', lastModifiedDateTime: new Date().toISOString() });
      let st = await sync(admin);
      assert.equal(st.to_erp_new, 1); assert.equal(st.not_imported, 1, 'completed To Do tasks are not brought in');
      const imp = q("SELECT * FROM tasks WHERE title LIKE 'Pour slab%'")[0];
      assert.equal(imp.title, 'Pour slab level 3'); assert.equal(imp.project_id, P2); assert.equal(imp.description, 'Book the pump'); assert.equal(imp.due_date, '2026-12-24');
      assert.equal(imp.assignee_user_id, uid('admin')); assert.equal(imp.created_by, uid('admin')); assert.equal(imp.status, 'todo');
      assert.equal(nt.title, 'Pour slab level 3', 'the project tag is removed in To Do too');
      assert.ok(q("SELECT detail FROM audit_log WHERE tbl='tasks' AND rec=? AND action='create'", imp.id)[0].detail.startsWith('[via Microsoft To Do]'), 'audited as made via To Do');
      st = await sync(admin); assert.deepEqual([st.to_erp_new, st.to_erp_changed, st.to_todo_new, st.to_todo_changed], [0, 0, 0, 0], 'a second sync changes nothing');

      // ---- To Do → ERP: completed, renamed, due date moved ----
      await todoEdit('admin', nt, { status: 'completed', title: 'Pour slab L3', dueDateTime: { dateTime: '2026-12-26T00:00:00.0000000', timeZone: 'Arabian Standard Time' } });
      st = await sync(admin); assert.equal(st.to_erp_changed, 1);
      { const t = task(imp.id); assert.equal(t.status, 'done'); assert.ok(t.done_at); assert.equal(t.title, 'Pour slab L3'); assert.equal(t.due_date, '2026-12-26'); }
      { const t = byTitle('admin', 'Submit shop drawings'); await todoEdit('admin', t, { status: 'inProgress', dueDateTime: null }); }
      await sync(admin); assert.equal(task(tOpen).status, 'doing'); assert.equal(task(tOpen).due_date, null, 'due date removed in To Do');

      // ---- ERP → To Do: changes made in the ERP ----
      await later(); ok(await call('PUT', `tasks/${tOpen}`, { title: 'Submit shop drawings rev C', description: 'Rev C', due_date: '2026-12-31' }, admin));
      st = await sync(admin); assert.equal(st.to_todo_changed, 1);
      { const t = byTitle('admin', 'Submit shop drawings rev C'); assert.ok(t); assert.equal(t.body.content, 'Rev C'); assert.equal(t.dueDateTime.dateTime.slice(0, 10), '2026-12-31'); assert.equal(t.status, 'inProgress'); }
      // a new ERP task later on
      const tNew = ok(await call('POST', 'tasks', { title: 'Order tiles' }, admin)).id; await sync(admin);
      assert.ok(byTitle('admin', 'Order tiles'), 'new ERP task reaches To Do');

      // ---- both sides changed: field by field, then the later change wins ----
      { const t = byTitle('admin', 'Order tiles');
        ok(await call('PUT', `tasks/${tNew}`, { description: 'From ERP' }, admin)); await todoEdit('admin', t, { title: 'Order tiles (To Do)' });
        await sync(admin); assert.equal(task(tNew).title, 'Order tiles (To Do)'); assert.equal(t.body.content, 'From ERP', 'different fields: both kept');
        ok(await call('PUT', `tasks/${tNew}`, { title: 'ERP older' }, admin)); await todoEdit('admin', t, { title: 'To Do newer' });
        await sync(admin); assert.equal(task(tNew).title, 'To Do newer', 'To Do changed last → To Do wins'); assert.equal(t.title, 'To Do newer');
        await todoEdit('admin', t, { title: 'To Do older' }); await later(); ok(await call('PUT', `tasks/${tNew}`, { title: 'ERP newer' }, admin));
        await sync(admin); assert.equal(task(tNew).title, 'ERP newer', 'ERP changed last → ERP wins'); assert.equal(t.title, 'ERP newer'); }

      // ---- the ERP's rights: an assignee who may change only the status ----
      ok(await call('POST', 'm365/todo/connect', { new_list: 'My jobs' }, ck.emp));
      { const t = byTitle('emp', 'Clean site office'); assert.ok(t, 'assigned task reaches the employee');
        await todoEdit('emp', t, { title: 'Renamed by employee', status: 'completed' });
        list('emp').tasks.set('TempAAMk1=', { id: 'TempAAMk1=', title: 'Private note', status: 'notStarted', lastModifiedDateTime: new Date().toISOString() });
        const s2 = await sync(ck.emp);
        assert.equal(task(tEmp).status, 'done', 'status comes from To Do'); assert.equal(task(tEmp).title, 'Clean site office', 'the title is not theirs to change');
        assert.equal(t.title, 'Clean site office', 'and is put back in To Do'); assert.equal(s2.not_imported, 1, 'portal users do not create ERP tasks from To Do');
        assert.equal(q("SELECT COUNT(*) n FROM tasks WHERE title='Private note'")[0].n, 0); }
      // site engineer: "#code" of a project outside their own is not linked
      ok(await call('POST', 'm365/todo/connect', { new_list: 'Site' }, ck.eng));
      list('eng').tasks.set('TengAAMk1=', { id: 'TengAAMk1=', title: 'Snag list #PRJ-202', status: 'notStarted', lastModifiedDateTime: new Date().toISOString() });
      list('eng').tasks.set('TengAAMk2=', { id: 'TengAAMk2=', title: 'Snag list #PRJ-101', status: 'notStarted', lastModifiedDateTime: new Date().toISOString() });
      await sync(ck.eng);
      assert.equal(q("SELECT project_id FROM tasks WHERE title='Snag list #PRJ-202'")[0].project_id, null, 'not their project');
      assert.equal(q("SELECT project_id FROM tasks WHERE title='Snag list'")[0].project_id, P1);

      // ---- removals ----
      const tDel = ok(await call('POST', 'tasks', { title: 'Will be deleted in ERP' }, admin)).id, tCan = ok(await call('POST', 'tasks', { title: 'Will be cancelled' }, admin)).id;
      const tMove = ok(await call('POST', 'tasks', { title: 'Will move to eng' }, admin)).id; await sync(admin);
      ok(await call('DELETE', `tasks/${tDel}`, null, admin)); ok(await call('PUT', `tasks/${tCan}`, { status: 'cancelled' }, admin)); ok(await call('PUT', `tasks/${tMove}`, { assignee_user_id: uid('eng') }, admin));
      st = await sync(admin); assert.equal(st.removed_from_todo, 3);
      for (const n of ['Will be deleted in ERP', 'Will be cancelled', 'Will move to eng']) assert.ok(!byTitle('admin', n), n + ' removed from To Do');
      assert.equal(task(tCan).status, 'cancelled'); await sync(ck.eng); assert.ok(byTitle('eng', 'Will move to eng'), 'reaches the new assignee');
      // deleted in To Do: the ERP task stays and is not sent again
      list('admin').tasks.delete(byTitle('admin', 'ERP newer').id);
      st = await sync(admin); assert.equal(st.unlinked, 1); assert.ok(task(tNew), 'ERP task kept');
      st = await sync(admin); assert.equal(st.to_todo_new, 0, 'not sent to To Do again'); assert.ok(!byTitle('admin', 'ERP newer'));

      // ---- safety: an incomplete read changes nothing ----
      mock.page = 1; mock.foreignNext = true;
      const before = JSON.stringify(q('SELECT * FROM tasks ORDER BY id')), itemsBefore = JSON.stringify(q('SELECT todo_id, synced FROM m365_todo_items ORDER BY id'));
      { const r = await call('POST', 'm365/todo/sync', {}, admin); assert.equal(r.s, 502); assert.match(r.j.error, /paging link/); }
      assert.equal(JSON.stringify(q('SELECT * FROM tasks ORDER BY id')), before, 'no ERP change on a refused paging link');
      assert.equal(JSON.stringify(q('SELECT todo_id, synced FROM m365_todo_items ORDER BY id')), itemsBefore);
      assert.match(ok(await call('GET', 'm365/todo', null, admin)).link.last_error, /paging link/, 'error shown on the link');
      mock.foreignNext = false; st = await sync(admin); assert.equal(st.unlinked + st.removed_from_todo + st.to_erp_new, 0, 'paged read (1 per page) is complete'); mock.page = 100;
      mock.fail = 403; { const r = await call('POST', 'm365/todo/sync', {}, admin); assert.equal(r.s, 502); assert.ok(!r.t.includes('mock-access'), 'no token in errors'); } mock.fail = null;
      assert.match(ok(await call('GET', 'm365/todo', null, admin)).link.last_error, /permission/, 'a refusal by Microsoft is shown on the link');

      // ---- the worker / nudge entry points exist; the tick syncs every linked user ----
      ok(await call('PUT', `tasks/${tOpen}`, { title: 'Via worker' }, admin)); await ctx.m365TodoTick();
      assert.ok(byTitle('admin', 'Via worker'), 'the background tick syncs');

      // ---- disconnect: only the link goes; tasks stay on both sides ----
      const nTodo = todoTasks('admin').length, nErp = q('SELECT COUNT(*) n FROM tasks')[0].n;
      ok(await call('POST', 'm365/todo/disconnect', {}, admin));
      assert.equal(q('SELECT COUNT(*) n FROM m365_todo_items WHERE user_id=?', uid('admin'))[0].n, 0); assert.equal(todoTasks('admin').length, nTodo); assert.equal(q('SELECT COUNT(*) n FROM tasks')[0].n, nErp);
      assert.equal(ok(await call('GET', 'm365/todo', null, admin)).link, null);
      assert.equal((await call('POST', 'm365/todo/sync', {}, admin)).j.code, 'no_list');
      // no secret ever stored in the To Do tables
      assert.ok(!JSON.stringify(q('SELECT * FROM m365_todo_links')).includes('mock-access') && !JSON.stringify(q('SELECT * FROM m365_todo_items')).includes('mock-access'));
      console.log('m365 To Do sync tests passed');
      process.exit(0);
    } catch (e) { console.error(e); process.exit(1); }
  });
})();
