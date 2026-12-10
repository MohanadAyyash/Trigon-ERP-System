// Microsoft To Do ↔ ERP tasks: two-way sync of each user's OWN tasks with ONE list of their own Microsoft To Do (delegated
// Tasks.ReadWrite of the Phase 1 link; asked for only when M365_TODO_ENABLED=1, users reconnect once to grant it).
//
//  Which tasks   ERP → To Do: the user's own tasks (assigned to them, or created by them with nobody assigned) that are open
//                (to do / in progress) when first seen; once linked they stay in step, done included. To Do → ERP: every new
//                task of the chosen list becomes an ERP task assigned to the user (staff roles only, as in the Tasks screen);
//                "#<project code>" in its title links the project (the tag is then removed from the title).
//  Fields        title, notes ↔ description, due date, status (not started ↔ to do, in progress ↔ doing, completed ↔ done).
//  Changes       compared field by field with what was last synced: a field changed on one side only is copied to the other;
//                changed on both sides → the later change wins (To Do lastModifiedDateTime vs the ERP task's updated_at).
//  Rights        the ERP's own task rules: a user who may only change the status of a task (assigned, not the creator, not a
//                manager) gets only the status from To Do — other edits made there are put back from the ERP.
//  Removal       deleted / cancelled / reassigned in the ERP → removed from that user's To Do. Deleted in To Do → the ERP task
//                stays (nothing in the ERP is ever deleted from Microsoft) and is not sent to To Do again.
//  Safety        the To Do list is read completely before anything is decided (a partial read changes nothing); fixed Graph URLs
//                from validated IDs (lib/m365graph.js); paging links only on the configured Graph address; every ERP change is
//                audited "[via Microsoft To Do]"; no token or secret is stored here, logged or returned.
// Runs every M365_TODO_INTERVAL_SECONDS (default 120) and a few seconds after a task changes in the ERP; "Sync now" in Settings.
'use strict';
const G = require('../lib/m365graph');
const STANDALONE = typeof process === 'undefined' || process.platform === 'browser';

const TODO_ID = /^[A-Za-z0-9!_=+\-]{4,400}$/;                                     // To Do list / task IDs (opaque, base64-like)
const todoSeg = s => { if (typeof s !== 'string' || !TODO_ID.test(s)) throw G.gerr('bad_id', 'Invalid Microsoft To Do identifier', 400); return encodeURIComponent(s); };
const FROM_TODO = { notStarted: 'todo', waitingOnOthers: 'todo', deferred: 'todo', inProgress: 'doing', completed: 'done' };
const TO_TODO = { todo: 'notStarted', doing: 'inProgress', done: 'completed' };
const FIELDS = ['title', 'description', 'due_date', 'status'];
const MAX_PAGES = 50;
const VIA = '[via Microsoft To Do]';

