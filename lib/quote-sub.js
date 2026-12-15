// Quotation print when TRIGON is the SUBCONTRACTOR on the job (quotes.contract_role = 'sub'): the brand template of the Brand
// Guidelines v1.2 "Quotation cover", on the approved Letterhead A full-page background (Nov 2026) on every page. A4, 2+ pages:
//   page 1  the cover: reference, "Quotation for …", summary table, submission sentence beside the totals box, payment terms, signature + stamp (all on page 1)
//   page 2+ the bill of quantities: "<ref> · Page n" under the letterhead header, navy header row repeated on every page, section rows
//           on paper, rate-only lines ("—" / "Rate only", outside the totals), SUB-TOTAL / VAT / TOTAL, then Notes & Exclusions
// Content is an overlay inside the letterhead's body area: 44 mm from the top, 32 mm from the bottom, 17 mm left and right.
// Archivo for text, IBM Plex Mono for the reference, the date and every figure. Navy #1F3A5F, warm grey #8A8578 (labels),
// stone #D6D2C8 (hairlines), paper #F2F1EE (section rows); no other colours. Only quotation fields are printed (never costs or margins);
// item descriptions print verbatim. The totals are the quotation's own (subtotal / VAT / total), so the PDF matches the ERP exactly.
const { esc, money } = require('./render');
const NAVY = '#1F3A5F', GREY = '#8A8578', STONE = '#D6D2C8', PAPER = '#F2F1EE';

// the letterhead background, converted once from the approved PDF (tools/letterhead-svg.sh) and kept in assets/letterhead/
const LETTERHEAD_FILE = 'TRIGON-Letterhead-A_background.svg';
let cached = null;
function letterheadA() {
  if (cached) return cached;
  const fs = require('node:fs'), path = require('node:path');
  const file = process.env.LETTERHEAD_A_SVG || path.join(__dirname, '..', 'assets', 'letterhead', LETTERHEAD_FILE);
  try { cached = 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64'); } catch { return null; }
  return cached;
}

const shortDate = d => { const t = /^\d{4}-\d{2}-\d{2}/.test(d || '') ? new Date(String(d).slice(0, 10) + 'T00:00:00Z') : null;
  return t && !isNaN(t) ? t.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : esc(d || ''); };
const cssString = s => '"' + String(s || '').replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ') + '"';
// a rate-only line: priced per unit, no quantity — it is shown but never counted in the totals
const rateOnly = i => !(+i.qty) && (+i.rate || 0) > 0;
// "Basis:" alone on a line starts a heading; every other line is a bullet ("-", "•", "*", "1)" removed)
function notesBlocks(text) {
  const out = []; let cur = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    const h = /^([A-Za-z][\w &/-]{0,30}):$/.exec(l);
    if (h) { cur = { head: h[1], items: [] }; out.push(cur); continue; }
    if (!cur) { cur = { head: '', items: [] }; out.push(cur); }
    cur.items.push(l.replace(/^(?:[-•*·]|\d+[.)])\s*/, ''));
  }
  return out.filter(b => b.items.length || b.head);
}
const payLines = t => String(t || '').split(/\r?\n/).map(l => l.trim().replace(/^(?:[-•*·])\s*/, '')).filter(Boolean);

