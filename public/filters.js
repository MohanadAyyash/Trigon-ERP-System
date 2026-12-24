// Division chosen at the top of the page, and filters on every list.
// 1) Users who see every division (not the project-limited roles) pick "All" or one division at the top of the page. On the pages in
//    DIV_PAGES the lists are asked of the server with ?_division=<id> and come back with that division's rows only (server.js
//    divisionFilter); totals the page adds up from those rows are the division's. Every other page (reports, ledger, VAT, dashboard…)
//    stays company-wide and says so, so a company figure is never read as a division's. The Excel export is company-wide, so it is
//    not offered while a division is chosen.
// 2) Every list table of the page (not the editing tables) gets a filter bar: text, a choice per column with few values, a date range
//    on the first date column. A total under the table is recalculated for the rows shown, or blanked when it cannot be.
const DIV_PAGES = new Set(['projects', 'quotes', 'invoices', 'sitediary', 'schedule', 'rfq', 'po', 'subcontracts', 'bills', 'billdrafts', 'payments', 'spend',
  'hired', 'equipment', 'employees', 'claims', 'attendance', 'leave', 'hrrequests', 'payroll', 'tasks']);
const DIV_ROLES_OFF = ['employee', 'site_engineer', 'foreman', 'manager', 'division_manager'];   // already limited by the server: no choice
let DIV_HIT = false, DIVS = null;
const divSel = () => { try { return DIV_ROLES_OFF.includes(ME.role) ? '' : (localStorage.division || ''); } catch { return ''; } };
const divPage = () => (route || '').split('/')[0];
// the division filter is in force on this page (the lists are the division's)
const divActive = () => !!divSel() && DIV_PAGES.has(divPage());
const divQ = url => divActive() ? `${url}${url.includes('?') ? '&' : '?'}_division=${encodeURIComponent(divSel())}` : url;

async function divisionBar() {
  const bar = $('#main .bar');
  if (!bar || DIV_ROLES_OFF.includes(ME.role) || $('#divsel')) return;
  if (!DIVS) DIVS = (await api('GET', 'divisions').catch(() => [])).filter(d => d.active !== 0);
  if (!DIVS.length) return;
  const sel = divSel();
  if (sel && !DIVS.some(d => String(d.id) === sel)) { localStorage.division = ''; return divisionBar(); }
  const name = d => lang === 'ar' ? d.name_ar || d.name_en : d.name_en || d.name_ar;
  const cur = DIVS.find(d => String(d.id) === sel);
  const note = !sel ? '' : DIV_HIT && divActive() ? `<span class="tag" id="divnote" style="color:var(--ok)">${tr('معروض: قسم', 'Showing: division')} ${esc(name(cur))} ${tr('فقط', 'only')}</span>`
    : `<span class="tag" id="divnote" style="color:var(--warn)">${tr('هذه الصفحة للشركة كلها — لا تتأثر باختيار القسم', 'This page is company-wide — not limited to the chosen division')}</span>`;
  bar.insertAdjacentHTML('afterbegin', `<label class="noprint" style="display:inline-flex;align-items:center;gap:6px"><span class="muted">${tr('القسم', 'Division')}</span>
    <select id="divsel" style="width:auto"><option value="">${tr('الكل', 'All')}</option>${DIVS.map(d => `<option value="${d.id}" ${String(d.id) === sel ? 'selected' : ''}>${esc(name(d))}</option>`).join('')}</select></label>${note}`);
  $('#divsel').onchange = e => { localStorage.division = e.target.value; render(); };
}