module.exports = ctx => {
  const { db, send, bad, readBody } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS m365_todo_links (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, list_id TEXT NOT NULL, list_name TEXT, last_sync_at TEXT, last_ok_at TEXT, last_error TEXT, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS m365_todo_items (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, task_id INTEGER NOT NULL, todo_id TEXT, synced TEXT, updated_at TEXT, UNIQUE(user_id, task_id));
  CREATE UNIQUE INDEX IF NOT EXISTS m365_todo_items_todo ON m365_todo_items(user_id, todo_id) WHERE todo_id IS NOT NULL;`);
  const env = () => (typeof process !== 'undefined' && process.env) || {};
  const iso = () => new Date().toISOString();
  const localNow = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().replace('T', ' ').slice(0, 16); };   // as modules/collab.js
  const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });
  const auditAs = (username, action, tbl, rec, detail) => db.prepare('INSERT INTO audit_log(ts,user,action,tbl,rec,detail) VALUES(?,?,?,?,?,?)').run(iso(), username || '', action, tbl, rec || 0, `${VIA} ${String(detail || '')}`.slice(0, 500));
  const notify = (to, msg) => { if (ctx.notify) ctx.notify(to, msg).catch(() => {}); };

  function cfg() {
    const e = env(), base = ctx.m365Config ? ctx.m365Config() : { enabled: false, configured: false };
    const on = e.M365_TODO_ENABLED === '1' && !STANDALONE;
    const tz = /^[A-Za-z0-9 ._+()\/-]{1,60}$/.test(String(e.M365_TODO_TIMEZONE || '')) ? e.M365_TODO_TIMEZONE : 'Arabian Standard Time';   // Windows zone name, as Graph uses
    let erpBase = null; try { erpBase = base.redirectUrl ? base.redirectUrl.origin : new URL(base.redirect).origin; } catch { /* not configured */ }
    return { on, ready: on && !!base.enabled && !!base.configured, base, tz, erpBase };
  }
  const granted = uid => !!(ctx.m365Granted && db.prepare('SELECT 1 FROM m365_connections WHERE user_id=?').get(uid) && ctx.m365Granted(uid).includes('Tasks.ReadWrite'));

  // ---------- Graph (as the user; the token is refreshed by modules/microsoft365.js) ----------
  async function graphUrl(c, uid, method, url, opts = {}) {
    const tok = await ctx.m365Token(uid);
    return G.call(url, { method, ...opts, headers: { Authorization: `Bearer ${tok}`, Prefer: `outlook.timezone="${c.tz}", outlook.body-content-type="text"`, ...(opts.headers || {}) } });
  }
  const graph = (c, uid, method, path, opts) => graphUrl(c, uid, method, c.base.graphBase + path, opts);
  // the whole list, or an error: nothing is decided on a partial read (a missing task would look deleted)
  async function listAll(c, uid, listId) {
    const prefix = `${c.base.graphBase}/me/todo/lists/${todoSeg(listId)}/tasks`, out = [];
    let url = `${prefix}?$top=100`;
    for (let page = 0; url; page++) {
      if (page >= MAX_PAGES) throw G.gerr('too_many', 'The To Do list is too long to sync (more than 5,000 tasks)');
      const r = await graphUrl(c, uid, 'GET', url);
      if (!r || !Array.isArray(r.value)) throw G.gerr('bad_response', 'Microsoft 365 sent an unreadable answer');
      for (const x of r.value) { if (!x || typeof x.id !== 'string' || !TODO_ID.test(x.id)) throw G.gerr('bad_response', 'Microsoft 365 sent an unreadable answer'); out.push(x); }
      const next = r['@odata.nextLink'];
      if (next == null) url = null;
      else if (typeof next === 'string' && next.startsWith(prefix + '?')) url = next;               // paging only on the same list at the configured address
      else throw G.gerr('bad_response', 'Microsoft 365 sent a paging link to another address');
    }
    return out;
  }

  // ---------- the two views of a task, in ERP terms ----------
  const clean = (s, max) => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
  const erpView = t => ({ title: clean(t.title, 255), description: clean(t.description, 8000), due_date: /^\d{4}-\d\d-\d\d$/.test(t.due_date || '') ? t.due_date : null, status: TO_TODO[t.status] ? t.status : 'todo' });
  const dueOf = d => { const m = d && /^(\d{4}-\d\d-\d\d)/.exec(String(d.dateTime || '')); return m ? m[1] : null; };
  const todoView = x => ({ title: clean(x.title, 255), description: clean(x.body && x.body.content, 8000), due_date: dueOf(x.dueDateTime), status: FROM_TODO[x.status] || 'todo' });
  const todoFields = (c, v, keys) => {
    const o = {};
    for (const k of keys) {
      if (k === 'title') o.title = v.title || '-';
      if (k === 'description') o.body = { content: v.description || '', contentType: 'text' };
      if (k === 'due_date') o.dueDateTime = v.due_date ? { dateTime: `${v.due_date}T00:00:00`, timeZone: c.tz } : null;
      if (k === 'status') o.status = TO_TODO[v.status] || 'notStarted';
    }
    return o;
  };

  // ---------- the ERP's own task rules (as modules/collab.js) ----------
  const ownTasks = uid => db.prepare('SELECT * FROM tasks WHERE assignee_user_id=? OR (assignee_user_id IS NULL AND created_by=?)').all(uid, uid);
  const mayFields = (t, u) => (['admin', 'manager', 'hr', 'accountant'].includes(u.role) || t.created_by === u.id) ? FIELDS : t.assignee_user_id === u.id ? ['status'] : [];
  function erpUpdate(t, u, upd) {
    const set = { ...upd, updated_at: iso() };
    if ('status' in upd) set.done_at = upd.status === 'done' ? localNow() : null;
    db.prepare(`UPDATE tasks SET ${Object.keys(set).map(k => k + '=?').join(',')} WHERE id=?`).run(...Object.values(set), t.id);
    auditAs(u.username, 'update', 'tasks', t.id, Object.keys(upd).map(k => `${k}: ${String(upd[k] == null ? '' : upd[k]).slice(0, 80)}`).join('; '));
    if (upd.status === 'done' && t.status !== 'done' && t.created_by && t.created_by !== u.id) notify([t.created_by], { title: 'أُنجزت مهمة / Task done', body: `${t.title} — ${u.username}`, url: `#tasks/${t.id}` });
  }
  const PROJECT_TAG = /(^|\s)#([A-Za-z0-9][A-Za-z0-9._\/-]{0,39})(?=\s|$)/;
  function projectOf(title, u) {
    const m = PROJECT_TAG.exec(title); if (!m) return { title, project_id: null };
    const p = db.prepare('SELECT id FROM projects WHERE lower(code)=lower(?)').get(m[2]); if (!p) return { title, project_id: null };
    const sc = ctx.siteScope ? ctx.siteScope(u) : null; if (sc && !sc.projects.has(p.id)) return { title, project_id: null };   // site roles: their own projects only
    return { title: clean(title.replace(PROJECT_TAG, ' ').replace(/\s{2,}/g, ' '), 255) || title, project_id: p.id };
  }

  // ---------- one user's sync ----------
  const running = new Set();
  async function syncUser(uid) {
    if (running.has(uid)) return { busy: true };
    running.add(uid);
    const stats = { to_erp_new: 0, to_erp_changed: 0, to_todo_new: 0, to_todo_changed: 0, removed_from_todo: 0, unlinked: 0, not_imported: 0, errors: 0 };
    let firstErr = null;
    const each = async fn => { try { await fn(); } catch (e) { stats.errors++; if (!firstErr) firstErr = e; } };
    try {
      const c = cfg(), L = db.prepare('SELECT * FROM m365_todo_links WHERE user_id=?').get(uid);
      if (!L) throw fail(404, 'Microsoft To Do is not linked');
      if (!c.ready) throw fail(503, 'Microsoft To Do sync is not enabled');
      const u = db.prepare('SELECT id, username, role FROM users WHERE id=? AND COALESCE(disabled,0)=0').get(uid);
      if (!u) throw fail(403, 'Only an active user can sync tasks');
      if (!granted(uid)) throw fail(409, 'Your Microsoft link does not include To Do yet — Disconnect and Connect again in Settings to allow it', 'consent_required');
      const remote = await listAll(c, uid, L.list_id), byId = new Map(remote.map(x => [x.id, x]));
      const own = new Set(ownTasks(uid).map(t => t.id));
      const path = id => `/me/todo/lists/${todoSeg(L.list_id)}/tasks/${todoSeg(id)}`;
      const maps = db.prepare('SELECT * FROM m365_todo_items WHERE user_id=?').all(uid), known = new Set(maps.filter(m => m.todo_id).map(m => m.todo_id));
      const store = (m, view, todoId = m.todo_id) => db.prepare('UPDATE m365_todo_items SET todo_id=?, synced=?, updated_at=? WHERE id=?').run(todoId, JSON.stringify(view), iso(), m.id);

      // 1) tasks already linked
      for (const m of maps) await each(async () => {
        const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(m.task_id);
        const stillMine = t && own.has(t.id);
        if (!m.todo_id) { if (!stillMine) db.prepare('DELETE FROM m365_todo_items WHERE id=?').run(m.id); return; }   // deleted in To Do earlier: not sent again
        const x = byId.get(m.todo_id);
        if (!stillMine || t.status === 'cancelled') {                     // deleted, cancelled or given to someone else in the ERP
          if (x) await graph(c, uid, 'DELETE', path(m.todo_id), { expect: 'none', idempotent: true }).catch(e => { if (e.code !== 'not_found') throw e; });
          db.prepare('DELETE FROM m365_todo_items WHERE id=?').run(m.id); stats.removed_from_todo++; return;
        }
        if (!x) {                                                          // deleted in To Do: the ERP task stays
          store(m, JSON.parse(m.synced || '{}'), null); stats.unlinked++;
          auditAs(u.username, 'todo-unlinked', 'tasks', t.id, 'removed from Microsoft To Do; the ERP task is kept and not sent again');
          return;
        }
        const base = JSON.parse(m.synced || '{}'), e = erpView(t), r = todoView(x), may = mayFields(t, u);
        const tTodo = Date.parse(x.lastModifiedDateTime) || 0, tErp = Date.parse(t.updated_at) || 0;
        const merged = {}, toErp = {};
        for (const f of FIELDS) {
          merged[f] = e[f];
          const todoChanged = r[f] !== base[f], erpChanged = e[f] !== base[f];
          if (todoChanged && r[f] !== e[f] && (!erpChanged || tTodo > tErp) && may.includes(f) && !(f === 'title' && !r.title)) { merged[f] = r[f]; toErp[f] = r[f]; }
        }
        if (Object.keys(toErp).length) { erpUpdate(t, u, toErp); stats.to_erp_changed++; }
        const back = FIELDS.filter(f => merged[f] !== r[f]);
        if (back.length) { await graph(c, uid, 'PATCH', path(m.todo_id), { json: todoFields(c, merged, back), idempotent: true }); stats.to_todo_changed++; }
        store(m, merged);
      });

      // 2) new in To Do → new ERP tasks (staff only; completed ones are not brought in)
      for (const x of remote) if (!known.has(x.id)) await each(async () => {
        if (u.role === 'employee' || x.status === 'completed') { stats.not_imported++; return; }
        const r = todoView(x), p = projectOf(r.title || '-', u);
        const ins = db.prepare('INSERT INTO tasks(project_id,title,description,assignee_user_id,due_date,status,created_by,created,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
          .run(p.project_id, p.title, r.description, uid, r.due_date, r.status, uid, localNow(), iso());
        const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(Number(ins.lastInsertRowid));
        auditAs(u.username, 'create', 'tasks', t.id, `${t.title}${p.project_id ? ` (project ${p.project_id})` : ''}`);
        const mi = db.prepare('INSERT INTO m365_todo_items(user_id,task_id,todo_id,synced,updated_at) VALUES(?,?,?,?,?)').run(uid, t.id, x.id, JSON.stringify(r), iso());
        stats.to_erp_new++; own.add(t.id);
        const e = erpView(t), back = FIELDS.filter(f => e[f] !== r[f]);   // e.g. the project tag removed from the title
        if (back.length) await graph(c, uid, 'PATCH', path(x.id), { json: todoFields(c, e, back), idempotent: true });
        db.prepare('UPDATE m365_todo_items SET synced=? WHERE id=?').run(JSON.stringify(e), Number(mi.lastInsertRowid));
      });

      // 3) the user's open ERP tasks not in To Do yet
      const linked = new Set(db.prepare('SELECT task_id FROM m365_todo_items WHERE user_id=?').all(uid).map(r => r.task_id));
      for (const t of ownTasks(uid)) if (!linked.has(t.id) && ['todo', 'doing'].includes(t.status)) await each(async () => {
        const e = erpView(t), body = todoFields(c, e, FIELDS);
        if (!body.dueDateTime) delete body.dueDateTime;
        if (c.erpBase) body.linkedResources = [{ webUrl: `${c.erpBase}/#tasks/${t.id}`, applicationName: 'Trigon ERP', displayName: `Trigon ERP #${t.id}` }];
        const x = await graph(c, uid, 'POST', `/me/todo/lists/${todoSeg(L.list_id)}/tasks`, { json: body, idempotent: false });
        if (!x || typeof x.id !== 'string' || !TODO_ID.test(x.id)) throw G.gerr('bad_response', 'Microsoft 365 sent an unreadable answer');
        db.prepare('INSERT INTO m365_todo_items(user_id,task_id,todo_id,synced,updated_at) VALUES(?,?,?,?,?)').run(uid, t.id, x.id, JSON.stringify(e), iso());
        stats.to_todo_new++;
      });
      if (firstErr) throw firstErr;
      db.prepare('UPDATE m365_todo_links SET last_sync_at=?, last_ok_at=?, last_error=NULL WHERE user_id=?').run(iso(), iso(), uid);
      return stats;
    } catch (e) {
      const msg = e.graph || e.status ? e.message : 'Microsoft To Do could not be synced right now';   // safe messages only
      db.prepare('UPDATE m365_todo_links SET last_sync_at=?, last_error=? WHERE user_id=?').run(iso(), String(msg).slice(0, 200), uid);
      throw Object.assign(fail(e.status && e.status < 500 ? e.status : 502, msg, e.code), { stats });
    } finally { running.delete(uid); }
  }

  // ---------- background worker (not in the standalone edition; M365_TODO_NO_WORKER=1 in tests) ----------
  let busy = false, nudgeTimer = null;
  ctx.m365TodoTick = async () => {
    if (busy || !cfg().ready) return;
    busy = true;
    try { for (const L of db.prepare('SELECT l.user_id FROM m365_todo_links l JOIN m365_connections c ON c.user_id=l.user_id').all()) await syncUser(L.user_id).catch(() => { /* recorded on the link */ }); }
    finally { busy = false; }
  };
  const workerOff = () => STANDALONE || env().M365_TODO_NO_WORKER === '1';
  ctx.m365TodoNudge = () => {
    if (workerOff() || nudgeTimer || !cfg().ready) return;
    nudgeTimer = setTimeout(() => { nudgeTimer = null; ctx.m365TodoTick().catch(() => {}); }, 5000); if (nudgeTimer.unref) nudgeTimer.unref();
  };
  if (!STANDALONE) {
    const n = +env().M365_TODO_INTERVAL_SECONDS, secs = Number.isFinite(n) && n > 0 ? Math.min(3600, Math.max(30, n)) : 120;
    const t = setInterval(() => { if (!workerOff()) ctx.m365TodoTick().catch(() => {}); }, secs * 1000); if (t.unref) t.unref();
  }

  // ---------- API: /api/m365/todo… (every signed-in user, own To Do only: me.id) ----------
  const status = me => {
    const c = cfg(), L = db.prepare('SELECT list_name, last_sync_at, last_ok_at, last_error FROM m365_todo_links WHERE user_id=?').get(me.id);
    const linked = !!db.prepare('SELECT 1 FROM m365_connections WHERE user_id=?').get(me.id);
    return { enabled: c.on, ready: c.ready, microsoft_linked: linked, granted: linked && granted(me.id), needs_reconnect: c.ready && linked && !granted(me.id), can_import: me.role !== 'employee',
      link: L ? { ...L, tasks: db.prepare('SELECT COUNT(*) n FROM m365_todo_items WHERE user_id=? AND todo_id IS NOT NULL').get(me.id).n } : null };
  };
  const out = (res, e) => send(res, e.status || 502, { error: e.message, code: e.code || null, ...(e.stats ? { stats: e.stats } : {}) });
  return {
    async handle(req, res, url, [a, b, c2], me) {
      if (a !== 'm365' || b !== 'todo') return false;
      const m = req.method;
      if (!c2 && m === 'GET') return send(res, 200, status(me)), true;
      const c = cfg();
      if (!c.ready) return send(res, 503, { error: 'Microsoft To Do sync is not enabled on this server' }), true;
      if (c2 === 'disconnect' && m === 'POST') {                            // the ERP and To Do keep their tasks; only the link is removed
        await readBody(req).catch(() => ({}));
        const n = db.prepare('DELETE FROM m365_todo_items WHERE user_id=?').run(me.id).changes; db.prepare('DELETE FROM m365_todo_links WHERE user_id=?').run(me.id);
        auditAs(me.username, 'todo-disconnect', 'm365', me.id, `To Do sync switched off (${n} links removed; no task deleted)`);
        return send(res, 200, { ok: 1 }), true;
      }
      if (!db.prepare('SELECT 1 FROM m365_connections WHERE user_id=?').get(me.id)) return send(res, 409, { error: 'Connect your Microsoft account first', code: 'not_linked' }), true;
      if (!granted(me.id)) return send(res, 409, { error: 'Your Microsoft link does not include To Do yet — Disconnect and Connect again in Settings to allow it', code: 'consent_required' }), true;
      try {
        if (c2 === 'lists' && m === 'GET') {
          const r = await graph(c, me.id, 'GET', '/me/todo/lists?$top=100');
          return send(res, 200, (r && Array.isArray(r.value) ? r.value : []).filter(l => l && typeof l.id === 'string' && TODO_ID.test(l.id)).map(l => ({ id: l.id, name: clean(l.displayName, 120), default: l.wellknownListName === 'defaultList' }))), true;
        }
        if (c2 === 'connect' && m === 'POST') {
          const x = await readBody(req);
          let list;
          if (x.new_list != null) {
            const name = clean(x.new_list, 100); if (!name) bad('Enter the name of the new To Do list');
            list = await graph(c, me.id, 'POST', '/me/todo/lists', { json: { displayName: name }, idempotent: false });
          } else {
            if (typeof x.list_id !== 'string' || !TODO_ID.test(x.list_id)) bad('Choose a To Do list');
            list = await graph(c, me.id, 'GET', `/me/todo/lists/${todoSeg(x.list_id)}`);
          }
          if (!list || typeof list.id !== 'string' || !TODO_ID.test(list.id)) throw G.gerr('bad_response', 'Microsoft 365 sent an unreadable answer');
          const old = db.prepare('SELECT list_id FROM m365_todo_links WHERE user_id=?').get(me.id);
          if (old && old.list_id !== list.id) db.prepare('DELETE FROM m365_todo_items WHERE user_id=?').run(me.id);   // another list: start afresh (nothing deleted anywhere)
          db.prepare(`INSERT INTO m365_todo_links(user_id,list_id,list_name,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET list_id=excluded.list_id, list_name=excluded.list_name, last_error=NULL`)
            .run(me.id, list.id, clean(list.displayName, 120), iso());
          auditAs(me.username, 'todo-connect', 'm365', me.id, `To Do sync with the list "${clean(list.displayName, 120)}"`);
          let stats = null, error = null;
          try { stats = await syncUser(me.id); } catch (e) { error = e.message; }
          return send(res, 200, { ...status(me), stats, error }), true;
        }
        if (c2 === 'sync' && m === 'POST') {
          await readBody(req).catch(() => ({}));
          if (!db.prepare('SELECT 1 FROM m365_todo_links WHERE user_id=?').get(me.id)) return send(res, 409, { error: 'Choose a To Do list first', code: 'no_list' }), true;
          const stats = await syncUser(me.id);
          return send(res, 200, { ...status(me), stats }), true;
        }
      } catch (e) {
        if (e.graph || (e.status && e.status !== 400)) return out(res, e), true;
        throw e;                                                           // validation (bad()) and anything unexpected: the server's own handling
      }
      return send(res, 404, { error: 'not found' }), true;
    },
  };
};