const CSS = (ref, bg) => `
@page{size:A4;margin:44mm 17mm 32mm;background:url(${bg}) no-repeat -17mm -44mm/210mm 297mm;
  @top-left{content:${cssString(ref)} "  \\00B7  Page " counter(page);font:6.5pt "IBM Plex Mono",Consolas,monospace;color:${GREY};vertical-align:bottom;padding-bottom:3.5mm}}
@page:first{@top-left{content:none}}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:"Archivo",Arial,sans-serif;font-size:8.5pt;color:${NAVY};line-height:1.45}
.mono{font-family:"IBM Plex Mono",Consolas,monospace}
.ref{font-size:7.5pt;color:${GREY};letter-spacing:.3px}
h1{font-size:19pt;font-weight:600;margin:2mm 0 0;line-height:1.2}h1.long{font-size:13pt}
.sub{color:${GREY};font-size:9pt;margin-top:.5mm}
.rule{border-top:.5pt solid ${STONE};margin:5mm 0 2mm}
table{width:100%;border-collapse:collapse}
.sum td{border-bottom:.5pt solid ${STONE};padding:1.5mm 0;vertical-align:top}.sum td:first-child{color:${GREY};width:38mm;font-size:7.5pt}.sum td:last-child{font-weight:600}
.tot{width:96mm;margin:6mm 0 0 auto;break-inside:avoid;flex:none}.tot div{display:flex;justify-content:space-between;padding:2.4mm 3mm;border-bottom:.5pt solid ${STONE};font-weight:600}
.tot div b{font-weight:500}.tot .vat{color:${GREY};font-style:italic;font-weight:400}.tot .inc{background:${NAVY};color:#fff;border:0;font-size:9.5pt}
.mid{display:flex;align-items:flex-end;gap:8mm;margin-top:6mm}.mid .tot{margin-top:0}
.lead{margin:0;flex:1;font-size:8.5pt}
h3{font-size:8.5pt;font-weight:600;margin:4.5mm 0 1mm}
ul{margin:0;padding-left:4mm}li{margin:.4mm 0}
.sign{display:flex;justify-content:space-between;align-items:flex-start;margin-top:5mm;break-inside:avoid}
.sign .who .fb{color:${GREY};font-size:7.5pt}.sign .who .lg{font-weight:600}.sign .sg{height:16mm;display:block;margin:2mm 0 1mm}.sign .sgs{height:16mm}
.sign .nm{font-weight:600}.sign .tt,.sign .ct{color:${GREY};font-size:7.5pt}.sign .stamp{width:32mm;height:32mm;object-fit:contain;margin-right:12mm}
.cover{break-after:page}
h2{font-size:14pt;font-weight:600;margin:1mm 0 0}
.boq{margin-top:5mm;font-size:7.8pt}
.boq thead th{background:${NAVY};color:#fff;font-weight:600;padding:2.2mm 2mm;text-align:center;white-space:nowrap}.boq thead th.n{text-align:right}
.boq td{border-bottom:.5pt solid ${STONE};padding:2mm;vertical-align:top}.boq td.c{text-align:center}.boq td.n{text-align:right;white-space:nowrap}
.boq tr{break-inside:avoid}.boq tr.sec td{background:${PAPER};font-weight:600}
.boq .ro{color:${GREY};font-style:italic;font-family:"Archivo",Arial,sans-serif}
.boq col.i{width:11mm}.boq col.u{width:14mm}.boq col.q{width:24mm}.boq col.r{width:23mm}.boq col.a{width:27mm}
.boq tr.st td{border-top:1pt solid ${NAVY};border-bottom:0;font-weight:600;text-align:right}.boq tr.vt td{color:${GREY};font-style:italic;text-align:right;border:0}
.boq tr.gt td{background:${NAVY};color:#fff;font-weight:600;text-align:right;border:0;font-size:8.5pt}
.notes{margin-top:7mm;break-inside:avoid}.notes h2{font-size:11pt;margin-bottom:1mm}.notes h4{font-size:7.8pt;margin:2.5mm 0 .5mm;color:${NAVY}}.notes ul{font-size:7.6pt}
@media screen{body{background:#e8e7e3}.sheet{background:#fff;max-width:176mm;margin:12px auto;padding:10mm}}
`;

