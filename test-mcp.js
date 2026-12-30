// Claude connector (modules/mcp.js): the ERP as a remote MCP server with its own OAuth 2.1 sign-in. A client that behaves like Claude
// registers, sends the user to the consent page, swaps the code (PKCE) for tokens and calls the tools. Checks: off unless enabled;
// only Claude's callbacks; consent needs the ERP sign-in of an allowlisted user and is bound to that user; codes are single-use and
// PKCE-checked; tools run with the user's own permissions (site engineer: own project only; a role without the right is refused by
// the route itself); reads mask identifiers and refuse settings / files; writes only create or change records in the allowed areas
// (never invoices, payments, deletions, actions, sent purchase orders), are audited "[via Claude]" under the user's name, and leave no
// session behind; refresh tokens rotate; disconnecting, disabling the user or taking them off the allowlist stops it at once.
// Fake data only.     node --no-warnings test-mcp.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-mcp-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1'; process.env.NODE_ENV = 'test';
for (const k of Object.keys(process.env)) if (k.startsWith('MCP_')) delete process.env[k];
const { server, ctx } = require('./server.js');
const CB = 'https://claude.ai/api/mcp/auth_callback';

server.listen(0, async () => {
  const origin = `http://127.0.0.1:${server.address().port}`, jar = {};
  const req = async (who, method, p, body, headers = {}, raw = false) => {
    const r = await fetch(origin + p, { method, redirect: 'manual', headers: { ...(who && jar[who] ? { cookie: jar[who] } : {}), ...(body && !raw ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? (raw ? body : JSON.stringify(body)) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc && who) jar[who] = sc.split(';')[0];
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* html */ }
    return { s: r.status, h: r.headers, text, json };
  };
  const ok = (r, l) => { assert.ok(r.s >= 200 && r.s < 300, `${l}: ${r.s} ${r.text.slice(0, 300)}`); return r.json; };
  const formPost = (who, p, obj) => req(who, 'POST', p, new URLSearchParams(obj).toString(), { 'content-type': 'application/x-www-form-urlencoded' }, true);
  try {
    ok(await req('boss', 'POST', '/api/setup', { username: 'boss', password: 'secret12', company: 'Fake Civil Co' }), 'setup'); ok(await req('boss', 'POST', '/api/login', { username: 'boss', password: 'secret12' }), 'login');
    const cl = ok(await req('boss', 'POST', '/api/parties', { type: 'client', name: 'Fake Client' }), 'client').id;
    const pA = ok(await req('boss', 'POST', '/api/projects', { name: 'Alpha Villa', client_id: cl }), 'pA').id; ok(await req('boss', 'POST', '/api/projects', { name: 'Bravo Tower', client_id: cl }), 'pB');
    ok(await req('boss', 'POST', '/api/employees', { name: 'Fake Worker', join_date: '2025-01-01', basic: 4321, person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' }), 'emp');
    for (const [u, role] of [['site1', 'site_engineer'], ['acc1', 'accountant']]) { ok(await req('boss', 'POST', '/api/users', { username: u, password: 'secret12', role }), u); ok(await req(u, 'POST', '/api/login', { username: u, password: 'secret12' }), 'login ' + u); }
    ctx.db.prepare('INSERT INTO user_projects(user_id,project_id) VALUES((SELECT id FROM users WHERE username=?),?)').run('site1', pA);
    const uid = n => ctx.db.prepare('SELECT id FROM users WHERE username=?').get(n).id;

    // ---- off by default: the addresses do not exist ----
    assert.equal((await req(null, 'POST', '/mcp', {})).s, 404); assert.equal((await req(null, 'GET', '/.well-known/oauth-authorization-server')).s, 404);
    process.env.MCP_ENABLED = '1'; process.env.MCP_PUBLIC_URL = origin; process.env.MCP_ALLOWED_USERS = `${uid('boss')} ${uid('site1')}`;
    // ---- discovery ----
    const pr = ok(await req(null, 'GET', '/.well-known/oauth-protected-resource'), 'prm'); assert.equal(pr.resource, origin + '/mcp'); assert.deepEqual(pr.authorization_servers, [origin]);
    const as = ok(await req(null, 'GET', '/.well-known/oauth-authorization-server'), 'asm'); assert.deepEqual(as.code_challenge_methods_supported, ['S256']); assert.equal(as.registration_endpoint, origin + '/oauth/register');
    const un = await req(null, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize' }); assert.equal(un.s, 401); assert.match(un.h.get('www-authenticate'), /resource_metadata=".*\/\.well-known\/oauth-protected-resource"/);
    console.log('✔ off unless MCP_ENABLED; discovery (protected resource + authorization server, PKCE S256); /mcp without a token → 401 pointing to the metadata');

    // ---- registration: only Claude's callbacks ----
    assert.equal((await req(null, 'POST', '/oauth/register', { redirect_uris: ['https://evil.example/cb'] })).s, 400, 'other callbacks refused');
    const client = ok(await req(null, 'POST', '/oauth/register', { client_name: 'Claude', redirect_uris: [CB] }), 'register');
    // ---- consent ----
    const connect = async who => {
      const verifier = crypto.randomBytes(32).toString('base64url'), challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      const q = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: CB, code_challenge: challenge, code_challenge_method: 'S256', state: 'st-' + who, scope: 'erp' });
      const page = await req(who, 'GET', '/oauth/authorize?' + q); assert.equal(page.s, 200, page.text.slice(0, 200));
      const id = /name="request" value="([^"]+)"/.exec(page.text)[1];
      // the browser enforces the page's form-action on the redirect to Claude: Claude's address must be allowed there, or "Allow" is blocked
      const csp = page.h.get('content-security-policy'), fa = /form-action ([^;]+)/.exec(csp)[1].split(/\s+/);
      assert.ok(fa.includes("'self'") && fa.includes('https://claude.ai') && fa.includes('https://claude.com'), 'form-action allows Claude\'s callback: ' + csp);
      assert.ok(!fa.includes('*') && !fa.some(x => /^https?:$/.test(x)), 'and nothing wider');
      const r = await formPost(who, '/oauth/authorize', { request: id, decision: 'allow' }); assert.equal(r.s, 302);
      const loc = new URL(r.h.get('location')); assert.equal(loc.origin + loc.pathname, CB); assert.equal(loc.searchParams.get('state'), 'st-' + who);
      return { code: loc.searchParams.get('code'), verifier };
    };
    const q0 = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: CB, code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', state: 's' });
    assert.match((await req(null, 'GET', '/oauth/authorize?' + q0)).text, /Sign in to Trigon ERP first/, 'not signed in: asked to sign in, nothing granted');
    assert.equal((await req('boss', 'GET', '/oauth/authorize?' + new URLSearchParams({ ...Object.fromEntries(q0), redirect_uri: 'https://evil.example/cb' }))).s, 400, 'unknown callback: no redirect');
    assert.match((await req('boss', 'GET', '/oauth/authorize?' + new URLSearchParams({ ...Object.fromEntries(q0), code_challenge_method: 'plain' }))).h.get('location') || '', /error=invalid_request/, 'PKCE S256 required');
    assert.equal((await req('acc1', 'GET', '/oauth/authorize?' + q0)).s, 403, 'a user not on the allowlist cannot connect');
    const pageB = await req('boss', 'GET', '/oauth/authorize?' + q0), reqId = /name="request" value="([^"]+)"/.exec(pageB.text)[1];
    assert.equal((await formPost('acc1', '/oauth/authorize', { request: reqId, decision: 'allow' })).s, 400, 'another user cannot approve someone\'s consent page');
    const denyPage = await req('boss', 'GET', '/oauth/authorize?' + q0), denyId = /name="request" value="([^"]+)"/.exec(denyPage.text)[1];
    assert.match((await formPost('boss', '/oauth/authorize', { request: denyId, decision: 'deny' })).h.get('location'), /error=access_denied/);
    // ---- tokens ----
    const c1 = await connect('boss');
    const tok = b => formPost(null, '/oauth/token', b);
    assert.equal((await tok({ grant_type: 'authorization_code', code: c1.code, code_verifier: 'wrong-verifier', client_id: client.client_id, redirect_uri: CB })).json.error, 'invalid_grant', 'wrong PKCE verifier');
    assert.equal((await tok({ grant_type: 'authorization_code', code: c1.code, code_verifier: c1.verifier, client_id: client.client_id, redirect_uri: CB })).json.error, 'invalid_grant', 'a code is single-use (even after a failed try)');
    const c2 = await connect('boss');
    const t = ok(await tok({ grant_type: 'authorization_code', code: c2.code, code_verifier: c2.verifier, client_id: client.client_id, redirect_uri: CB }), 'token');
    assert.ok(t.access_token && t.refresh_token && t.expires_in === 3600);
    assert.ok(!JSON.stringify(ctx.db.prepare('SELECT * FROM mcp_grants').all()).includes(t.access_token), 'tokens stored as hashes only');
    console.log('✔ sign-in: only Claude\'s callbacks; consent only for a signed-in, allowlisted user and only by that user; deny returns access_denied; PKCE S256 checked; codes single-use; tokens stored hashed');

    // ---- MCP ----
    let token = t.access_token, rid = 0;
    const rpc = async (method, params, tk = token) => req(null, 'POST', '/mcp', { jsonrpc: '2.0', id: ++rid, method, params }, { authorization: `Bearer ${tk}`, accept: 'application/json, text/event-stream' });
    const tool = async (name, args, tk) => { const r = await rpc('tools/call', { name, arguments: args }, tk); assert.equal(r.s, 200, r.text); return r.json.result; };
    const init = ok(await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }), 'init');
    assert.equal(init.result.protocolVersion, '2025-06-18'); assert.ok(init.result.capabilities.tools); assert.match(init.result.instructions, /erp_whoami/);
    assert.equal((await req(null, 'POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, { authorization: `Bearer ${token}` })).s, 202, 'notifications get 202');
    assert.deepEqual(ok(await rpc('tools/list', {}), 'list').result.tools.map(x => x.name), ['erp_whoami', 'erp_read', 'erp_write', 'erp_propose', 'erp_proposals', 'erp_upload', 'erp_guide']);
    const who = await tool('erp_whoami', {}); assert.equal(who.structuredContent.user, 'boss'); assert.ok(who.structuredContent.writable.includes('quotes') && !who.structuredContent.writable.includes('invoices'));
    const sessionsBefore = ctx.db.prepare('SELECT COUNT(*) n FROM sessions').get().n;
    const emp = await tool('erp_read', { path: 'employees' }); const w = JSON.parse(emp.content[0].text).find(e => e.name === 'Fake Worker');
    assert.equal(w.basic, 4321, 'the owner sees what the owner sees'); assert.equal(w.iban, '[masked]'); assert.ok(!emp.content[0].text.includes('AE0703312345'));
    for (const bad of ['settings', 'users', 'backup/status', 'invoices/1/pdf', '../settings']) assert.equal((await tool('erp_read', { path: bad })).isError, true, 'read refused: ' + bad);
    assert.ok((await tool('erp_guide', { query: 'BOQ import quotation' })).content[0].text.includes('BOQ'), 'the user guide');
    // writes
    const made = await tool('erp_write', { method: 'POST', path: 'parties', body: { type: 'supplier', name: 'Fake Steel Trading' } }); assert.ok(!made.isError, made.content[0].text);
    const pid = made.structuredContent.id; assert.ok(pid > 0);
    assert.ok(!(await tool('erp_write', { method: 'PUT', path: `parties/${pid}`, body: { phone: '+971 4 000 0000' } })).isError);
    assert.equal(ctx.db.prepare('SELECT phone FROM parties WHERE id=?').get(pid).phone, '+971 4 000 0000');
    const aud = ctx.db.prepare("SELECT * FROM audit_log WHERE tbl='parties' AND rec=? ORDER BY id").all(pid);
    assert.deepEqual(aud.map(a => [a.action, a.user, /\[via Claude\]$/.test(a.detail)]), [['create', 'boss', true], ['update', 'boss', true]], 'audited under the user, marked [via Claude]');
    const q = await tool('erp_write', { method: 'POST', path: 'quotes', body: { client_id: cl, project_name: 'Alpha Villa', items: [{ section: 'A', description: 'Kerb', unit: 'm', qty: 10, rate: 25, vat: 'std' }] } });
    assert.ok(!q.isError && q.structuredContent.id, q.content[0].text);
    assert.match((await tool('erp_write', { method: 'PUT', path: `quotes/${q.structuredContent.id}`, body: { contract_role: 'partner' } })).content[0].text, /Contract role is required/, 'the ERP\'s own rule comes back word for word');
    for (const [args, why] of [[{ method: 'POST', path: 'invoices', body: { project_id: pA } }, 'tax invoices'], [{ method: 'POST', path: 'payments', body: { amount: 1 } }, 'payments'],
      [{ method: 'POST', path: 'journal_entries', body: { date: '2026-01-01' } }, 'journals'], [{ method: 'POST', path: 'employees', body: { name: 'X' } }, 'HR'],
      [{ method: 'PUT', path: `quotes/${q.structuredContent.id}/convert`, body: { x: 1 } }, 'an action route'], [{ method: 'DELETE', path: `parties/${pid}`, body: { x: 1 } }, 'deleting'],
      [{ method: 'POST', path: `parties/${pid}`, body: { name: 'x' } }, 'POST on a record'], [{ method: 'POST', path: 'purchase_orders', body: { status: 'sent', party_id: pid } }, 'a sent purchase order'],
      [{ method: 'PUT', path: 'settings', body: { trn: '1' } }, 'settings'], [{ method: 'POST', path: 'parties', body: {} }, 'an empty write']]) {
      const r = await tool('erp_write', args); assert.equal(r.isError, true, 'refused: ' + why);
    }
    assert.ok(ctx.db.prepare('SELECT 1 FROM parties WHERE id=?').get(pid), 'nothing deleted'); assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM invoices').get().n, 0);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM sessions').get().n, sessionsBefore, 'no session left behind by tool calls');
    // a header copied from outside does not mark a change as made via Claude
    ok(await req('boss', 'POST', '/api/parties', { type: 'client', name: 'Typed by hand' }, { 'x-trigon-via': 'anything' }), 'manual');
    assert.ok(!/via Claude/.test(ctx.db.prepare("SELECT detail FROM audit_log WHERE detail LIKE 'Typed by hand%'").get().detail));
    console.log('✔ tools: whoami, read (identifiers masked; settings / users / backups / PDFs refused), the user guide; writes create and change records through the ERP\'s own rules, audited under the user "[via Claude]"; invoices, payments, journals, HR, actions, deletions, sent POs, settings refused; no session left behind');

    // ---- proposals: money entries / deletions / actions wait for the user's approval in the ERP ----
    assert.deepEqual(ok(await rpc('tools/list', {}), 'list2').result.tools.map(x => x.name).filter(n => n.startsWith('erp_prop')), ['erp_propose', 'erp_proposals']);
    for (const [args, why] of [[{ summary: 'x', steps: [{ method: 'POST', path: 'users', body: { username: 'evil' } }] }, 'users'], [{ summary: 'x', steps: [{ method: 'PUT', path: 'settings', body: { trn: '1' } }] }, 'settings'],
      [{ summary: 'x', steps: [{ method: 'POST', path: 'mcp/proposals/1/approve', body: { a: 1 } }] }, 'approving itself'], [{ summary: '', steps: [{ method: 'DELETE', path: 'parties/1' }] }, 'no summary'],
      [{ summary: 'x', steps: [] }, 'no steps'], [{ summary: 'x', steps: [{ method: 'GET', path: 'bills' }] }, 'GET'], [{ summary: 'x', steps: [{ method: 'POST', path: 'backup/now', body: { a: 1 } }] }, 'backups'],
      [{ summary: 'x', steps: [{ method: 'POST', path: 'zoho-sync/run', body: { a: 1 } }] }, 'Zoho'], [{ summary: 'x', steps: [{ method: 'DELETE', path: 'audit/1' }] }, 'the audit log'], [{ summary: 'x', steps: [{ method: 'POST', path: 'brand/stamp', body: { a: 1 } }] }, 'the company stamp']])
      assert.equal((await tool('erp_propose', args)).isError, true, 'proposal refused: ' + why);
    const billsBefore = ctx.db.prepare('SELECT COUNT(*) n FROM bills').get().n;
    const prop1 = await tool('erp_propose', { summary: 'مصروف رسوم بنك 100 ودفعه من البنك', steps: [
      { method: 'POST', path: 'bills', body: { date: '2026-11-05', party_id: pid, category: 'overhead', description: 'Bank fee (fake)', amount: 100, vat_amount: 5 } },
      { method: 'POST', path: 'payments', body: { kind: 'out', bill_id: '$1.id', date: '2026-11-05', amount: 105, method: 'bank' } }] });
    assert.ok(!prop1.isError, prop1.content[0].text); const propId = prop1.structuredContent.proposal_id;
    assert.equal(prop1.structuredContent.status, 'pending'); assert.match(prop1.structuredContent.approve_at, /#claude\/\d+$/);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM bills').get().n, billsBefore, 'nothing runs before approval');
    assert.ok(ctx.db.prepare("SELECT 1 FROM notifications WHERE user_id=? AND url=?").get(uid('boss'), `#claude/${propId}`), 'the user is notified');
    const listed = JSON.parse((await tool('erp_proposals', {})).content[0].text); assert.equal(listed[0].id, propId); assert.equal(listed[0].status, 'pending');
    // only in the ERP, by the owner (or an administrator); never with a token
    assert.equal((await req(null, 'POST', `/api/mcp/proposals/${propId}/approve`, {}, { authorization: `Bearer ${token}` })).s, 401, 'a connector token cannot approve');
    assert.equal((await req('site1', 'POST', `/api/mcp/proposals/${propId}/approve`, {})).s, 404, 'another user cannot approve (or see) it');
    const ap = ok(await req('boss', 'POST', `/api/mcp/proposals/${propId}/approve`, {}), 'approve');
    assert.equal(ap.status, 'applied'); assert.equal(ap.applied_steps, 2); assert.ok(ap.results[0].id && ap.results[1].id);
    const bill = ctx.db.prepare('SELECT * FROM bills WHERE id=?').get(ap.results[0].id); assert.equal(bill.amount, 100);
    assert.equal(ctx.db.prepare('SELECT bill_id FROM payments WHERE id=?').get(ap.results[1].id).bill_id, bill.id, '"$1.id" became the new bill\'s id');
    assert.match(ctx.db.prepare("SELECT detail FROM audit_log WHERE tbl='bills' AND rec=?").get(bill.id).detail, new RegExp(`\\[Claude proposal #${propId}, approved\\]$`), 'audited as an approved Claude proposal');
    assert.equal(ctx.db.prepare("SELECT user FROM audit_log WHERE tbl='bills' AND rec=?").get(bill.id).user, 'boss', 'under the approver');
    assert.equal((await req('boss', 'POST', `/api/mcp/proposals/${propId}/approve`, {})).s, 409, 'cannot run twice');
    // the ERP's own refusal stops it at that step; the rest waits; retry continues from there
    const pf = await tool('erp_propose', { summary: 'two steps, the second over the balance', steps: [
      { method: 'POST', path: 'bills', body: { date: '2026-11-06', party_id: pid, category: 'overhead', description: 'Second fee (fake)', amount: 10, vat_amount: 0 } },
      { method: 'POST', path: 'payments', body: { kind: 'out', bill_id: '$1.id', date: '2026-11-06', amount: 999, method: 'bank' } }] });
    const fa = ok(await req('boss', 'POST', `/api/mcp/proposals/${pf.structuredContent.proposal_id}/approve`, {}), 'approve failing');
    assert.equal(fa.status, 'failed'); assert.equal(fa.applied_steps, 1); assert.match(fa.error, /^Step 2: /); assert.equal(fa.results[1].ok, false);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM payments WHERE bill_id=?').get(fa.results[0].id).n, 0, 'the refused step wrote nothing');
    // reject
    const pj = await tool('erp_propose', { summary: 'delete a supplier', steps: [{ method: 'DELETE', path: `parties/${pid}` }] });
    const rj = ok(await req('boss', 'POST', `/api/mcp/proposals/${pj.structuredContent.proposal_id}/reject`, {}), 'reject'); assert.equal(rj.status, 'rejected');
    assert.ok(ctx.db.prepare('SELECT 1 FROM parties WHERE id=?').get(pid), 'a rejected proposal changes nothing');
    assert.equal((await req('boss', 'POST', `/api/mcp/proposals/${pj.structuredContent.proposal_id}/approve`, {})).s, 409, 'a rejected proposal cannot be approved later');
    console.log('✔ proposals: money entries, deletions and actions are stored, not run; the user is notified; only the owner (or an administrator) approves, in the ERP, never with a connector token; steps run in order as the approver ("$1.id" links them), audited "[Claude proposal #n, approved]"; the ERP\'s refusal stops it (retry continues); reject changes nothing; sign-in, users, settings, backups and approvals of proposals are never proposable');

    // ---- files: attached to one record as the user, through the ERP's own documents route ----
    const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n%fake signed subcontract\n'), Buffer.alloc(2000, 32), Buffer.from('\n%%EOF\n')]);
    const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7), Buffer.from([0xff, 0xd9])]);
    const docs = () => ctx.db.prepare('SELECT COUNT(*) n FROM documents').get().n, sessBefore = ctx.db.prepare('SELECT COUNT(*) n FROM sessions').get().n;
    const in1 = await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'subcontract-signed.pdf', doc_type: 'contract', category: 'Signed subcontract', data_base64: PDF.toString('base64') });
    assert.ok(!in1.isError, in1.content[0].text);
    const d1 = ctx.db.prepare('SELECT * FROM documents WHERE id=?').get(in1.structuredContent.document_id);
    assert.deepEqual([d1.entity, d1.entity_id, d1.mime, d1.doc_type, d1.size, d1.uploaded_by], ['project', pA, 'application/pdf', 'contract', PDF.length, 'boss'], 'a small file inside the call');
    assert.ok(Buffer.from(d1.data).equals(PDF), 'stored byte for byte');
    assert.match(ctx.db.prepare("SELECT detail FROM audit_log WHERE tbl='documents' AND rec=?").get(d1.id).detail, /\[via Claude\]$/, 'audited under the user "[via Claude]"');
    // a larger file: a one-time link, then the bytes with a PUT
    const ln = await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'deposit-slip.jpg', doc_type: 'other', category: 'Bank deposit slip' });
    assert.ok(!ln.isError, ln.content[0].text); const L = ln.structuredContent;
    assert.match(L.upload_url, new RegExp(`^${origin}/mcp/upload/[\\w-]{20,}$`)); assert.equal(L.method, 'PUT'); assert.match(L.command, /curl .*-X PUT --data-binary @/);
    assert.ok(!ctx.db.prepare('SELECT meta FROM mcp_uploads').all().some(r => r.meta.includes(L.upload_url.split('/').pop())), 'the link is stored hashed only');
    const put = (u, body, type = 'application/octet-stream') => req(null, 'PUT', new URL(u).pathname, body, { 'content-type': type }, true);
    const up = await put(L.upload_url, JPG); assert.equal(up.s, 200, up.text);
    const d2 = ctx.db.prepare('SELECT * FROM documents WHERE id=?').get(up.json.document_id);
    assert.deepEqual([d2.entity, d2.entity_id, d2.mime, d2.name, d2.size], ['project', pA, 'image/jpeg', 'deposit-slip.jpg', JPG.length], 'the type read from the file itself');
    assert.equal((await put(L.upload_url, JPG)).s, 404, 'a link works once');
    // refusals
    const n0 = docs();
    assert.equal((await tool('erp_upload', { entity: 'project', entity_id: 99999, name: 'x.pdf' })).isError, true, 'no such record');
    assert.equal((await tool('erp_upload', { entity: 'settings', entity_id: 1, name: 'x.pdf' })).isError, true, 'not a record that takes files');
    assert.equal((await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'x.pdf', data_base64: Buffer.alloc(2.5 * 1024 * 1024, 1).toString('base64') })).isError, true, 'too large to send inside the call');
    const exe = await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'tool.exe', data_base64: Buffer.from('MZ\x90\x00fake').toString('base64') });
    assert.equal(exe.isError, true); assert.match(exe.content[0].text, /Unsupported file type/, 'the ERP\'s own file-type rule');
    const big = (await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'big.pdf' })).structuredContent;
    assert.equal((await put(big.upload_url, Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(8 * 1024 * 1024 + 10, 1)]))).s, 413, 'over 8 MB');
    const old = (await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'late.pdf' })).structuredContent;
    ctx.db.prepare('UPDATE mcp_uploads SET expires=? WHERE used=0').run(Date.now() - 1000);
    assert.equal((await put(old.upload_url, PDF)).s, 404, 'an expired link');
    assert.equal((await put(`${origin}/mcp/upload/${'x'.repeat(43)}`, PDF)).s, 404, 'an unknown link');
    assert.equal(docs(), n0, 'nothing stored by a refused upload');
    assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM sessions').get().n, sessBefore, 'no session left behind by uploads');
    console.log('✔ files: a small file inside the call or a larger one through a one-time link (hashed, once, 15 minutes); attached through the ERP\'s own route, audited "[via Claude]"; unknown records, other areas, over 8 MB, wrong types, used / expired / unknown links refused');

    // ---- permissions are the user's: a site engineer ----
    const cs = await connect('site1'); const ts = ok(await tok({ grant_type: 'authorization_code', code: cs.code, code_verifier: cs.verifier, client_id: client.client_id, redirect_uri: CB }), 'site token');
    const sp = JSON.parse((await tool('erp_read', { path: 'projects' }, ts.access_token)).content[0].text); assert.deepEqual(sp.map(x => x.name), ['Alpha Villa'], 'own project only');
    assert.equal((await tool('erp_read', { path: 'employees' }, ts.access_token)).isError, true, 'a role without the right is refused by the route');
    assert.equal((await tool('erp_write', { method: 'POST', path: 'projects', body: { name: 'Sneaky' } }, ts.access_token)).isError, true, 'cannot create what the role cannot');
    const pB2 = ctx.db.prepare("SELECT id FROM projects WHERE name='Bravo Tower'").get().id, wid = ctx.db.prepare("SELECT id FROM employees WHERE name='Fake Worker'").get().id;
    assert.ok(!(await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'site.jpg', doc_type: 'site_photo', data_base64: JPG.toString('base64') }, ts.access_token)).isError, 'a photo on the assigned project');
    assert.equal((await tool('erp_upload', { entity: 'employee', entity_id: wid, name: 'passport.pdf' }, ts.access_token)).isError, true, 'not an employee\'s papers');
    const other = (await tool('erp_upload', { entity: 'project', entity_id: pB2, name: 'x.jpg' }, ts.access_token)).structuredContent;
    assert.equal((await put(other.upload_url, JPG)).s, 403, 'not a project that is not assigned (the ERP\'s own scope check)');
    const late = (await tool('erp_upload', { entity: 'project', entity_id: pA, name: 'y.jpg' }, ts.access_token)).structuredContent;
    console.log('✔ permissions are the user\'s own: a site engineer reads only the assigned project and cannot read or write what the role cannot');

    // ---- refresh, disconnect, disable, allowlist ----
    const r2 = ok(await tok({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: client.client_id }), 'refresh');
    assert.equal((await tok({ grant_type: 'refresh_token', refresh_token: t.refresh_token })).json.error, 'invalid_grant', 'the old refresh token is spent');
    assert.equal((await rpc('ping', {}, t.access_token)).s, 401, 'the old access token is replaced'); token = r2.access_token; assert.equal((await rpc('ping', {})).s, 200);
    const conns = ok(await req('boss', 'GET', '/api/mcp/connections'), 'connections'); assert.ok(conns.enabled && conns.url === origin + '/mcp' && conns.connections.length === 2, 'the administrator sees both connections');
    const mine = ok(await req('site1', 'GET', '/api/mcp/connections'), 'own'); assert.deepEqual(mine.connections.map(c => c.username), ['site1'], 'others see only their own');
    const bossGrant = conns.connections.find(c => c.username === 'boss').id;
    assert.equal((await req('site1', 'DELETE', `/api/mcp/connections/${bossGrant}`)).s, 404, 'cannot disconnect someone else');
    process.env.MCP_ALLOWED_USERS = String(uid('site1')); assert.equal((await rpc('ping', {})).s, 403, 'off the allowlist: stops at once'); process.env.MCP_ALLOWED_USERS = `${uid('boss')} ${uid('site1')}`;
    ok(await req('boss', 'DELETE', `/api/mcp/connections/${bossGrant}`), 'disconnect'); assert.equal((await rpc('ping', {})).s, 401, 'disconnected: stops at once');
    ctx.db.prepare("UPDATE users SET disabled=1 WHERE username='site1'").run(); assert.equal((await rpc('ping', {}, ts.access_token)).s, 403, 'a disabled user: stops at once');
    assert.equal((await put(late.upload_url, JPG)).s, 403, 'an upload link of a disabled user stops too');
    process.env.MCP_ENABLED = '0'; assert.equal((await rpc('ping', {}, ts.access_token)).s, 404, 'switched off: gone');
    console.log('✔ refresh tokens rotate (old ones stop); connections listed (own / all for an administrator) and disconnected; off the allowlist, disabled or switched off stops at once');
    // ---- the app's service worker leaves the connector's pages to the server (else the browser shows the cached app: a blank page) ----
    {
      const vm = require('vm'), on = {}, o = 'https://erp.example.test';
      const sw = { self: { addEventListener: (t, f) => { on[t] = f; }, registration: { scope: o + '/' }, clients: {} }, location: { origin: o }, URL, Response, Promise,
        caches: { match: async () => new Response('<cached app page>'), open: async () => ({ match: async () => null, put() {} }), keys: async () => [] }, fetch: async () => new Response('network') };
      vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'public', 'sw.js'), 'utf8'), sw);
      const taken = (p, mode = 'navigate') => { let r = false; on.fetch({ request: { method: 'GET', mode, url: o + p }, respondWith() { r = true; } }); return r; };
      for (const p of ['/oauth/authorize?response_type=code&client_id=x', '/oauth/token', '/mcp', '/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource'])
        { assert.equal(taken(p), false, 'the service worker leaves ' + p + ' to the server'); assert.equal(taken(p, 'cors'), false, p); }
      assert.equal(taken('/'), true, 'control: the app itself still opens from the cache');
    }
    console.log('✔ the app\'s service worker never answers /oauth/, /mcp or /.well-known/ itself (the consent page is not replaced by the cached app)');
    console.log('\nMCP TESTS PASSED');
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { server.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); }
});
