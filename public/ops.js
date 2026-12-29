// Operations pages: documents, RFQ/PO, subcontracts & certificates, stock, assets, petty cash.
Object.assign(STATUS, {
  open: ['مفتوح', 'Open'], awarded: ['تم الترسية', 'Awarded'], received: ['تم الاستلام', 'Received'], closed: ['مغلق', 'Closed'], disposed: ['مستبعد', 'Disposed'],
});
// write buttons per page follow the server rules (lib/acl.js): procurement buys, the storekeeper runs the store, QS values subcontracts
const OPS_WRITE = { rfqs: ['procurement', 'site_engineer'], purchase_orders: ['procurement'], subcontracts: ['qs'], stock: ['procurement', 'storekeeper'] };
const canOps = res => ['admin', 'accountant', 'manager', 'division_manager', ...((res && OPS_WRITE[res]) || [])].includes(ME.role);
const canFin = () => ['admin', 'accountant'].includes(ME.role);
const fileToData = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
const size = n => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

// ---- attachments panel (used inside project page and record modals) -------------------------------
// the structured document type of an attachment (fixed list, bilingual): with SharePoint on, it decides the attachment's folder there.
// The free-text field stays as a description (licence, passport…) and, for older attachments without a type, as a hint.
const DOC_KINDS = [['drawing', 'مخطط', 'Drawing'], ['delivery_note', 'سند تسليم', 'Delivery Note'], ['supplier_invoice', 'فاتورة مورد', 'Supplier Invoice'], ['contract', 'عقد', 'Contract'],
  ['rfi', 'RFI', 'RFI'], ['submittal', 'تقديم فني', 'Submittal'], ['hse', 'HSE', 'HSE'], ['site_photo', 'صورة موقع', 'Site Photo'], ['other', 'أخرى', 'Other']];
// an employee's papers have the HR types (same keys as lib/hrdocs.js): each decides the sub-folder in the employee's HR folder
const HR_KINDS = [['passport', 'جواز سفر', 'Passport'], ['residence_visa', 'إقامة', 'Residence Visa'], ['emirates_id', 'هوية إماراتية', 'Emirates ID'], ['labour_card', 'بطاقة عمل', 'Labour Card'], ['entry_permit', 'تصريح دخول', 'Entry Permit'], ['driving_licence', 'رخصة قيادة', 'Driving Licence'], ['photo', 'صورة شخصية', 'Photo'],
  ['offer_letter', 'عرض عمل', 'Offer Letter'], ['mohre_contract', 'عقد وزارة الموارد البشرية', 'MOHRE Contract'], ['internal_contract', 'عقد داخلي', 'Internal Contract'], ['contract_addendum', 'ملحق عقد', 'Contract Addendum'],
  ['cv', 'سيرة ذاتية', 'CV'], ['education_certificate', 'شهادة دراسية', 'Education Certificate'], ['good_conduct', 'شهادة حسن سيرة وسلوك', 'Good Conduct Certificate'],
  ['medical', 'فحص طبي', 'Medical'], ['insurance', 'تأمين صحي', 'Insurance'], ['iloe', 'تأمين ضد التعطل (ILOE)', 'ILOE'], ['leave', 'إجازة', 'Leave'], ['payslip', 'قسيمة راتب', 'Payslip'], ['salary_certificate', 'شهادة راتب', 'Salary Certificate'],
  ['noc', 'عدم ممانعة', 'NOC'], ['employment_certificate', 'شهادة عمل', 'Employment Certificate'], ['experience_certificate', 'شهادة خبرة', 'Experience Certificate'], ['letter', 'خطاب', 'Letter'],
  ['warning', 'إنذار', 'Warning'], ['disciplinary', 'إجراء تأديبي', 'Disciplinary'], ['training', 'تدريب', 'Training'], ['hse', 'سلامة HSE', 'HSE'],
  ['resignation', 'استقالة', 'Resignation'], ['clearance', 'إخلاء طرف', 'Clearance'], ['final_settlement', 'مخالصة نهائية', 'Final Settlement'], ['termination', 'إنهاء خدمة', 'Termination'], ['visa_cancellation', 'إلغاء إقامة', 'Visa Cancellation'], ['other', 'أخرى', 'Other']];
const kindsOf = entity => entity === 'employee' ? HR_KINDS : DOC_KINDS;
const docKindLabel = (k, entity) => { const x = kindsOf(entity).find(d => d[0] === k); return x ? tr(x[1], x[2]) : ''; };
const SYNCED_ENTITIES = ['project', 'party', 'purchase_order', 'subcontract', 'bill', 'invoice', 'client_pc'];   // attachments that can go to SharePoint
window.docsPanel = async (el, entity, id, canWrite) => {
  let box = el;
  if (el.classList.contains('overlay')) { box = document.createElement('div'); box.className = 'card'; const mod = el.querySelector('.modal'); mod.insertBefore(box, mod.querySelector('.acts')); }
  const draw = async () => {
    const rows = await api('GET', `documents?entity=${entity}&entity_id=${id}`).catch(() => []);
    box.innerHTML = `<h2>${tr('المستندات المرفقة', 'Attached documents')}</h2>
      <table><tbody>${rows.map(d => `<tr><td><a href="/api/documents/${d.id}/download">${esc(d.name)}</a> ${d.doc_type ? `<span class="pill">${esc(docKindLabel(d.doc_type, entity))}</span> ` : ''}${d.category ? `<span class="pill">${esc(d.category)}</span>` : ''}</td><td class="muted">${size(d.size)}</td><td>${d.expiry_date ? `${tr('ينتهي', 'Expires')} ${esc(d.expiry_date)}` : ''}</td><td>${canWrite ? `<button class="btn sec sm" data-dd="${d.id}">×</button>` : ''}</td></tr>`).join('') || `<tr><td class="muted">${tr('لا توجد مستندات', 'No documents')}</td></tr>`}</tbody></table>
      ${canWrite ? `<div class="f2" style="margin-top:8px"><div class="f"><input type="file" class="dfile"></div>${SYNCED_ENTITIES.includes(entity) || entity === 'employee' ? `<div class="f"><select class="dkind"><option value="">${tr('نوع المستند…', 'Document type…')}</option>${kindsOf(entity).map(([k]) => `<option value="${k}">${esc(docKindLabel(k, entity))}</option>`).join('')}</select></div>` : ''}<div class="f"><input class="dcat" placeholder="${tr('الوصف (رخصة، جواز…)', 'Description (licence, passport…)')}"></div><div class="f"><label>${tr('تاريخ الانتهاء (اختياري)', 'Expiry date (optional)')}</label><input type="date" class="dexp"></div><div class="f"><button type="button" class="btn sm dup" style="margin-top:18px">${tr('رفع', 'Upload')}</button></div></div>` : ''}`;
    box.querySelectorAll('[data-dd]').forEach(b => b.onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'documents/' + b.dataset.dd); draw(); } }));
    const up = box.querySelector('.dup');
    if (up) up.onclick = guard(async () => {
      const f = box.querySelector('.dfile').files[0]; if (!f) throw new Error(tr('اختر ملفاً', 'Choose a file'));
      if (f.size > 8 * 1024 * 1024) throw new Error(tr('الملف أكبر من ٨ ميجابايت', 'File is larger than 8 MB'));
      await api('POST', 'documents', { entity, entity_id: id, name: f.name, category: box.querySelector('.dcat').value, doc_type: box.querySelector('.dkind') ? box.querySelector('.dkind').value : '', expiry_date: box.querySelector('.dexp').value, data: await fileToData(f) });
      toast(tr('تم الرفع', 'Uploaded')); draw();
    });
  };
  await draw();
};

PAGES.documents = async () => {
  const all = await api('GET', 'documents');
  const label = { project: ['مشروع', 'Project'], party: ['عميل/مورد', 'Party'], bill: ['مصروف', 'Bill'], invoice: ['فاتورة', 'Invoice'], purchase_order: ['أمر شراء', 'PO'], subcontract: ['باطن', 'Subcontract'], employee: ['موظف', 'Employee'], company: ['الشركة', 'Company'] };
  main(`<h1>${tr('المستندات', 'Documents')}</h1><div class="card" id="cdocs"></div>
    <h2>${tr('كل المرفقات', 'All attachments')}</h2><div class="tw"><table><thead><tr><th>${tr('الملف', 'File')}</th><th>${tr('يخص', 'Belongs to')}</th><th>${tr('النوع', 'Type')}</th><th>${tr('الانتهاء', 'Expiry')}</th><th>${tr('رُفع بواسطة', 'Uploaded by')}</th></tr></thead><tbody>
    ${all.map(d => `<tr><td><a href="/api/documents/${d.id}/download">${esc(d.name)}</a></td><td>${tr(...(label[d.entity] || [d.entity, d.entity]))}</td><td>${esc(d.category || '')}</td><td>${esc(d.expiry_date || '')}</td><td>${esc(d.uploaded_by || '')} ${esc(d.created || '')}</td></tr>`).join('') || `<tr><td colspan="5" class="muted">${tr('لا توجد مستندات', 'No documents')}</td></tr>`}</tbody></table></div>`);
  await docsPanel($('#cdocs'), 'company', 0, canFin());
  $('#cdocs h2').textContent = tr('مستندات الشركة (الرخصة، عقد التأسيس، التأمينات…)', 'Company documents (licence, MOA, insurance…)');
};