// doc: an enriched quotation (items, subtotal, vat, total, provisional_total, client_name …); S: settings; brand(name) → data URI
function subQuotePage({ S, brand, doc, signer = {}, autoprint = '' }) {
  const bg = letterheadA();
  if (!bg) { const e = new Error('The Letterhead A background is not installed on this server (assets/letterhead/' + LETTERHEAD_FILE + ') — the subcontractor quotation cannot be printed'); e.status = 503; throw e; }
  const cur = S.currency || 'AED', v = +doc.vat_pct || 0, ref = doc.number || '';
  const title = doc.cover_title || doc.scope || doc.project_name || '';
  const subtitle = doc.cover_subtitle || doc.project_name || '';
  const legal = (S.legal_name || S.company_name || '').toUpperCase();
  const rows = [['Project', doc.project_name], ['Submitted to', doc.client_name], ['Attention', doc.attention], ['Scope', doc.scope], ['Materials', doc.materials],
    ['Contract basis', doc.contract_basis], ['Date', doc.date ? `<span class="mono">${shortDate(doc.date)}</span>` : '', true], ['Validity', doc.validity_days ? `${+doc.validity_days} days` : '']];
  const totals = `<div class="tot"><div><span>TOTAL (Excl. VAT${v ? ` ${v}%` : ''})</span><b class="mono">${cur} ${money(doc.subtotal)}</b></div>
    ${v ? `<div class="vat"><span>VAT ${v}%</span><b class="mono">${cur} ${money(doc.vat)}</b></div>` : ''}<div class="inc"><span>TOTAL${v ? ' (Incl. VAT)' : ''}</span><b class="mono">${cur} ${money(doc.total)}</b></div></div>`;
  const notesText = [doc.notes, doc.terms].filter(x => x && String(x).trim()).join('\n');
  const pay = payLines(doc.payment_terms), st = brand('stamp'), sg = brand('signature');
  const cover = `<section class="cover">
    <div class="ref mono">${esc(ref)}</div>
    <h1${title.length > 70 ? ' class="long"' : ''}>Quotation for ${esc(title)}</h1>${subtitle ? `<div class="sub">${esc(subtitle)}</div>` : ''}<div class="rule"></div>
    <table class="sum"><tbody>${rows.filter(r => r[1]).map(([k, val, html]) => `<tr><td>${esc(k)}</td><td>${html ? val : esc(val)}</td></tr>`).join('')}</tbody></table>
    <div class="mid"><p class="lead">We are pleased to submit our quotation for the above works in accordance with your Bill of Quantities${notesText ? ', subject to the notes and exclusions attached' : ''}.</p>${totals}</div>
    ${pay.length ? `<h3>Payment Terms</h3><ul>${pay.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    <div class="sign"><div class="who"><div class="fb">For &amp; On Behalf Of</div><div class="lg">${esc(legal)}</div>
      ${sg ? `<img class="sg" src="${sg}" alt="">` : '<div class="sgs"></div>'}
      ${signer.name ? `<div class="nm">${esc(signer.name)}</div>` : ''}${signer.title ? `<div class="tt">${esc(signer.title)}</div>` : ''}${signer.contact ? `<div class="ct">${esc(signer.contact)}</div>` : ''}</div>
      ${st ? `<img class="stamp" src="${st}" alt="">` : ''}</div></section>`;

  // the bill: sections in the order they first appear; numbered 1, 2, 3… (provisional lines apart, P1, P2…)
  const main = doc.items.filter(i => !i.provisional), prov = doc.items.filter(i => i.provisional);
  const order = []; for (const i of main) { const s = String(i.section || '').trim(); if (!order.includes(s)) order.push(s); }
  let n = 0;
  const line = (i, no) => {
    const ro = rateOnly(i), amount = (+i.qty || 0) * (+i.rate || 0);
    return `<tr><td class="c">${esc(no)}</td><td>${esc(i.description)}</td><td class="c">${esc(i.unit || '')}</td>
      <td class="n mono">${ro ? '—' : money(i.qty)}</td><td class="n mono">${money(i.rate)}</td><td class="n mono">${ro ? '<span class="ro">Rate only</span>' : money(amount)}</td></tr>`;
  };
  const body = order.map(s => `${s ? `<tr class="sec"><td colspan="6">${esc(s)}</td></tr>` : ''}${main.filter(i => String(i.section || '').trim() === s).map(i => line(i, String(++n))).join('')}`).join('');
  const head = `<colgroup><col class="i"><col><col class="u"><col class="q"><col class="r"><col class="a"></colgroup>
    <thead><tr><th>Item</th><th>Description</th><th>Unit</th><th class="n">Quantity</th><th class="n">Rate (${esc(cur)})</th><th class="n">Amount (${esc(cur)})</th></tr></thead>`;
  const foot = `<tr class="st"><td colspan="5">SUB-TOTAL (Excl. VAT)</td><td class="n mono">${money(doc.subtotal)}</td></tr>
    ${v ? `<tr class="vt"><td colspan="5">VAT @ ${v}%</td><td class="n mono">${money(doc.vat)}</td></tr>` : ''}<tr class="gt"><td colspan="5">TOTAL${v ? ' (Incl. VAT)' : ''}</td><td class="n mono">${money(doc.total)}</td></tr>`;
  const provTable = prov.length ? `<h2 style="font-size:10pt;margin-top:6mm">Provisional items (payable only if instructed; not included in the total)</h2>
    <table class="boq">${head}<tbody>${prov.map((i, k) => line(i, `P${k + 1}`)).join('')}<tr class="st"><td colspan="5">PROVISIONAL TOTAL (Excl. VAT)</td><td class="n mono">${money(doc.provisional_total)}</td></tr></tbody></table>` : '';
  const blocks = notesBlocks(notesText);
  const notes = blocks.length ? `<div class="notes"><h2>Notes &amp; Exclusions</h2>${blocks.map(b => `${b.head ? `<h4>${esc(b.head)}</h4>` : ''}<ul>${b.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`).join('')}</div>` : '';
  const boq = `<section class="bill"><h2>Bill of Quantities</h2><div class="sub">${esc([doc.project_name, title].filter(Boolean).join(' — '))}</div>
    <table class="boq">${head}<tbody>${body}${foot}</tbody></table>${provTable}${notes}</section>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quotation ${esc(ref)}</title>
    <link rel="stylesheet" href="/fonts/fonts.css"><style>${CSS(ref, bg)}</style></head><body class="tpl-sub"><div class="sheet">${cover}${boq}</div>${autoprint}</body></html>`;
}
module.exports = { subQuotePage, rateOnly, notesBlocks, letterheadA, LETTERHEAD_FILE };
