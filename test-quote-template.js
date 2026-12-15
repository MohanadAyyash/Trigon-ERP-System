// Quotation print by contract role: Main Contractor → the existing template (unchanged); Subcontractor → the brand template on the
// Letterhead A background (lib/quote-sub.js). The role is required, defaults to Main Contractor, comes from the project when the
// project has one, and goes with the quotation when it becomes a project. Rate-only lines (no quantity) are shown but never counted.
// The PDF (Chrome, when available) carries exactly the quotation's totals.     node --no-warnings test-quote-template.js     Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawn } = require('child_process');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-qtpl-'));
process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
// a stand-in background for the test (the approved Letterhead A is a file in assets/letterhead/, see tools/letterhead-svg.sh)
const LH = path.join(process.env.DATA_DIR, 'lh.svg');
fs.writeFileSync(LH, '<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><text x="17" y="20" font-size="5">TEST-LETTERHEAD-A</text></svg>');
process.env.LETTERHEAD_A_SVG = LH;
const { server, ctx } = require('./server.js');
const { rateOnly, notesBlocks } = require('./lib/quote-sub');

server.listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}/api/`; let ck = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie: ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => null), r }; };
  const ok = (r, l) => { assert.equal(r.s, 200, `${l}: ${r.s} ${JSON.stringify(r.j)}`); return r.j; };
  const html = async id => { const r = await fetch(`${base}doc/quotes/${id}`, { headers: { cookie: ck } }); return { s: r.status, t: await r.text() }; };
  let proc;
  try {
    ok(await call('POST', 'setup', { username: 'boss', password: 'secret12', company: 'Fake Civil Co' }), 'setup'); ok(await call('POST', 'login', { username: 'boss', password: 'secret12' }), 'login');
    ok(await call('PUT', 'profile', { display_name: 'Fake Signer', job_title: 'Operations Manager', mobile: '+971 50 000 0000' }), 'profile');
    const cl = ok(await call('POST', 'parties', { type: 'client', name: 'Fake Main Contractor LLC' }), 'client').id;
    const A = 'Kerbs (Including Blinding)', B = 'Kerbs (Blinding by Main Contractor)', C = 'Paving';
    const items = [[A, 'Upstand kerb 305 x 150', 'm', 22058, 25], [A, 'Flush kerb 225 x 150', 'm', 1120, 25], [B, 'Upstand kerb 305 x 150', 'm', 0, 11], [B, 'Drop kerb 305 x 150', 'm', 0, 11],
      [C, 'Block paving 60 mm', 'm2', 2580, 12], [C, 'Block paving 80 mm', 'm2', 7747, 13]].map(([section, description, unit, qty, rate]) => ({ section, description, unit, qty, rate, vat: 'std' }));
    const common = { client_id: cl, project_name: 'Fake Spine Road', vat_pct: 5, items, scope: 'Kerbstone and block paving (labour only)', materials: 'Free issue by Main Contractor', contract_basis: 'Re-measurable',
      payment_terms: 'Monthly invoice every 30 days\nPayment as per the subcontract terms', notes: 'Basis:\nRe-measurable on completion.\nItems 3–4 are rate only.\nExcluded:\nAll materials.' };

    // ---- the role: required, Main Contractor by default, from the project, carried to the project ----
    const q0 = ok(await call('POST', 'quotes', common), 'quote without role').id;
    assert.equal(ctx.db.prepare('SELECT contract_role FROM quotes WHERE id=?').get(q0).contract_role, 'main', 'default: Main Contractor');
    assert.equal((await call('POST', 'quotes', { ...common, contract_role: 'partner' })).s, 400, 'only main / sub');
    assert.equal((await call('PUT', 'quotes/' + q0, { contract_role: '' })).s, 400, 'the role cannot be emptied');
    ok(await call('POST', 'projects', { name: 'Fake Tower Package', client_id: cl, contract_role: 'sub' }), 'project with a role');
    assert.equal((await call('POST', 'projects', { name: 'Bad', contract_role: 'x' })).s, 400, 'project role main / sub / none');
    const qi = ok(await call('POST', 'quotes', { ...common, project_name: ' fake tower package ' }), 'quote for that project').id;
    assert.equal(ctx.db.prepare('SELECT contract_role FROM quotes WHERE id=?').get(qi).contract_role, 'sub', 'inherited from the project');
    const qx = ok(await call('POST', 'quotes', { ...common, project_name: 'Fake Tower Package', contract_role: 'main' }), 'explicit').id;
    assert.equal(ctx.db.prepare('SELECT contract_role FROM quotes WHERE id=?').get(qx).contract_role, 'main', 'an explicit role wins');
    const list = ok(await call('GET', 'quotes'), 'list'); assert.deepEqual(list.filter(q => [q0, qi, qx].includes(q.id)).map(q => q.contract_role), ['main', 'sub', 'main'], 'the list carries the role (screen filters on it)');
    const pc = ok(await call('POST', `quotes/${qi}/convert`, {}), 'convert');
    assert.equal(ctx.db.prepare('SELECT contract_role FROM projects WHERE id=(SELECT project_id FROM quotes WHERE id=?)').get(qi).contract_role, 'sub', 'the project created from it keeps the role');
    void pc;
    // existing quotations (before this change) read as Main Contractor: the column defaults to 'main'
    assert.equal(ctx.db.prepare("SELECT dflt_value d FROM pragma_table_info('quotes') WHERE name='contract_role'").get().d, "'main'");
    console.log('✔ contract role: required (main / sub), Main Contractor by default and for existing quotations, taken from the project of the same name, kept when the quotation becomes a project');

    // ---- template selection ----
    const q = ok(await call('POST', 'quotes', { ...common, contract_role: 'sub', cover_title: 'Kerbstone & Block Paving Installation', cover_subtitle: 'Labour only — Fake Spine Road' }), 'sub quote').id;
    const doc = (await call('GET', 'quotes')).j.find(x => x.id === q);
    // rate-only lines are outside the totals: 22058×25 + 1120×25 + 2580×12 + 7747×13 = 551,450 + 28,000 + 30,960 + 100,711 = 711,121
    assert.equal(doc.subtotal, 711121); assert.equal(doc.vat, 35556.05); assert.equal(doc.total, 746677.05);
    assert.deepEqual(items.map(rateOnly), [false, false, true, true, false, false]);
    const sub = await html(q); assert.equal(sub.s, 200);
    assert.ok(sub.t.includes('tpl-sub') && sub.t.includes('data:image/svg+xml;base64,' + fs.readFileSync(LH).toString('base64')), 'subcontractor: the brand template on the Letterhead A background');
    assert.ok(!sub.t.includes('cv-band'), 'not the main-contractor cover');
    for (const s of ['Quotation for Kerbstone &amp; Block Paving Installation', 'Labour only — Fake Spine Road', 'Free issue by Main Contractor', 'Fake Main Contractor LLC', 'AED 711,121.00', 'AED 35,556.05', 'AED 746,677.05',
      '711,121.00', '746,677.05', 'Notes &amp; Exclusions', 'Monthly invoice every 30 days', 'Fake Signer', 'Operations Manager', 'Page " counter(page)']) assert.ok(sub.t.includes(s), 'sub template shows: ' + s);
    assert.equal((sub.t.match(/>Rate only</g) || []).length, 2, 'rate-only lines say "Rate only" in the amount'); assert.equal((sub.t.match(/>—</g) || []).length, 2, 'and "—" for the quantity');
    assert.ok(!/profit|margin|cost|budget/i.test(sub.t.replace(/<style>[\s\S]*?<\/style>/, '')), 'no internal figures');
    // a full cover must still be signed and stamped on page 1: long scope (it is the title), six payment stages, stamp + signature images
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    ok(await call('PUT', 'brand/stamp', { data: PNG }), 'stamp'); ok(await call('PUT', 'brand/signature', { data: PNG }), 'signature');
    const full = { ...common, contract_role: 'sub', attention: 'Eng. Fake Person – Project Manager', contract_basis: 'Re-measurable, unit rates', materials: 'All materials supplied by us unless stated otherwise',
      scope: 'Supply and installation of interlocking pavers, kerbstones, sub-base, road base, and all associated earthworks, levelling, compaction and testing as per drawings and specifications provided by the consultant',
      payment_terms: ['10%: Advance payment upon signing of the contract against an advance payment bank guarantee of equal value', '20%: Upon mobilisation of plant, equipment and manpower to site and approval of materials submittals',
        '50%: Monthly progress payments against works certified by the consultant within 30 days of submission', '10%: Upon substantial completion and issue of the taking-over certificate',
        '5%: Upon final handover of as-built drawings, warranties and authority approvals', '5%: Retention released at the end of the 12-month defects liability period'].join('\n') };
    const qL = ok(await call('POST', 'quotes', full), 'full quote').id, long = await html(qL);
    assert.match(long.t, /<h1 class="long">Quotation for Supply and installation/, 'a long title prints smaller'); assert.match(sub.t, /<h1>Quotation for Kerbstone/, 'a short one keeps the large title');
    assert.match(long.t, /<div class="mid"><p class="lead">We are pleased to submit[^<]*<\/p><div class="tot">/, 'the submission sentence sits beside the totals box');
    assert.match(long.t.split('<section class="bill">')[0], /<h3>Payment Terms<\/h3>[\s\S]*For &amp; On Behalf Of[\s\S]*class="stamp"/, 'signature and stamp after the payment terms, on the cover');
    ok(await call('PUT', 'quotes/' + q, { contract_role: 'main' }), 'switch to main');
    const mainHtml = await html(q); assert.equal(mainHtml.s, 200);
    assert.ok(!mainHtml.t.includes('tpl-sub') && !mainHtml.t.includes('TEST-LETTERHEAD') && mainHtml.t.includes('cv-band'), 'main contractor: the existing template');
    assert.match(mainHtml.t, /<div class="cv-end"><p class="cv-intro">[^<]+<\/p><div class="cv-sign">/, 'main contractor cover: covering paragraph and signature side by side');
    // the existing template is untouched: same output as the main renderer gives (cover + bill of quantities)
    assert.equal(mainHtml.t, ctx.renderPage('quotes', q, ctx.db.prepare("SELECT id,username,role FROM users WHERE username='boss'").get(), false, new URLSearchParams()).html);
    ok(await call('PUT', 'quotes/' + q, { contract_role: 'sub' }), 'back to sub');
    // without the letterhead file: a clear refusal, not a quotation without its letterhead
    const keep = process.env.LETTERHEAD_A_SVG; process.env.LETTERHEAD_A_SVG = path.join(process.env.DATA_DIR, 'missing.svg'); delete require.cache[require.resolve('./lib/quote-sub')];
    const qs = require('./lib/quote-sub'); assert.throws(() => qs.subQuotePage({ S: {}, brand: () => null, doc }), e => e.status === 503 && /Letterhead A background is not installed/.test(e.message));
    process.env.LETTERHEAD_A_SVG = keep;
    // the approved Letterhead A (assets/letterhead) is the one used when no other file is named
    delete process.env.LETTERHEAD_A_SVG; delete require.cache[require.resolve('./lib/quote-sub')];
    const real = require('./lib/quote-sub').letterheadA(), file = path.join(__dirname, 'assets', 'letterhead', 'TRIGON-Letterhead-A_background.svg');
    assert.ok(fs.existsSync(path.join(__dirname, 'assets', 'letterhead', 'TRIGON-Letterhead-A_background.pdf')), 'the approved PDF is kept with it');
    assert.equal(real, 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64'), 'default background: assets/letterhead/TRIGON-Letterhead-A_background.svg');
    assert.match(fs.readFileSync(file, 'utf8'), /viewBox="0 0 594\.9\d* 841\.9\d*"/, 'one A4 page');
    process.env.LETTERHEAD_A_SVG = keep; delete require.cache[require.resolve('./lib/quote-sub')];
    assert.deepEqual(notesBlocks('Basis:\n- one\n• two\nPermits:\n1) three'), [{ head: 'Basis', items: ['one', 'two'] }, { head: 'Permits', items: ['three'] }]);
    console.log('✔ template by role: Subcontractor → brand template (letterhead background, cover, BOQ, notes, signer); switched to Main Contractor → the existing template, unchanged; rate-only lines ("—" / "Rate only") outside the totals; no internal figures; a missing letterhead file is refused clearly');

    // ---- the PDF: Chrome's own engine; the totals in it are the quotation's ----
    const exe = require('./lib/pdf').findBrowser.call ? (() => { const keepSkip = process.env.SKIP_PDF; delete process.env.SKIP_PDF; const e = require('./lib/pdf').findBrowser(); if (keepSkip) process.env.SKIP_PDF = keepSkip; return e; })() : null;
    if (!exe || typeof WebSocket !== 'function') { console.log('test-quote-template: PDF part skipped (no Chrome / Edge)'); }
    else {
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-qtpl-chrome-'));
      proc = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${prof}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
      const wsUrl = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('browser did not start')), 60000); proc.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); res(m[1]); } }); });
      const port = new URL(wsUrl).port; let pg; for (let i = 0; i < 50 && !pg; i++) { pg = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); if (!pg) await new Promise(r => setTimeout(r, 100)); }
      const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
      let seq = 0; const pending = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } };
      const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
      await cdp('Network.enable'); await cdp('Network.setCookie', { name: ck.split('=')[0], value: ck.split('=')[1], url: base });
      await cdp('Page.enable'); await cdp('Page.navigate', { url: `${base}doc/quotes/${q}` });
      for (let i = 0; i < 100; i++) { const r = await cdp('Runtime.evaluate', { expression: 'document.readyState === "complete" && document.fonts.status === "loaded"', returnByValue: true }); if (r.result.value) break; await new Promise(r => setTimeout(r, 100)); }
      const pdf = Buffer.from((await cdp('Page.printToPDF', { printBackground: true, preferCSSPageSize: true })).data, 'base64');
      if (process.env.QUOTE_PDF_OUT) fs.writeFileSync(process.env.QUOTE_PDF_OUT, pdf);
      const B = require('./public/boqimport.js');
      // the full quotation, in both templates: "For & On Behalf Of", the signer and the stamp are on page 1 (the cover), not alone on page 2
      for (const role of ['sub', 'main']) {
        ok(await call('PUT', 'quotes/' + qL, { contract_role: role }), 'role ' + role);
        const url = `${base}doc/quotes/${qL}?r=${role}`; await cdp('Page.navigate', { url });
        for (let i = 0; i < 100; i++) { const r = await cdp('Runtime.evaluate', { expression: `location.href === ${JSON.stringify(url)} && document.readyState === "complete" && document.fonts.status === "loaded"`, returnByValue: true }); if (r.result.value) break; await new Promise(r => setTimeout(r, 100)); }
        const w = await B.pdfText(Buffer.from((await cdp('Page.printToPDF', { printBackground: true, preferCSSPageSize: true })).data, 'base64'));
        const pageText = n => { const ls = new Map(); for (const x of w.filter(x => x.page === n)) { const k = Math.round(x.y); ls.set(k, [...(ls.get(k) || []), x]); } return [...ls.values()].map(l => l.sort((a, b) => a.x - b.x).map(x => x.text).join('')).join('\n').replace(/\s+/g, ''); };
        const p1 = pageText(0), p2 = pageText(1);   // pdfText counts pages from 0
        assert.match(p1, /For&?OnBehalfOf/i, `${role}: "For & On Behalf Of" on page 1`); assert.ok(p1.includes('FakeSigner'), `${role}: the signer on page 1`);
        assert.ok(!/For&?OnBehalfOf/i.test(p2) && !p2.includes('FakeSigner'), `${role}: not on page 2`);
        assert.ok(new Set(w.map(x => x.page)).size >= 2, `${role}: the bill of quantities follows on page 2+`);
      }
      ws.close();
      const words = await B.pdfText(pdf), lines = new Map();
      for (const w of words) { const k = `${w.page}:${Math.round(w.y)}`; lines.set(k, [...(lines.get(k) || []), w]); }
      const text = [...lines.values()].map(ws => ws.sort((a, b) => a.x - b.x).map(w => w.text).join('')).join('\n').replace(/\s+/g, '');
      for (const s of ['AED711,121.00', 'AED35,556.05', 'AED746,677.05', '711,121.00', '35,556.05', '746,677.05']) assert.ok(text.includes(s), 'the PDF shows ' + s);
      assert.equal((text.match(/Rateonly/g) || []).length, 2, 'two rate-only lines in the PDF');
      assert.ok(new Set(words.map(w => w.page)).size >= 2, 'cover + bill of quantities: 2+ pages'); assert.ok(text.includes('·Page2'), '"<ref> · Page 2" on the bill of quantities');
      console.log('✔ the PDF (Chrome): a full cover (long scope, six payment stages) is signed and stamped on page 1 in both templates');
      console.log('✔ the PDF (Chrome): cover and bill of quantities on 2+ pages, "· Page 2" from page 2, totals exactly the quotation\'s, rate-only lines shown and not counted');
    }
    // ---- e-mails: the letterhead shows the company's (Settings), the signature the signer's own (profile), else the company's ----
    ok(await call('PUT', 'settings', { email: 'info@fake-co.test' }), 'company email');
    assert.equal((await call('PUT', 'profile', { display_name: 'Fake Signer', job_title: 'Operations Manager', mobile: '+971 50 000 0000', email: 'not-an-email' })).s, 400, 'a wrong address is refused');
    const pf = ok(await call('PUT', 'profile', { display_name: 'Fake Signer', job_title: 'Operations Manager', mobile: '+971 50 000 0000', email: ' Signer@Fake-Co.test ' }), 'own email');
    assert.equal(pf.email, 'signer@fake-co.test');
    ok(await call('PUT', 'quotes/' + q, { contract_role: 'main' }), 'main again');
    const mainMail = (await html(q)).t, at = mainMail.indexOf('<div class="cv-sign">'), head = mainMail.slice(mainMail.indexOf('<body>'), at), sign = mainMail.slice(at);
    assert.ok(/info@fake-co\.test/.test(head) && !/signer@fake-co\.test/.test(head), 'letterhead: the company e-mail');
    assert.ok(/signer@fake-co\.test/.test(sign.slice(0, 2000)), 'quotation cover signature: the signer\'s own e-mail');
    ok(await call('PUT', 'quotes/' + q, { contract_role: 'sub' }), 'sub again');
    const subMail = (await html(q)).t; assert.match(subMail, /signer@fake-co\.test · \+971 50 000 0000/, 'subcontractor cover: own e-mail under the name');
    const sig = ctx.signature(ctx.db.prepare("SELECT id,username FROM users WHERE username='boss'").get()).html;
    assert.match(sig, /E: signer@fake-co\.test/, 'e-mail signature: own address'); assert.doesNotMatch(sig, /info@fake-co/);
    ok(await call('PUT', 'profile', { display_name: 'Fake Signer', job_title: 'Operations Manager', mobile: '+971 50 000 0000', email: '' }), 'no own email');
    assert.match(ctx.signature(ctx.db.prepare("SELECT id,username FROM users WHERE username='boss'").get()).html, /E: info@fake-co\.test/, 'no own e-mail: the company one, as before');
    console.log('✔ e-mails: the letterhead shows the company e-mail (Settings); the signer\'s own e-mail (profile) goes under their name on quotation covers and in the e-mail signature; without one, the company e-mail as before; wrong addresses refused');
    console.log('\nQUOTE TEMPLATE TESTS PASSED');
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { try { proc && proc.kill('SIGKILL'); } catch { /* gone */ } server.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); }
});
