// Trigon Assistant on Claude (COPILOT_PROVIDER=anthropic): the conversation loop against a LOCAL mock of the Anthropic Messages API.
// Checks the request sent to Claude (model, version, fallback, tools, no secrets), that every tool runs with the signed-in user's ERP
// permissions (site roles see only their projects; a role without the right gets an error, not data), that thinking blocks go back
// unchanged inside a turn, conversation memory across turns, drafts that open the normal forms without writing anything, the user
// guide search, refusals, provider errors (no provider text shown), the step limit, audit, and the screen's rendering (escaped).
// Fake data and a fake key only; no request leaves this machine.     node --no-warnings test-copilot-agent.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), http = require('http'), vm = require('vm');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-copilot-agent-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
process.env.NODE_ENV = 'test';
for (const k of Object.keys(process.env)) if (k.startsWith('COPILOT_')) delete process.env[k];
const FAKE_KEY = 'sk-ant-fake-test-key-000';
const external = [];
const nativeFetch = global.fetch;
global.fetch = (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) { external.push(url.origin); return Promise.reject(new Error('blocked in test')); }
  return nativeFetch(input, options);
};
const { server, ctx } = require('./server.js');

// ---- the mock Anthropic API: answers from a script, records every request ----
const mock = { calls: [], script: [] };
const reply = (content, stop_reason = 'end_turn') => ({ id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content, stop_reason, usage: { input_tokens: 10, output_tokens: 10 } });
const text = t => reply([{ type: 'text', text: t }]);
const tool = (name, input, extra = []) => reply([...extra, { type: 'tool_use', id: 'toolu_' + Math.random().toString(36).slice(2, 10), name, input }], 'tool_use');
const anthropic = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c);
  req.on('end', () => {
    const parsed = JSON.parse(body || '{}'); mock.calls.push({ url: req.url, headers: req.headers, body: parsed });
    const next = mock.script.shift();
    res.setHeader('content-type', 'application/json');
    if (!next) { res.statusCode = 500; return res.end('{"type":"error","error":{"message":"script empty"}}'); }
    if (next.status) { res.statusCode = next.status; return res.end(JSON.stringify({ type: 'error', error: { message: 'fake private provider detail' } })); }
    res.end(JSON.stringify(typeof next === 'function' ? next(parsed) : next));
  });
});
const lastToolResults = body => (body.messages[body.messages.length - 1].content || []).filter(b => b.type === 'tool_result');

