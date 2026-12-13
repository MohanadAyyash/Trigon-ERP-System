// Spend approvals: purchase orders and supplier payments above the limits set in Settings.
PAGES.spend = async () => {
  const d = await api('GET', 'spend-approvals'), ST = { pending: tr('بانتظار الاعتماد', 'Waiting'), approved: tr('معتمد', 'Approved'), rejected: tr('مرفوض', 'Rejected') };
  const KIND = { po: tr('أمر شراء', 'Purchase order'), payment: tr('دفعة لمورد', 'Supplier payment') }, off = !d.limits.po && !d.limits.payment;
  const lim = v => v ? money(v) : `<span class="muted">${tr('غير مفعّل', 'off')}</span>`;
  main(`<div class="bar"><h1>${tr('اعتماد المشتريات والمدفوعات', 'Spend approvals')}</h1></div>
  <p class="muted">${tr('أوامر الشراء والدفعات للموردين التي تتجاوز الحد المحدد في الإعدادات تحتاج اعتماد مدير النظام قبل إصدارها أو صرفها. اطلب الاعتماد من هنا، والمدير يعتمد أو يرفض من نفس الشاشة.', 'Purchase orders and supplier payments above the limit set in Settings need the administrator\'s approval before they are issued or paid. Ask for approval here; the administrator approves or rejects on the same screen.')}</p>
  <p>${tr('حد أمر الشراء', 'Purchase order limit')}: <b>${lim(d.limits.po)}</b> &nbsp;·&nbsp; ${tr('حد الدفعة', 'Payment limit')}: <b>${lim(d.limits.payment)}</b>${off ? ` — <span class="neg">${tr('الاعتماد غير مفعّل. فعّله من الإعدادات بتحديد الحدود.', 'Approval is switched off. Set the limits in Settings to switch it on.')}</span>` : ''}</p>
  ${d.need_po.length || d.need_pay.length ? `<div class="card"><h2>${tr('يحتاج طلب اعتماد', 'Needs an approval request')}</h2><div class="tw"><table><thead><tr><th>${tr('النوع', 'Type')}</th><th>${tr('المستند', 'Document')}</th><th class="n">${tr('المبلغ', 'Amount')}</th><th></th></tr></thead><tbody>
    ${d.need_po.map(p => `<tr><td>${KIND.po}</td><td>${esc(p.number)} — ${esc(p.supplier_name || '')}${p.project_name ? `<div class="muted">${esc(p.project_name)}</div>` : ''}</td><td class="n">${money(p.total)}</td><td><button class="btn sec" data-req="po" data-id="${p.id}">${tr('اطلب الاعتماد', 'Ask for approval')}</button></td></tr>`).join('')}
    ${d.need_pay.map(b => `<tr><td>${KIND.payment}</td><td>${esc(b.label)}${b.project_name ? `<div class="muted">${esc(b.project_name)}</div>` : ''}</td><td class="n">${money(b.balance)}<div class="muted">${tr('الرصيد المفتوح', 'open balance')}</div></td><td><button class="btn sec" data-req="payment" data-id="${b.id}" data-max="${b.balance}">${tr('اطلب اعتماد الدفع', 'Ask to pay')}</button></td></tr>`).join('')}
    </tbody></table></div></div>` : ''}
  <div class="card" style="margin-top:16px"><h2>${tr('الطلبات', 'Requests')}</h2><div class="tw"><table><thead><tr><th>${tr('التاريخ', 'Date')}</th><th>${tr('النوع', 'Type')}</th><th>${tr('المستند', 'Document')}</th><th class="n">${tr('المبلغ', 'Amount')}</th><th>${tr('الطالب', 'By')}</th><th>${tr('الحالة', 'Status')}</th><th></th></tr></thead><tbody>
    ${d.rows.map(r => `<tr><td>${esc(r.requested_at || '')}</td><td>${KIND[r.kind] || esc(r.kind)}</td><td>${esc(r.label)}${r.project_name ? `<div class="muted">${esc(r.project_name)}</div>` : ''}${r.note ? `<div class="muted">${esc(r.note)}</div>` : ''}${r.stale ? `<div class="neg">${tr('تغيّر أمر الشراء بعد الطلب', 'the order changed after the request')}</div>` : ''}</td>
      <td class="n">${money(r.amount)}</td><td>${esc(r.requested_by || '')}</td><td><span class="${r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'neg' : ''}">${ST[r.status] || esc(r.status)}</span>${r.decided_by ? `<div class="muted">${esc(r.decided_by)} · ${esc(r.decided_at || '')}${r.decision_note && r.status === 'rejected' ? ' · ' + esc(r.decision_note) : ''}</div>` : ''}</td>
      <td>${r.status === 'pending' ? (d.can_decide && r.own ? `<span class="muted">${tr('طلبك: يعتمده مسؤول آخر', 'Your request: another administrator decides it')}</span>` : d.can_decide ? `<button class="btn" data-dec="approved" data-id="${r.id}">${tr('اعتماد', 'Approve')}</button> <button class="btn bad" data-dec="rejected" data-id="${r.id}">${tr('رفض', 'Reject')}</button>` : (r.requested_by_id === ME.id ? `<button class="btn sec" data-wd="${r.id}">${tr('سحب الطلب', 'Withdraw')}</button>` : '')) : ''}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">${tr('لا توجد طلبات', 'No requests')}</td></tr>`}
  </tbody></table></div></div>`);
  document.querySelectorAll('[data-req]').forEach(x => x.onclick = guard(async () => {
    const body = { kind: x.dataset.req, ref_id: +x.dataset.id };
    if (body.kind === 'payment') { const a = prompt(tr('المبلغ المطلوب اعتماد دفعه:', 'Amount to approve for payment:'), x.dataset.max); if (a === null) return; body.amount = +a; }
    const note = prompt(tr('ملاحظة للمدير (اختياري):', 'Note for the administrator (optional):')); if (note === null) return; body.note = note;
    await api('POST', 'spend-approvals', body); toast(tr('أُرسل الطلب', 'Request sent')); render();
  }));
  document.querySelectorAll('[data-dec]').forEach(x => x.onclick = guard(async () => {
    const note = x.dataset.dec === 'rejected' ? prompt(tr('سبب الرفض:', 'Reason for rejecting:')) : ''; if (note === null) return;
    await api('PUT', 'spend-approvals/' + x.dataset.id, { status: x.dataset.dec, note }); toast(tr('تم', 'Done')); render();
  }));
  document.querySelectorAll('[data-wd]').forEach(x => x.onclick = guard(async () => { await api('DELETE', 'spend-approvals/' + x.dataset.wd); render(); }));
};

// Settings → approval limits (administrator). Called by controlsCards' host element.
window.spendCard = el => {
  if (ME.role !== 'admin') return;
  el.insertAdjacentHTML('beforeend', `<div class="card"><h2>${tr('حدود اعتماد المشتريات والمدفوعات', 'Spend approval limits')}</h2>
    <p class="muted">${tr('أي أمر شراء أو دفعة لمورد أعلى من الحد يحتاج اعتمادك قبل الإصدار أو الصرف. اترك الحقل فارغاً أو صفراً لإيقاف الاعتماد.', 'Any purchase order or supplier payment above the limit needs your approval before it is issued or paid. Leave empty or 0 to switch the approval off.')}</p>
    <div class="f2"><div class="f"><label>${tr('حد أمر الشراء (شامل الضريبة)', 'Purchase order limit (incl. VAT)')}</label><input type="number" step="any" min="0" id="splpo" value="${esc(S.po_approval_limit || '')}"></div>
    <div class="f"><label>${tr('حد الدفعة للمورد', 'Supplier payment limit')}</label><input type="number" step="any" min="0" id="splpay" value="${esc(S.pay_approval_limit || '')}"></div></div>
    <button class="btn sec" id="splsave">${tr('حفظ الحدود', 'Save limits')}</button></div>`);
  $('#splsave', el).onclick = guard(async () => { const b = { po_approval_limit: $('#splpo', el).value, pay_approval_limit: $('#splpay', el).value }; await api('PUT', 'settings', b); Object.assign(S, b); toast(tr('تم الحفظ', 'Saved')); });
};

// ---- drafts prepared by the office administrator (modules/officedrafts.js) ----
// Draft supplier bills: no effect on the accounts until the administrator approves one; then it becomes a normal supplier bill.
PAGES.billdrafts = async () => {
  const [rows, parties, projects] = await Promise.all([api('GET', 'bill-drafts'), api('GET', 'parties').catch(() => []), api('GET', 'projects').catch(() => [])]);
  const ST = { pending: tr('بانتظار الاعتماد', 'Waiting'), approved: tr('معتمدة', 'Approved'), rejected: tr('مرفوضة', 'Rejected'), withdrawn: tr('مسحوبة', 'Withdrawn') }, admin = ME.role === 'admin';
  main(`<div class="bar"><h1>${tr('مسودات فواتير الموردين', 'Draft supplier bills')}</h1><span class="sp"></span><button class="btn" id="nbd">+ ${tr('مسودة فاتورة', 'Draft bill')}</button></div>
  <p class="muted">${tr('المسودة لا تؤثر على الحسابات. عند اعتماد مدير النظام لها تُسجَّل فاتورة مورد عادية.', 'A draft has no effect on the accounts. When the administrator approves it, it is recorded as a normal supplier bill.')}</p>
  <div class="tw"><table><thead><tr><th>${tr('التاريخ', 'Date')}</th><th>${tr('المورد', 'Supplier')}</th><th>${tr('البيان', 'Description')}</th><th class="n">${tr('الإجمالي', 'Total')}</th><th>${tr('أدخلها', 'Entered by')}</th><th>${tr('الحالة', 'Status')}</th><th></th></tr></thead><tbody>
  ${rows.map(d => `<tr><td>${esc(d.date || '')}</td><td>${esc(d.party_name)}${d.project_name ? `<div class="muted">${esc(d.project_name)}</div>` : ''}</td><td>${esc(d.description || '')}${d.reference ? ` <span class="muted">· ${esc(d.reference)}</span>` : ''}${d.note ? `<div class="muted">${esc(d.decided_name || '')}: ${esc(d.note)}</div>` : ''}</td>
    <td class="n">${money(d.total)}</td><td>${esc(d.created_name || '')}</td><td>${ST[d.status] || esc(d.status)}${d.bill_id ? ` <span class="muted">#${d.bill_id}</span>` : ''}</td>
    <td>${d.status === 'pending' ? `${admin ? `<button class="btn sm" data-ap="${d.id}">${tr('اعتماد', 'Approve')}</button> <button class="btn sec sm" data-rj="${d.id}">${tr('رفض', 'Reject')}</button> ` : ''}${admin || d.created_by === ME.id ? `<button class="btn sec sm" data-ed="${d.id}">${tr('تعديل', 'Edit')}</button> <button class="btn sec sm" data-wd="${d.id}">${tr('سحب', 'Withdraw')}</button>` : ''}` : ''}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">—</td></tr>`}
  </tbody></table></div>`);
  const fields = [{ k: 'date', ar: 'تاريخ الفاتورة', en: 'Bill date', type: 'date', def: today() }, { k: 'party_id', ar: 'المورد', en: 'Supplier', type: 'select', req: 1, options: refOpts(parties.filter(p => p.type !== 'client'), p => p.name) },
    { k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`) }, { k: 'reference', ar: 'رقم فاتورة المورد', en: 'Supplier invoice no.' },
    { k: 'description', ar: 'البيان', en: 'Description', full: 1 }, { k: 'amount', ar: 'المبلغ (بدون ضريبة)', en: 'Amount (ex VAT)', type: 'number', req: 1 }, { k: 'vat_amount', ar: 'ضريبة القيمة المضافة', en: 'VAT', type: 'number', def: 0 }];
  const form = row => {
    const m = modal(`<h2>${tr('مسودة فاتورة مورد', 'Draft supplier bill')}</h2><div class="f2">${fields.map(f => field(f, row ? row[f.k] : f.def)).join('')}</div>
      <div class="acts"><button class="btn" id="save">${tr('حفظ كمسودة', 'Save as draft')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { const b = {}; fields.forEach(f => b[f.k] = val(m, f.k)); row ? await api('PUT', `bill-drafts/${row.id}`, b) : await api('POST', 'bill-drafts', b); closeModal(); render(); });
  };
  $('#nbd').onclick = () => form(null);
  document.querySelectorAll('[data-ed]').forEach(x => x.onclick = () => form(rows.find(d => d.id === +x.dataset.ed)));
  document.querySelectorAll('[data-wd]').forEach(x => x.onclick = guard(async () => { if (confirm(tr('سحب هذه المسودة؟', 'Withdraw this draft?'))) { await api('DELETE', 'bill-drafts/' + x.dataset.wd); render(); } }));
  document.querySelectorAll('[data-ap]').forEach(x => x.onclick = guard(async () => { if (!confirm(tr('اعتماد المسودة وتسجيلها فاتورة مورد؟', 'Approve the draft and record it as a supplier bill?'))) return; const r = await api('POST', `bill-drafts/${x.dataset.ap}/approve`, {}); toast(`${tr('سُجّلت الفاتورة', 'Bill recorded')} #${r.bill_id}`); render(); }));
  document.querySelectorAll('[data-rj]').forEach(x => x.onclick = guard(async () => { const note = prompt(tr('سبب الرفض:', 'Reason for rejecting:')); if (note === null) return; await api('POST', `bill-drafts/${x.dataset.rj}/reject`, { note }); render(); }));
};

// Payment-reminder drafts on sales invoices: written by the office administrator, sent by the administrator or the accountant.
PAGES.reminders = async () => {
  const [rows, invoices] = await Promise.all([api('GET', 'reminder-drafts'), api('GET', 'invoices').catch(() => [])]);
  const ST = { draft: tr('مسودة', 'Draft'), sent: tr('أُرسل', 'Sent'), cancelled: tr('ملغى', 'Cancelled') }, sender = ['admin', 'accountant'].includes(ME.role);
  const open = invoices.filter(i => !i.voided && i.kind !== 'credit_note' && i.balance > 0.005);
  main(`<div class="bar"><h1>${tr('مسودات تذكير الدفع', 'Payment reminder drafts')}</h1><span class="sp"></span><button class="btn" id="nrd">+ ${tr('مسودة تذكير', 'Draft reminder')}</button></div>
  <p class="muted">${tr('تُكتب المسودة هنا، ويرسلها مدير النظام أو المحاسب مع الفاتورة PDF من بريد الشركة.', 'The draft is written here; the administrator or the accountant sends it, with the invoice PDF, from the company e-mail.')}</p>
  <div class="tw"><table><thead><tr><th>${tr('الفاتورة', 'Invoice')}</th><th>${tr('العميل', 'Client')}</th><th class="n">${tr('المتبقي', 'Balance')}</th><th>${tr('إلى', 'To')}</th><th>${tr('الرسالة', 'Message')}</th><th>${tr('الحالة', 'Status')}</th><th></th></tr></thead><tbody>
  ${rows.map(r => `<tr><td>${esc(r.invoice_number)}${r.due_date ? `<div class="muted">${tr('استحقاق', 'due')} ${esc(r.due_date)}</div>` : ''}</td><td>${esc(r.client_name)}</td><td class="n">${r.balance != null ? money(r.balance) : '—'}</td><td dir="ltr">${esc(r.to_email)}</td><td>${esc(r.message || '')}</td>
    <td>${ST[r.status] || esc(r.status)}${r.sent_at ? `<div class="muted">${esc(r.sent_name || '')} ${esc(String(r.sent_at).slice(0, 10))}</div>` : ''}</td>
    <td>${r.status === 'draft' ? `${sender ? `<button class="btn sm" data-send="${r.id}">${tr('إرسال', 'Send')}</button> ` : ''}${sender || r.created_by === ME.id ? `<button class="btn sec sm" data-cx="${r.id}">${tr('إلغاء', 'Cancel')}</button>` : ''}` : ''}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">—</td></tr>`}
  </tbody></table></div>`);
  $('#nrd').onclick = () => {
    const m = modal(`<h2>${tr('مسودة تذكير دفع', 'Payment reminder draft')}</h2><div class="f2">
      ${field({ k: 'invoice_id', ar: 'الفاتورة', en: 'Invoice', type: 'select', req: 1, options: refOpts(open, i => `${i.number} — ${i.client_name || ''} — ${money(i.balance)}`) }, '')}
      ${field({ k: 'to_email', ar: 'البريد الإلكتروني للعميل', en: 'Client e-mail', type: 'email', req: 1 }, '')}${field({ k: 'message', ar: 'الرسالة', en: 'Message', type: 'textarea', full: 1 }, '')}</div>
      <div class="acts"><button class="btn" id="save">${tr('حفظ المسودة', 'Save draft')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { await api('POST', 'reminder-drafts', { invoice_id: val(m, 'invoice_id'), to_email: val(m, 'to_email'), message: val(m, 'message') }); closeModal(); render(); });
  };
  document.querySelectorAll('[data-send]').forEach(x => x.onclick = guard(async () => { if (!confirm(tr('إرسال التذكير الآن؟', 'Send the reminder now?'))) return; await api('POST', `reminder-drafts/${x.dataset.send}/send`, {}); toast(tr('أُرسل', 'Sent')); render(); }));
  document.querySelectorAll('[data-cx]').forEach(x => x.onclick = guard(async () => { if (confirm(tr('إلغاء هذه المسودة؟', 'Cancel this draft?'))) { await api('DELETE', 'reminder-drafts/' + x.dataset.cx); render(); } }));
};

// Settings → Restricted persons (administrator): whose pay, bank details, payroll lines, claims and statements the office
// administrator never sees. Left unset: every administrator account and the employee linked to it.
window.restrictedCard = async el => {
  if (ME.role !== 'admin') return;
  const [emps, users] = await Promise.all([api('GET', 'employees').catch(() => []), api('GET', 'users').catch(() => [])]);
  const r = S.restricted || { configured: false, employees: [], users: [], unlinked_admins: [] };
  const chosenE = new Set(r.employees), chosenU = new Set(r.users);
  el.insertAdjacentHTML('beforeend', `<div class="card"><h2>${tr('الأشخاص المقيَّدون', 'Restricted persons')}</h2>
    <p class="muted">${tr('رواتب هؤلاء وبدلاتهم وبياناتهم البنكية وأسطرهم في كشف الرواتب وقسائمهم وكشوف حساباتهم ومطالباتهم لا تظهر لأدمن المكتب (في الشاشات والتقارير والتصدير والمساعد). يبقى الاسم ظاهراً كمعتمِد أو كصاحب عهدة، وتبقى عهدته النقدية مفتوحة لإدخال المصروفات بانتظار موافقته.', 'The pay, allowances, bank details, payroll lines, payslips, statements and claims of these people are never shown to the office administrator (screens, reports, exports, assistant). Their name stays visible as approver or petty cash holder, and their petty cash custody stays open for expenses waiting for their approval.')}</p>
    <p>${r.configured ? tr('القائمة المحددة:', 'The list set:') : tr('لم تُحدَّد قائمة: يُطبَّق الافتراضي (كل حسابات مدير النظام والموظف المرتبط بكل منها).', 'No list set: the default applies (every administrator account and the employee linked to it).')}</p>
    ${r.unlinked_admins.length ? `<p class="neg">${MK.warn}${tr('حسابات مدير غير مرتبطة بموظف — اربطها ليشملها التقييد:', 'Administrator accounts not linked to an employee — link them so the restriction covers their employee record:')} ${r.unlinked_admins.map(u => esc(u.username)).join(', ')}</p>` : ''}
    <div class="f2"><div class="f"><label>${tr('الموظفون', 'Employees')}</label><select id="rpe" multiple size="6">${emps.map(e => `<option value="${e.id}" ${chosenE.has(e.id) ? 'selected' : ''}>${esc(empOpt(e))}</option>`).join('')}</select></div>
    <div class="f"><label>${tr('حسابات المستخدمين', 'User accounts')}</label><select id="rpu" multiple size="6">${users.map(u => `<option value="${u.id}" ${chosenU.has(u.id) ? 'selected' : ''}>${esc(u.username)} (${tr(...(ROLE[u.role] || [u.role, u.role]))})</option>`).join('')}</select></div></div>
    <div class="acts"><button class="btn sec" id="rpsave">${tr('حفظ القائمة', 'Save the list')}</button><button class="btn sec" id="rpdef">${tr('العودة للافتراضي', 'Back to the default')}</button></div></div>`);
  const pick = id => [...$(id, el).selectedOptions].map(o => +o.value);
  $('#rpsave', el).onclick = guard(async () => { await api('PUT', 'settings', { restricted_persons: { employees: pick('#rpe'), users: pick('#rpu') } }); toast(tr('حُفظ', 'Saved')); location.reload(); });
  $('#rpdef', el).onclick = guard(async () => { await api('PUT', 'settings', { restricted_persons: '' }); toast(tr('حُفظ', 'Saved')); location.reload(); });
};
