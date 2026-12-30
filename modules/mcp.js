// Claude connector: the ERP as a remote MCP server (Model Context Protocol, Streamable HTTP, JSON responses) at /mcp, with its own
// OAuth 2.1 sign-in (authorization code + PKCE S256, dynamic client registration) so the user adds it in Claude as a custom connector
// and approves it once while signed in to the ERP. Off unless MCP_ENABLED=1, MCP_PUBLIC_URL (the ERP's public https address) and the
// user is allowlisted (MCP_ALLOWED_USERS ids / MCP_ALLOWED_ROLES).
//
// What Claude can do is what that user can do, minus a fixed list (lib/erp-access.js): every tool call runs through this server's own
// /api with a short-lived session of the user, so roles, project scope, validation, numbering and the audit log all apply; changes are
// marked "[via Claude]" in the audit log. Reads: any page the user can open (secrets removed, personal identifiers masked unless
// MCP_PERSONAL_DATA=1). Writes: create / change records in a short list (clients & suppliers, projects, quotations, tasks, site reports,
// variations, BOQ lines, RFQs, purchase orders as drafts, notes, tenders, stock items). Never: deleting, tax invoices, payments, bills,
// journals, payroll, HR, users, settings, or any approval / send / convert / void action — those stay with the user in the ERP.
//
// Tokens: access 1 hour, refresh 30 days (rotated on use), stored as SHA-256 hashes only; a disabled user, a user taken off the
// allowlist or a connection removed in the ERP (Profile → Claude connector) stops working at once.
const crypto = require('node:crypto');
const access = require('../lib/erp-access');
const { HR_DOC_TYPE_KEYS } = require('../lib/hrdocs');
// files (erp_upload): attached to one record, as the user, through the ERP's own documents route (its role / project checks, 8 MB, file
// types, audit "[via Claude]"). A small file can come inside the tool call (base64); a larger one is sent to a one-time upload link the
// tool returns: bound to that user, that record and that file's details, single use, 15 minutes.
const UPLOAD_TTL = 15 * 60e3, FILE_MAX = 8 * 1024 * 1024, INLINE_MAX = 2 * 1024 * 1024;
const DOC_TABLE = { project: 'projects', party: 'parties', bill: 'bills', invoice: 'invoices', purchase_order: 'purchase_orders', subcontract: 'subcontracts',
  client_pc: 'client_pcs', employee: 'employees', expense_claim: 'expense_claims', company: null };
const EXT_MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', doc: 'application/msword',
  xls: 'application/vnd.ms-excel', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
// the file's type: from its first bytes when they say it (PDF, PNG, JPEG, WebP), else from the sender's Content-Type, else the file name
const sniff = (buf, type, name) => {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  const t = String(type || '').split(';')[0].trim().toLowerCase();
  if (t && t !== 'application/octet-stream' && Object.values(EXT_MIME).includes(t)) return t;
  return EXT_MIME[(String(name || '').split('.').pop() || '').toLowerCase()] || t || 'application/octet-stream';
};

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const CLAUDE_CALLBACKS = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
const ACCESS_TTL = 3600e3, REFRESH_TTL = 30 * 864e5, CODE_TTL = 5 * 60e3, PENDING_TTL = 10 * 60e3;
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const rnd = (n = 32) => crypto.randomBytes(n).toString('base64url');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = v => String(v || '').split(/[,\s]+/).map(x => x.trim()).filter(Boolean);