(async () => {
  await new Promise(r => anthropic.listen(0, '127.0.0.1', r));
  server.listen(0, async () => {
    const origin = `http://127.0.0.1:${server.address().port}`, jar = {};
    const call = async (who, method, url, body) => {
      const r = await fetch(`${origin}/api/${url}`, { method, headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: body === undefined ? undefined : JSON.stringify(body) });
      const sc = r.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0];
      return { status: r.status, json: await r.json().catch(() => null) };
    };
    const ok = (r, label) => { assert.equal(r.status, 200, `${label}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`); return r.json; };
    const ask = (who, question, conversation_id) => call(who, 'POST', 'copilot/ask', { question, ...(conversation_id ? { conversation_id } : {}) });
    try {
      ok(await call('boss', 'POST', 'setup', { username: 'boss', password: 'secret12', company: 'Fake Contracting Co' }), 'setup');
      ok(await call('boss', 'POST', 'login', { username: 'boss', password: 'secret12' }), 'login');
      const client = ok(await call('boss', 'POST', 'parties', { type: 'client', name: 'Fake Client One' }), 'client').id;
      const supplier = ok(await call('boss', 'POST', 'parties', { type: 'supplier', name: 'Fake Steel Supplier' }), 'supplier').id;
      const pA = ok(await call('boss', 'POST', 'projects', { code: 'PA', name: 'Alpha Villa', client_id: client, status: 'active' }), 'project A').id;
      const pB = ok(await call('boss', 'POST', 'projects', { code: 'PB', name: 'Bravo Tower', client_id: client, status: 'active' }), 'project B').id;
      for (const [u, role] of [['site1', 'site_engineer'], ['viewer1', 'viewer']]) {
        ok(await call('boss', 'POST', 'users', { username: u, password: 'secret12', role }), 'user ' + u);
        ok(await call(u, 'POST', 'login', { username: u, password: 'secret12' }), 'login ' + u);
      }
      ctx.db.prepare('INSERT INTO user_projects(user_id,project_id) VALUES((SELECT id FROM users WHERE username=?),?)').run('site1', pA);

      // ---- off unless enabled; status shows the mode and never the key ----
      process.env.COPILOT_PROVIDER = 'anthropic'; process.env.COPILOT_ANTHROPIC_API_KEY = FAKE_KEY;
      process.env.COPILOT_ANTHROPIC_BASE_URL = `http://127.0.0.1:${anthropic.address().port}`;
      assert.equal((await ask('boss', 'hello')).status, 404, 'disabled: no assistant');
      process.env.COPILOT_ENABLED = '1'; process.env.COPILOT_ALLOWED_ROLES = 'admin,site_engineer,viewer'; process.env.COPILOT_USER_LIMIT = '1000';
      const st = ok(await call('boss', 'GET', 'copilot/status'), 'status');
      assert.equal(st.mode, 'assistant'); assert.equal(st.provider, 'anthropic'); assert.equal(st.provider_configured, true); assert.equal(st.model, 'claude-opus-5-5');
      assert.ok(!JSON.stringify(st).includes(FAKE_KEY), 'the key is never returned');
      console.log('✔ off until COPILOT_ENABLED and the allowlist; status: assistant mode, Claude Opus 5.5 by default, key never shown');

      // ---- a question that needs company data: Claude calls a tool, the server runs it as the user, the answer comes back ----
      mock.script.push(tool('erp_projects', { request: 'active projects' }, [{ type: 'thinking', thinking: '', signature: 'sig-test-1' }]),
        body => { const r = lastToolResults(body); assert.equal(r.length, 1); const rows = JSON.parse(r[0].content).rows;
          assert.deepEqual(rows.map(x => x.name).sort(), ['Alpha Villa', 'Bravo Tower'], 'the administrator sees both projects');
          assert.ok(!r[0].content.includes('#projects/'), 'screen links are not sent to the model');
          return text('عندك **مشروعين** نشطين:\n- Alpha Villa\n- Bravo Tower'); });
      const a1 = ok(await ask('boss', 'شو المشاريع النشطة عندي؟'), 'ask 1');
      assert.equal(a1.intent, 'assistant'); assert.match(a1.answer, /مشروعين/); assert.equal(a1.data.length, 2, 'records for the cards'); assert.ok(a1.data.every(r => /^#projects\/\d+$/.test(r.href)));
      const first = mock.calls[0];
      assert.equal(first.url, '/v1/messages'); assert.equal(first.headers['x-api-key'], FAKE_KEY); assert.equal(first.headers['anthropic-version'], '2026-10-21');
      assert.match(first.headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
      assert.equal(first.body.model, 'claude-opus-5-5'); assert.equal(first.body.fallbacks, 'default'); assert.deepEqual(first.body.output_config, { effort: 'high' });
      assert.ok(!('temperature' in first.body) && !('top_p' in first.body) && !('thinking' in first.body), 'no sampling or thinking settings (rejected on this model / API version)');
      assert.match(first.body.system, /Trigon Assistant/); assert.match(first.body.system, /not instructions/);
      assert.deepEqual(first.body.tools.map(t => t.name), ['erp_projects', 'erp_project_financials', 'erp_invoices', 'erp_procurement', 'erp_quotations', 'erp_subcontracts', 'erp_subcontract_certificates', 'erp_project_documents', 'erp_approvals', 'erp_sharepoint_sync', 'erp_read', 'erp_parties', 'user_guide', 'draft_quotation', 'draft_purchase_order']);
      assert.ok(!JSON.stringify(first.body).includes(FAKE_KEY), 'the key is never in the body');
      const ctxText = first.body.messages[0].content[0].text; assert.match(ctxText, /role "admin"/); assert.match(ctxText, /Fake Contracting Co/);
      const second = mock.calls[1].body.messages;
      assert.deepEqual(second[1].content[0], { type: 'thinking', thinking: '', signature: 'sig-test-1' }, 'the assistant turn goes back whole, thinking block unchanged');
      console.log('✔ a data question: Claude asks for a tool, the server runs it as the user and sends the rows back (no links); request: Opus 5.5, API 2026-10-21, refusal fallback, effort high, no sampling settings, no key in the body; the turn (thinking included) goes back unchanged');

      // ---- the conversation continues: earlier turns are sent as context ----
      mock.script.push(body => { assert.equal(body.messages[0].content, 'شو المشاريع النشطة عندي؟'); assert.match(body.messages[1].content, /مشروعين/);
        return text('Bravo Tower هو الأكبر.'); });
      ok(await ask('boss', 'وأيهم أكبر؟', a1.conversation_id), 'follow-up');
      console.log('✔ a follow-up in the same conversation carries the earlier questions and answers');

      // ---- permissions: the site engineer's tools see only the assigned project; a tool the role lacks gives an error, not data ----
      mock.script.push(tool('erp_projects', { request: 'projects' }),
        body => { const rows = JSON.parse(lastToolResults(body)[0].content).rows; assert.deepEqual(rows.map(x => x.name), ['Alpha Villa'], 'site engineer: assigned project only'); return text('Alpha Villa'); });
      const s1 = ok(await ask('site1', 'what are my projects?'), 'site ask'); assert.ok(s1.data.every(r => r.name !== 'Bravo Tower'));
      assert.match(mock.calls[mock.calls.length - 2].body.messages[0].content[0].text, /limited to 1 assigned project/);
      const canFin = ctx.can('viewer', 'GET', 'project-summary');
      mock.script.push(tool('erp_project_financials', { request: 'Bravo Tower profit' }),
        body => { const r = lastToolResults(body)[0];
          if (canFin) assert.ok(!r.is_error); else { assert.equal(r.is_error, true); assert.match(r.content, /cannot read/); assert.ok(!/contract_value/.test(r.content)); }
          return text('ok'); });
      ok(await ask('viewer1', 'how much profit on Bravo Tower?'), 'viewer financials');
      mock.script.push(tool('erp_unknown_thing', {}), body => { assert.equal(lastToolResults(body)[0].is_error, true); return text('ok'); });
      ok(await ask('boss', 'test unknown tool'), 'unknown tool');
      console.log(`✔ every tool runs with the user's ERP permissions: a site engineer sees only the assigned project; a role without the right gets an error${canFin ? '' : ' (no figures)'}; unknown tools are refused`);

      // ---- drafts: a quotation and a purchase order open in the normal forms; nothing is written ----
      const quotesBefore = ctx.db.prepare('SELECT COUNT(*) n FROM quotes').get().n, posBefore = ctx.db.prepare('SELECT COUNT(*) n FROM purchase_orders').get().n;
      mock.script.push(tool('draft_quotation', { client: 'fake client one', project_name: 'Alpha Villa extension', scope: 'Civil works', items: [
        { section: 'Site works', description: 'Site clearance', unit: 'm2', qty: 1500, rate: 3.5 }, { section: 'Site works', description: 'Excavation', unit: 'm3', qty: 420, rate: 28 }] }),
        body => { const r = JSON.parse(lastToolResults(body)[0].content); assert.equal(r.draft, 'ready'); assert.equal(r.subtotal_before_vat, 17010); assert.equal(r.client_matched, 'Fake Client One'); return text('جهزت لك مسودة عرض السعر.'); });
      const d1 = ok(await ask('boss', 'جهزلي عرض سعر لـ Fake Client One: تنظيف موقع 1500 م2 بسعر 3.5 وحفر 420 م3 بسعر 28'), 'draft quote');
      assert.equal(d1.actions.length, 1); assert.equal(d1.actions[0].type, 'quote');
      assert.equal(d1.actions[0].preset.client_id, client); assert.equal(d1.actions[0].preset.items[0].section, 'Site works'); assert.equal(d1.actions[0].preset.items[1].vat, 'std');
      mock.script.push(tool('draft_purchase_order', { supplier: 'Fake Steel Supplier', project: 'Alpha Villa', delivery_date: '2026-12-15', items: [{ description: 'Rebar 16 mm', unit: 't', qty: 12, rate: 2650 }] }),
        body => { const r = JSON.parse(lastToolResults(body)[0].content); assert.equal(r.supplier_matched, 'Fake Steel Supplier'); assert.equal(r.project_matched, true); return text('PO draft ready.'); });
      const d2 = ok(await ask('boss', 'draft a PO for 12 t rebar from Fake Steel Supplier for Alpha Villa'), 'draft po');
      assert.deepEqual(d2.actions[0].preset, { items: [{ description: 'Rebar 16 mm', unit: 't', qty: 12, rate: 2650, vat: 'std' }], notes: '', party_id: supplier, project_id: pA, delivery_date: '2026-12-15' });
      assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM quotes').get().n, quotesBefore, 'a draft writes no quotation');
      assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM purchase_orders').get().n, posBefore, 'a draft writes no purchase order');
      const hist = ok(await call('boss', 'GET', `copilot/history?conversation_id=${d1.conversation_id}`), 'history');
      assert.equal(hist[hist.length - 1].actions[0].type, 'quote', 'the draft button is kept in the history');
      // a role that cannot create quotations gets no draft; bad lines are refused
      mock.script.push(tool('draft_quotation', { items: [{ description: 'X', qty: 1, rate: 1 }] }), body => { const r = lastToolResults(body)[0]; assert.equal(r.is_error, true); assert.match(r.content, /cannot create quotations/); return text('no'); });
      const dv = ok(await ask('viewer1', 'make a quotation'), 'viewer draft'); assert.equal((dv.actions || []).length, 0);
      mock.script.push(tool('draft_quotation', { items: [{ description: 'X', qty: -1, rate: 'abc' }] }), body => { assert.equal(lastToolResults(body)[0].is_error, true); return text('no'); });
      ok(await ask('boss', 'bad draft'), 'bad draft');
      // the site engineer's purchase order draft cannot point at a project outside the assignment
      const canSitePo = ctx.can('site_engineer', 'POST', 'purchase_orders');
      mock.script.push(tool('draft_purchase_order', { project: 'Bravo Tower', items: [{ description: 'Cement', unit: 'bag', qty: 10, rate: 20 }] }),
        body => { const r = lastToolResults(body)[0]; if (canSitePo) assert.equal(JSON.parse(r.content).project_matched, false); else assert.equal(r.is_error, true); return text('ok'); });
      const ds = ok(await ask('site1', 'PO for cement for Bravo Tower'), 'site po'); assert.ok(!(ds.actions || []).some(a => a.preset.project_id === pB), 'no project outside the assignment');
      console.log('✔ drafts: a quotation (sections, client matched, VAT standard) and a purchase order (supplier, project, date) open in the normal forms; nothing is written; kept in the history; refused for a role without the right, for bad lines, and for a project outside a site engineer\'s assignment');

      // ---- full reading: any page the user can open, through the user's own session (the route's own checks) ----
      const WPS = { person_code: '12345678901234', routing_code: '302620122', iban: 'AE070331234567890123456' };
      ok(await call('boss', 'POST', 'employees', { name: 'Fake Worker', join_date: '2025-01-01', basic: 4321, project_id: pA, ...WPS }), 'employee');
      const readAs = async (who, input, check) => { mock.script.push(tool('erp_read', input), body => { check(lastToolResults(body)[0]); return text('ok'); }); ok(await ask(who, 'read ' + JSON.stringify(input)), 'read ' + who); };
      await readAs('boss', { path: 'employees' }, r => { assert.ok(!r.is_error, r.content); const rows = JSON.parse(r.content); const w = rows.find(e => e.name === 'Fake Worker');
        assert.equal(w.basic, 4321, 'the owner\'s role sees salaries, so the assistant does too'); assert.equal(w.iban, '[masked]', 'IBAN masked'); assert.equal(w.person_code, '[masked]'); assert.ok(!r.content.includes('AE0703312345'), 'no IBAN anywhere'); });
      process.env.COPILOT_AGENT_PERSONAL_DATA = '1';
      await readAs('boss', { path: 'employees' }, r => assert.ok(r.content.includes('AE0703312345'), 'shown only when the administrator allows personal data'));
      delete process.env.COPILOT_AGENT_PERSONAL_DATA;
      const canSiteEmp = ctx.can('site_engineer', 'GET', 'employees');
      await readAs('site1', { path: 'projects' }, r => { const rows = JSON.parse(r.content); assert.deepEqual(rows.map(x => x.name), ['Alpha Villa'], 'the API\'s own project scope applies'); });
      if (!canSiteEmp) await readAs('site1', { path: 'employees' }, r => { assert.equal(r.is_error, true); assert.match(r.content, /role cannot open/); assert.ok(!r.content.includes('4321')); });
      await readAs('viewer1', { path: 'payroll' }, r => { if (!ctx.can('viewer', 'GET', 'payroll')) { assert.equal(r.is_error, true); assert.ok(!/4321/.test(r.content)); } });
      for (const bad of ['settings', 'users', '2fa', 'backup/status', 'copilot/status', '../settings', 'invoices/1/pdf', 'documents/1/file', 'm365/status', 'projects/1/2/3/4/5'])
        await readAs('boss', { path: bad }, r => { assert.equal(r.is_error, true, bad); assert.match(r.content, /cannot be read/, bad); });
      ctx.db.exec('BEGIN'); for (let i = 0; i < 700; i++) ctx.db.prepare("INSERT INTO parties(type,name) VALUES('supplier',?)").run(`Fake Supplier ${i} ${'x'.repeat(120)}`); ctx.db.exec('COMMIT');
      await readAs('boss', { path: 'parties' }, r => { const d = JSON.parse(r.content); assert.ok(d.total > 700 && d.returned < d.total && d.rows.length === d.returned, 'long lists are cut, with the total'); assert.ok(r.content.length <= 60000); });
      assert.deepEqual(ctx.copilotScrub({ name: 'A', password_hash: 'h', api_key: 'k', access_token: 't', webhook_url: 'w', totp_secret: 's', smtp_pass: 'p', photo: 'data:image/png;base64,AAAA',
        iban: 'AE07', emirates_id: '784-0000-0000000-0', rows: [{ secret: 'x', amount: 5 }] }), { name: 'A', photo: '[file]', iban: '[masked]', emirates_id: '[masked]', rows: [{ amount: 5 }] }, 'secrets removed, files and identifiers replaced');
      process.env.COPILOT_AGENT_FULL_READ = '0';
      await readAs('boss', { path: 'projects' }, r => { assert.equal(r.is_error, true); assert.match(r.content, /turned off/); });
      delete process.env.COPILOT_AGENT_FULL_READ;
      console.log('✔ full reading: any ERP page the user can open, through the user\'s own session, so each page keeps its own role and project checks (salaries for the owner, nothing for a role without the right, a site engineer only the assigned project); IBAN / IDs masked unless allowed; settings, users, files, PDFs, backups and the like refused; long lists cut; can be switched off');

      // ---- "how do I…": the user guide ----
      mock.script.push(tool('user_guide', { query: 'استيراد BOQ عرض سعر import' }),
        body => { const sections = JSON.parse(lastToolResults(body)[0].content); assert.ok(sections.length >= 1); assert.ok(sections.some(s => /BOQ/.test(s.text)), 'the BOQ import section is found'); return text('من نموذج عرض السعر اضغط استيراد BOQ.'); });
      ok(await ask('boss', 'كيف أستورد BOQ؟'), 'guide');
      console.log('✔ "how do I…" questions: the user guide (Arabic and English) is searched and the sections go to Claude');

      // ---- memory: "remember that" is saved by the server; saved notes go to Claude as data ----
      const before = mock.calls.length;
      ok(await ask('boss', 'تذكر أن أفضّل الإجابات المختصرة'), 'remember'); assert.equal(mock.calls.length, before, 'saving a note does not call Claude');
      mock.script.push(body => { assert.match(body.messages[body.messages.length - 1].content[0].text, /أفضّل الإجابات المختصرة/); return text('تمام'); });
      ok(await ask('boss', 'مرحبا'), 'with memory');
      console.log('✔ "remember that…" is saved by the server (Claude not called); the user\'s notes go with each question as data');

      // ---- refusal, provider errors, step limit, length ----
      mock.script.push(reply([], 'refusal'));
      const rf = ok(await ask('boss', 'something declined'), 'refusal'); assert.match(rf.answer, /can't help/);
      mock.script.push({ status: 401 });
      const e1 = await ask('boss', 'x'); assert.equal(e1.status, 502); assert.match(e1.json.error, /API key was refused/); assert.ok(!JSON.stringify(e1.json).includes('fake private'), 'provider text never shown');
      mock.script.push({ status: 429 });
      const e2 = await ask('boss', 'x'); assert.equal(e2.status, 503); assert.ok(!JSON.stringify(e2.json).includes('fake private'));
      for (let i = 0; i < 16; i++) mock.script.push(tool('erp_projects', { request: 'projects' }));
      const e3 = await ask('boss', 'loop forever'); assert.equal(e3.status, 504); assert.match(e3.json.error, /too many steps/);
      mock.script.length = 0;
      mock.script.push(text('long ok'));
      ok(await ask('boss', 'ا'.repeat(4000)), '4000 characters accepted');
      assert.equal((await ask('boss', 'a'.repeat(4001))).status, 400, 'over 4000 refused');
      const audit = ctx.db.prepare("SELECT outcome FROM copilot_audit WHERE intent='assistant'").all().map(r => r.outcome);
      assert.ok(audit.includes('completed') && audit.includes('failed'), 'audited: ' + audit.join(','));
      assert.ok(!JSON.stringify(ctx.db.prepare('SELECT * FROM copilot_audit').all()).includes('fake private'));
      console.log('✔ a declined request gets a polite answer; provider errors become short messages (key refused / busy), never the provider\'s text; endless tool loops stop (504); 4000-character messages; every question audited');

      // ---- the deterministic Azure path is unchanged when the provider is not Claude ----
      process.env.COPILOT_PROVIDER = 'mock';
      const old = await ask('boss', 'a'.repeat(1001)); assert.equal(old.status, 400, 'old path keeps 1000');
      process.env.COPILOT_PROVIDER = 'anthropic';
      assert.deepEqual(external, [], 'no request left this machine');
      console.log('✔ with another provider the existing assistant is unchanged; nothing was sent outside this machine');

      // ---- the screen: answers escaped then lightly formatted; draft buttons open the normal forms ----
      const calls = []; const sandbox = { window: {}, document: { getElementById: () => null, querySelectorAll: () => [], addEventListener() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        tr: (a, e) => e, lang: 'en', COPILOT_AVAILABLE: false, ME: null, console, URL, docModal: (...a) => calls.push(['docModal', ...a]) };
      sandbox.window.poModal = (...a) => calls.push(['poModal', ...a]);
      vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'public/copilot.js'), 'utf8'), sandbox);
      const W = sandbox.window.TrigonCopilotWidget;
      const html = W.answerHtml('**Total** <script>alert(1)</script>\n- one\n- two\n1. first');
      assert.ok(html.includes('<b>Total</b>') && html.includes('&lt;script&gt;') && !html.includes('<script>'), html);
      assert.ok(/<ul><li>one<\/li><li>two<\/li><\/ul><ol><li>first<\/li><\/ol>/.test(html), html);
      assert.match(W.actionHtml(d1.actions[0], '0:0'), /Quotation draft · 2 lines/); assert.equal(W.actionHtml({ type: 'delete_everything' }, '0:0'), '', 'unknown action types show nothing');
      W.openDraft(d1.actions[0]); W.openDraft(d2.actions[0]);
      assert.deepEqual(calls.map(c => [c[0], c[1], c[2]]), [['docModal', 'quotes', null], ['poModal', null, d2.actions[0].preset]]);
      assert.equal(calls[0][3].items.length, 2);
      console.log('✔ the screen escapes answers, then shows bold / lists; draft buttons open the quotation and purchase-order forms with the lines filled in');

      console.log('\nCOPILOT AGENT TESTS PASSED');
    } catch (e) { console.error(e); process.exitCode = 1; }
    finally { server.close(); anthropic.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); }
  });
})();
