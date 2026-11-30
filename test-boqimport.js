// Importing a bill of quantities into a quotation (public/boqimport.js): Excel / CSV / PDF → the quotation's lines.
//   node --no-warnings test-boqimport.js
//  1. the readers and the table finder on real files (tools/fixtures/boq: an .xlsx saved by LibreOffice with two sheets, English and
//     Arabic; the same BOQ as a LibreOffice PDF; a ReportLab PDF) and on CSV / edge cases;
//  2. a quotation printed by Trigon itself (Chrome PDF) read back into the same lines (skipped without Chrome);
//  3. the quotation screen in a real browser: import, preview, a row type changed, replace, save (skipped with SKIP_UI=1 / no Chrome).
// Fake data only.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawn } = require('child_process');
const B = require('./public/boqimport.js');
const FX = path.join(__dirname, 'tools', 'fixtures', 'boq'), file = n => fs.readFileSync(path.join(FX, n));
const items = lines => lines.filter(l => l.type === 'item').map(l => [l.section, l.description, l.unit, l.qty, l.rate]);

(async () => {
  // ---------- 1a. Excel (LibreOffice-saved .xlsx: shared strings, cached formula values), two sheets ----------
  const x = await B.readFile('boq-sample.xlsx', file('boq-sample.xlsx'));
  assert.equal(x.kind, 'xlsx'); assert.deepEqual(x.sheets.map(s => s.name), ['BOQ', 'جدول الكميات']);
  let a = B.analyse(x.sheets[0].rows);
  assert.equal(a.header, 3, 'header row found under the title'); assert.deepEqual(a.cols, { ref: 0, description: 1, unit: 2, qty: 3, rate: 4, amount: 5 });
  const EN = [
    ['BILL NO. 1 - PRELIMINARIES', 'Site establishment and mobilisation', 'LS', 1, 15000],
    ['BILL NO. 1 - PRELIMINARIES', 'Temporary fencing 2.4 m high including gates and signage', 'm', 120, 85.5],
    ['BILL NO. 2 - EARTHWORKS', 'Excavation in any material', 'm3', 1250.5, 22],
    ['BILL NO. 2 - EARTHWORKS', 'Backfilling with approved material', 'm3', 800, 35.75],
    ['BILL NO. 2 - EARTHWORKS', 'Disposal of surplus material', 'Item', 1, 9000],
    ['PROVISIONAL SUMS', 'Dewatering if required', 'LS', 1, 12500]];
  assert.deepEqual(items(a.lines), EN, 'sections, items, a description continued on the next row, "LS" in the qty column = 1');
  assert.deepEqual(a.lines.filter(l => l.type === 'skip' && l.why === 'total').map(l => l.description), ['Sub-Total carried to summary', 'Grand Total'], 'totals skipped');
  assert.equal(a.lines.find(l => l.description === 'Excavation in any material').amount, 27511, 'cached formula value read');
  const toI = B.toItems(a.lines); assert.equal(toI.length, 6); assert.deepEqual(toI.map(i => i.provisional), [false, false, false, false, false, true], 'the provisional sums section → provisional lines');
  a = B.analyse(x.sheets[1].rows);
  assert.deepEqual(items(a.lines), [['أعمال الخرسانة', 'خرسانة عادية للقواعد', 'م3', 40, 350], ['أعمال الخرسانة', 'خرسانة مسلحة للأعمدة', 'م3', 25.5, 1200]], 'Arabic headers and text');
  // the user picks other columns: the lines follow
  a = B.analyse(x.sheets[0].rows, { description: 1, unit: 2, qty: 3 }); assert.ok(items(a.lines).every(l => l[4] === 0), 'no rate column chosen → rate 0 (BOQ for pricing)');
  console.log('✔ Excel: header found under the title, two sheets (English, Arabic), sections, continued descriptions, LS = 1, totals skipped, provisional sums, cached formula values, columns chosen by the user');

  // ---------- 1b. PDFs written by other programs ----------
  let p = await B.readFile('boq-sample-reportlab.pdf', file('boq-sample-reportlab.pdf')); a = B.analyse(p.sheets[0].rows);
  assert.deepEqual(items(a.lines), [['SECTION 1 - ASPHALT WORKS', 'Prime coat MC-70', 'm2', 2400, 4.5], ['SECTION 1 - ASPHALT WORKS', 'Asphalt wearing course 50 mm', 'm2', 2400, 38], ['SECTION 2 - KERBS', 'Precast concrete kerb type A', 'm', 640, 55]], 'ReportLab PDF (ASCII85 + Flate, Helvetica)');
  assert.deepEqual(p.warnings, []);
  p = await B.readFile('boq-sample-libreoffice.pdf', file('boq-sample-libreoffice.pdf')); a = B.analyse(p.sheets[0].rows);
  // the English pages of the LibreOffice PDF: the same lines as the Excel file — the right-aligned qty never joins the next column's rate
  assert.deepEqual(items(a.lines).slice(0, 6), EN, 'LibreOffice PDF (TrueType subsets with ToUnicode, columns from the gaps)');
  assert.ok(!a.lines.some(l => /SAMPLE CONTRACTING|Bill of Quantities —/.test(l.description || '')), 'nothing above the header is read');
  assert.ok(p.warnings.includes('arabic-pdf'), 'Arabic in a PDF: the preview warns');
  console.log('✔ PDFs from ReportLab and LibreOffice: the same lines as the Excel file, numbers of neighbouring columns never joined, title ignored, warning for Arabic in a PDF');

  // ---------- 1c. a BOQ sent for pricing (tools/fixtures/boq/make-blank-boq.py, the layout of a common consultant's appendix) ----------
  p = await B.readFile('boq-blank-pricing.pdf', file('boq-blank-pricing.pdf')); a = B.analyse(p.sheets[0].rows);
  assert.deepEqual(p.sheets[0].rows[0], ['Ref', 'Description', 'Unit', 'Qty', 'Rate', 'Amount']);
  assert.ok(!p.sheets[0].rows.some(r => r.join(' ').includes('(Dhs)')), 'the header over three lines ("Rate" / "Amount" above, "(Dhs)" under) is read as the header');
  assert.deepEqual(items(a.lines), [
    ['Fencing Works (Including Posts & Concrete Bases)', 'Chain link fence - 2.0 m high', 'm', 1250, 0],   // "-" in Amount: not joined to the qty
    ['Fencing Works (Including Posts & Concrete Bases)', 'Gate - 4.0 m double leaf', 'nos', 3, 0],
    ['Fencing Works (Posts by Main Contractor)', 'Chain link fence - 2.0 m high', 'm', 0, 0],            // "Rate only": no quantity
    ['Fencing Works (Posts by Main Contractor)', 'Gate - 4.0 m double leaf', 'nos', 0, 0],
    ['Paving Works (Including Sand Bedding)', 'Interlocking paving blocks thickness 60mm', 'm2', 2400, 0],   // m with its raised 2; the wrapped "60mm"
  ], 'headings over two lines after a gap (not the end of the previous line), units, quantities');
  assert.deepEqual(a.lines.filter(l => l.type === 'item').map(l => l.check || ''), ['', '', 'rate only: no quantity', 'rate only: no quantity', ''], '"Rate only" lines flagged');
  assert.ok(!a.lines.some(l => l.type === 'section' && /Note|Wastage|contractor shall|Survey|Page/.test(l.description)), 'notes after the total are not sections');
  assert.ok(!a.lines.some(l => l.type === 'item' && /Wastage|Page/.test(l.description)), 'a "3%" at the end of a note is not an item');
  console.log('✔ a BOQ sent for pricing (PDF): header over three lines, empty Rate column, "Rate only" lines (no quantity, flagged), m² with a raised 2, headings over two lines, notes after the total skipped');

  // ---------- 1c. CSV and edge cases ----------
  const csv = B.readCsv('No;Description;Unit;Quantity;Unit Rate;Amount\n;"FENCING, GATES";;;;\n1;"Gate, double leaf";nr;2;"1,250.00";2500\n2;Chain link fence;m;"1.234,5";;\n;Total;;;;2500\n');
  a = B.analyse(csv);
  assert.deepEqual(items(a.lines), [['FENCING, GATES', 'Gate, double leaf', 'nr', 2, 1250], ['FENCING, GATES', 'Chain link fence', 'm', 0, 0]], 'semicolon CSV, quoted commas; a number written "1.234,5" is not guessed');
  for (const [v, n] of [['1,250.50', 1250.5], ['١٬٢٥٠٫٥', 1250.5], ['AED 300', 300], ['(12.5)', -12.5], ['12 m', null], ['', null], ['-', null], ['1e3', 1000], ['1.234,5', null], ['1,5', null], ['12,34', null], ['1,234,567.8', 1234567.8]]) assert.equal(B.num(v), n, `num(${v})`);
  // no header row: the columns are guessed from the contents (and flagged for checking)
  const nohdr = [['1', 'Excavation for foundations to 1.5 m depth', 'm3', '120', '25', '3000'], ['2', 'Blinding concrete 50 mm thick', 'm2', '80', '18', '1440'], ['3', 'Waterproofing membrane two layers', 'm2', '80', '42', '3360']];
  a = B.analyse(nohdr); assert.equal(a.guessed, true); assert.deepEqual(items(a.lines).map(i => i.slice(1)), [['Excavation for foundations to 1.5 m depth', 'm3', 120, 25], ['Blinding concrete 50 mm thick', 'm2', 80, 18], ['Waterproofing membrane two layers', 'm2', 80, 42]]);
  // qty × rate ≠ amount is flagged in the preview
  a = B.analyse([['Item', 'Description', 'Unit', 'Qty', 'Rate', 'Amount'], ['1', 'Paving', 'm2', '10', '20', '250']]); assert.equal(a.lines[0].check, 'qty × rate ≠ amount');
  // only an amount: with a reference / unit it is a lump sum (qty 1 × the amount, flagged); without, a total
  a = B.analyse([['Item', 'Description', 'Unit', 'Qty', 'Rate', 'Amount'], ['5', 'Provisional sum for utility diversions', '', '', '', '20,000.00'], ['', 'Summary of bill 1', '', '', '', '35,000.00']]);
  assert.deepEqual(a.lines.map(l => [l.type, l.qty, l.rate, l.unit]), [['item', 1, 20000, 'LS'], ['skip', undefined, undefined, undefined]]); assert.match(a.lines[0].check, /lump sum/);
  // Arabic written in display order in a PDF (glyphs right to left): put back in reading order; numbers kept as written
  const it = (x, x2, y, text) => ({ page: 0, x, x2, y, size: 10, text });
  const pdfRowsAr = B.pdfTable([it(40, 60, 700, 'Ref'), it(80, 200, 700, 'Description'), it(260, 290, 700, 'Unit'), it(320, 350, 700, 'Qty'), it(380, 410, 700, 'Rate'),
    it(40, 50, 680, '1'), it(80, 200, 680, 'ةناسرخلا لامعأ'), it(260, 280, 680, '3م'), it(330, 350, 680, '40'), it(385, 410, 680, '350'),
    it(40, 50, 660, '2'), it(80, 200, 660, 'ةحلسملا ةناسرخلا'), it(260, 280, 660, '3م'), it(330, 350, 660, '12.5'), it(385, 410, 660, '1200')]);
  assert.deepEqual(items(B.analyse(pdfRowsAr).lines).map(i => i.slice(1)), [['أعمال الخرسانة', 'م3', 40, 350], ['الخرسانة المسلحة', 'م3', 12.5, 1200]], 'Arabic in display order put back in reading order');
  // a right-aligned qty 4 pt from the next column's rate: never one number ("1" + "15000" ≠ 115000)
  const tight = B.pdfTable([it(40, 60, 700, 'Ref'), it(80, 200, 700, 'Description'), it(260, 290, 700, 'Unit'), it(330, 348, 700, 'Qty'), it(352, 390, 700, 'Rate'),
    it(40, 50, 680, '1'), it(80, 200, 680, 'Fencing'), it(260, 270, 680, 'm'), it(330, 348, 680, '120'), it(360, 390, 680, '85.50'),
    it(40, 50, 660, '2'), it(80, 200, 660, 'Mobilisation'), it(260, 275, 660, 'LS'), it(343, 348, 660, '1'), it(352, 380, 660, '15000')]);
  assert.deepEqual(items(B.analyse(tight).lines).map(i => i.slice(1)), [['Fencing', 'm', 120, 85.5], ['Mobilisation', 'LS', 1, 15000]], 'numbers of neighbouring columns stay apart');
  await assert.rejects(B.readFile('old.xls', new Uint8Array(10)), /save it as \.xlsx/); await assert.rejects(B.readFile('x.docx', Buffer.from('PK\x03\x04garbage')), /ZIP|Excel/);
  console.log('✔ CSV (; and quoted commas), number formats (1,250.50 · Arabic digits · AED · brackets; 1.234,5 / 1,5 not guessed), no header → columns guessed, qty × rate ≠ amount flagged, lump sums, Arabic in display order fixed, old .xls / wrong files refused with a reason');

  // ---------- 2 + 3: with the server, Chrome ----------
  // these parts need Chrome itself (like test-ui-shell.js): SKIP_PDF (no PDF printing in the app tests) does not switch them off; SKIP_UI=1 does
  const { findBrowser } = require('./lib/pdf'); delete process.env.SKIP_PDF; const exe = process.env.SKIP_UI === '1' ? null : findBrowser();
  if (!exe || typeof WebSocket !== 'function') { console.log('test-boqimport: Chrome parts skipped (SKIP_UI=1 or no Chrome/Edge)\nBOQ IMPORT TESTS PASSED'); return; }
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-boq-')); process.env.ZOHO_NO_SCHEDULER = '1'; process.env.SALES_NO_SCHEDULER = '1'; process.env.BACKUP_NO_SCHEDULER = '1';
  const { server, ctx } = require('./server.js');
  await new Promise(r => server.listen(0, r)); const base = `http://localhost:${server.address().port}/`;
  const api = async (m, u, b, cookie) => { const r = await fetch(base + 'api/' + u, { method: m, headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); return { s: r.status, j: await r.json().catch(() => null), c: sc ? sc.split(';')[0] : null }; };
  let proc, ws;
  try {
    const setup = await api('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Demo Contracting' }), ck = setup.c || (await api('POST', 'login', { username: 'admin', password: 'secret12' })).c;
    const cl = (await api('POST', 'parties', { type: 'client', name: 'Sample Client' }, ck)).j.id;
    // ---- 3. the quotation screen ----
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-boq-chrome-'));
    proc = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${prof}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const wsUrl = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('browser did not start')), 60000); proc.stderr.on('data', d => { buf += d; const mm = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (mm) { clearTimeout(t); res(mm[1]); } }); });
    const port = new URL(wsUrl).port; let page; for (let i = 0; i < 50 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); if (!page) await new Promise(r => setTimeout(r, 100)); }
    ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let seq = 0; const pending = new Map(); ws.onmessage = mm => { const d = JSON.parse(mm.data); if (d.id && pending.has(d.id)) { const pp = pending.get(d.id); pending.delete(d.id); d.error ? pp.rej(new Error(JSON.stringify(d.error))) : pp.res(d.result); } };
    const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async e => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${e.slice(0, 100)} → ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`); return r.result.value; };
    const waitFor = async (e, ms = 10000) => { const end = Date.now() + ms; let last; while (Date.now() < end) { try { last = await ev(e); if (last) return last; } catch (x) { last = x.message; } await new Promise(r => setTimeout(r, 80)); } throw new Error(`timed out waiting for: ${e} (last: ${last})`); };
    await cdp('Page.enable'); await cdp('Page.navigate', { url: base + 'index.html' }); await waitFor('document.readyState === "complete"');
    await waitFor(`'serviceWorker' in navigator ? navigator.serviceWorker.ready.then(() => true) : true`, 20000); await waitFor(`!('serviceWorker' in navigator) || !!navigator.serviceWorker.controller`, 20000);
    await new Promise(r => setTimeout(r, 500)); await waitFor('document.readyState === "complete"');
    assert.equal(await ev(`fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'secret12' }) }).then(r => r.status)`), 200);
    // ---- 2. our own quotation PDF (Chrome) read back ----
    const qItems = [{ section: 'Site works', description: 'Site clearance', unit: 'm2', qty: 1500, rate: 3.5 }, { section: 'Site works', description: 'Excavation to formation level', unit: 'm3', qty: 420, rate: 28 },
      { section: 'Paving', description: 'Interlocking pavers 80 mm', unit: 'm2', qty: 960, rate: 62.75 }, { section: 'Paving', description: 'Kerb stones', unit: 'm', qty: 310, rate: 48 }];
    const qid = (await api('POST', 'quotes', { client_id: cl, project_name: 'Sample Yard', vat_pct: 5, items: qItems }, ck)).j.id;
    // printed by Chrome's own PDF engine (DevTools Page.printToPDF on the quotation page, as Print → Save as PDF would)
    await cdp('Page.navigate', { url: `${base}api/doc/quotes/${qid}` }); await waitFor(`document.readyState === 'complete' && /BILL OF QUANTITIES/.test(document.body.innerText)`);
    const pdf = Buffer.from((await cdp('Page.printToPDF', { printBackground: true, preferCSSPageSize: true })).data, 'base64');
    if (process.env.BOQ_DEBUG) fs.writeFileSync(process.env.BOQ_DEBUG, pdf);
    const back = await B.readFile('quote.pdf', pdf); a = B.analyse(back.sheets[0].rows);
    assert.deepEqual(items(a.lines), qItems.map(i => [i.section.toUpperCase(), i.description, i.unit, i.qty, i.rate]), 'our printed BOQ (with its cover page) read back: sections, lines, quantities, rates ' + JSON.stringify(items(a.lines)));
    assert.ok(a.lines.some(l => l.why === 'total' && /SUB-TOTAL/.test(l.description)) && a.lines.some(l => /GRAND TOTAL/.test(l.description || '') && l.type === 'skip'), 'sub-totals and grand total skipped');
    console.log('✔ a quotation printed by Trigon (Chrome PDF with its cover page) read back into the same sections, lines, quantities and rates');

    await ev(`localStorage.lang = 'en'; true`); await cdp('Page.navigate', { url: 'about:blank' }); await new Promise(r => setTimeout(r, 100)); await cdp('Page.navigate', { url: base + 'index.html#quotes' });
    await waitFor(`!!document.querySelector('#main') && typeof docModal === 'function' && !!window.boqImportDialog`);
    await ev(`docModal('quotes', null); true`); await waitFor(`!!document.querySelector('#boqimp')`);
    await ev(`(() => { const s = (n, v) => { const e = document.querySelector('[name=' + n + ']'); e.value = v; e.dispatchEvent(new Event('change')); }; s('client_id', ${JSON.stringify(String(cl))}); s('project_name', 'Imported Villa'); return true; })()`);
    await ev(`document.querySelector('#boqimp').click(); true`); await waitFor(`!!document.querySelector('#bqf')`);
    const b64 = file('boq-sample.xlsx').toString('base64');
    await ev(`(() => { const bin = atob(${JSON.stringify(b64)}), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'boq-sample.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); const inp = document.querySelector('#bqf'); inp.files = dt.files; inp.dispatchEvent(new Event('change')); return true; })()`);
    await waitFor(`!!document.querySelector('[data-type]') && /6 line/.test(document.querySelector('.scan-overlay').textContent)`);
    assert.ok(await ev(`!!document.querySelector('#bqsheet') && document.querySelector('#bqsheet').value === '0'`), 'the sheet with the most lines is chosen; both sheets offered');
    // skip the "Disposal" line in the preview, replace the quotation's (empty) lines
    await ev(`(() => { const i = [...document.querySelectorAll('.scan-overlay tbody tr')].findIndex(t => /Disposal of surplus/.test(t.textContent)); const s = document.querySelectorAll('[data-type]')[i]; s.value = 'skip'; s.dispatchEvent(new Event('change')); return true; })()`);
    await waitFor(`/5 line/.test(document.querySelector('.scan-overlay').textContent)`);
    await ev(`document.querySelector('[name=bqmode][value=replace]').click(); document.querySelector('#bqok').click(); true`);
    await waitFor(`!document.querySelector('.scan-overlay') && document.querySelectorAll('#items tr').length === 5`);
    const inEditor = await ev(`[...document.querySelectorAll('#items tr')].map(t => [t.querySelector('[data-k=section]').value, t.querySelector('[data-k=description]').value, t.querySelector('[data-k=unit]').value, +t.querySelector('[data-k=qty]').value, +t.querySelector('[data-k=rate]').value, t.querySelector('[data-k=provisional]').checked])`);
    assert.deepEqual(inEditor.map(r => r.slice(0, 5)), EN.filter(r => !/Disposal/.test(r[1])), 'the lines in the quotation\'s own columns: ' + JSON.stringify(inEditor));
    assert.deepEqual(inEditor.map(r => r[5]), [false, false, false, false, true], 'provisional ticked for the provisional sums');
    assert.match(await ev(`document.querySelector('#tot').textContent`), /81,371\.00/, 'totals recalculated (the provisional sum outside the total)');
    await ev(`document.querySelector('#save').click(); true`); await waitFor(`!document.querySelector('#boqimp')`);
    await new Promise(r => setTimeout(r, 300));
    const saved = ctx.db.prepare("SELECT * FROM quotes WHERE project_name='Imported Villa'").get(); assert.ok(saved, 'quotation saved');
    const its = JSON.parse(saved.items); assert.deepEqual(its.map(i => [i.section, i.description, i.unit, i.qty, i.rate]), EN.filter(r => !/Disposal/.test(r[1])));
    assert.deepEqual(its.map(i => !!i.provisional), [false, false, false, false, true]);
    const q = (await api('GET', 'quotes/' + saved.id, null, ck)).j; assert.equal(q.subtotal, 15000 + 10260 + 27511 + 28600, 'the provisional line outside the total'); assert.equal(q.provisional_total, 12500);
    console.log('✔ quotation screen: Import BOQ → preview (sheet with the most lines chosen, a row skipped) → replace → the lines in the quotation\'s columns, provisional ticked, totals → saved as entered');
    console.log('\nBOQ IMPORT TESTS PASSED');
  } finally { try { ws && ws.close(); } catch { /* */ } try { proc && proc.kill(); } catch { /* */ } server.close(); }
})().then(() => setTimeout(() => process.exit(0), 100), e => { console.error(e); process.exit(1); });
