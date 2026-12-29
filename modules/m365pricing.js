// The pricing folder of a quotation in SharePoint: drawings, authority papers, workbooks and supplier prices kept by people BEFORE the award,
// apart from the library of the documents the ERP saves. One folder per offer in the pricing library of the quotation's division:
// "TC26-12-ABC - <project name>" with the sub-folders below; the revisions (-R, -R2…) of an offer share its folder.
//   - M365_PRICING_DRIVE_ID_<DIVISION CODE> per division (empty = off). A quotation with no division gets no folder until one is chosen.
//   - A folder already there with the offer's number is taken as it is (nothing in it is touched); otherwise it is made once. The ERP never
//     renames, moves or deletes these folders: the files in them are people's work.
//   - Quotations that existed when this was switched on: their folder is linked when it is found; it is made only when somebody asks (button).
// Works on the queue run of modules/m365business.js (ctx.m365SyncTick); a failure waits and is tried again.
'use strict';
const G = require('../lib/m365graph');
const PRICING_FOLDERS = ['01 Drawings', '02 Authority and NOC', '03 Pricing and Quotation', '04 Supplier Quotes', '05 Correspondence', '06 Site Visit Photos'];

module.exports = (ctx, h) => {
  const { db } = ctx, { env, now, fail, sysAudit, appGraph, backoffMs } = h;
  db.exec(`CREATE TABLE IF NOT EXISTS m365_pricing_folders(id INTEGER PRIMARY KEY, base TEXT NOT NULL, quote_id INTEGER, drive_id TEXT NOT NULL, name TEXT, item_id TEXT, web_url TEXT,
    subfolders TEXT, made INTEGER DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', error TEXT, fails INTEGER DEFAULT 0, next_attempt_at TEXT, updated_at TEXT, UNIQUE(base, drive_id))`);

  function cfg(c) {
    const by = {}, missing = [], e = env();
    for (const [k, v] of Object.entries(e)) { const m = /^M365_PRICING_DRIVE_ID_([A-Z0-9_]+)$/.exec(k); if (m && String(v || '').trim()) by[m[1].toLowerCase()] = String(v).trim(); }
    const ids = Object.values(by), known = new Set((ctx.divisions ? ctx.divisions() : []).map(d => d.code));
    // pricing files are people's own: never in a library the ERP saves into, nor in the HR one
    const taken = [c.sp.driveId, ...(c.sp.split ? [...Object.values(c.sp.split.by), c.sp.split.overhead] : []), String(e.M365_HR_DRIVE_ID || '').trim()].filter(Boolean);
    for (const [code, id] of Object.entries(by)) if (!known.has(code) || !G.validDriveId(id) || taken.includes(id)) missing.push(`M365_PRICING_DRIVE_ID_${code.toUpperCase()}`);
    if (new Set(ids).size !== ids.length) missing.push('M365_PRICING_DRIVE_ID_* (the same library is used twice)');
    return { by, missing, set: ids.length > 0, on: ids.length > 0 && !missing.length && c.sp.configured };
  }
  const baseOf = q => String(q.number || '').trim().replace(/-R\d*$/, '');
  const driveOf = (p, q) => { const d = q.division_id == null ? null : ctx.divisions().find(x => x.id === q.division_id); return (d && p.by[d.code]) || null; };
  const row = (base, drive) => db.prepare('SELECT * FROM m365_pricing_folders WHERE base=? AND drive_id=?').get(base, drive);
  const quote = id => db.prepare('SELECT id, number, project_name, client_id, division_id, status, project_id FROM quotes WHERE id=?').get(id);
  // a dot is not a file extension in a folder name ("Villa No. 5")
  const label = q => String(q.project_name || db.prepare('SELECT name FROM parties WHERE id=?').get(q.client_id)?.name || '').replace(/\./g, ' ');
  const prefixOf = base => G.safeName(base.replace(/\./g, ' '), { max: 60, fallback: 'quotation' });
  const nameOf = (base, q) => { const l = label(q).trim(); return G.safeName(l ? `${prefixOf(base)} - ${l}` : prefixOf(base), { max: 120, fallback: 'quotation' }); };

  // the folders at the top of a library (all pages), read once per run
  async function topFolders(c, drive, cache) {
    if (cache.has(drive)) return cache.get(drive);
    const out = []; let path = `/drives/${G.seg(drive, G.validDriveId)}/root/children?$select=id,name,folder,webUrl&$top=200`;
    for (let i = 0; path && i < 50; i++) {
      const r = await appGraph(c, 'GET', path); out.push(...(r.value || []).filter(x => x.folder));
      const next = r['@odata.nextLink']; path = typeof next === 'string' && next.startsWith(c.base.graphBase + '/') ? next.slice(c.base.graphBase.length) : null;   // the same Graph address only
    }
    cache.set(drive, out); return out;
  }
  async function makeFolder(c, drive, parent, name) {
    const d = G.seg(drive, G.validDriveId), at = parent ? `items/${G.seg(parent, G.validItemId)}` : 'root';
    try { return await appGraph(c, 'POST', `/drives/${d}/${at}/children`, { json: { name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }, idempotent: false }); }
    catch (e) { if (e.code !== 'conflict') throw e;
      const x = await appGraph(c, 'GET', `/drives/${d}/${at}:/${encodeURIComponent(name)}`); if (!x || !x.folder) throw G.gerr('conflict', 'A file with the folder\'s name is in the way in SharePoint'); return x; }
  }
  // find the offer's folder, or make it (create = false: only look)
  async function ensure(c, p, q, { create, cache = new Map() }) {
    const base = baseOf(q), drive = driveOf(p, q); if (!base || !drive) throw fail(409, 'Choose the division of the quotation first', 'not_ready');
    let f = row(base, drive);
    if (!f) {
      // the number of a quotation was corrected: its folder stays its folder (unless another quotation still has the old number)
      const old = db.prepare('SELECT * FROM m365_pricing_folders WHERE quote_id=? AND drive_id=? AND item_id IS NOT NULL').get(q.id, drive);
      if (old && !db.prepare('SELECT number FROM quotes WHERE id!=?').all(q.id).some(x => baseOf(x) === old.base)) db.prepare('UPDATE m365_pricing_folders SET base=? WHERE id=?').run(base, old.id);
      else db.prepare("INSERT INTO m365_pricing_folders(base,quote_id,drive_id,status,updated_at) VALUES(?,?,?,'pending',?)").run(base, q.id, drive, now());
      f = row(base, drive);
    }
    if (f.status === 'ready') return f;
    const save = x => { f = { ...f, ...x }; const k = Object.keys(x); db.prepare(`UPDATE m365_pricing_folders SET ${k.map(n => n + '=?').join(',')}, updated_at=? WHERE id=?`).run(...Object.values(x), now(), f.id); };
    try {
      if (!f.item_id) {
        const pre = prefixOf(base).toLowerCase(), hit = (await topFolders(c, drive, cache)).find(x => { const n = String(x.name || '').toLowerCase(); return n === pre || n.startsWith(pre + ' '); });
        if (hit && G.validItemId(String(hit.id || ''))) { save({ item_id: hit.id, name: hit.name, web_url: G.safeWebUrl(hit.webUrl), made: 0, status: 'ready', error: null, fails: 0, next_attempt_at: null }); sysAudit('sharepoint-sync', 'pricing-folder-linked', q.id, `${base}: existing folder "${hit.name}"`); return f; }
        if (!create) { save({ status: 'none', error: null, next_attempt_at: null }); return f; }
        const name = nameOf(base, q), x = await makeFolder(c, drive, null, name);
        if (!x || !G.validItemId(String(x.id || ''))) throw G.gerr('bad_response', 'SharePoint did not confirm the folder');
        save({ item_id: x.id, name, web_url: G.safeWebUrl(x.webUrl), made: 1, subfolders: '[]' }); cache.delete(drive);
        sysAudit('sharepoint-sync', 'pricing-folder-created', q.id, `${base}: "${name}"`);
      }
      const done = JSON.parse(f.subfolders || '[]');
      for (const s of PRICING_FOLDERS) if (!done.includes(s)) { await makeFolder(c, drive, f.item_id, s); done.push(s); save({ subfolders: JSON.stringify(done) }); }
      save({ status: 'ready', error: null, fails: 0, next_attempt_at: null }); h.mark('pricing', true); return f;
    } catch (e) {
      const fails = (f.fails || 0) + 1, msg = e.graph || e.code ? e.message : 'SharePoint folder failed';
      save({ status: 'failed', error: String(msg).slice(0, 200), fails, next_attempt_at: new Date(Date.now() + backoffMs(fails)).toISOString() }); h.mark('pricing', false, msg); throw e;
    }
  }
  // one run: quotations made since this was switched on get their folder; older ones are linked to the folder they already have
  async function tick(c, batch) {
    const p = cfg(c); if (!p.on) return 0;
    let since = db.prepare("SELECT value FROM settings WHERE key='m365_pricing_since'").get()?.value;
    if (since === undefined) { since = String(db.prepare('SELECT COALESCE(MAX(id),0) n FROM quotes').get().n); db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run('m365_pricing_since', since); }
    const cache = new Map(), seen = new Set(), t = now(); let n = 0, tries = 0;
    for (const q of db.prepare('SELECT id, number, project_name, client_id, division_id, status, project_id FROM quotes ORDER BY id DESC').all()) {
      const base = baseOf(q), drive = driveOf(p, q), key = `${base}|${drive}`; if (!base || !drive || seen.has(key)) continue;
      seen.add(key); const f = row(base, drive), create = q.id > +since && q.status !== 'rejected';
      if (f && (f.status === 'ready' || (f.status === 'none' && !create) || (f.status === 'failed' && f.next_attempt_at > t))) continue;
      if (++tries > batch) break;
      try { if ((await ensure(c, p, q, { create, cache })).status === 'ready') n++; } catch { /* kept on its row, tried again later */ }
    }
    return n;
  }
  const view = f => f ? { status: f.status, name: f.name, web_url: f.web_url, error: f.status === 'failed' ? f.error : null } : { status: 'none' };
  function ofQuote(c, id) {
    const p = cfg(c); if (!p.on) return { on: false };
    const q = quote(id), drive = q && driveOf(p, q); return drive ? { on: true, ...view(row(baseOf(q), drive)) } : { on: true, status: 'no_division' };
  }
  function ofProject(c, projectId) {                                       // the folder(s) of the quotation the project was made from
    const p = cfg(c); if (!p.on) return { on: false };
    for (const q of db.prepare('SELECT id FROM quotes WHERE project_id=? ORDER BY id DESC').all(projectId)) { const v = ofQuote(c, q.id); if (v.web_url) return v; }
    return { on: true, status: 'none' };
  }
  const create = (c, id) => { const p = cfg(c); if (!p.on) throw fail(503, 'Pricing folders are not switched on', 'not_configured'); const q = quote(id); if (!q) throw fail(404, 'not found'); return ensure(c, p, q, { create: true }).then(view); };
  const fingerprint = () => { const x = Object.entries(env()).filter(([k, v]) => /^M365_PRICING_DRIVE_ID_/.test(k) && v).sort(); return x.length ? JSON.stringify(x) : null; };
  return { cfg, tick, ofQuote, ofProject, create, fingerprint };
};
module.exports.PRICING_FOLDERS = PRICING_FOLDERS;