// ---- filters on list tables --------------------------------------------------------
const FLT_DATE = /^\d{4}-\d{2}-\d{2}/;
const fltNum = t => { const s = String(t).replace(/[,\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null; };
function tableFilters() {
  const tables = [...document.querySelectorAll('#main .tw > table')];
  tables.forEach((table, ti) => {
    if (table.dataset.flt || table.closest('.items, .docitems, .modal')) return;
    const body = table.tBodies[0], head = table.tHead;
    if (!body || !head || body.querySelector('input:not([type=checkbox]):not([type=radio]), textarea')) return;   // editing tables keep every line
    const rows = [...body.rows].filter(r => !(r.cells.length === 1 && r.cells[0].colSpan > 1));
    if (rows.length < 3) return;
    table.dataset.flt = '1';
    const ths = [...head.rows[head.rows.length - 1].cells];
    const cellText = (r, c) => { const td = r.cells[c]; if (!td) return ''; const s = td.querySelector('select'); return (s ? (s.selectedOptions[0] || {}).textContent || '' : td.textContent).trim(); };   // a choice in the row: its value
    const cols = [];
    let dateCol = -1;
    ths.forEach((th, c) => {
      const vals = rows.map(r => cellText(r, c)), filled = vals.filter(Boolean);
      if (!filled.length || th.colSpan > 1) return;
      if (dateCol < 0 && filled.filter(v => FLT_DATE.test(v)).length >= filled.length * 0.8) { dateCol = c; return; }
      if (th.classList.contains('n') || filled.every(v => fltNum(v) !== null)) return;   // amounts: no list of values
      const uniq = [...new Set(vals)];
      if (uniq.length >= 2 && uniq.length <= 20 && uniq.length < rows.length) cols.push({ c, label: th.textContent.trim(), uniq: uniq.sort((a, b) => a.localeCompare(b)) });
    });
    const key = `flt:${route}:${ti}`;
    let st = {}; try { st = JSON.parse(sessionStorage[key] || '{}'); } catch { st = {}; }
    const box = document.createElement('div');
    box.className = 'flt noprint bar';
    box.style.cssText = 'margin:0 0 8px;gap:8px';
    box.innerHTML = `<input type="search" data-f="q" placeholder="${tr('فلترة…', 'Filter…')}" style="width:auto;min-width:160px" value="${esc(st.q || '')}">
      ${cols.map(x => `<select data-f="c${x.c}" style="width:auto;max-width:200px" title="${esc(x.label)}"><option value="">${esc(x.label)}: ${tr('الكل', 'All')}</option>${x.uniq.map(v => `<option ${st['c' + x.c] === v ? 'selected' : ''}>${esc(v || '—')}</option>`).join('')}</select>`).join('')}
      ${dateCol >= 0 ? `<span class="muted">${esc(ths[dateCol].textContent.trim())}</span><input type="date" data-f="from" style="width:auto" value="${esc(st.from || '')}" title="${tr('من', 'From')}"><input type="date" data-f="to" style="width:auto" value="${esc(st.to || '')}" title="${tr('إلى', 'To')}">` : ''}
      <span class="muted" data-f="n"></span><button type="button" class="btn sec sm" data-f="x">${tr('مسح الفلاتر', 'Clear filters')}</button>`;
    table.parentElement.before(box);
    const foot = table.tFoot ? [...table.tFoot.rows] : [];
    foot.forEach(fr => [...fr.cells].forEach(td => { td.dataset.orig = td.innerHTML; }));
    const apply = () => {
      const f = {}; box.querySelectorAll('[data-f]').forEach(el => { if ('value' in el && el.tagName !== 'BUTTON') f[el.dataset.f] = el.value; });
      const sel = Object.fromEntries(cols.map(x => [x.c, f['c' + x.c] ? (f['c' + x.c] === '—' ? '' : f['c' + x.c]) : null]));
      const q = (f.q || '').trim().toLowerCase();
      let shown = 0;
      rows.forEach(r => {
        let ok = !q || r.textContent.toLowerCase().includes(q);
        for (const x of cols) if (ok && sel[x.c] !== null && cellText(r, x.c) !== sel[x.c]) ok = false;
        if (ok && dateCol >= 0) { const d = cellText(r, dateCol).slice(0, 10); if ((f.from && d < f.from) || (f.to && d > f.to)) ok = false; }
        r.style.display = ok ? '' : 'none'; if (ok) shown++;
      });
      const active = shown !== rows.length;
      box.querySelector('[data-f=n]').textContent = active ? `${shown} ${tr('من', 'of')} ${rows.length}` : '';
      // totals under the table: for the rows shown (a column whose every shown cell is a number), else blank
      foot.forEach(fr => { let c = 0; [...fr.cells].forEach(td => {
        const span = td.colSpan || 1;
        if (!active) td.innerHTML = td.dataset.orig;
        else if (span === 1 && fltNum(td.dataset.orig.replace(/<[^>]*>/g, '')) !== null) {
          const vis = rows.filter(r => r.style.display !== 'none').map(r => cellText(r, c));
          const nums = vis.map(v => v === '' ? 0 : fltNum(v));
          td.innerHTML = nums.every(n => n !== null) ? `<b>${money(nums.reduce((a, b) => a + b, 0))}</b>` : '—';
        }
        c += span;
      }); });
      const save = {}; for (const k in f) if (f[k] && k !== 'n') save[k] = f[k];
      try { sessionStorage[key] = JSON.stringify(save); } catch { /* private window */ }
    };
    box.querySelectorAll('input, select').forEach(el => el.addEventListener('input', apply));
    box.querySelector('[data-f=x]').onclick = () => { box.querySelectorAll('input, select').forEach(el => { el.value = ''; }); apply(); };
    apply();
  });
}
