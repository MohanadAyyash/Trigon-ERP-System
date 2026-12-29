// Quotation reference TC<yy>/<mm>-<CLIENT>: month of the quotation, client code, 2 / 3 … for further offers, -R / -R2 … for revisions: node --no-warnings test-quote-number.js
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-quoteno-'));
const { server } = require('./server.js');

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/`; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const ok = (r, m = '') => { assert.equal(r.s, 200, m + ' ' + JSON.stringify(r.j)); return r.j; };
  const party = async o => ok(await call('POST', 'parties', { type: 'client', ...o })).id;
  const get = async id => ok(await call('GET', 'quotes/' + id));
  const quote = async (client_id, date, o = {}) => (await get(ok(await call('POST', 'quotes', { client_id, date, project_name: 'Test', items: [{ section: 'A', description: 'Works', unit: 'm2', qty: 10, rate: 100, vat: 'std' }], ...o })).id));
  try {
    ok(await call('POST', 'setup', { username: 'admin', password: 'secret12', company: 'Test Co' }));

    // ---- the month of the quotation, not a running number; the client's own sequence
    const a = await party({ name: 'Alpha Omega Contracting L.L.C' }), b = await party({ name: 'Beta Hotel Supplies', code: ' bhs ' });
    assert.equal((await quote(a, '2026-12-28')).number, 'TC26/12-AOC', 'no code: the first letters of the first three words of the name');
    assert.equal((await quote(b, '2026-12-28')).number, 'TC26/12-BHS', 'the client code; another client starts its own');
    assert.equal((await quote(a, '2026-12-29')).number, 'TC26/12-AOC2');
    assert.equal((await quote(a, '2026-12-30')).number, 'TC26/12-AOC3');
    assert.equal((await quote(a, '2027-01-02')).number, 'TC27/01-AOC', 'year and month come from the date of the quotation');
    assert.match((await quote(b)).number, /^TC\d\d\/(0[1-9]|1[0-2])-BHS2?$/, 'no date: today');
    assert.equal((await quote(a, '2026-12-28', { number: 'MY-1' })).number, 'MY-1', 'a number typed by the user is kept');
    assert.equal((await quote(null, '2026-12-28')).number, 'TC26/12-QT', 'no client');
    assert.equal((await quote(await party({ name: 'شركة تجريبية' }), '2026-12-28')).number, 'TC26/12-QT2', 'no Latin letters in the name and no code');

    for (const [name, code] of [['Mr. Test Person Third Fourth', 'TPT'], ['The Epsilon Zeta', 'EZ'], ['Al Eta Theta LLC', 'ET'], ['Iota-Kappa', 'IK'], ['Lambda L.L.C', 'LAMBDA'], ['Omicron Pi Trading LLC', 'OPT'], ['Rho Sigma Contracting L.L.C.', 'RSC'], ['Mu Trading', 'MT'], ['شركة Nu Xi', 'NX']])
      assert.equal((await quote(await party({ name }), '2026-08-01')).number, 'TC26/08-' + code, name);

    // ---- older numbers and revisions typed by hand count for the same client only
    const g = await party({ name: 'Gamma', code: 'GAM' });
    await quote(g, '2026-11-01', { number: 'TC26/11-GAM-R2' }); await quote(g, '2026-11-01', { number: 'TC26/40-GAM' }); await quote(g, '2026-11-01', { number: 'TC26/11-GAMMA7' });
    assert.equal((await quote(g, '2026-11-05')).number, 'TC26/11-GAM2');

    // ---- the client code: letters and digits, ending with a letter (a digit at the end is the sequence)
    for (const code of ['AB-C', 'AB2', 'ABCDEFGHIJKLM']) assert.equal((await call('POST', 'parties', { type: 'client', name: 'X', code })).s, 400, code);
    ok(await call('PUT', 'parties/' + a, { code: 'alf' })); assert.equal(ok(await call('GET', 'parties/' + a)).code, 'ALF');
    assert.equal((await quote(a, '2026-12-31')).number, 'TC26/12-ALF');
    ok(await call('PUT', 'parties/' + a, { code: '' })); assert.equal(ok(await call('GET', 'parties/' + a)).code, null);

    // ---- a tender's quotation takes the same reference
    const t = ok(await call('POST', 'tenders', { title: 'Roads', client_id: await party({ name: 'Delta', code: 'DLT' }) })).id;
    assert.match((await get(ok(await call('POST', `tenders/${t}/quote`)).quote_id)).number, /^TC\d\d\/(0[1-9]|1[0-2])-DLT$/);

    // ---- revisions: a new draft with the same content; the issued one is untouched
    const q = await quote(b, '2026-10-05', { status: 'sent', plot_no: 'P-1', contract_role: 'sub', notes: 'Basis:' }); assert.equal(q.number, 'TC26/10-BHS');
    const r1 = ok(await call('POST', `quotes/${q.id}/revise`)); assert.equal(r1.number, 'TC26/10-BHS-R');
    const n1 = await get(r1.id); assert.equal(n1.status, 'draft'); assert.equal(n1.project_id, null); assert.equal(n1.total, q.total); assert.deepEqual(n1.items, q.items);
    for (const k of ['client_id', 'project_name', 'plot_no', 'contract_role', 'notes', 'division_id']) assert.equal(n1[k], q[k], k);
    assert.deepEqual([(await get(q.id)).number, (await get(q.id)).status], ['TC26/10-BHS', 'sent']);
    assert.equal(ok(await call('POST', `quotes/${r1.id}/revise`)).number, 'TC26/10-BHS-R2', 'a revision of the revision');
    assert.equal(ok(await call('POST', `quotes/${q.id}/revise`)).number, 'TC26/10-BHS-R3', 'never a number already used');
    assert.equal((await quote(b, '2026-10-20')).number, 'TC26/10-BHS2', 'revisions do not use up the next offer');
    const h = await quote(b, '2026-09-01', { number: 'TC26/09-BHS-R1' }); assert.equal(ok(await call('POST', `quotes/${h.id}/revise`)).number, 'TC26/09-BHS-R2');
    assert.equal((await call('POST', 'quotes/99999/revise')).s, 404);
    ok(await call('POST', `quotes/${q.id}/convert`)); assert.equal((await call('POST', `quotes/${q.id}/revise`)).s, 400, 'already a project: a variation, not a revision');
    console.log('test-quote-number: all passed'); process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