// ---- RFQ: items x suppliers comparison ------------------------------------------------------------
// "Send to suppliers" inside an RFQ: one separate Outlook e-mail per chosen supplier, to the address on the supplier card, with the RFQ PDF.
// The server decides everything (rights, project, Outlook link, addresses); the browser only chooses suppliers and shows the results.
async function rfqSendPanel(m, row, suppliers, saveFirst, onSent) {
  const st = await api('GET', 'm365/integrations').catch(() => null); if (!st || window.STANDALONE || !st.outlook.enabled) return;
  const box = document.createElement('div'); box.className = 'card'; const mod = m.querySelector('.modal'); mod.insertBefore(box, mod.querySelector('.acts'));
  const invited = new Set(row.quotes.map(q => q.party_id));
  const draw = async () => {
    const log = await api('GET', `m365/mail/rfqs/${row.id}`).catch(() => []), last = id => log.find(x => x.party_id === id);
    if (!st.me.can_send_mail) { box.innerHTML = `<h2>${tr('إرسال للموردين', 'Send to suppliers')}</h2><p class="muted">${st.me.linked ? tr('للإرسال عبر Outlook: افصل حساب Microsoft ثم اربطه من جديد في الإعدادات.', 'To send through Outlook: Disconnect and Connect your Microsoft account again in Settings.') : tr('للإرسال عبر Outlook اربط حساب Microsoft في الإعدادات.', 'To send through Outlook, connect your Microsoft account in Settings.')}</p>`; return; }
    if (row.status !== 'open') { box.innerHTML = `<h2>${tr('إرسال للموردين', 'Send to suppliers')}</h2><p class="muted">${tr('الطلب مُرسى، لا يُرسل مرة أخرى.', 'This RFQ is awarded; it is not sent again.')}</p>`; return; }
    box.innerHTML = `<h2>${tr('إرسال للموردين', 'Send to suppliers')}</h2>
      <p class="muted">${tr('يصل كل مورد بريد منفصل من بريدك في Outlook، على البريد المسجّل في بطاقته، ومعه الطلب PDF بدون أسعار. يُحفظ ما يُرسل أولاً.', 'Each supplier gets a separate e-mail from your Outlook mailbox, to the address on their supplier card, with the request as a PDF (no prices). Your changes are saved first.')}</p>
      <div class="tw"><table><tbody>${suppliers.map(p => { const l = last(p.id); return `<tr><td><label><input type="checkbox" data-sp="${p.id}" ${invited.has(p.id) ? 'checked' : ''} ${p.email ? '' : 'disabled'}> ${esc(p.name)}</label></td><td class="muted">${esc(p.email || tr('لا يوجد بريد في بطاقة المورد', 'no e-mail on the supplier card'))}</td>
        <td>${l ? (l.status === 'sent' ? `<span class="ok">${MK.ok} ${tr('أُرسل', 'sent')} ${esc((l.sent_at || '').slice(0, 16).replace('T', ' '))}</span>` : `<span class="neg">${MK.bad} ${esc(l.error || '')}</span>`) : ''}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="f"><label>${tr('رسالة (اختياري)', 'Message (optional)')}</label><textarea id="rfqmsg" rows="2"></textarea></div>
      <button type="button" class="btn" id="rfqsend">${tr('إرسال للموردين المحددين', 'Send to the selected suppliers')}</button>`;
    $('#rfqsend', box).onclick = guard(async () => {
      const party_ids = [...box.querySelectorAll('[data-sp]:checked')].map(x => +x.dataset.sp); if (!party_ids.length) throw new Error(tr('اختر مورداً واحداً على الأقل', 'Choose at least one supplier'));
      await saveFirst();
      const go = confirm_resend => api('POST', `m365/rfq-send/${row.id}`, { party_ids, message: $('#rfqmsg', box).value, confirm_resend });
      let r = await go(false); const again = r.results.filter(x => x.status === 'already_sent');
      if (again.length && confirm(`${again.map(x => x.name).join('، ')}\n${tr('أُرسل لهم هذا الطلب خلال الأيام السبعة الماضية. إرسال مرة أخرى؟', 'already received this request in the last 7 days. Send it again?')}`)) {
        const r2 = await api('POST', `m365/rfq-send/${row.id}`, { party_ids: again.map(x => x.party_id), message: $('#rfqmsg', box).value, confirm_resend: true }); r = { sent: r.sent + r2.sent, results: [...r.results.filter(x => x.status !== 'already_sent'), ...r2.results] };
      }
      const bad = r.results.filter(x => ['failed', 'skipped'].includes(x.status));
      toast(`${r.sent} ${tr('أُرسل', 'sent')}${bad.length ? ` · ${bad.length} ${tr('لم يُرسل', 'not sent')}: ${bad.map(x => `${x.name || '#' + x.party_id} (${x.error})`).join('; ')}` : ''}`);
      const sentIds = r.results.filter(x => x.status === 'sent').map(x => x.party_id); sentIds.forEach(id => invited.add(id)); if (onSent) onSent(sentIds); draw();
    });
  };
  await draw();
}

PAGES.rfq = async () => {
  const [rows, projects, parties] = await Promise.all([api('GET', 'rfqs'), api('GET', 'projects'), api('GET', 'parties').catch(() => [])]);
  const suppliers = parties.filter(p => p.type !== 'client'); const divs = await divisionOpts();
  main(`<div class="bar"><h1>${tr('طلبات الأسعار (RFQ)', 'Requests for quotation')}</h1><span class="sp"></span>${canOps('rfqs') ? `<button class="btn" id="add">+ ${tr('طلب جديد', 'New RFQ')}</button>` : ''}</div>
  <p class="muted">${tr('أدخل البنود المطلوبة ثم أسعار كل مورد؛ يقارن النظام الإجمالي ويُبرز الأقل، وبنقرة واحدة تُحوَّل الترسية إلى أمر شراء.', 'List the items, enter each supplier’s prices; the system compares totals, highlights the lowest and turns the award into a purchase order in one click.')}</p>
  <div class="tw"><table><thead><tr><th>${tr('الرقم', 'No.')}</th><th>${tr('التاريخ', 'Date')}</th><th>${tr('الوصف', 'Description')}</th><th>${tr('المشروع', 'Project')}</th><th class="n">${tr('عروض', 'Quotes')}</th><th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
  ${rows.map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.number)}</td><td>${esc(r.date)}</td><td>${esc(r.description || '')}</td><td>${esc(r.project_name || '')}</td><td class="n">${r.quotes.length}</td><td>${tag(r.status)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${tr('لا توجد طلبات', 'No RFQs yet')}</td></tr>`}</tbody></table></div>`);
  const open = row => {
    const st = { items: row ? row.items.map(i => ({ ...i })) : [{ description: '', unit: '', qty: 1 }], quotes: row ? row.quotes.map(q => ({ party_id: q.party_id, rates: [...(q.rates || [])], delivery_days: q.delivery_days || '', notes: q.notes || '' })) : [] };
    const m = modal(`<h2>${row ? esc(row.number) : tr('طلب أسعار جديد', 'New RFQ')} ${row ? tag(row.status) : ''}</h2><div class="f2">${field({ k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`) }, row?.project_id)}${ME.role === 'division_manager' ? '' : field({ k: 'division_id', ar: 'القسم (لطلب بدون مشروع)', en: 'Division (for an RFQ with no project)', type: 'select', options: divs }, row ? row.division_id : typeof divSel === 'function' ? divSel() : '')}${field({ k: 'description', ar: 'الوصف', en: 'Description' }, row?.description)}${field({ k: 'due_date', ar: 'آخر موعد لتقديم العروض', en: 'Quotations due by', type: 'date' }, row?.due_date)}${field({ k: 'deliver_to', ar: 'مكان التسليم', en: 'Deliver to' }, row?.deliver_to)}${field({ k: 'terms', ar: 'شروط ومتطلبات للمورد (تظهر في الطلب)', en: 'Terms and requirements for the supplier (printed on the request)', type: 'textarea', full: 1 }, row?.terms)}</div><div id="mx"></div>
      <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button>${row ? `<button class="btn sec" id="rprint">${tr('طباعة الطلب', 'Print request')}</button><button class="btn sec" id="rpdf">PDF</button>` : ''}<button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button><span class="sp"></span>${row ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}</div>`, true);
    const draw = () => {
      const tot = q => st.items.reduce((s, it, i) => s + (+it.qty || 0) * (+q.rates[i] || 0), 0), full = q => st.items.every((_, i) => +q.rates[i] > 0);
      const priced = st.quotes.filter(full), low = priced.length ? Math.min(...priced.map(tot)) : null;
      $('#mx', m).innerHTML = `<div class="tw items"><table><thead><tr><th>${tr('البند', 'Item')}</th><th style="width:70px">${tr('الوحدة', 'Unit')}</th><th style="width:80px">${tr('الكمية', 'Qty')}</th>
        ${st.quotes.map((q, qi) => `<th style="min-width:130px"><select data-qs="${qi}">${refOpts(suppliers, p => p.name).map(([k, l]) => `<option value="${k}" ${String(k) === String(q.party_id) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select> <button type="button" class="x" data-qx="${qi}">×</button></th>`).join('')}<th></th></tr></thead><tbody>
        ${st.items.map((it, i) => `<tr><td><input data-i="${i}" data-f="description" value="${esc(it.description)}"></td><td><input data-i="${i}" data-f="unit" value="${esc(it.unit || '')}"></td><td><input type="number" step="any" data-i="${i}" data-f="qty" value="${it.qty}"></td>
          ${st.quotes.map((q, qi) => `<td><input type="number" step="any" data-q="${qi}" data-r="${i}" value="${q.rates[i] ?? ''}" placeholder="${tr('السعر', 'Rate')}"></td>`).join('')}<td><button type="button" class="x" data-ix="${i}">×</button></td></tr>`).join('')}
        <tr style="font-weight:700"><td colspan="3">${tr('الإجمالي (بدون ضريبة)', 'Total (ex VAT)')}</td>${st.quotes.map(q => `<td class="${full(q) && tot(q) === low ? 'pos' : ''}">${full(q) ? money(tot(q)) : '—'}${full(q) && tot(q) === low ? ' ' + ico('star') : ''}</td>`).join('')}<td></td></tr>
        <tr><td colspan="3" class="muted">${tr('مدة التوريد (يوم)', 'Delivery (days)')}</td>${st.quotes.map((q, qi) => `<td><input type="number" data-qd="${qi}" value="${q.delivery_days}"></td>`).join('')}<td></td></tr>
        ${row ? `<tr><td colspan="3"></td>${st.quotes.map((q, qi) => `<td>${row.status === 'awarded' ? (row.awarded_party_id === q.party_id ? tag('awarded') : '') : `<button type="button" class="btn sm" data-award="${q.party_id}" ${full(q) ? '' : 'disabled'}>${tr('ترسية + أمر شراء', 'Award + PO')}</button>`}</td>`).join('')}<td></td></tr>` : ''}</tbody></table></div>
        <button type="button" class="btn sec sm" id="ai" style="margin-top:6px">+ ${tr('بند', 'Item')}</button> <button type="button" class="btn sec sm" id="aq" style="margin-top:6px">+ ${tr('مورد', 'Supplier')}</button>`;
      $('#mx', m).querySelectorAll('[data-f]').forEach(x => x.onchange = () => { st.items[+x.dataset.i][x.dataset.f] = x.value; draw(); });
      $('#mx', m).querySelectorAll('[data-r]').forEach(x => x.onchange = () => { st.quotes[+x.dataset.q].rates[+x.dataset.r] = x.value === '' ? '' : +x.value; draw(); });
      $('#mx', m).querySelectorAll('[data-qs]').forEach(x => x.onchange = () => { st.quotes[+x.dataset.qs].party_id = +x.value; });
      $('#mx', m).querySelectorAll('[data-qd]').forEach(x => x.onchange = () => { st.quotes[+x.dataset.qd].delivery_days = x.value; });
      $('#mx', m).querySelectorAll('[data-qx]').forEach(x => x.onclick = () => { st.quotes.splice(+x.dataset.qx, 1); draw(); });
      $('#mx', m).querySelectorAll('[data-ix]').forEach(x => x.onclick = () => { st.items.splice(+x.dataset.ix, 1); st.quotes.forEach(q => q.rates.splice(+x.dataset.ix, 1)); draw(); });
      $('#ai', m).onclick = () => { st.items.push({ description: '', unit: '', qty: 1 }); draw(); };
      $('#aq', m).onclick = () => { st.quotes.push({ party_id: suppliers[0]?.id, rates: [], delivery_days: '', notes: '' }); draw(); };
      $('#mx', m).querySelectorAll('[data-award]').forEach(x => x.onclick = guard(async () => {
        const r = await api('POST', `rfqs/${row.id}/award`, { party_id: +x.dataset.award }); closeModal(); go('po'); setTimeout(() => poModal(r.id), 400);
      }));
    };
    draw();
    $('#cancel', m).onclick = closeModal;
    const body = () => ({ project_id: val(m, 'project_id'), ...(ME.role === 'division_manager' ? {} : { division_id: val(m, 'division_id') }), description: val(m, 'description'), due_date: val(m, 'due_date'), deliver_to: val(m, 'deliver_to'), terms: val(m, 'terms'), items: st.items.filter(i => i.description), quotes: st.quotes.filter(q => q.party_id) });
    $('#save', m).onclick = guard(async () => {
      row ? await api('PUT', 'rfqs/' + row.id, body()) : await api('POST', 'rfqs', body()); closeModal(); render();
    });
    if (row) {
      // the request as the suppliers receive it (items and quantities, no prices)
      $('#rprint', m).onclick = () => window.open(`/api/doc/rfqs/${row.id}?print=1`, '_blank'); $('#rpdf', m).onclick = () => window.open(`/api/doc/rfqs/${row.id}/pdf`, '_blank');
      if (canOps('rfqs')) rfqSendPanel(m, row, suppliers, async () => { await api('PUT', 'rfqs/' + row.id, body()); },
        ids => { ids.forEach(id => { if (!st.quotes.some(q => +q.party_id === id)) st.quotes.push({ party_id: id, rates: [], delivery_days: '', notes: '' }); }); draw(); }).catch(() => {});   // the server added them to the comparison too
      if (window.m365DocPanel) m365DocPanel(m, 'rfqs', row.id).catch(() => {});   // SharePoint copy (after it is sent)
    }
    if (row) $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'rfqs/' + row.id); closeModal(); render(); } });
  };
  if ($('#add')) $('#add').onclick = () => open(null);
  document.querySelectorAll('tr.click').forEach(t => t.onclick = () => open(rows.find(r => r.id === +t.dataset.id)));
};