module.exports = ctx => {
  const { db } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS mcp_clients(id TEXT PRIMARY KEY, name TEXT, redirect_uris TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mcp_codes(code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id INTEGER NOT NULL, redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL,
      method TEXT, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS mcp_grants(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, client_id TEXT NOT NULL, client_name TEXT, method TEXT,
      access_hash TEXT UNIQUE, access_exp INTEGER, refresh_hash TEXT UNIQUE, refresh_exp INTEGER, created TEXT NOT NULL, last_used TEXT, revoked INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS mcp_proposals(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, grant_id INTEGER, summary TEXT NOT NULL, steps TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', created TEXT NOT NULL, decided_by TEXT, decided_at TEXT, applied_steps INTEGER NOT NULL DEFAULT 0, results TEXT, error TEXT);
    CREATE TABLE IF NOT EXISTS mcp_uploads(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, grant_id INTEGER NOT NULL, meta TEXT NOT NULL, expires INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0, document_id INTEGER, created TEXT NOT NULL);`);
  const now = () => Date.now(), iso = () => new Date().toISOString();
  const log = (user, action, detail) => db.prepare('INSERT INTO audit_log(ts,user,action,tbl,rec,detail) VALUES(?,?,?,?,?,?)').run(iso(), user || '', action, 'mcp', 0, String(detail || '').slice(0, 500));

  const base = () => { try { const u = new URL(String(process.env.MCP_PUBLIC_URL || '')); return (u.protocol === 'https:' || (process.env.NODE_ENV === 'test' && u.protocol === 'http:')) ? u.origin : null; } catch { return null; } };
  const enabled = () => process.env.MCP_ENABLED === '1' && !!base();
  const userRow = id => db.prepare('SELECT id,username,role,COALESCE(disabled,0) disabled FROM users WHERE id=?').get(id);
  const allowed = u => !!u && !u.disabled && (list(process.env.MCP_ALLOWED_USERS).includes(String(u.id)) || list(process.env.MCP_ALLOWED_ROLES).includes(u.role));
  const redirects = () => [...CLAUDE_CALLBACKS, ...list(process.env.MCP_REDIRECT_URIS)];
  const sessionOf = req => { const m = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || ''); return m ? db.prepare('SELECT token,user_id,method FROM sessions WHERE token=?').get(m[1]) : null; };

  const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(body)); return true; };
  const html = (res, status, body) => {
    // form-action is also checked by the browser on the redirect after "Allow", so Claude's callback origins must be listed (only those)
    const back = [...new Set(redirects().map(u => { try { return new URL(u).origin; } catch { return null; } }).filter(o => o && /^https:\/\/[\w.-]+$/.test(o)))].join(' ');
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${back}; frame-ancestors 'none'` });
    res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trigon ERP · Claude</title><style>body{font:15px/1.5 system-ui,Arial;color:#1F3A5F;max-width:520px;margin:40px auto;padding:0 16px}h1{font-size:20px}.box{border:1px solid #D6D2C8;border-radius:10px;padding:16px 18px}button{font:inherit;padding:9px 18px;border-radius:8px;border:1px solid #1F3A5F;background:#1F3A5F;color:#fff;cursor:pointer}button.sec{background:#fff;color:#1F3A5F}ul{padding-left:20px}.muted{color:#8A8578;font-size:13px}</style></head><body>${body}</body></html>`); return true;
  };
  const readBody = (req, max = 64 * 1024) => new Promise((ok, no) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > max) { no(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c).toString('utf8'))); req.on('error', no); });
  const form = (req, raw) => /application\/json/i.test(req.headers['content-type'] || '') ? (() => { try { return JSON.parse(raw || '{}'); } catch { return {}; } })() : Object.fromEntries(new URLSearchParams(raw));

  // ---- OAuth: discovery, registration, consent, tokens ----
  const pending = new Map();                                  // id → { user_id, params, at }: an open consent page (bound to that user)
  const sweep = () => { const t = now(); for (const [k, v] of pending) if (t - v.at > PENDING_TTL) pending.delete(k); db.prepare('DELETE FROM mcp_codes WHERE expires<?').run(t - 864e5); };
  function issue(user_id, client_id, method, grantId = null) {
    const at = rnd(), rt = rnd(), t = now(), client = db.prepare('SELECT name FROM mcp_clients WHERE id=?').get(client_id);
    if (grantId) db.prepare('UPDATE mcp_grants SET access_hash=?,access_exp=?,refresh_hash=?,refresh_exp=?,last_used=? WHERE id=?').run(sha(at), t + ACCESS_TTL, sha(rt), t + REFRESH_TTL, iso(), grantId);
    else db.prepare('INSERT INTO mcp_grants(user_id,client_id,client_name,method,access_hash,access_exp,refresh_hash,refresh_exp,created) VALUES(?,?,?,?,?,?,?,?,?)').run(user_id, client_id, client?.name || 'Claude', method || 'password', sha(at), t + ACCESS_TTL, sha(rt), t + REFRESH_TTL, iso());
    return { access_token: at, token_type: 'Bearer', expires_in: ACCESS_TTL / 1000, refresh_token: rt, scope: 'erp' };
  }
  async function oauth(req, res, url) {
    const B = base(), p = url.pathname;
    if (p === '/.well-known/oauth-protected-resource' || p === '/.well-known/oauth-protected-resource/mcp')
      return json(res, 200, { resource: `${B}/mcp`, authorization_servers: [B], bearer_methods_supported: ['header'], scopes_supported: ['erp'], resource_name: 'Trigon ERP' });
    if (p === '/.well-known/oauth-authorization-server' || p === '/.well-known/oauth-authorization-server/mcp')
      return json(res, 200, { issuer: B, authorization_endpoint: `${B}/oauth/authorize`, token_endpoint: `${B}/oauth/token`, registration_endpoint: `${B}/oauth/register`,
        response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['erp'] });
    if (p === '/oauth/register' && req.method === 'POST') {
      const b = form(req, await readBody(req)), uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String) : [];
      if (!uris.length || !uris.every(u => redirects().includes(u))) return json(res, 400, { error: 'invalid_redirect_uri', error_description: 'Only Claude\'s own callback addresses can be registered' });
      if (db.prepare('SELECT COUNT(*) n FROM mcp_clients').get().n >= 500) db.prepare('DELETE FROM mcp_clients WHERE id NOT IN (SELECT client_id FROM mcp_grants) AND id IN (SELECT id FROM mcp_clients ORDER BY created LIMIT 100)').run();
      const id = 'trg_' + rnd(18), name = String(b.client_name || 'Claude').slice(0, 80);
      db.prepare('INSERT INTO mcp_clients(id,name,redirect_uris,created) VALUES(?,?,?,?)').run(id, name, JSON.stringify(uris), iso());
      return json(res, 201, { client_id: id, client_name: name, redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
    }
    if (p === '/oauth/authorize' && req.method === 'GET') {
      sweep();
      const q = Object.fromEntries(url.searchParams), client = db.prepare('SELECT * FROM mcp_clients WHERE id=?').get(q.client_id || '');
      if (!client || !JSON.parse(client.redirect_uris).includes(q.redirect_uri)) return html(res, 400, '<h1>Unknown application</h1><p>This sign-in link is not valid. Add the connector again in Claude.</p>');
      const back = (err, desc) => { const u = new URL(q.redirect_uri); u.searchParams.set('error', err); if (desc) u.searchParams.set('error_description', desc); if (q.state) u.searchParams.set('state', q.state); res.writeHead(302, { Location: u.toString() }); res.end(); return true; };
      if (q.response_type !== 'code') return back('unsupported_response_type');
      if (q.code_challenge_method !== 'S256' || !/^[\w-]{43,128}$/.test(q.code_challenge || '')) return back('invalid_request', 'PKCE S256 is required');
      const s = sessionOf(req), user = s && ctx.sessionUser(req) && userRow(s.user_id);
      if (!user) return html(res, 200, `<h1>Sign in to Trigon ERP first</h1><div class="box"><p>To connect Claude, sign in to the ERP in this browser, then come back to this page.</p>
        <p><a href="/" target="_blank" rel="noopener">Open Trigon ERP to sign in</a></p><p><a href="${esc(url.pathname + url.search)}">I have signed in — continue</a></p></div>`);
      if (!allowed(user)) return html(res, 403, `<h1>Not available for this account</h1><div class="box"><p>The Claude connector is not enabled for <b>${esc(user.username)}</b>. An administrator turns it on (MCP_ALLOWED_USERS).</p></div>`);
      const id = rnd(24); pending.set(id, { user_id: user.id, method: s.method, q, at: now() });
      return html(res, 200, `<h1>Connect Claude to Trigon ERP</h1><div class="box"><p><b>${esc(client.name)}</b> asks to work in the ERP as <b>${esc(user.username)}</b> (${esc(user.role)}):</p>
        <ul><li>read everything your account can open (bank and identity numbers hidden)</li><li>create and change: clients &amp; suppliers, projects, quotations, tasks, site reports, variations, BOQ lines, RFQs, draft purchase orders, notes, tenders, stock items</li>
        <li>attach files (PDF, photos, Word, Excel) to the records your account may attach files to</li>
        <li><b>propose only</b> (nothing runs until you approve it in the ERP, under Claude proposals): money entries, deletions and actions such as approve, send or void</li><li><b>never</b>: users, sign-in, settings, backups or integrations</li></ul>
        <p class="muted">Every change is in the audit log marked “[via Claude]”. You can disconnect at any time from your profile in the ERP.</p>
        <form method="post" action="/oauth/authorize"><input type="hidden" name="request" value="${id}"><button name="decision" value="allow">Allow</button> <button class="sec" name="decision" value="deny">Cancel</button></form></div>`);
    }
    if (p === '/oauth/authorize' && req.method === 'POST') {
      const b = form(req, await readBody(req)), pend = pending.get(String(b.request || '')); pending.delete(String(b.request || ''));
      const s = sessionOf(req);
      if (!pend || !s || s.user_id !== pend.user_id || !ctx.sessionUser(req) || now() - pend.at > PENDING_TTL) return html(res, 400, '<h1>This request has expired</h1><p>Start again from Claude.</p>');
      const q = pend.q, u = new URL(q.redirect_uri);
      if (b.decision !== 'allow' || !allowed(userRow(pend.user_id))) { u.searchParams.set('error', 'access_denied'); }
      else {
        const code = rnd();
        db.prepare('INSERT INTO mcp_codes(code_hash,client_id,user_id,redirect_uri,challenge,method,expires) VALUES(?,?,?,?,?,?,?)').run(sha(code), q.client_id, pend.user_id, q.redirect_uri, q.code_challenge, pend.method, now() + CODE_TTL);
        u.searchParams.set('code', code); u.searchParams.set('iss', base());
        log(userRow(pend.user_id).username, 'mcp-connect', `Claude connector approved (${db.prepare('SELECT name FROM mcp_clients WHERE id=?').get(q.client_id)?.name || 'Claude'})`);
      }
      if (q.state) u.searchParams.set('state', q.state);
      res.writeHead(302, { Location: u.toString() }); res.end(); return true;
    }
    if (p === '/oauth/token' && req.method === 'POST') {
      const b = form(req, await readBody(req)), bad = (e, d) => json(res, 400, { error: e, ...(d ? { error_description: d } : {}) });
      if (b.grant_type === 'authorization_code') {
        const row = db.prepare('SELECT * FROM mcp_codes WHERE code_hash=?').get(sha(b.code || ''));
        if (!row || row.used || row.expires < now() || row.client_id !== b.client_id || row.redirect_uri !== b.redirect_uri) return bad('invalid_grant');
        db.prepare('UPDATE mcp_codes SET used=1 WHERE code_hash=?').run(row.code_hash);           // single use, even when the verifier is wrong
        if (crypto.createHash('sha256').update(String(b.code_verifier || '')).digest('base64url') !== row.challenge) return bad('invalid_grant', 'PKCE verification failed');
        if (!allowed(userRow(row.user_id))) return bad('invalid_grant');
        return json(res, 200, issue(row.user_id, row.client_id, row.method));
      }
      if (b.grant_type === 'refresh_token') {
        const g = db.prepare('SELECT * FROM mcp_grants WHERE refresh_hash=? AND revoked=0').get(sha(b.refresh_token || ''));
        if (!g || g.refresh_exp < now() || (b.client_id && b.client_id !== g.client_id) || !allowed(userRow(g.user_id))) return bad('invalid_grant');
        return json(res, 200, issue(g.user_id, g.client_id, g.method, g.id));                     // rotated: the old refresh token stops working
      }
      return bad('unsupported_grant_type');
    }
    return false;
  }

  // ---- MCP ----
  const TOOLS = [
    { name: 'erp_whoami', description: 'Who you are working as in Trigon ERP (user, role, project scope), today\'s date, and which areas can be read and written. Call it first.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'erp_read', description: 'Read any ERP page the user can open, as JSON, with the user\'s permissions (GET /api/<path>). Examples: projects, projects/12, invoices, bills, payments, project-summary, financials, ledger, accounts, journal_entries, vat, corporate-tax, aging, cashflow, bank, bank_accounts, cheques, bank_guarantees, employees, payroll, attendance, hr/leave, hr/requests, staff_statements, expense_claims, petty_custody, partners, purchase_orders, rfqs, spend-approvals, approvals, subcontracts, sub_certs, claims, variations, boq_items, site_reports, tasks, schedule, tenders, quotes, stock_items, stock_moves, equipment, hire, fixed_assets, documents, dashboard, compliance, statement, audit. params = the page\'s query parameters (e.g. {"project_id": 12}). Long lists are cut (the total is given). IBAN / Emirates ID / passport / bank numbers are masked.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' }, params: { type: 'object' } }, required: ['path'] }, annotations: { readOnlyHint: true } },
    { name: 'erp_write', description: 'Create (method POST, path "<area>") or change one record (method PUT, path "<area>/<id>") with the user\'s permissions; the ERP\'s own validation, numbering and audit log apply, and the result or the ERP\'s refusal is returned word for word. Areas: parties (clients / suppliers: type, name, code (short client code used in the quotation number), trn, address, email, phone), projects, quotes (client_id, project_name, contract_role main|sub, items [{section, description, unit, qty, rate, vat:"std"}], terms, notes, payment_terms, scope …), tasks, site_reports, variations, boq_items, rfqs, purchase_orders (draft only), notes, tenders, stock_items. Read the record first (erp_read) and send only the fields to change. Anything else (money documents, deletions, actions) goes through erp_propose for the user to approve.',
      inputSchema: { type: 'object', properties: { method: { type: 'string', enum: ['POST', 'PUT'] }, path: { type: 'string' }, body: { type: 'object' } }, required: ['method', 'path', 'body'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false } },
    { name: 'erp_propose', description: 'Propose any other change for the user to approve in the ERP: money documents (bills / expenses, payments, petty cash hand-overs and returns, expense claims and their approval, partner movements, journal entries, fixed assets, payroll steps, invoices, receipts), deletions (DELETE) and actions (approve, convert, send, award, receive…). Nothing runs now: the proposal appears in the ERP under "Claude proposals" and runs, step by step in order, through the user\'s own sign-in and every ERP check only when the user presses Approve there. Give a clear summary (what, why, amounts, dates) in the user\'s language; then tell the user in the chat what you proposed and that it waits for their approval in the ERP. Steps: method POST / PUT / DELETE, path as the ERP API ("bills", "payments", "petty_custody/handover", "bills/24"…), body. "$1.id" in a later step = the id step 1 created (e.g. a bill, then its payment). Read the screens\' data with erp_read first so field names and ids are right. Up to 100 steps.',
      inputSchema: { type: 'object', properties: { summary: { type: 'string' }, steps: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'object', properties: { method: { type: 'string', enum: ['POST', 'PUT', 'DELETE'] }, path: { type: 'string' }, body: { type: 'object' }, note: { type: 'string' } }, required: ['method', 'path'] } } }, required: ['summary', 'steps'] },
      annotations: { readOnlyHint: false, destructiveHint: false } },
    { name: 'erp_proposals', description: 'Your proposals and what happened to them (pending, applied, failed with the ERP\'s message, rejected), newest first; or one by id.', inputSchema: { type: 'object', properties: { id: { type: 'integer' } } }, annotations: { readOnlyHint: true } },
    { name: 'erp_upload', description: `Attach a file (PDF, photo, Word, Excel, text; at most 8 MB) to one ERP record, with the user's permissions; audited "[via Claude]". entity: ${Object.keys(DOC_TABLE).join(', ')} (company = the company's own papers, entity_id 0). doc_type: ${ctx.DOC_TYPE_KEYS ? ctx.DOC_TYPE_KEYS.join(', ') : 'drawing, delivery_note, supplier_invoice, contract, rfi, submittal, hse, site_photo, other'}; for an employee: ${HR_DOC_TYPE_KEYS.join(', ')}. A small file (up to 2 MB) can be given as data_base64. Otherwise leave data_base64 out: the tool checks the record and returns a one-time upload_url (15 minutes, single use) and the exact command to send the file's bytes there with an HTTP PUT; the answer to that PUT is the new document's id.`,
      inputSchema: { type: 'object', properties: { entity: { type: 'string', enum: Object.keys(DOC_TABLE) }, entity_id: { type: 'integer' }, name: { type: 'string', description: 'file name, e.g. R1150-subcontract-signed.pdf' },
        doc_type: { type: 'string' }, category: { type: 'string', description: 'free text shown in the list, e.g. Signed subcontract' }, expiry_date: { type: 'string', description: 'YYYY-MM-DD, for papers that expire' },
        data_base64: { type: 'string', description: 'the file itself, base64 (small files only)' } }, required: ['entity', 'entity_id', 'name'] },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false } },
    { name: 'erp_guide', description: 'Search the Trigon ERP user guide (Arabic and English) for how something is done in the system.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, annotations: { readOnlyHint: true } },
  ];
  // ---- files ----
  const fileMeta = (user, args) => {
    const entity = String(args.entity || ''), entity_id = +args.entity_id || 0;
    if (!(entity in DOC_TABLE)) throw access.fail(400, `entity must be one of: ${Object.keys(DOC_TABLE).join(', ')}`);
    if (DOC_TABLE[entity] ? !(entity_id > 0 && db.prepare(`SELECT 1 FROM ${DOC_TABLE[entity]} WHERE id=?`).get(entity_id)) : entity_id !== 0) throw access.fail(404, `No ${entity} with id ${entity_id}`);
    if (ctx.docAllowed && !ctx.docAllowed(user.role, entity, true)) throw access.fail(403, `The user's role cannot attach files to a ${entity}`);
    const name = String(args.name || '').trim().slice(0, 120); if (!name) throw access.fail(400, 'Give the file name (name)');
    if (args.expiry_date && !/^\d{4}-\d{2}-\d{2}$/.test(String(args.expiry_date))) throw access.fail(400, 'expiry_date must be YYYY-MM-DD');
    return { entity, entity_id, name, doc_type: args.doc_type ? String(args.doc_type).slice(0, 40) : null, category: String(args.category || '').slice(0, 120), expiry_date: args.expiry_date || null };
  };
  // the ERP's own POST /api/documents, as the user, with a session that lives for this call only
  async function attach(user, method, port, meta, buf, mime) {
    if (!buf.length) throw access.fail(400, 'The file is empty');
    if (buf.length > FILE_MAX) throw access.fail(413, 'The file is larger than 8 MB');
    const token = ctx.createSession(user.id, method || 'password');
    try {
      return await access.call({ port, cookie: `sid=${token}`, via: ctx.internalSecret, method: 'POST', path: 'documents',
        body: { entity: meta.entity, entity_id: meta.entity_id, name: meta.name, doc_type: meta.doc_type, category: meta.category, expiry_date: meta.expiry_date, data: `data:${mime};base64,${buf.toString('base64')}` } });
    } finally { db.prepare('DELETE FROM sessions WHERE token=?').run(token); }
  }
  async function uploadTool(grant, user, req, args) {
    const meta = fileMeta(user, args);
    if (args.data_base64) {
      const b64 = String(args.data_base64).replace(/^data:[\w/+.-]+;base64,/, '').replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) throw access.fail(400, 'data_base64 is not base64');
      const buf = Buffer.from(b64, 'base64');
      if (buf.length > INLINE_MAX) throw access.fail(413, 'Too large to send inside the call: leave data_base64 out and use the upload link');
      const out = await attach(user, grant.method, req.socket.localPort, meta, buf, sniff(buf, null, meta.name));
      log(user.username, 'mcp-upload', `Claude attached a file to ${meta.entity} ${meta.entity_id}`);
      return { document_id: out.id, entity: meta.entity, entity_id: meta.entity_id, name: meta.name, size: buf.length };
    }
    db.prepare('DELETE FROM mcp_uploads WHERE expires<?').run(now() - 864e5);
    const tk = rnd();
    db.prepare('INSERT INTO mcp_uploads(token_hash,user_id,grant_id,meta,expires,created) VALUES(?,?,?,?,?,?)').run(sha(tk), user.id, grant.id, JSON.stringify(meta), now() + UPLOAD_TTL, iso());
    const url = `${base()}/mcp/upload/${tk}`;
    return { upload_url: url, method: 'PUT', expires_in_seconds: UPLOAD_TTL / 1000, max_bytes: FILE_MAX, entity: meta.entity, entity_id: meta.entity_id, name: meta.name,
      command: `curl -sS -X PUT --data-binary @"<path to the file>" -H "Content-Type: ${EXT_MIME[(meta.name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream'}" "${url}"`,
      note: 'Send the file\'s bytes as the request body. The link works once; the answer is {"document_id":…}. If it fails, call erp_upload again for a new link.' };
  }
  // PUT /mcp/upload/<token>: the file's bytes. The link itself is the permission (one record, one file, once, 15 minutes); the file is then
  // attached as the user who asked for the link, through the ERP's own route, if that user and the connection are still allowed
  async function uploadLink(req, res, tk) {
    if (!['PUT', 'POST'].includes(req.method)) { res.writeHead(405, { Allow: 'PUT, POST' }); res.end(); return true; }
    const row = db.prepare('SELECT * FROM mcp_uploads WHERE token_hash=?').get(sha(tk));
    if (!row || row.used || row.expires < now()) { req.resume(); return json(res, 404, { error: 'This upload link is not valid (used, expired or unknown); ask erp_upload for a new one' }); }
    if (db.prepare('UPDATE mcp_uploads SET used=1 WHERE token_hash=? AND used=0').run(row.token_hash).changes !== 1) { req.resume(); return json(res, 409, { error: 'This upload link was already used' }); }
    const g = db.prepare('SELECT * FROM mcp_grants WHERE id=? AND revoked=0').get(row.grant_id), user = userRow(row.user_id);
    if (!g || !allowed(user)) { req.resume(); return json(res, 403, { error: 'This connection is no longer allowed' }); }
    const tooBig = () => { res.writeHead(413, { 'Content-Type': 'application/json', Connection: 'close' }); res.end(JSON.stringify({ error: 'The file is larger than 8 MB' })); return true; };
    if (+req.headers['content-length'] > FILE_MAX) { req.resume(); return tooBig(); }
    // read at most 8 MB; past that the rest is drained (not kept) and refused
    const buf = await new Promise((ok, no) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n <= FILE_MAX) c.push(d); }); req.on('end', () => ok(n > FILE_MAX ? null : Buffer.concat(c))); req.on('error', no); }).catch(() => null);
    if (!buf) return tooBig();
    const meta = JSON.parse(row.meta);
    try {
      const out = await attach(user, g.method, req.socket.localPort, meta, buf, sniff(buf, req.headers['content-type'], meta.name));
      db.prepare('UPDATE mcp_uploads SET document_id=? WHERE token_hash=?').run(out.id, row.token_hash);
      log(user.username, 'mcp-upload', `Claude attached a file to ${meta.entity} ${meta.entity_id}`);
      return json(res, 200, { document_id: out.id, entity: meta.entity, entity_id: meta.entity_id, name: meta.name, size: buf.length });
    } catch (e) { if (!e.status) ctx.logError?.(e, req); return json(res, e.status || 500, { error: e.status ? e.message : 'The upload failed' }); }
  }
  const rate = new Map();
  async function callTool(grant, user, req, name, args) {
    const t = now(), w = (rate.get(grant.id) || []).filter(x => t - x < 10 * 60e3); if (w.length >= 600) throw access.fail(429, 'Too many requests; wait a few minutes'); w.push(t); rate.set(grant.id, w);
    if (name === 'erp_guide') return ctx.guideSearch ? ctx.guideSearch(String(args.query || '').slice(0, 300)) : [];
    if (name === 'erp_whoami') {
      const scope = ctx.siteScope ? ctx.siteScope(user) : null, S = ctx.getSettings();
      return { user: user.username, role: user.role, projects: scope ? `limited to ${scope.projects.size} assigned project(s)` : 'all', today: ctx.today(), company: S.company_name, currency: S.currency || 'AED',
        readable: [...access.READ_AREAS], writable: [...access.WRITE_AREAS], files: 'erp_upload: attach a file to a record (project, supplier, bill, invoice, purchase order, subcontract, employee…)', never: 'delete; tax invoices, payments, bills, journals, payroll, HR, users, settings; approve / send / convert / void' };
    }
    if (name === 'erp_propose') {
      const summary = String(args.summary || '').trim().slice(0, 4000), steps = Array.isArray(args.steps) ? args.steps : [];
      if (!summary) throw access.fail(400, 'A proposal needs a summary the user can read');
      if (!steps.length || steps.length > 100) throw access.fail(400, 'A proposal has 1–100 steps');
      const clean = steps.map((st, i) => access.checkStep(st, i + 1));
      const id = Number(db.prepare('INSERT INTO mcp_proposals(user_id,grant_id,summary,steps,created) VALUES(?,?,?,?,?)').run(user.id, grant.id, summary, JSON.stringify(clean), iso()).lastInsertRowid);
      log(user.username, 'mcp-propose', `Claude proposal #${id} (${clean.length} step(s)) waiting for approval`);
      if (ctx.notify) ctx.notify(user.id, { title: `مقترح من Claude #${id} / Claude proposal #${id}`, body: summary.slice(0, 300), url: `#claude/${id}` }).catch(() => {});
      return { proposal_id: id, status: 'pending', steps: clean.length, approve_at: `${base()}/#claude/${id}`, note: 'Nothing has run. The user approves or rejects it in the ERP (Claude proposals).' };
    }
    if (name === 'erp_proposals') {
      const rows = args.id ? db.prepare('SELECT * FROM mcp_proposals WHERE id=? AND user_id=?').all(+args.id, user.id) : db.prepare('SELECT * FROM mcp_proposals WHERE user_id=? ORDER BY id DESC LIMIT 20').all(user.id);
      return rows.map(r => ({ id: r.id, status: r.status, summary: r.summary, created: r.created, decided_at: r.decided_at, decided_by: r.decided_by, applied_steps: r.applied_steps, steps: JSON.parse(r.steps).length, error: r.error, results: r.results ? JSON.parse(r.results) : [] }));
    }
    if (name === 'erp_upload') return uploadTool(grant, user, req, args);
    if (name !== 'erp_read' && name !== 'erp_write') throw access.fail(400, 'Unknown tool');
    // a short-lived session of this user (same sign-in method as when the connection was approved), only for this call
    const token = ctx.createSession(user.id, grant.method || 'password'), session = { port: req.socket.localPort, cookie: `sid=${token}`, via: ctx.internalSecret };
    try { return name === 'erp_read' ? await access.read(session, args, process.env.MCP_PERSONAL_DATA === '1') : await access.write(session, args); }
    finally { db.prepare('DELETE FROM sessions WHERE token=?').run(token); }
  }
  async function mcp(req, res) {
    const B = base(), challenge = { 'WWW-Authenticate': `Bearer resource_metadata="${B}/.well-known/oauth-protected-resource"` };
    const m = /^Bearer\s+([\w-]+)$/i.exec(req.headers.authorization || ''), g = m && db.prepare('SELECT * FROM mcp_grants WHERE access_hash=? AND revoked=0').get(sha(m[1]));
    if (!g || g.access_exp < now()) return json(res, 401, { error: 'invalid_token' }, challenge);
    const user = userRow(g.user_id);
    if (!allowed(user)) return json(res, 403, { error: 'This ERP account is not allowed to use the Claude connector' });
    if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST' }); res.end(); return true; }
    // room for a small file inside erp_upload (base64)
    let msg; try { msg = JSON.parse(await readBody(req, 4 * 1024 * 1024)); } catch { return json(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    db.prepare('UPDATE mcp_grants SET last_used=? WHERE id=?').run(iso(), g.id);
    const one = async r => {
      if (!r || r.jsonrpc !== '2.0' || typeof r.method !== 'string') return { jsonrpc: '2.0', id: r?.id ?? null, error: { code: -32600, message: 'Invalid request' } };
      if (r.id === undefined) return null;                                                     // a notification: nothing to answer
      const ok = result => ({ jsonrpc: '2.0', id: r.id, result });
      if (r.method === 'initialize') return ok({ protocolVersion: PROTOCOLS.includes(r.params?.protocolVersion) ? r.params.protocolVersion : PROTOCOLS[0], capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'trigon-erp', version: '1.0.0' },
        instructions: 'Trigon ERP (construction company, UAE). You act as the signed-in user with their permissions. Call erp_whoami first. Read with erp_read before writing. erp_write changes ordinary records at once (clients & suppliers, projects, quotations, tasks…). Every money entry, deletion or action is an erp_propose: it waits for the user to approve it in the ERP, step by step through the user\'s own sign-in and checks; never say it was done before erp_proposals shows it applied. Give the user a short summary of each proposal in the chat. Every change is audited as made via Claude; tell the user what you changed (area and record number) so they can review it.' });
      if (r.method === 'ping') return ok({});
      if (r.method === 'tools/list') return ok({ tools: TOOLS });
      if (r.method === 'tools/call') {
        const name = r.params?.name, args = r.params?.arguments && typeof r.params.arguments === 'object' ? r.params.arguments : {};
        try { const out = await callTool(g, user, req, name, args); return ok({ content: [{ type: 'text', text: JSON.stringify(out ?? null) }], structuredContent: out && typeof out === 'object' && !Array.isArray(out) ? out : { result: out ?? null } }); }
        catch (e) { if (!e.status) ctx.logError?.(e, req); return ok({ content: [{ type: 'text', text: e.status ? e.message : 'The tool failed' }], isError: true }); }
      }
      return { jsonrpc: '2.0', id: r.id, error: { code: -32601, message: 'Method not found' } };
    };
    const out = Array.isArray(msg) ? (await Promise.all(msg.map(one))).filter(Boolean) : await one(msg);
    if (out == null || (Array.isArray(out) && !out.length)) { res.writeHead(202); res.end(); return true; }
    return json(res, 200, out);
  }

  // ---- proposals in the ERP: the user (or an administrator) sees them and approves or rejects; approving runs the steps in order
  //      through THIS person's own session (their role, every ERP check), marked in the audit log; it stops at the first refusal
  const view = r => ({ id: r.id, status: r.status, summary: r.summary, created: r.created, decided_by: r.decided_by, decided_at: r.decided_at,
    applied_steps: r.applied_steps, error: r.error, steps: JSON.parse(r.steps), results: r.results ? JSON.parse(r.results) : [], user: db.prepare('SELECT username FROM users WHERE id=?').get(r.user_id)?.username });
  const running = new Set();
  async function proposalsApi(req, res, url, id, act, me) {
    const admin = ctx.can(me.role, 'GET', 'audit'), mine = r => r && (admin || r.user_id === me.id);
    if (req.method === 'GET' && !id) {
      const st = url.searchParams.get('status');
      const rows = db.prepare(`SELECT * FROM mcp_proposals ${admin ? 'WHERE 1=1' : 'WHERE user_id=?'} ${st ? 'AND status=?' : ''} ORDER BY id DESC LIMIT 200`).all(...(admin ? [] : [me.id]), ...(st ? [st] : []));
      return ctx.send(res, 200, rows.map(view)), true;
    }
    const r = /^\d+$/.test(id || '') ? db.prepare('SELECT * FROM mcp_proposals WHERE id=?').get(+id) : null;
    if (!mine(r)) return ctx.send(res, 404, { error: 'not found' }), true;
    if (req.method === 'GET' && !act) return ctx.send(res, 200, view(r)), true;
    if (req.method !== 'POST' || !['approve', 'reject'].includes(act)) return false;
    if (req.headers.authorization) return ctx.send(res, 403, { error: 'A proposal is approved in the ERP, not through the connector' }), true;   // never by a token
    if (!['pending', 'failed'].includes(r.status) || running.has(r.id)) return ctx.send(res, 409, { error: `This proposal is ${running.has(r.id) ? 'running' : r.status}` }), true;
    if (act === 'reject') {
      db.prepare("UPDATE mcp_proposals SET status='rejected',decided_by=?,decided_at=? WHERE id=?").run(me.username, iso(), r.id);
      ctx.audit(req, 'mcp-reject', 'mcp_proposals', r.id, `Claude proposal #${r.id} rejected`);
      return ctx.send(res, 200, view(db.prepare('SELECT * FROM mcp_proposals WHERE id=?').get(r.id))), true;
    }
    running.add(r.id);
    const steps = JSON.parse(r.steps), results = r.results ? JSON.parse(r.results) : [];
    let i = r.applied_steps, error = null;
    try {
      ctx.audit(req, 'mcp-approve', 'mcp_proposals', r.id, `Claude proposal #${r.id} approved (steps ${i + 1}–${steps.length})`);
      const session = { port: req.socket.localPort, cookie: req.headers.cookie, via: ctx.internalSecret, proposal: r.id };
      for (; i < steps.length; i++) {
        const st = steps[i];
        try {
          const path = st.path.split('/').map(x => String(access.fillIds(x, results))).join('/');
          const out = await access.call({ ...session, method: st.method, path, body: st.body ? access.fillIds(st.body, results) : undefined });
          results[i] = { ok: true, id: out && out.id != null ? out.id : null };
        } catch (e) { error = `Step ${i + 1}: ${e.status ? e.message : 'failed'}`; results[i] = { ok: false, error: e.status ? e.message : 'failed' }; break; }
      }
    } finally { running.delete(r.id); }
    db.prepare('UPDATE mcp_proposals SET status=?,decided_by=?,decided_at=?,applied_steps=?,results=?,error=? WHERE id=?')
      .run(error ? 'failed' : 'applied', me.username, iso(), i, JSON.stringify(results), error, r.id);
    return ctx.send(res, 200, view(db.prepare('SELECT * FROM mcp_proposals WHERE id=?').get(r.id))), true;
  }

  ctx.mcpHandler = async (req, res, url) => {
    if (!enabled()) return false;                                                               // off: these addresses do not exist
    if (url.pathname === '/mcp') return mcp(req, res);
    const up = /^\/mcp\/upload\/([\w-]{20,100})$/.exec(url.pathname); if (up) return uploadLink(req, res, up[1]);
    return oauth(req, res, url);
  };
  return {
    // the user's own connections (an administrator sees everyone's), and disconnecting one
    async handle(req, res, url, [a, b, id, act], me) {
      if (a === 'mcp' && b === 'proposals') return proposalsApi(req, res, url, id, act, me);
      if (a !== 'mcp' || b !== 'connections') return false;
      const admin = ctx.can(me.role, 'GET', 'audit');
      if (req.method === 'GET') return ctx.send(res, 200, { enabled: enabled(), allowed: allowed(userRow(me.id)), url: enabled() ? `${base()}/mcp` : null,
        connections: db.prepare(`SELECT g.id,g.client_name,g.created,g.last_used,u.username FROM mcp_grants g JOIN users u ON u.id=g.user_id WHERE g.revoked=0 ${admin ? '' : 'AND g.user_id=?'} ORDER BY g.id DESC`).all(...(admin ? [] : [me.id])) }), true;
      if (req.method === 'DELETE' && /^\d+$/.test(id || '')) {
        const g = db.prepare('SELECT * FROM mcp_grants WHERE id=? AND revoked=0').get(+id);
        if (!g || (!admin && g.user_id !== me.id)) return ctx.send(res, 404, { error: 'not found' }), true;
        db.prepare('UPDATE mcp_grants SET revoked=1,access_hash=NULL,refresh_hash=NULL WHERE id=?').run(+id);
        ctx.audit(req, 'mcp-disconnect', 'mcp', +id, g.client_name || 'Claude');
        return ctx.send(res, 200, { ok: 1 }), true;
      }
      return false;
    },
  };
};