// ---- purchase orders ---------------------------------------------------------------------------
window.poModal = guard(async (id, preset = {}) => {
  const [parties, projects] = await Promise.all([api('GET', 'parties').catch(() => []), api('GET', 'projects')]);
  const row = id ? await api('GET', 'purchase_orders/' + id) : null;
  const r = row || { date: today(), vat_pct: S.vat_registered === '0' ? 0 : (S.vat_pct || 5), status: 'draft', payment_terms: '60 days from invoice', terms: '', ...preset };
  // order lines: item code, description, unit, qty, unit price, discount %, VAT — net amount after the discount
  const line = (i = {}) => `<tr><td style="width:90px"><input data-k="code" placeholder="${tr('الكود', 'Code')}" value="${esc(i.code || '')}"></td><td><textarea data-k="description" rows="1" placeholder="${tr('الوصف', 'Description')}" style="min-height:34px">${esc(i.description || '')}</textarea></td>
    <td style="width:62px"><input data-k="unit" value="${esc(i.unit || '')}" placeholder="${tr('الوحدة', 'Unit')}"></td><td style="width:80px"><input data-k="qty" type="number" step="any" value="${i.qty ?? 1}"></td><td style="width:95px"><input data-k="rate" type="number" step="any" value="${i.rate ?? 0}"></td>
    <td style="width:66px"><input data-k="disc" type="number" step="any" value="${i.disc ?? 0}"></td><td style="width:95px"><select data-k="vat">${Object.entries(VATC).map(([k, v]) => `<option value="${k}" ${(i.vat || 'std') === k ? 'selected' : ''}>${tr(...v)}</option>`).join('')}</select></td><td class="n" style="width:100px" data-amt></td><td style="width:28px"><button type="button" class="x">×</button></td></tr>`;
  const e = { html: `<div class="tw items docitems"><table><thead><tr><th>${tr('كود الصنف', 'Item code')}</th><th>${tr('الوصف', 'Description')}</th><th>${tr('الوحدة', 'Unit')}</th><th>${tr('الكمية', 'Qty')}</th><th>${tr('سعر الوحدة', 'Unit price')}</th><th>${tr('خصم %', 'Disc. %')}</th><th>${tr('الضريبة', 'VAT')}</th><th class="n">${tr('الصافي', 'Net amount')}</th><th></th></tr></thead><tbody id="items">${((r.items || []).length ? r.items : [{}]).map(line).join('')}</tbody></table></div>
    <button type="button" class="btn sec sm" id="addrow" style="margin-top:6px">+ ${tr('بند', 'Line')}</button>` };
  const head = [
    { k: 'party_id', ar: 'المورد', en: 'Supplier', type: 'select', options: refOpts(parties.filter(p => p.type !== 'client'), p => p.name, false) },
    { k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`) },
    { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date' }, { k: 'delivery_date', ar: 'تاريخ التسليم', en: 'Delivery date', type: 'date' },
    { k: 'vat_pct', ar: 'نسبة الضريبة %', en: 'VAT %', type: 'number' }, { k: 'payment_terms', ar: 'شروط الدفع', en: 'Terms of payment' },
    { k: 'deliver_to', ar: 'مكان التسليم', en: 'Deliver to' }, { k: 'site_contact', ar: 'مسؤول الاستلام بالموقع (الاسم / الجوال)', en: 'Site contact (name / mobile)' },
    { k: 'valid_from', ar: 'مدة الاتفاقية من', en: 'Agreement period from', type: 'date' }, { k: 'valid_to', ar: 'إلى', en: 'to', type: 'date' },
    { k: 'pr_ref', ar: 'رقم طلب الشراء الداخلي (PR)', en: 'Purchase request ref. (PR)' }, { k: 'quote_ref', ar: 'مرجع عرض سعر المورد', en: 'Supplier quotation ref.' },
    { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: [['draft', tr('مسودة', 'Draft')], ['sent', tr(...STATUS.sent)], ['received', tr(...STATUS.received)], ['closed', tr(...STATUS.closed)], ['cancelled', tr(...STATUS.cancelled)]] }];
  const m = modal(`<h2>${tr('أمر شراء', 'Purchase order')} ${esc(r.number || '')} ${row ? tag(r.status) : ''}</h2><div class="f2">${head.map(f => field(f, r[f.k])).join('')}</div>${e.html}<div class="totals" id="tot"></div>
    <div class="f2" style="margin-top:10px">${field({ k: 'terms', ar: 'شروط خاصة بهذا الأمر', en: 'Special conditions for this order', type: 'textarea' }, r.terms)}${field({ k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea' }, r.notes)}</div>
    <p class="muted">${tr('الملاحظات الثابتة والشروط العامة (صفحة ثانية) تُطبع تلقائياً من الإعدادات.', 'The standard notes and the general conditions (second page) print from Settings.')}</p>
    <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button>${row ? `<button class="btn sec" id="print">${tr('طباعة', 'Print')}</button><button class="btn sec" id="pdf">PDF</button><button class="btn sec" id="mail">${tr('إرسال للمورد', 'Email supplier')}</button>${row.bill_id ? '' : `<button class="btn sec" id="rcv">${tr('استلام وإنشاء فاتورة مورد', 'Receive → create bill')}</button>`}` : ''}
    <button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button><span class="sp"></span>${row && !row.bill_id ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}</div>`, true);
  const calc = () => {
    let sub = 0, gross = 0, std = 0; m.querySelectorAll('#items tr').forEach(t => { const q = +$('[data-k=qty]', t).value || 0, rt = +$('[data-k=rate]', t).value || 0, d = +$('[data-k=disc]', t).value || 0, a = q * rt * (1 - d / 100);
      gross += q * rt; sub += a; if ($('[data-k=vat]', t).value === 'std') std += a; $('[data-amt]', t).textContent = money(a); });
    const vat = std * (+val(m, 'vat_pct') || 0) / 100;
    $('#tot', m).innerHTML = `${gross - sub > 0.004 ? `<div><span>${tr('مجموع الخصم', 'Total discount')}</span><span>${money(gross - sub)}</span></div>` : ''}<div><span>${tr('الإجمالي قبل الضريبة', 'Total excl. VAT')}</span><span>${money(sub)}</span></div><div><span>${tr('الضريبة', 'VAT')}</span><span>${money(vat)}</span></div><div class="t"><span>${tr('الإجمالي', 'Total')}</span><span>${money(sub + vat)}</span></div>`;
  };
  m.addEventListener('input', calc); m.addEventListener('click', ev => { if (ev.target.classList.contains('x')) { ev.target.closest('tr').remove(); calc(); } });
  $('#addrow', m).onclick = () => { $('#items', m).insertAdjacentHTML('beforeend', line()); calc(); }; calc();
  const readLines = () => [...m.querySelectorAll('#items tr')].map(t => ({ code: $('[data-k=code]', t).value, description: $('[data-k=description]', t).value, unit: $('[data-k=unit]', t).value, qty: +$('[data-k=qty]', t).value || 0, rate: +$('[data-k=rate]', t).value || 0, disc: +$('[data-k=disc]', t).value || 0, vat: $('[data-k=vat]', t).value })).filter(i => i.description || i.rate);
  if (row && window.docsPanel) docsPanel(m, 'purchase_order', row.id, canOps('purchase_orders'));
  if (row && window.m365DocPanel) m365DocPanel(m, 'purchase_orders', row.id).catch(() => {});   // SharePoint copy / Outlook
  $('#cancel', m).onclick = closeModal;
  $('#save', m).onclick = guard(async () => {
    const b = { items: readLines() }; head.forEach(f => b[f.k] = val(m, f.k)); b.terms = val(m, 'terms'); b.notes = val(m, 'notes');
    if (!b.party_id) throw new Error(tr('اختر المورد', 'Select a supplier'));
    row ? await api('PUT', 'purchase_orders/' + row.id, b) : await api('POST', 'purchase_orders', b); closeModal(); render();
  });
  if (row) {
    $('#print', m).onclick = () => window.open(`/api/doc/purchase_orders/${row.id}?print=1`, '_blank'); $('#pdf', m).onclick = () => window.open(`/api/doc/purchase_orders/${row.id}/pdf`, '_blank');
    $('#mail', m).onclick = guard(async () => { const to = prompt(tr('أرسل إلى بريد المورد:', 'Send to supplier email:'), parties.find(p => p.id === row.party_id)?.email || ''); if (!to) return; if (window.STANDALONE) return standaloneMail(to, `Purchase Order ${row.number} — ${S.company_name || ''}`, `Please find purchase order ${row.number}. Total: ${S.currency || 'AED'} ${money(row.total)}\n\n${S.company_name || ''}`); await api('POST', `purchase_orders/${row.id}/email`, { to }); toast(tr('تم الإرسال', 'Email sent')); });
    if ($('#rcv', m)) $('#rcv', m).onclick = guard(async () => { if (!confirm(tr('سيُنشأ مصروف (فاتورة مورد) بقيمة الأمر. متابعة؟', 'This creates a supplier bill for the order value. Continue?'))) return; const r2 = await api('POST', `purchase_orders/${row.id}/receive`, {}); closeModal(); toast(tr('تم إنشاء الفاتورة', 'Bill created')); openBill(r2.bill_id); });
    if ($('#del', m)) $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'purchase_orders/' + row.id); closeModal(); render(); } });
  }
});
PAGES.po = async () => {
  const rows = await api('GET', 'purchase_orders');
  main(`<div class="bar"><h1>${tr('أوامر الشراء', 'Purchase orders')}</h1><span class="sp"></span>${canOps('purchase_orders') ? `<button class="btn" id="add">+ ${tr('أمر شراء', 'New PO')}</button>` : ''}</div>
  <div class="tw"><table><thead><tr><th>${tr('الرقم', 'No.')}</th><th>${tr('التاريخ', 'Date')}</th><th>${tr('المورد', 'Supplier')}</th><th>${tr('المشروع', 'Project')}</th><th class="n">${tr('الإجمالي', 'Total')}</th><th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
  ${rows.map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.number)}</td><td>${esc(r.date)}</td><td>${esc(r.supplier_name || '')}</td><td>${esc(r.project_name || '')}</td><td class="n">${money(r.total)}</td><td>${tag(r.status)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${tr('لا توجد أوامر شراء', 'No purchase orders yet')}</td></tr>`}</tbody></table></div>`);
  if ($('#add')) $('#add').onclick = () => poModal();
  document.querySelectorAll('tr.click').forEach(t => t.onclick = () => poModal(+t.dataset.id));
  const want = +route.split('/')[1]; if (want && rows.some(r => r.id === want)) poModal(want);   // #po/123: a link from Teams / e-mail opens that order
};

// ---- subcontracts & payment certificates -------------------------------------------------------------
PAGES.subcontracts = async () => {
  const [rows, projects, parties] = await Promise.all([api('GET', 'subcontracts'), api('GET', 'projects'), api('GET', 'parties')]);
  const c = await crud({ title: tr('مقاولو الباطن وشهادات الدفع', 'Subcontracts & payment certificates'), table: 'subcontracts', load: async () => rows, noAdd: !canOps('subcontracts'),
    intro: `<p class="muted">${tr('أنشئ عقد الباطن ثم أصدر شهادات دفع تراكمية؛ يحسب النظام المحتجزات والدفعة المقدمة والضريبة، وعند الاعتماد يُنشئ مصروفاً بتكلفة المشروع.', 'Create the subcontract, then issue cumulative payment certificates; retention, advance recovery and VAT are calculated and approval books the cost to the project.')}</p>`,
    fields: async () => [{ k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`, false) }, { k: 'party_id', ar: 'مقاول الباطن', en: 'Subcontractor', type: 'select', options: refOpts(parties.filter(p => p.type !== 'client'), p => p.name, false) },
      { k: 'description', ar: 'نطاق العمل', en: 'Scope of work', full: 1, req: 1 }, { k: 'contract_value', ar: 'قيمة العقد (بدون ضريبة)', en: 'Contract value (ex VAT)', type: 'number', def: 0 }, { k: 'retention_pct', ar: 'نسبة المحتجزات %', en: 'Retention %', type: 'number', def: 5 },
      { k: 'advance', ar: 'الدفعة المقدمة', en: 'Advance payment', type: 'number', def: 0 }, { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: [['active', tr(...STATUS.active)], ['completed', tr(...STATUS.completed)], ['cancelled', tr(...STATUS.cancelled)]] },
      { k: 'agreement_no', ar: 'رقم اتفاقية عقد الباطن', en: 'Sub-contract agreement no.' }, { k: 'agreement_date', ar: 'تاريخ الاتفاقية', en: 'Agreement date', type: 'date' },
      { k: 'start_date', ar: 'تاريخ البدء', en: 'Commencement date', type: 'date' }, { k: 'completion_date', ar: 'تاريخ الإنجاز', en: 'Completion date', type: 'date' }, { k: 'eot_date', ar: 'تاريخ الإنجاز بعد التمديد', en: 'Extended completion date', type: 'date' },
      { k: 'variations', ar: 'أوامر التغيير المعتمدة (مجموع)', en: 'Approved variations (total)', type: 'number', def: 0 },
      { k: 'vat_basis', ar: 'أساس الضريبة في الشهادات', en: 'VAT basis on certificates', type: 'select', def: 'net', options: [['net', tr('على الصافي بعد المحتجزات والخصومات', 'On the net after retention and contra charges')], ['gross', tr('على قيمة الأعمال', 'On the work value')]] },
      { k: 'contra_uplift', ar: 'نسبة الإضافة على الخصومات Contra % (مثل 12)', en: 'Contra charge uplift % (e.g. 12)', type: 'number', def: 0 }],
    onModal: (m, row) => { if (!row) return; docsPanel(m, 'subcontract', row.id, canOps('subcontracts')); if (window.m365DocPanel) m365DocPanel(m, 'subcontracts', row.id).catch(() => {}); },
    cols: [{ ar: 'المقاول', en: 'Subcontractor', k: 'party_name' }, { ar: 'المشروع', en: 'Project', k: 'project_name' }, { ar: 'النطاق', en: 'Scope', k: 'description' }, { ar: 'قيمة العقد', en: 'Contract', n: 1, f: r => money(r.contract_value) },
      { ar: 'المعتمد', en: 'Certified', n: 1, f: r => money(r.certified) }, { ar: 'محتجزات', en: 'Retention held', n: 1, f: r => money(r.retention_held) }, { ar: 'شهادات', en: 'Certs', n: 1, k: 'certs' }, { ar: 'الحالة', en: 'Status', f: r => tag(r.status) }] });
  c.setRow(id => subDetail(rows.find(r => r.id === id), c.edit));
};
async function subDetail(sub, edit) {
  const certs = (await api('GET', 'sub_certs').catch(() => [])).filter(x => x.subcontract_id === sub.id);   // roles without certificate access still open the subcontract
  const m = modal(`<h2>${esc(sub.party_name || '')} — ${esc(sub.description || '')}</h2><p class="muted">${esc(sub.project_name || '')} · ${tr('قيمة العقد', 'Contract')} ${money(sub.contract_value)} · ${tr('محتجزات', 'Retention')} ${sub.retention_pct}%${+sub.advance > 0 ? ` · ${tr('دفعة مقدمة', 'Advance')} ${money(sub.advance)} (${tr('مستردّ', 'recovered')} ${money(sub.advance_recovered)})` : ''}</p>
    ${+sub.advance > 0 ? (sub.advance_bill_id ? `<p class="ok">${MK.ok}${tr('الدفعة المقدمة مسجلة كمستحق للمقاول — ادفعها من «المدفوعات والمقبوضات»، وتُستردّ من شهادات الدفع.', 'The advance is recorded as payable to the subcontractor — pay it under Payments; it is recovered through the certificates.')}</p>` : (['admin', 'accountant'].includes(ME.role) ? `<p><button class="btn sec" id="advb">${tr('تسجيل الدفعة المقدمة', 'Record the advance')} (${money(sub.advance)})</button> <span class="muted">${tr('تُسجَّل كدفعة مقدمة للمقاول (أصل وليست مصروفاً) ثم تدفعها من المدفوعات.', 'Booked as an advance to the subcontractor (an asset, not a cost); then pay it under Payments.')}</span></p>` : '')) : ''}
    <div class="tw"><table><thead><tr><th>${tr('الشهادة', 'Cert')}</th><th>${tr('التاريخ', 'Date')}</th><th class="n">${tr('التراكمي', 'Cumulative')}</th><th class="n">${tr('هذه الفترة', 'This period')}</th><th class="n">${tr('المستحق الآن', 'Payable now')}</th><th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
    ${certs.map(x => `<tr class="click" data-c="${x.id}"><td>${esc(x.number)}</td><td>${esc(x.date)}</td><td class="n">${money(x.cumulative)}</td><td class="n">${money(x.gross_this)}</td><td class="n">${money(x.payable_now)}</td><td>${tag(x.status === 'approved' ? 'approved' : 'draft')}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${tr('لا توجد شهادات', 'No certificates yet')}</td></tr>`}</tbody></table></div>
    <div class="acts">${canOps('subcontracts') ? `<button class="btn" id="nc">+ ${tr('شهادة دفع', 'New certificate')}</button><button class="btn sec" id="es">${tr('تعديل العقد', 'Edit contract')}</button><button class="btn sec" id="agr">${ico('doc')} ${tr('اتفاقية عقد الباطن', 'Sub-contract agreement')}</button>` : ''}<button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button></div>`, true);
  $('#cancel', m).onclick = closeModal;
  const asc = [...certs].sort((a, b) => a.id - b.id), before = id => asc.filter(x => x.id < id).pop();
  if ($('#advb', m)) $('#advb', m).onclick = guard(async () => { const v = prompt(tr('ضريبة القيمة المضافة على الدفعة المقدمة حسب فاتورة المقاول (0 إن لم توجد):', 'VAT on the advance as on the subcontractor\'s invoice (0 if none):'), '0'); if (v === null) return; await api('POST', `subcontracts/${sub.id}/advance-bill`, { vat_amount: +v || 0 }); toast(tr('سُجّلت الدفعة المقدمة', 'Advance recorded')); closeModal(); render(); });
  if ($('#nc', m)) $('#nc', m).onclick = () => certModal(sub, null, asc[asc.length - 1]);
  if ($('#es', m)) $('#es', m).onclick = () => { closeModal(); edit(sub); };
  if ($('#agr', m)) $('#agr', m).onclick = guard(async () => { closeModal(); scAgreementModal(sub); });
  m.querySelectorAll('[data-c]').forEach(t => t.onclick = () => certModal(sub, certs.find(x => x.id === +t.dataset.c), before(+t.dataset.c)));
}
// ---- sub-contract agreement: standard clauses with fields filled in, per-subcontract wording, three appendices --------------------
const SC_BY = [['', '—'], ['contractor', tr('المقاول (تريجون)', 'Contractor')], ['sub', tr('مقاول الباطن', 'Sub-contractor')], ['both', tr('الاثنين', 'Both')], ['na', 'N/A']];
async function scAgreementModal(sub) {
  const a = await api('GET', 'sc-agreement/' + sub.id), f = a.fields;
  const boqRow = (r = {}) => `<tr><td style="width:60px"><input data-b="item" value="${esc(r.item || '')}"></td><td><input data-b="description" value="${esc(r.description || '')}"></td><td style="width:60px"><input data-b="unit" value="${esc(r.unit || '')}"></td><td style="width:90px"><input data-b="qty" type="number" step="any" value="${r.qty ?? ''}"></td><td style="width:90px"><input data-b="rate" type="number" step="any" value="${r.rate ?? ''}"></td><td class="n" style="width:100px" data-ba></td><td style="width:28px"><button type="button" class="x">×</button></td></tr>`;
  const mxRow = r => r.group ? `<tr data-g="${esc(r.group)}"><td colspan="3"><b>${esc(r.group)}</b></td></tr>` : `<tr data-i><td><input data-m="item" value="${esc(r.item || '')}"></td><td style="width:150px"><select data-m="by">${SC_BY.map(([k, l]) => `<option value="${k}" ${r.by === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td><input data-m="note" value="${esc(r.note || '')}"></td></tr>`;
  const m = modal(`<h2>${tr('اتفاقية عقد الباطن', 'Sub-contract agreement')} — ${esc(f.subcontractor)}</h2>
    <p class="muted">${tr('نص الاتفاقية القياسي من الإعدادات، والخانات تُعبّأ تلقائياً من بيانات العقد (الاسم، النطاق، القيمة بالأرقام والحروف، المحتجزات، أيام الدفع، نسبة الخصومات، التواريخ). يمكنك تعديل النص لهذا العقد فقط.', 'The standard wording comes from Settings; the fields fill in from the subcontract (names, scope, value in figures and words, retention, payment days, contra uplift, dates). You can change the wording for this subcontract only.')}
      ${!f.agreement_no ? `<br><span class="neg">${tr('أدخل رقم الاتفاقية والتواريخ من «تعديل العقد».', 'Enter the agreement no. and dates under Edit contract.')}</span>` : ''}</p>
    <div class="f2">${field({ k: 'payment_days', ar: 'الدفع خلال (يوم من الفاتورة)', en: 'Payment within (days of invoice)', type: 'number' }, a.payment_days)}${field({ k: 'dlp_months', ar: 'فترة الصيانة (أشهر)', en: 'Defects liability period (months)', type: 'number' }, a.dlp_months)}
      ${field({ k: 'sub_licence', ar: 'رقم الرخصة التجارية لمقاول الباطن', en: 'Sub-contractor trade licence no.' }, a.sub_licence)}${field({ k: 'signatory', ar: 'الموقّع عن تريجون (الاسم، المنصب) — فارغ = من الإعدادات', en: 'Signing for Trigon (name, position) — empty = from Settings' }, a.signatory)}</div>
    <h3>${tr('ملحق 1 — جدول الكميات', 'Appendix 1 — Bill of quantities')}</h3>
    <div class="tw items"><table><thead><tr><th>${tr('البند', 'Item')}</th><th>${tr('الوصف', 'Description')}</th><th>${tr('الوحدة', 'Unit')}</th><th>${tr('الكمية', 'Qty')}</th><th>${tr('السعر', 'Rate')}</th><th class="n">${tr('المبلغ', 'Amount')}</th><th></th></tr></thead><tbody id="scb">${(a.boq.length ? a.boq : [{}]).map(boqRow).join('')}</tbody></table></div>
    <div class="bar" style="margin-top:6px"><button type="button" class="btn sec sm" id="scadd">+ ${tr('بند', 'Line')}</button><span class="sp"></span><b id="sctot"></b> <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="usev" style="width:auto"> ${tr('اجعل المجموع قيمة العقد', 'Use the total as the contract value')} (${tr('الحالية', 'now')} ${money(sub.contract_value)})</label></div>
    <h3>${tr('ملحق 2 — الشروط الخاصة ونطاق العمل', 'Appendix 2 — Particular conditions & scope')}</h3>${field({ k: 'particular', ar: '', en: '', type: 'textarea', full: 1 }, a.particular)}
    <h3>${tr('ملحق 3 — مصفوفة المسؤوليات', 'Appendix 3 — Responsibility matrix')}</h3><div class="tw"><table><tbody id="scm">${a.matrix.map(mxRow).join('')}</tbody></table></div>
    <details style="margin-top:10px"><summary style="cursor:pointer"><b>${tr('نص الاتفاقية لهذا العقد', 'Agreement wording for this subcontract')}</b> <span class="muted">${a.text ? tr('— معدّل لهذا العقد', '— changed for this subcontract') : tr('— النص القياسي', '— standard wording')}</span></summary>
      <p class="muted">${tr('الخانات بين {{ }} تُعبّأ تلقائياً. السطر الذي يبدأ برقم ونقطة (مثل «6. Payment») هو عنوان بند.', 'Fields between {{ }} fill in automatically. A line starting with a number and a dot (e.g. “6. Payment”) is a clause heading.')}</p>
      <textarea id="sctext" style="min-height:300px;font-family:var(--mono,monospace);font-size:12px">${esc(a.text || a.template)}</textarea><button type="button" class="btn sec sm" id="screset">${tr('إرجاع النص القياسي', 'Back to the standard wording')}</button></details>
    <div class="acts">${canOps('subcontracts') ? `<button class="btn" id="scsave">${tr('حفظ', 'Save')}</button>` : ''}<button class="btn sec" id="scpr">${tr('طباعة', 'Print')}</button><button class="btn sec" id="scpdf">PDF</button><button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button></div>`, true);
  const tot = () => { let t = 0; m.querySelectorAll('#scb tr').forEach(r => { const v = (+$('[data-b=qty]', r).value || 0) * (+$('[data-b=rate]', r).value || 0); t += v; $('[data-ba]', r).textContent = money(v); }); $('#sctot', m).textContent = `${tr('المجموع', 'Total')} ${money(t)}`; };
  m.addEventListener('input', tot); tot();
  $('#scadd', m).onclick = () => { $('#scb', m).insertAdjacentHTML('beforeend', boqRow()); tot(); };
  m.addEventListener('click', e => { if (e.target.classList.contains('x') && e.target.closest('#scb')) { e.target.closest('tr').remove(); tot(); } });
  $('#screset', m).onclick = () => { $('#sctext', m).value = a.template; $('#sctext', m).dataset.reset = '1'; };
  const body = () => ({ payment_days: val(m, 'payment_days'), dlp_months: val(m, 'dlp_months'), sub_licence: val(m, 'sub_licence'), signatory: val(m, 'signatory'), particular: val(m, 'particular'),
    text: $('#sctext', m).value.trim() === String(a.template).trim() ? '' : $('#sctext', m).value, use_boq_value: $('#usev', m).checked ? 1 : 0,
    boq: [...m.querySelectorAll('#scb tr')].map(r => ({ item: $('[data-b=item]', r).value, description: $('[data-b=description]', r).value, unit: $('[data-b=unit]', r).value, qty: $('[data-b=qty]', r).value, rate: $('[data-b=rate]', r).value })).filter(r => r.description || +r.rate),
    matrix: [...m.querySelectorAll('#scm tr')].map(r => r.dataset.g !== undefined ? { group: r.dataset.g } : { item: $('[data-m=item]', r).value, by: $('[data-m=by]', r).value, note: $('[data-m=note]', r).value }) });
  const save = () => api('PUT', 'sc-agreement/' + sub.id, body());
  $('#cancel', m).onclick = () => { closeModal(); render(); };
  if ($('#scsave', m)) $('#scsave', m).onclick = guard(async () => { await save(); toast(tr('تم الحفظ', 'Saved')); });
  $('#scpr', m).onclick = guard(async () => { if ($('#scsave', m)) await save(); window.open(`/api/doc/sc_agreement/${sub.id}?print=1`, '_blank'); });
  $('#scpdf', m).onclick = guard(async () => { if ($('#scsave', m)) await save(); window.open(`/api/doc/sc_agreement/${sub.id}/pdf`, '_blank'); });
}

function certModal(sub, row, prevCert) {
  const pc = prevCert || { cumulative: 0, materials: 0 }, locked = row?.status === 'approved', net = sub.vat_basis === 'net';
  const F = (k, ar, en, type = 'number', v) => field({ k, ar, en, type }, v !== undefined ? v : row?.[k] ?? '');
  const m = modal(`<h2>${tr('شهادة دفع مقاول باطن', 'Subcontractor payment certificate')} ${esc(row?.number || '')} ${row ? tag(row.status === 'approved' ? 'approved' : 'draft') : ''}</h2>
    <p class="muted">${tr('أرقام تراكمية بنفس ترتيب شهادة الدفع: الأعمال المنجزة والمواد حتى تاريخه، وخصومات هذه الشهادة. أساس الضريبة لهذا العقد', 'Cumulative, as on a payment certificate: work done and materials to date, and this certificate’s deductions. VAT basis for this subcontract')}: <b>${net ? tr('على الصافي بعد المحتجزات والخصومات', 'on the net after retention and contra charges') : tr('على قيمة الأعمال', 'on the work value')}</b> (${tr('يُغيَّر من «تعديل العقد»', 'change it under Edit contract')}).</p>
    <div class="f2">${F('date', 'تاريخ الإصدار', 'Date of issue', 'date', row?.date || today())}${F('period_to', 'للأعمال حتى تاريخ', 'For works up to', 'date')}
    ${F('cumulative', 'قيمة الأعمال المنجزة حتى تاريخه (تراكمي، بدون ضريبة)', 'Value of work done to date (cumulative, ex VAT)', 'number', row?.cumulative ?? pc.cumulative)}${F('materials', 'المواد بالموقع (تراكمي)', 'Materials on site (cumulative)', 'number', row?.materials ?? pc.materials ?? 0)}
    ${F('retention_pct', 'المحتجزات %', 'Retention %', 'number', row?.retention_pct ?? sub.retention_pct)}${F('advance_recovery', 'استرداد الدفعة المقدمة (هذه الشهادة)', 'Advance recovery (this certificate)', 'number', row?.advance_recovery ?? 0)}
    <div class="f"><label>${tr('تكلفة الخصومات Contra (هذه الشهادة)', 'Contra charges — cost (this certificate)')}${sub.contra_uplift ? ` + ${sub.contra_uplift}%` : ''}</label><input type="number" step="any" id="ccost" placeholder="${tr('اختياري — يحسب الخصم مع نسبة الإضافة', 'optional — adds the uplift')}"></div>
    ${F('deductions', 'الخصومات Contra Charges (هذه الشهادة)', 'Contra charges (this certificate)', 'number', row?.deductions ?? 0)}${F('release', 'الإفراج عن محتجزات (هذه الشهادة)', 'Release of retention (this certificate)', 'number', row?.release ?? 0)}
    ${F('vat_pct', 'الضريبة %', 'VAT %', 'number', row?.vat_pct ?? (S.vat_registered === '0' ? 0 : (S.vat_pct || 5)))}${F('app_ref', 'مرجع طلب الدفعة من المقاول (يُطبع بالملاحظات)', 'Subcontractor payment application (printed in the notes)', 'text')}
    ${field({ k: 'cost_codes', ar: 'توزيع الأكواد (سطر لكل كود: الكود ثم المبلغ)', en: 'Cost codes (one per line: code then amount)', type: 'textarea' }, row?.cost_codes)}${field({ k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea' }, row?.notes)}</div>
    <div id="pv"></div>
    <div class="acts">${locked ? '' : `<button class="btn" id="save">${tr('حفظ', 'Save')}</button>`}${row && !locked && canFin() ? `<button class="btn sec" id="ap">${tr('اعتماد وإنشاء مصروف', 'Approve & book cost')}</button>` : ''}${row ? `<button class="btn sec" id="pr">${tr('طباعة', 'Print')}</button><button class="btn sec" id="pdf">PDF</button>` : ''}
      <button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button><span class="sp"></span>${row && !locked ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}</div>`, true);
  if (locked) m.querySelectorAll('.modal input,.modal select,.modal textarea').forEach(x => x.disabled = true);
  const n = k => +val(m, k) || 0, r2 = x => Math.round(x * 100) / 100;
  const calc = () => {
    const g = r2(n('cumulative') - (+pc.cumulative || 0)), mt = r2(n('materials') - (+pc.materials || 0)), ret = r2((g + mt) * n('retention_pct') / 100), con = n('deductions'), adv = n('advance_recovery'), rel = n('release');
    const nt = r2(g + mt - adv - ret - con + rel), vat = r2((net ? nt : g + mt - con) * n('vat_pct') / 100);
    const rows = [[tr('الأعمال حتى تاريخه', 'Work done to date'), n('cumulative')], [tr('السابق', 'Previous'), -(+pc.cumulative || 0)], [tr('هذه الشهادة', 'This certificate'), g, 1], mt ? [tr('المواد بالموقع (حركة)', 'Materials on site (movement)'), mt] : null,
      [`${tr('المحتجزات', 'Retention')} ${n('retention_pct')}%`, -ret], con ? [tr('الخصومات', 'Contra charges'), -con] : null, adv ? [tr('استرداد المقدمة', 'Advance recovery'), -adv] : null, rel ? [tr('إفراج محتجزات', 'Retention released'), rel] : null,
      [tr('الصافي (A − B)', 'Net (A − B)'), nt, 1], [`${tr('الضريبة', 'VAT')} ${n('vat_pct')}%`, vat], [tr('الصافي المعتمد شامل الضريبة', 'Net certified incl. VAT'), r2(nt + vat), 1]];
    $('#pv', m).innerHTML = `<table style="width:100%;max-width:480px;margin-inline-start:auto"><tbody>${rows.filter(Boolean).map(([l, v, b]) => `<tr${b ? ' style="font-weight:700"' : ''}><td>${l}</td><td class="n">${money(v)}</td></tr>`).join('')}</tbody></table>
      ${row ? `<p class="muted" style="text-align:end">${tr('تراكمي', 'Cumulative')}: A ${money(row.A)} · B ${money(row.B)} · ${tr('الدفعات السابقة', 'previous payments')} ${money(row.prev_payments)} · ${tr('الضريبة: سابق / هذه / تراكمي', 'VAT: previous / this / cumulative')} ${money(row.prev_vat)} / ${money(row.vat)} / ${money(row.vat_cum)}</p>` : ''}`;
  };
  m.addEventListener('input', calc); calc();
  $('#ccost', m).oninput = () => { const v = +$('#ccost', m).value || 0; m.querySelector('[name=deductions]').value = r2(v * (1 + (+sub.contra_uplift || 0) / 100)); calc(); };
  $('#cancel', m).onclick = () => { closeModal(); render(); };
  if ($('#save', m)) $('#save', m).onclick = guard(async () => {
    const b = { subcontract_id: sub.id }; ['date', 'period_to', 'cumulative', 'materials', 'retention_pct', 'advance_recovery', 'deductions', 'release', 'vat_pct', 'app_ref', 'cost_codes', 'notes'].forEach(k => b[k] = val(m, k));
    row ? await api('PUT', 'sub_certs/' + row.id, b) : await api('POST', 'sub_certs', b); closeModal(); render();
  });
  if (row) {
    $('#pr', m).onclick = () => window.open(`/api/doc/sub_certs/${row.id}?print=1`, '_blank'); $('#pdf', m).onclick = () => window.open(`/api/doc/sub_certs/${row.id}/pdf`, '_blank');
    if ($('#ap', m)) $('#ap', m).onclick = guard(async () => { if (confirm(tr('بعد الاعتماد لا يمكن التعديل، وسيُسجَّل مصروف على المشروع. متابعة؟', 'After approval it cannot be edited and a cost is booked to the project. Continue?'))) { await api('POST', `sub_certs/${row.id}/approve`); closeModal(); render(); } });
    if ($('#del', m)) $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'sub_certs/' + row.id); closeModal(); render(); } });
  }
}

// ---- stock -------------------------------------------------------------------------------------------
PAGES.stock = async () => {
  const [items, moves, projects] = await Promise.all([api('GET', 'stock_items'), api('GET', 'stock_moves'), api('GET', 'projects')]);
  const c = await crud({ title: tr('المخزون ومواد الموقع', 'Stock & site materials'), table: 'stock_items', load: async () => items, noAdd: !canOps('stock'), extra: `${canOps('stock') ? `<button class="btn sec" id="mv">${tr('حركة مخزون', 'Stock movement')}</button>` : ''}${xl('stock')}`,
    fields: async () => [{ k: 'code', ar: 'الرمز', en: 'Code' }, { k: 'name', ar: 'الصنف', en: 'Item', req: 1 }, { k: 'unit', ar: 'الوحدة', en: 'Unit' }, { k: 'min_qty', ar: 'حد إعادة الطلب', en: 'Reorder level', type: 'number', def: 0 }, { k: 'location', ar: 'الموقع / المخزن', en: 'Location' }],
    cols: [{ ar: 'الرمز', en: 'Code', k: 'code' }, { ar: 'الصنف', en: 'Item', f: r => `${esc(r.name)} ${r.low ? `<span class="tag overdue">${tr('منخفض', 'Low')}</span>` : ''}` }, { ar: 'الوحدة', en: 'Unit', k: 'unit' }, { ar: 'الكمية', en: 'Qty', n: 1, f: r => money(r.qty) }, { ar: 'متوسط التكلفة', en: 'Avg cost', n: 1, f: r => money(r.avg_cost) }, { ar: 'القيمة', en: 'Value', n: 1, f: r => money(r.value) }] });
  document.querySelector('#main').insertAdjacentHTML('beforeend', `<h2 style="margin-top:18px">${tr('آخر الحركات', 'Recent movements')}</h2><div class="tw"><table><thead><tr><th>${tr('التاريخ', 'Date')}</th><th>${tr('الصنف', 'Item')}</th><th>${tr('النوع', 'Type')}</th><th class="n">${tr('الكمية', 'Qty')}</th><th class="n">${tr('التكلفة', 'Unit cost')}</th><th>${tr('المشروع', 'Project')}</th><th>${tr('مرجع', 'Ref')}</th></tr></thead><tbody>
    ${moves.slice(0, 60).map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.item_name)}</td><td>${{ in: tr('استلام', 'In'), out: tr('صرف', 'Out'), adjust: tr('تسوية', 'Adjust') }[x.type]}</td><td class="n">${money(x.qty)}</td><td class="n">${x.type === 'out' ? '' : money(x.unit_cost)}</td><td>${esc(x.project_name || '')}</td><td>${esc(x.ref || '')}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">—</td></tr>`}</tbody></table></div>
    <p class="muted">${tr('المخزون هنا لمتابعة الكميات والتكلفة المتوسطة فقط؛ لا يُنشئ قيوداً مالية، فتكلفة المواد تُسجَّل عبر المصروفات وأوامر الشراء.', 'Stock tracks quantities and average cost only; it posts no accounting entries — material cost is booked through bills and purchase orders.')}</p>`);
  if ($('#mv')) $('#mv').onclick = () => simpleModal({ title: tr('حركة مخزون', 'Stock movement'), table: 'stock_moves', after: render, fields: [
    { k: 'item_id', ar: 'الصنف', en: 'Item', type: 'select', options: refOpts(items, i => `${i.name} (${money(i.qty)} ${i.unit || ''})`, false) }, { k: 'type', ar: 'النوع', en: 'Type', type: 'select', options: [['in', tr('استلام', 'Receive')], ['out', tr('صرف للمشروع', 'Issue to project')], ['adjust', tr('تسوية (+/−)', 'Adjustment (+/−)')]] },
    { k: 'qty', ar: 'الكمية', en: 'Quantity', type: 'number', def: 1 }, { k: 'unit_cost', ar: 'تكلفة الوحدة (للاستلام)', en: 'Unit cost (receipts)', type: 'number', def: 0 }, { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date', def: today() },
    { k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`) }, { k: 'ref', ar: 'مرجع', en: 'Reference' }] });
};

// ---- fixed assets --------------------------------------------------------------------------------
PAGES.assets = async () => {
  const [rows, projects, chk] = await Promise.all([api('GET', 'fixed_assets'), api('GET', 'projects'), api('GET', 'fixed_assets/check').catch(() => null)]);
  const warn = chk && !chk.balanced ? `<p class="neg">${MK.warn}${tr('سجل الأصول لا يطابق فواتير شراء الأصول', 'The asset register does not match the asset purchase bills')}: ${tr('فواتير «شراء أصل ثابت»', '“Fixed asset purchase” bills')} <b>${money(chk.purchase_bills)}</b> — ${tr('أصول مسجلة (غير المملوكة قبل النظام)', 'registered assets (not owned before the system)')} <b>${money(chk.register_cost)}</b> — ${tr('الفرق', 'difference')} <b>${money(chk.difference)}</b>. ${tr('لكل أصل: إما فاتورة شراء بالبند «شراء أصل ثابت» بنفس التكلفة، أو علّمه «مملوك قبل بدء النظام».', 'Each asset needs either a purchase bill under “Fixed asset purchase” for the same cost, or the mark “Owned before the system started”.')}</p>` : '';
  await crud({ title: tr('الأصول والمعدات', 'Assets & equipment'), table: 'fixed_assets', load: async () => rows, noAdd: !canFin(), extra: xl('assets'),
    intro: warn + `<p class="muted">${tr('الإهلاك بالقسط الثابت شهرياً من شهر الشراء. عند شراء أصل سجّل فاتورة المورد بالبند "شراء أصل ثابت" حتى لا يُحتسب مصروفاً كاملاً، ويُدخل النظام الإهلاك في المحاسبة وضريبة الشركات.', 'Straight-line depreciation monthly from the month of purchase. When you buy an asset, record the supplier bill with category “Fixed asset purchase” so it is not expensed in full; depreciation flows into the ledger and corporate-tax estimate.')}</p>`,
    fields: async () => [{ k: 'name', ar: 'الأصل', en: 'Asset', req: 1 }, { k: 'category', ar: 'الفئة (معدات، مركبات…)', en: 'Category' }, { k: 'serial', ar: 'الرقم التسلسلي / اللوحة', en: 'Serial / plate' }, { k: 'purchase_date', ar: 'تاريخ الشراء', en: 'Purchase date', type: 'date' },
      { k: 'cost', ar: 'التكلفة', en: 'Cost', type: 'number', def: 0 }, { k: 'salvage', ar: 'القيمة التخريدية', en: 'Salvage value', type: 'number', def: 0 }, { k: 'life_years', ar: 'العمر الإنتاجي (سنوات)', en: 'Useful life (years)', type: 'number', def: 5 }, { k: 'hourly_rate', ar: 'سعر ساعة التشغيل الداخلي (للمعدات)', en: 'Internal hourly rate (equipment)', type: 'number', def: 0 },
      { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: [['active', tr(...STATUS.active)], ['disposed', tr(...STATUS.disposed)]] }, { k: 'disposal_date', ar: 'تاريخ الاستبعاد', en: 'Disposal date', type: 'date' }, { k: 'disposal_proceeds', ar: 'ثمن البيع عند الاستبعاد (يدخل البنك)', en: 'Sale proceeds on disposal (into the bank)', type: 'number', def: 0 },
      { k: 'opening', ar: 'مصدر الأصل', en: 'Where it came from', type: 'select', options: [[0, tr('اشتُري بفاتورة مسجلة في النظام', 'Bought with a bill recorded in the system')], [1, tr('مملوك قبل بدء النظام (بدون فاتورة)', 'Owned before the system started (no bill)')]], def: 0 },
      { k: 'project_id', ar: 'المشروع الحالي', en: 'Current project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`) }, { k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea', full: 1 }],
    cols: [{ ar: 'الأصل', en: 'Asset', k: 'name' }, { ar: 'الفئة', en: 'Category', k: 'category' }, { ar: 'تاريخ الشراء', en: 'Purchased', k: 'purchase_date' }, { ar: 'التكلفة', en: 'Cost', n: 1, f: r => money(r.cost) }, { ar: 'مجمع الإهلاك', en: 'Accum. dep.', n: 1, f: r => money(r.accumulated) },
      { ar: 'القيمة الدفترية', en: 'Net book value', n: 1, f: r => money(r.nbv) }, { ar: 'الحالة', en: 'Status', f: r => tag(r.status) }] });
};

// ---- petty cash ----------------------------------------------------------------------------------
PAGES.petty = async () => {
  const [st, projects] = await Promise.all([api('GET', 'petty_topups'), api('GET', 'projects')]);
  main(`<div class="bar"><h1>${tr('العهدة النقدية', 'Petty cash')}</h1><span class="sp"></span><button class="btn" id="top">+ ${tr('تغذية العهدة', 'Top up')}</button><button class="btn" id="exp">+ ${tr('مصروف نقدي', 'Cash expense')}</button></div>
  <div class="grid"><div class="kpi"><div class="l">${tr('رصيد صندوق المكتب (غير المسلَّم لموظفين)', 'Office float (not handed to employees)')}</div><div class="v ${st.balance >= 0 ? 'ok' : 'bad'}">${money(st.balance)}</div></div></div>
  <div class="f2"><div><h2>${tr('التغذية', 'Top-ups')}</h2><div class="tw"><table><tbody>${st.topups.map(t => `<tr><td>${esc(t.date)}</td><td>${esc(t.note || '')}</td><td class="n">${money(t.amount)}</td><td><button class="btn sec sm" data-dt="${t.id}">×</button></td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div></div>
  <div><h2>${tr('المصروفات النقدية', 'Cash expenses')}</h2><div class="tw"><table><tbody>${st.expenses.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.description || '')}</td><td class="n">${money(x.amount)}</td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div></div></div>
  <p class="muted">${tr('كل مصروف نقدي يُسجَّل تلقائياً كمصروف على المشروع (وضريبة المدخلات إن وُجدت) ويُسدَّد من العهدة. احتفظ بإيصال/فاتورة ضريبية لكل مصروف.', 'Every cash expense is booked as a project expense (with input VAT if any) and paid from the float. Keep a receipt/tax invoice for each one.')}</p>`);
  $('#top').onclick = () => simpleModal({ title: tr('تغذية العهدة', 'Top up petty cash'), table: 'petty_topups', after: render, fields: [{ k: 'date', ar: 'التاريخ', en: 'Date', type: 'date', def: today() }, { k: 'amount', ar: 'المبلغ', en: 'Amount', type: 'number', def: 0 }, { k: 'note', ar: 'ملاحظة', en: 'Note', full: 1 }] });
  $('#exp').onclick = () => {
    const f = [{ k: 'date', ar: 'التاريخ', en: 'Date', type: 'date', def: today() }, { k: 'description', ar: 'الوصف', en: 'Description', req: 1 }, { k: 'amount', ar: 'المبلغ (بدون ضريبة)', en: 'Amount (ex VAT)', type: 'number', def: 0 }, { k: 'vat_amount', ar: 'ضريبة القيمة المضافة', en: 'VAT', type: 'number', def: 0 },
      { k: 'category', ar: 'البند', en: 'Category', type: 'select', options: Object.entries(CATS).filter(([k]) => k !== 'asset').map(([k, v]) => [k, tr(...v)]) }, { k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`) }];
    const m = modal(`<h2>${tr('مصروف نقدي من العهدة', 'Petty cash expense')}</h2><div class="f2">${f.map(x => field(x, x.def)).join('')}</div><div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { const b = {}; f.forEach(x => b[x.k] = val(m, x.k)); const r = await api('POST', 'petty_topups/expense', b); closeModal(); render(); warnTrn(r); });
  };
  document.querySelectorAll('[data-dt]').forEach(b => b.onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'petty_topups/' + b.dataset.dt); render(); } }));
};
