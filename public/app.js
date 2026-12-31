// Contractor ERP — frontend (vanilla JS, Arabic/English)
let lang = localStorage.lang || 'ar';
let S = {};            // company settings
let ME = {};           // current user {username, role}
let BR = new Set();    // brand assets that exist (logo, stamp, …)
let COPILOT_AVAILABLE = false;
let route = location.hash.slice(1) || 'dashboard';
const tr = (ar, en) => (lang === 'ar' ? ar : en);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const $ = (s, r = document) => r.querySelector(s);
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };   // local date, not UTC
const cur = () => S.currency || 'AED';

async function api(method, url, body) {
  if (method === 'GET' && typeof divQ === 'function') url = divQ(url);                   // filters.js: the division chosen at the top of the page
  const r = await fetch('/api/' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== 'login') { boot(); throw new Error('unauthorized'); }
  // the server refuses the same money movement twice within a minute (a double click): resend only if the user confirms
  if (r.status === 409 && /^DUPLICATE: /.test(j.error || '') && body && !body.confirm_duplicate) {
    if (confirm(tr('سُجّلت الحركة نفسها قبل أقل من دقيقة. هل تريد تسجيلها مرة أخرى؟', 'The same entry was recorded less than a minute ago. Record it again?'))) return api(method, url, { ...body, confirm_duplicate: 1 });
    throw new Error(tr('لم تُسجَّل مرة ثانية', 'Not recorded twice'));
  }
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { data: j });
  if (r.headers.get('X-Division-Applied')) DIV_HIT = true;
  return j;
}
// line icons in the brand colour (currentColor) instead of emoji
const ICO = { camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>', print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.6c0 1.7-2.4 2-2.4 3.6M12 17h.01"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  mail: '<rect x="3" y="5" width="18" height="14"/><path d="M3 6l9 7 9-7"/>', lock: '<rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clip: '<path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>', phone: '<rect x="7" y="2" width="10" height="20"/><path d="M11 18h2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M7 4l13 8-13 8z"/>', stop: '<rect x="6" y="6" width="12" height="12"/>' };
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`;
const MK = { ok: '<i class="mk ok" aria-hidden="true"></i>', warn: '<i class="mk warn" aria-hidden="true"></i>', bad: '<i class="mk bad" aria-hidden="true"></i>' };   // status marks (replace the old emoji)
const MARK = '<span class="mark" aria-hidden="true"><i></i><i></i><i></i></span>';
// VAT on a purchase whose supplier has no TRN: a warning only (saving is never refused) — the input VAT cannot be reclaimed without the TRN
const TRN_WARN = () => tr('تنبيه: عليها ضريبة والمورد بدون رقم ضريبي (TRN) — لا تُسترد ضريبة المدخلات بدونه. اربط مورداً له رقم ضريبي.', 'Warning: VAT with no supplier TRN — the input VAT cannot be reclaimed without it. Link a supplier that has a TRN.');
const warnTrn = r => { if (r && (r.warnings || []).includes('input_vat_no_supplier_trn')) toast(TRN_WARN()); };
const toast = m => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
const fmtIssues = e => e.message;

// ---- vocab ----------------------------------------------------------------
const STATUS = { approved: ['معتمد', 'Approved'], pending_v: ['قيد الاعتماد', 'Pending'],
  active: ['نشط', 'Active'], completed: ['منتهي', 'Completed'], hold: ['متوقف', 'On hold'], cancelled: ['ملغي', 'Cancelled'],
  draft: ['مسودة', 'Draft'], sent: ['مُرسل', 'Sent'], accepted: ['مقبول', 'Accepted'], rejected: ['مرفوض', 'Rejected'],
  paid: ['مدفوع', 'Paid'], unpaid: ['غير مدفوع', 'Unpaid'], partial: ['جزئي', 'Partial'], overdue: ['متأخر', 'Overdue'], credit: ['إشعار دائن', 'Credit note'], void: ['ملغاة', 'Void'], final: ['معتمد', 'Final'], pending: ['قيد التحصيل', 'Pending'], cleared: ['تم صرفه', 'Cleared'], bounced: ['مرتجع', 'Bounced'], left: ['ترك العمل', 'Left'], retention: ['محتجز', 'Retention held'],
};
const tag = s => `<span class="tag ${s}">${esc(STATUS[s] ? tr(...STATUS[s]) : s)}</span>`;
const CATS = { asset: ['شراء أصل ثابت (يُهلك)', 'Fixed asset purchase (depreciated)'], sub_advance: ['دفعة مقدمة لمقاول باطن (ليست مصروفاً)', 'Advance to a subcontractor (not a cost)'], materials: ['مواد', 'Materials'], labour: ['عمالة', 'Labour'], subcontract: ['مقاولو باطن', 'Subcontractor'], equipment: ['معدات', 'Equipment'], transport: ['نقل', 'Transport'], permits: ['رسوم وتراخيص', 'Permits & fees'], accommodation: ['سكن العمال', 'Accommodation'], visa: ['تأشيرات ورسوم عمل', 'Visas & labour fees'], insurance: ['تأمين طبي', 'Medical insurance'], overhead: ['مصاريف عامة', 'Overheads'], other: ['أخرى', 'Other'] };
const PTYPE = { client: ['عميل', 'Client'], supplier: ['مورد', 'Supplier'], subcontractor: ['مقاول باطن', 'Subcontractor'] };
const EMIRATES = { abu_dhabi: ['أبوظبي', 'Abu Dhabi'], dubai: ['دبي', 'Dubai'], sharjah: ['الشارقة', 'Sharjah'], ajman: ['عجمان', 'Ajman'], uaq: ['أم القيوين', 'Umm Al Quwain'], rak: ['رأس الخيمة', 'Ras Al Khaimah'], fujairah: ['الفجيرة', 'Fujairah'] };
const VATC = { std: ['خاضع 5%', 'Standard 5%'], zero: ['صفري', 'Zero-rated'], exempt: ['معفى', 'Exempt'] };
const ROLE = { admin: ['مدير النظام', 'Admin'], accountant: ['محاسب', 'Accountant'], manager: ['مدير مشاريع', 'Project manager'], division_manager: ['مدير قسم', 'Division manager'], qs: ['مهندس كميات (QS)', 'Quantity surveyor'],
  site_engineer: ['مهندس موقع', 'Site engineer'], foreman: ['مشرف موقع (فورمان)', 'Foreman'], procurement: ['مسؤول مشتريات', 'Procurement officer'], storekeeper: ['أمين مخزن', 'Storekeeper'],
  hr: ['موارد بشرية', 'HR'], office_admin: ['أدمن مكتب', 'Office Administrator'], viewer: ['عرض فقط', 'Viewer'], partner: ['شريك (مشاهدة الحسابات)', 'Partner (accounts, view only)'], employee: ['موظف (بوابة الموظف)', 'Employee (portal)'] };
const METHODS = { bank: ['تحويل بنكي', 'Bank transfer'], cheque: ['شيك', 'Cheque'], cash: ['نقد', 'Cash'], card: ['بطاقة', 'Card'] };
const opts = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(tr(...v))}</option>`).join('');

// ---- boot / auth ------------------------------------------------------------
async function boot() {
  let st;
  try { st = await (await fetch('/api/status')).json(); }
  catch {                                                                 // the app itself opens from the phone's cache; the data needs the server
    $('#app').innerHTML = `<div class="login" style="text-align:center"><img class="logo" src="icon-192.png" alt="" style="width:72px"><h2>${tr('لا يوجد اتصال بالإنترنت', 'No internet connection')}</h2><p class="muted">${tr('تحقق من الاتصال ثم أعد المحاولة.', 'Check the connection and try again.')}</p><button class="btn" id="retry" style="width:100%">${tr('إعادة المحاولة', 'Try again')}</button></div>`;
    $('#retry').onclick = boot; window.addEventListener('online', boot, { once: true }); return;
  }
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  if (st.setup) { ME = {}; COPILOT_AVAILABLE = false; window.mountCopilotWidget?.(); return setupScreen(st.token_required); }
  if (!st.user) { ME = {}; COPILOT_AVAILABLE = false; window.mountCopilotWidget?.(); return loginScreen(st); }
  ME = st.user; document.body.dataset.role = ME.role; route = location.hash.slice(1) || landing();
  if (!allowedNav().some(n => n[0] === route.split('/')[0])) route = landing();
  const [s, br, copilot] = await Promise.all([
    api('GET', 'settings'), api('GET', 'brand').catch(() => []), api('GET', 'copilot/status').catch(() => null),
  ]);
  S = s; BR = new Set(br.map(b => b.name)); COPILOT_AVAILABLE = !!copilot?.enabled;
  document.title = S.company_name || tr('نظام إدارة المقاولات', 'Contractor ERP');
  shell();
}
function authBox(title, extra, btn, onsubmit, after = '') {
  $('#app').innerHTML = `<form class="login"><img class="logo" src="/api/brand/logo" alt="" onerror="this.nextElementSibling.hidden=false;this.remove()"><div class="lmark" hidden>${MARK}</div><h2>${title}</h2>
    <div class="f"><label>${tr('اسم المستخدم', 'Username')}</label><input name="username" required autofocus></div>
    <div class="f"><label>${tr('كلمة المرور', 'Password')}</label><input name="password" type="password" required minlength="6"></div>${extra}
    <div class="err" id="err"></div><button class="btn" style="width:100%">${btn}</button>${after}
    <p style="text-align:center"><a href="#" id="lg" class="muted">${lang === 'ar' ? 'English' : 'عربي'}</a></p></form>`;
  $('#lg').onclick = e => { e.preventDefault(); lang = lang === 'ar' ? 'en' : 'ar'; localStorage.lang = lang; boot(); };
  $('form').onsubmit = async e => {
    e.preventDefault();
    try { await onsubmit(Object.fromEntries(new FormData(e.target))); boot(); }
    catch (x) { $('#err').textContent = x.message; if (x.data && x.data.need_code && $('#codef')) { $('#codef').style.display = ''; $('[name=code]').value = ''; $('[name=code]').focus(); } }
  };
}
// Microsoft sign-in (Phase 1B): a plain navigation to the server (never through the service worker); the password login stays as it is
const msButton = st => st && st.m365_login ? `<a class="btn sec" id="mslogin" href="/auth/microsoft/login" style="width:100%;display:block;text-align:center;margin-top:10px;box-sizing:border-box;text-decoration:none">${tr('تسجيل الدخول باستخدام Microsoft', 'Sign in with Microsoft')}</a>` : '';
// AUTH_MODE=microsoft-first: Microsoft is the way in, no password form; a plain (not hidden) link for the emergency administrator
const msFirstScreen = () => {
  $('#app').innerHTML = `<div class="login" style="text-align:center"><img class="logo" src="/api/brand/logo" alt="" onerror="this.nextElementSibling.hidden=false;this.remove()"><div class="lmark" hidden>${MARK}</div><h2>${tr('تسجيل الدخول', 'Sign in')}</h2>
    <a class="btn" id="mslogin" href="/auth/microsoft/login" style="width:100%;display:block;text-align:center;box-sizing:border-box;text-decoration:none">${tr('تسجيل الدخول باستخدام Microsoft', 'Sign in with Microsoft')}</a>
    <p style="margin-top:28px"><a href="/auth/emergency" id="emlink" class="muted" style="font-size:12px">${tr('دخول المسؤول للطوارئ', 'Emergency administrator sign-in')}</a></p>
    <p><a href="#" id="lg" class="muted">${lang === 'ar' ? 'English' : 'عربي'}</a></p></div>`;
  $('#lg').onclick = e => { e.preventDefault(); lang = lang === 'ar' ? 'en' : 'ar'; localStorage.lang = lang; boot(); };
};
const loginScreen = st => st && st.auth_mode === 'microsoft-first' ? msFirstScreen() : authBox(tr('تسجيل الدخول', 'Sign in'), `<div class="f" id="codef" style="display:none"><label>${tr('رمز التحقق من تطبيق المصادقة', 'Code from your authenticator app')}</label><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" dir="ltr"></div>`, tr('دخول', 'Sign in'), d => api('POST', 'login', d), msButton(st));
const setupScreen = needToken => authBox(tr('إعداد النظام لأول مرة', 'First-time setup'),
  `<div class="f"><label>${tr('اسم الشركة', 'Company name')}</label><input name="company"></div>${needToken ? `<div class="f"><label>${tr('رمز الإعداد السري (من ملف .env على الخادم)', 'Setup token (from the .env file on the server)')}</label><input name="token" required></div>` : ''}`, tr('إنشاء الحساب', 'Create account'), d => api('POST', 'setup', d));

// ---- shell ------------------------------------------------------------------
const PARTR = 'partner';                                                 // partner (lib/acl.js): reads every accounts screen, changes nothing
const FINR = ['admin', 'accountant'], FINV = [...FINR, PARTR], READR = ['admin', 'accountant', 'manager', 'division_manager', 'viewer', PARTR], HRR = ['admin', 'hr'], EMPR = ['admin', 'accountant', 'hr'];
const OAR = 'office_admin';
const COMPR = ['admin', 'accountant', 'viewer', PARTR];                        // company-wide money (lib/acl.js COMPANY): not the project manager's                                            // office administrator (lib/acl.js): prepares, the administrator approves
const MONEYR = [...READR, 'qs'], SITER = ['site_engineer', 'foreman'], STAFFR = Object.keys(ROLE).filter(r => r !== 'employee'), ALLROLES = Object.keys(ROLE);
const seesMoney = () => MONEYR.includes(ME.role);                       // contract values, costs, margins (site roles never)
const NAV = [   // [route, ar, en, roles]; '#' rows are group headings
  ['dashboard', 'لوحة التحكم', 'Dashboard', COMPR], ['portal', 'بوابتي', 'My portal', ['employee']], ['myaccount', 'حسابي ومطالباتي', 'My account & claims', ALLROLES], ['claude', 'مقترحات Claude', 'Claude proposals', STAFFR.filter(r => r !== PARTR)], ['tasks', 'المهام', 'Tasks', STAFFR.filter(r => r !== PARTR)],
  ['#', 'المشاريع والمبيعات', 'Projects & sales'], ['tenders', 'المناقصات والفرص', 'Tenders & opportunities', [...COMPR, 'qs', OAR]], ['projects', 'المشاريع', 'Projects', [...MONEYR, 'site_engineer', OAR]], ['quotes', 'عروض الأسعار', 'Quotations', [...MONEYR, OAR]], ['invoices', 'فواتير العملاء', 'Sales invoices', [...MONEYR, OAR]], ['reminders', 'مسودات تذكير الدفع', 'Payment reminder drafts', [...FINR, OAR]], ['aging', 'أعمار الديون وكشوف الحساب', 'Ageing & statements', [...COMPR, OAR]], ['sitediary', 'يومية الموقع', 'Site diary', [...READR, 'qs', ...SITER]], ['schedule', 'الجدول الزمني', 'Programme (Gantt)', [...READR, 'qs', 'site_engineer', 'foreman', OAR]],
  ['#', 'المشتريات والمخزون', 'Procurement & stock'], ['rfq', 'طلبات الأسعار (RFQ)', 'RFQs', [...READR, 'procurement', 'site_engineer', OAR]], ['po', 'أوامر الشراء', 'Purchase orders', [...READR, 'procurement', 'storekeeper', OAR]], ['subcontracts', 'مقاولو الباطن وشهادات الدفع', 'Subcontracts & certificates', [...MONEYR, 'procurement']],
  ['bills', 'المصروفات والمشتريات', 'Expenses & purchases', [...READR, 'procurement']], ['billdrafts', 'مسودات فواتير الموردين', 'Draft supplier bills', [...FINR, OAR]], ['payments', 'المدفوعات والمقبوضات', 'Payments', READR], ['cheques', 'الشيكات المؤجلة', 'Post-dated cheques', COMPR], ['spend', 'اعتماد المشتريات والمدفوعات', 'Spend approvals', ['admin', 'accountant', 'manager', 'division_manager', 'procurement', 'qs', OAR]], ['cashflow', 'توقع التدفق النقدي', 'Cash-flow forecast', COMPR], ['guarantees', 'الضمانات البنكية', 'Bank guarantees', [...COMPR, 'qs']], ['parties', 'العملاء والموردون', 'Clients & suppliers', [...READR, 'qs', 'procurement', OAR]],
  ['stock', 'المخزون', 'Stock', [...READR, 'procurement', 'storekeeper', 'site_engineer', OAR]], ['assets', 'الأصول والمعدات', 'Assets & equipment', [...FINV, 'manager', 'division_manager']], ['equipment', 'تشغيل وصيانة المعدات', 'Equipment log', [...READR, 'qs', 'site_engineer', 'foreman', 'storekeeper', OAR]], ['hired', 'عمالة ومعدات مستأجرة', 'Hired labour & rentals', [...READR, 'qs', 'procurement', 'site_engineer', 'foreman', 'storekeeper', OAR]], ['petty', 'العهدة النقدية', 'Petty cash', [...FINR, OAR]],
  ['#', 'المحاسبة', 'Accounting'], ['divisions', 'أداء الأقسام', 'Division performance', ['admin', 'accountant', 'viewer', PARTR, 'division_manager']], ['financials', 'القوائم المالية', 'Financial statements', FINV], ['ledger', 'دفتر الأستاذ', 'General ledger', FINV], ['journal', 'قيود اليومية', 'Journal entries', FINV], ['partners', 'الشركاء', 'Partners', FINV], ['coa', 'دليل الحسابات', 'Chart of accounts', FINV], ['bank', 'مطابقة البنك', 'Bank reconciliation', FINV], ['zoho', 'الربط مع Zoho Books', 'Zoho Books link', FINR],
  ['#', 'الموارد البشرية', 'Human resources'], ['hrdash', 'لوحة الموارد البشرية', 'HR dashboard', [...HRR, OAR]], ['approvals', 'الاعتمادات', 'Approvals', STAFFR.filter(r => r !== 'viewer' && r !== PARTR)], ['employees', 'الموظفون', 'Employees', [...EMPR, OAR, 'division_manager']], ['staffaccounts', 'كشوف حساب الموظفين', 'Employee statements', EMPR], ['claims', 'مطالبات المصاريف', 'Expense claims', ['admin', 'accountant', 'manager', 'division_manager', OAR]], ['attendance', 'الحضور والإضافي', 'Attendance & overtime', [...HRR, 'manager', 'division_manager', ...SITER, OAR]],
  ['leave', 'الإجازات', 'Leave', [...HRR, OAR]], ['hrrequests', 'طلبات الموظفين', 'Employee requests', [...HRR, OAR]], ['letters', 'الخطابات الرسمية', 'Official letters', [...HRR, OAR]], ['payroll', 'الرواتب ونظام حماية الأجور', 'Payroll & WPS', [...EMPR, OAR, 'division_manager']],
  ['#', 'الضرائب والامتثال', 'Tax & compliance'], ['vat', 'ضريبة القيمة المضافة', 'VAT report', ['admin', 'accountant', 'viewer', PARTR]], ['ctax', 'ضريبة الشركات', 'Corporate tax', FINV], ['compliance', 'الامتثال والتدقيق', 'Compliance & audit', [...FINV, OAR]], ['documents', 'المستندات', 'Documents', [...READR, 'hr', OAR]],
  ['notifications', 'الإشعارات', 'Notifications', ALLROLES],
  ['settings', 'الإعدادات', 'Settings', ALLROLES],
];
const allowedNav = () => NAV.filter(n => n[0] !== '#' && (n[3] || []).includes(ME.role) &&
  (n[0] !== 'myaccount' || ME.employee_id) && (n[0] !== 'copilot' || COPILOT_AVAILABLE));   // my account: only for a user linked to an employee
const landing = () => ({ employee: 'portal', hr: 'hrdash', office_admin: 'tasks', foreman: 'attendance', site_engineer: 'sitediary', qs: 'projects', manager: 'projects', division_manager: 'projects', procurement: 'po', storekeeper: 'stock' }[ME.role] || 'dashboard');
let NAVT = [];                                                            // menu sections for this user (nav.js navTree)
const navLink = n => `<a data-r="${n[0]}">${tr(n[1], n[2])}</a>`;
// open one group of the side menu and close the others (null: close all); remembered for the next visit
function navOpen(key) {
  document.querySelectorAll('.side .g').forEach(g => { const on = g.dataset.g === key; g.classList.toggle('open', on); g.querySelector('.gh').setAttribute('aria-expanded', on); });
  try { if (key) localStorage.navOpen = key; else delete localStorage.navOpen; } catch { /* private window */ }
}
// mark the current page in the menu and open its group; the menu itself is not redrawn, so it keeps its scroll position
function markRoute() {
  const r = route.split('/')[0];
  document.querySelectorAll('.side a[data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === r));
  const key = navGroupOf(NAVT, r); if (key) navOpen(key);
  const a = $(`.side a[data-r="${r}"]`); if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
}
// company logo / name at the top of the menu and in the phone top bar (redrawn after the settings are saved)
const topBrand = () => BR.has('logo') ? `<img src="/api/brand/logo" alt="">` : `<b>${esc(S.company_name || '')}</b>`;
const sideBrand = () => `${BR.has('logo') ? `<img src="/api/brand/logo" alt="${esc(S.company_name || '')}">` : `<div class="wm"><span class="mark"><i></i><i></i><i></i></span>${esc(lang === 'ar' && S.company_name_ar ? S.company_name_ar : (S.company_name || tr('نظام المقاولات', 'Contractor ERP')))}</div>`}<div class="who">${esc(ME.username)} · ${esc(ROLE[ME.role] ? tr(...ROLE[ME.role]) : ME.role)}</div>`;
function paintBrand() { const b = $('.side .brand'), t = $('.topbar .tb'); if (b) b.innerHTML = sideBrand(); if (t) t.innerHTML = topBrand(); }
function shell() {
  const ok = allowedNav(), okSet = new Set(ok.map(n => n[0]));
  NAVT = navTree(NAV, okSet);
  const links = NAVT.map(s => s.key === null ? s.items.map(navLink).join('')
    : `<div class="g" data-g="${esc(s.key)}"><button type="button" class="gh" aria-expanded="false"><span class="gbar"></span><span class="t">${tr(s.ar, s.en)}</span><span class="cnt">${s.items.length}</span></button><div class="items">${s.items.map(navLink).join('')}</div></div>`).join('');
  $('#app').innerHTML = `<div class="topbar"><button type="button" id="menu" aria-label="menu">${ico('menu')}</button><span class="tb">${topBrand()}</span></div><div class="scrim" id="scrim"></div><div class="shell"><nav class="side"><div class="brand">${sideBrand()}</div>
    <button type="button" class="gotob" id="goto">${ico('search')}<span>${tr('بحث…', 'Search…')}</span><kbd>Ctrl K</kbd></button>
    ${links}
    <a class="guide" href="${guideUrl()}" target="_blank" rel="noopener">${ico('book')} ${tr('دليل الاستخدام', 'User guide')}</a><div class="foot"><button class="btn" id="lang">${lang === 'ar' ? 'English' : 'عربي'}</button><button class="btn" id="out">${tr('خروج', 'Logout')}</button></div></nav>
    <main class="main" id="main"></main></div>`;
  const drawer = open => { $('.side').classList.toggle('open', open); $('#scrim').classList.toggle('on', open); };
  $('#menu').onclick = () => drawer(!$('.side').classList.contains('open')); $('#scrim').onclick = () => drawer(false);
  document.querySelectorAll('.side a[data-r]').forEach(a => a.onclick = () => { drawer(false); go(a.dataset.r); });
  document.querySelectorAll('.side .g .gh').forEach(b => b.onclick = () => { const g = b.parentElement; navOpen(g.classList.contains('open') ? null : g.dataset.g); });
  $('#goto').onclick = () => openGoto();
  $('#lang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; localStorage.lang = lang; boot(); };
  $('#out').onclick = async () => { await api('POST', 'logout'); boot(); };
  let saved = null; try { saved = localStorage.navOpen; } catch { /* private window */ }
  if (saved && NAVT.some(s => s.key === saved)) navOpen(saved);           // the current page's group (markRoute) wins over the remembered one
  markRoute();
  render();
  window.mountCopilotWidget?.();
  if (window.onShell) onShell();                                          // mobile.js: bell, install button
}
const go = r => { location.hash = r; };
// moving between pages redraws only the page, never the menu (it used to jump back to the top on every click)
window.onhashchange = () => {
  route = location.hash.slice(1) || landing();
  if (!$('#main')) return;
  $('.side').classList.remove('open'); $('#scrim').classList.remove('on');   // phone drawer: closed however the page was reached (Go to, notification)
  markRoute(); render(); if (window.onShell) onShell();
};
// "Search" (Ctrl+K / ⌘K): page names of this user's menu, and records of every kind the user may open (GET /api/search: numbers,
// names, amounts, payroll months). Enter / click opens the record: its window, or its page with the row opened and highlighted.
const HITK = { invoice: ['فواتير العملاء', 'Sales invoices'], quote: ['عروض الأسعار', 'Quotations'], bill: ['فواتير الموردين والمصروفات', 'Supplier bills & expenses'],
  payment: ['المدفوعات والمقبوضات', 'Payments & receipts'], po: ['أوامر الشراء', 'Purchase orders'], rfq: ['طلبات الأسعار', 'RFQs'], subcontract: ['مقاولو الباطن', 'Subcontracts'],
  project: ['المشاريع', 'Projects'], party: ['العملاء والموردون', 'Clients & suppliers'], employee: ['الموظفون', 'Employees'], payroll: ['أشهر الرواتب', 'Payroll months'],
  tender: ['المناقصات', 'Tenders'], document: ['المستندات', 'Documents'], task: ['المهام', 'Tasks'] };
const HITTAG = { in: ['مقبوض', 'Receipt'], out: ['مدفوع', 'Payment'], draft: ['مسودة', 'Draft'], final: ['معتمد', 'Final'], client: ['عميل', 'Client'], supplier: ['مورد', 'Supplier'],
  subcontractor: ['مقاول باطن', 'Subcontractor'], todo: ['للتنفيذ', 'To do'], doing: ['قيد التنفيذ', 'In progress'], done: ['منجز', 'Done'], cancelled: ['ملغى', 'Cancelled'] };
let FOCUS = null;                                                         // a record to open once its page has rendered: { route, id }
const openHit = guard(async h => {
  const o = h.open || {};
  if (o.type === 'invoice') { go('invoices'); return openInvoice(o.id); }
  if (o.type === 'quote') { go('quotes'); return docModal('quotes', await api('GET', 'quotes/' + o.id)); }
  if (o.type === 'bill') { go('bills'); return openBill(o.id); }
  if (o.type === 'month') sessionStorage.pm = o.month;
  if (o.type === 'row') FOCUS = { route: h.route, id: o.id };
  if (route === h.route) render(); else go(h.route);                       // same page: no hashchange, so render again
});
// after a page renders: open (or at least show) the record the search pointed at
const applyFocus = () => {
  if (!FOCUS || FOCUS.route !== route) return; const id = FOCUS.id; FOCUS = null;
  const tr_ = document.querySelector(`#main tr[data-id="${id}"]`); if (!tr_) return;
  tr_.scrollIntoView({ block: 'center' }); tr_.classList.add('found'); setTimeout(() => tr_.classList.remove('found'), 4000);
  if (tr_.classList.contains('click')) tr_.click();
};
function openGoto() {
  if ($('.goto')) return $('#gotoq').focus();
  const box = document.createElement('div'); box.className = 'goto'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('بحث', 'Search'));
  box.innerHTML = `<div class="gotobox"><input id="gotoq" autocomplete="off" placeholder="${tr('رقم فاتورة، اسم عميل، مبلغ، شهر رواتب، صفحة…', 'Invoice no., client name, amount, payroll month, page…')}"><div id="gotores"></div></div>`;
  document.body.appendChild(box);
  const q = $('#gotoq'), res = $('#gotores'); let pages = [], recs = [], items = [], sel = 0, timer = null, seq = 0, busy = false;
  const close = () => { clearTimeout(timer); box.remove(); const b = $('#goto'); if (b) b.focus(); };
  const pick = it => { close(); if (it.page) go(it.page.row[0]); else openHit(it.hit); };
  const draw = () => {
    items = [...pages.map(page => ({ page })), ...recs.map(hit => ({ hit }))]; sel = Math.min(sel, Math.max(0, items.length - 1));
    let last = null, html = '';
    items.forEach((it, i) => {
      const g = it.page ? 'pages' : it.hit.kind;
      if (g !== last && (recs.length || !it.page)) html += `<div class="gotogrp muted">${it.page ? tr('الصفحات', 'Pages') : esc(tr(...(HITK[g] || [g, g])))}</div>`;
      last = g;
      html += it.page
        ? `<button type="button" data-i="${i}" data-r="${it.page.row[0]}" class="${i === sel ? 'sel' : ''}">${esc(tr(it.page.row[1], it.page.row[2]))}${it.page.section.key === null ? '' : `<span class="muted">${esc(tr(it.page.section.ar, it.page.section.en))}</span>`}</button>`
        : `<button type="button" data-i="${i}" class="${i === sel ? 'sel' : ''}"><span class="gotot"><b dir="auto">${esc(it.hit.title || '')}</b>${it.hit.tag ? ` <span class="pill">${esc(HITTAG[it.hit.tag] ? tr(...HITTAG[it.hit.tag]) : it.hit.tag)}</span>` : ''}${it.hit.sub ? ` <span class="muted" dir="auto">${esc(it.hit.sub)}</span>` : ''}</span><span class="muted gotom">${it.hit.date ? esc(String(it.hit.date).slice(0, 10)) : ''}${it.hit.amount != null ? ` · ${money(it.hit.amount)}` : ''}</span></button>`;
    });
    res.innerHTML = html || `<div class="muted gotoempty">${busy ? tr('جارٍ البحث…', 'Searching…') : tr('لا توجد نتائج', 'Nothing found')}</div>`;
  };
  const run = () => {
    pages = navSearch(NAVT, q.value); recs = []; sel = 0;
    const text = q.value.trim(); clearTimeout(timer);
    if (text.length < 2) { busy = false; return draw(); }
    busy = true; draw();
    const my = ++seq;
    timer = setTimeout(async () => {
      const r = await api('GET', 'search?q=' + encodeURIComponent(text)).catch(() => ({ hits: [] }));
      if (my !== seq || !document.body.contains(box)) return;            // a newer query was typed meanwhile, or the box was closed
      busy = false; recs = r.hits || []; draw();
    }, 200);
  };
  q.oninput = run;
  q.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (items[sel]) pick(items[sel]); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); sel = Math.max(0, Math.min(items.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1)));
      res.querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.i === sel));
      const b = res.querySelector('button.sel'); if (b) b.scrollIntoView({ block: 'nearest' });
    }
  };
  res.onclick = e => { const b = e.target.closest('button[data-i]'); if (b) pick(items[+b.dataset.i]); };
  box.onclick = e => { if (e.target === box) close(); };
  run(); q.focus();
}
document.addEventListener('keydown', e => {                               // registered once; e.code so it also works on an Arabic keyboard
  if (!(e.ctrlKey || e.metaKey) || e.code !== 'KeyK') return;
  if (!$('.side') || $('#modal-root .overlay')) return;                    // not signed in, or a form is open: leave the key alone
  e.preventDefault(); openGoto();
});
// user guide (public/guide, built from docs/USER-GUIDE-*.md by tools/build-guide.js): the section that explains each page
const GUIDE = { divisions: 49, hired: 43, cheques: 35, cashflow: 36, guarantees: 37, spend: 38, equipment: 41, schedule: 42, dashboard: 1, settings: 2, parties: 4, tenders: 5, quotes: 6, projects: 7, invoices: 8, payments: 9, aging: 10, sitediary: 11, rfq: 12, po: 12, bills: 13, subcontracts: 14, stock: 15, assets: 16, petty: 17,
  employees: 18, attendance: 19, leave: 20, hrrequests: 21, approvals: 22, letters: 23, payroll: 24, hrdash: 26, portal: 27, financials: 28, ledger: 28, journal: 28, coa: 28, bank: 28, zoho: 29, vat: 30, ctax: 30, compliance: 30, documents: 30, tasks: 31, notifications: 31, partners: 45, myaccount: 46, claims: 46, staffaccounts: 46 };
const guideUrl = p => `guide/index.html?lang=${lang}${GUIDE[p] ? '#s' + GUIDE[p] : ''}`;
const PAGES = {};
const render = async () => {
  const [p, id] = route.split('/'); $('#main').innerHTML = ''; DIV_HIT = false;
  try {
    await (PAGES[p] || PAGES[landing()])(id);
    applyFocus();                                                         // a record chosen in the search box
    if (ME.role !== 'employee' && $('#main').children.length) { let bar = $('#main .bar'); if (!bar) { const h = $('#main h1'); bar = document.createElement('div'); bar.className = 'bar'; if (h) { h.replaceWith(bar); bar.append(h); bar.insertAdjacentHTML('beforeend', '<span class="sp"></span>'); } else $('#main').prepend(bar); } bar.insertAdjacentHTML('beforeend', `<button class="btn sec sm noprint" id="prt">${ico('print')} ${tr('طباعة بالترويسة', 'Print on letterhead')}</button>`); $('#prt').onclick = printReport; }
    const h1 = $('#main .bar > h1'), sec = NAVT.find(x => x.key !== null && x.key === navGroupOf(NAVT, p));   // section name above the page title
    if (h1 && sec) { const t = document.createElement('div'); t.className = 'ttl'; h1.replaceWith(t); t.innerHTML = `<div class="crumb">${esc(tr(sec.ar, sec.en))}</div>`; t.append(h1); }
    if (typeof divisionBar === 'function') { await divisionBar(); tableFilters(); }    // filters.js
    if (GUIDE[p] && $('#main .bar') && !$('#hlp')) $('#main .bar').insertAdjacentHTML('beforeend', `<a class="btn sec sm noprint" id="hlp" target="_blank" rel="noopener" href="${guideUrl(p)}" title="${tr('شرح هذه الصفحة في دليل الاستخدام', 'How to use this page (user guide)')}">${ico('help')} ${tr('مساعدة', 'Help')}</a>`);
  }
  catch (e) {
    if (e.message === 'unauthorized') return;
    const stale = /not found/i.test(e.message);
    $('#main').innerHTML = `<div class="card"><h2 class="neg">${tr('تعذّر تحميل الصفحة', 'This page could not be loaded')}</h2><p>${esc(e.message)}</p>
      ${stale ? `<p>${tr('غالباً الخادم يعمل بنسخة قديمة. أغلق نافذة PowerShell (Ctrl+C) ثم شغّل npm.cmd start من جديد، وبعدها حدّث الصفحة (Ctrl+F5).', 'The server is probably running an old version. Stop it in PowerShell (Ctrl+C), start it again with npm.cmd start, then hard-refresh the page (Ctrl+F5).')}</p>` : ''}</div>`;
  }
};
const REF = /^[A-Z]{2,5}\d{0,2}[-/](?=[A-Z0-9/-]*\d)[A-Z0-9][A-Z0-9/-]*$/;      // upper case and at least one digit: not «Al-Ain»
const markRefs = root => root.querySelectorAll('td:not(.ref)').forEach(td => { if (!td.children.length && REF.test(td.textContent.trim())) td.classList.add('ref'); });
new MutationObserver(() => { const m = document.getElementById('main'); if (m) markRefs(m); }).observe(document.getElementById('app'), { childList: true, subtree: true });
const main = html => { $('#main').innerHTML = html; };

// ---- printing any page on the company letterhead ------------------------------------
const xl = (name, qs = '') => ['site_engineer', 'foreman', 'manager', 'division_manager'].includes(ME.role) || (typeof divActive === 'function' && divActive()) ? '' : `<a class="btn sec sm noprint" href="/api/export/${name}${qs}" target="_blank">Excel</a>`;   // project-limited roles get no exports (server)
// iPhone / iPad: the home-screen app cannot print (window.print does nothing there) and Safari blocks a delayed print,
// so the page is turned into a PDF on the server and opened in the phone's PDF viewer (share → print, save, send)
const iosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function reportPdf(el) {
  const title = ($('#main h1')?.textContent || location.hash.slice(1) || 'Report').trim();
  const m = modal(`<h2>${tr('تجهيز ملف PDF…', 'Preparing the PDF…')}</h2><p class="muted">${tr('لحظات من فضلك.', 'One moment please.')}</p>`);
  try {
    const r = await api('POST', 'report-pdf', { title, html: el.innerHTML, lang });
    m.querySelector('.modal').innerHTML = `<h2>${tr('ملف PDF جاهز', 'The PDF is ready')}</h2><p class="muted">${tr('افتحه، ثم اضغط زر المشاركة لطباعته أو حفظه أو إرساله. الرابط صالح 10 دقائق.', 'Open it, then use the share button to print, save or send it. The link works for 10 minutes.')}</p>
      <div class="acts"><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener" style="text-decoration:none">${ico('doc')} ${tr('فتح PDF', 'Open PDF')}</a><button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button></div>`;
    $('#cancel', m).onclick = closeModal;
    return true;
  } catch (e) { closeModal(); toast(e.message); return false; }
}
async function printReport() {
  const el = $('#main').cloneNode(true);
  el.querySelectorAll('input,select,textarea').forEach(i => i.replaceWith(document.createTextNode(i.tagName === 'SELECT' ? (i.selectedOptions[0]?.text || '') : i.value)));
  el.querySelectorAll('.noprint,button,a.btn,.sp').forEach(x => x.remove());
  if (iosDevice && !window.STANDALONE && await reportPdf(el)) return;
  const contact = [S.phone, S.email, S.website].filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('');
  $('#print-area').innerHTML = `<div class="doc rep"><div class="hd" style="display:flex;justify-content:space-between;align-items:flex-start"><div><img src="/api/brand/logo" style="width:60mm" alt="${esc(S.company_name || '')}" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${esc(S.company_name || '')}'}))"></div>
    <div style="text-align:end;font-size:8.5pt;line-height:13pt;white-space:nowrap">${contact}${S.trn ? `<div>TRN ${esc(S.trn)}</div>` : ''}</div></div><div class="lhr"></div>
    <div style="font:8pt 'IBM Plex Mono',monospace;color:#8A8578;margin:2mm 0 4mm;display:flex;justify-content:space-between"><span>${esc(location.hash.slice(1) || '')}</span><span>${tr('طُبع بتاريخ', 'Printed')} ${today()} · ${esc(ME.username)}</span></div>${el.innerHTML}
    <div class="sign"><div></div><div style="border:0;position:relative;min-height:26mm"><img src="/api/brand/stamp" style="height:25mm" onerror="this.remove()"><img src="/api/brand/signature" style="height:17mm;position:absolute;inset-inline-start:18mm;top:5mm" onerror="this.remove()"></div></div>
    <div style="font-size:7pt;border-top:.5pt solid #D6D2C8;padding-top:3mm;margin-top:6mm;display:flex;justify-content:space-between;gap:8mm"><div>${esc([S.company_name, S.address, S.po_box && 'P.O. Box ' + S.po_box].filter(Boolean).join(' · '))}</div><div style="white-space:nowrap">${S.license_no ? 'Lic. ' + esc(S.license_no) : ''}</div></div></div>`;
  setTimeout(() => window.print(), 450);                                  // let the logo load first
}

// ---- modal & form helpers ---------------------------------------------------
function modal(html, wide) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay"><div class="modal ${wide ? 'wide' : ''}">${html}</div></div>`;
  root.firstChild.onmousedown = e => { if (e.target === root.firstChild) closeModal(); };
  return root.firstChild;
}
const closeModal = () => { $('#modal-root').innerHTML = ''; };
const val = (el, k) => { const x = el.querySelector(`[name="${k}"]`); return x ? x.value : undefined; };
function field(f, v) {
  if (f.type === 'hidden') return `<input type="hidden" name="${f.k}" value="${esc(v ?? '')}">`;
  const lbl = `<label>${tr(f.ar, f.en)}${f.req ? ' *' : ''}</label>`;
  let inp;
  if (f.type === 'select') inp = `<select name="${f.k}">${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (f.type === 'textarea') inp = `<textarea name="${f.k}">${esc(v ?? '')}</textarea>`;
  else inp = `<input name="${f.k}" type="${f.type || 'text'}" ${f.type === 'number' ? 'step="any"' : ''} value="${esc(v ?? '')}" ${f.req ? 'required' : ''}>`;
  return `<div class="f ${f.full ? 'full' : ''}">${lbl}${inp}</div>`;
}
// small create/edit form (leave, requests, advances, stock moves, petty cash top-ups); restored — it was dropped in an earlier refactor while still in use
async function simpleModal({ title, table, fields, row, after }) {
  const m = modal(`<h2>${title}</h2><div class="f2">${fields.map(f => field(f, row?.[f.k] ?? f.def)).join('')}</div>
    <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button><span class="sp"></span>${row ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}</div>`);
  $('#cancel', m).onclick = closeModal;
  $('#save', m).onclick = guard(async () => { const b = {}; fields.forEach(f => b[f.k] = val(m, f.k)); row ? await api('PUT', `${table}/${row.id}`, b) : await api('POST', table, b); closeModal(); after(); });
  if (row) $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', `${table}/${row.id}`); closeModal(); after(); } });
}
// project page buttons: BOQ item, variation order, progress invoice (restored with simpleModal)
window.boqModal = guard(async (pid, id) => simpleModal({ title: tr('بند جدول الكميات', 'BOQ item'), table: 'boq_items', after: render, row: id ? await api('GET', `boq_items/${id}`) : null, fields: [
  { k: 'project_id', ar: '', en: '', type: 'hidden', def: pid }, { k: 'section', ar: 'القسم', en: 'Section' }, { k: 'description', ar: 'الوصف', en: 'Description', full: 1 }, { k: 'unit', ar: 'الوحدة', en: 'Unit' },
  { k: 'qty', ar: 'الكمية', en: 'Quantity', type: 'number', def: 1 }, { k: 'rate', ar: 'سعر البيع للوحدة', en: 'Sell rate / unit', type: 'number', def: 0 }, { k: 'cost_rate', ar: 'التكلفة المقدّرة للوحدة', en: 'Budget cost / unit', type: 'number', def: 0 },
  { k: 'done_pct', ar: 'نسبة الإنجاز %', en: 'Completion %', type: 'number', def: 0 }] }));
window.varModal = guard(async (pid, id) => simpleModal({ title: tr('أمر تغيير', 'Variation order'), table: 'variations', after: render, row: id ? await api('GET', `variations/${id}`) : null, fields: [
  { k: 'project_id', type: 'hidden', def: pid }, { k: 'number', ar: 'الرقم', en: 'Number' }, { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date', def: today() }, { k: 'description', ar: 'الوصف', en: 'Description', full: 1 },
  { k: 'amount', ar: 'المبلغ (بدون ضريبة، سالب للتخفيض)', en: 'Amount (ex VAT, negative for omission)', type: 'number', def: 0 },
  { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: [['pending', tr('قيد الاعتماد', 'Pending')], ['approved', tr(...STATUS.approved)], ['rejected', tr(...STATUS.rejected)]] }] }));
window.progressInvoice = guard(async pid => { const r = await api('POST', `projects/${pid}/progress-invoice`); go('invoices'); setTimeout(() => openInvoice(r.id), 400); });
// the employee number (T001) shown before an employee's name, everywhere; empOpt: the same in a drop-down list (plain text)
window.empNo = no => no ? `<span class="muted" dir="ltr">${esc(no)}</span> ` : '';
window.empOpt = e => `${e.employee_no ? e.employee_no + ' · ' : ''}${e.name || ''}`;
// company divisions (Buildings, Roads…) for a select; an inactive one stays listed (marked) so older records keep showing it
const divisionOpts = async () => { const d = await api('GET', 'divisions').catch(() => []); return [['', '—'], ...d.map(x => [x.id, tr(x.name_ar, x.name_en) + (x.active ? '' : ' ' + tr('(غير نشط)', '(inactive)'))])]; };
const divisionName = (list, id) => { const d = list.find(x => x.id === id); return d ? tr(d.name_ar, d.name_en) : ''; };
const refOpts = (rows, label, blank = true) => [...(blank ? [['', '—']] : []), ...rows.map(r => [r.id, label(r)])];
const confirmDel = () => confirm(tr('هل أنت متأكد من الحذف؟', 'Delete this record?'));

// Generic CRUD list + modal
async function crud({ title, table, fields, cols, load, intro, extra, onModal, noAdd }) {
  const data = load ? await load() : await api('GET', table);
  const refresh = () => render();
  main(`<div class="bar"><h1>${title}</h1><span class="sp"></span>${extra || ''}${noAdd ? '' : `<button class="btn" id="add">+ ${tr('إضافة', 'Add')}</button>`}</div>${intro || ''}
    <div class="tw"><table><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${tr(c.ar, c.en)}</th>`).join('')}</tr></thead>
    <tbody>${data.map(r => `<tr class="click" data-id="${r.id}">${cols.map(c => `<td class="${c.n ? 'n' : ''}">${c.f ? c.f(r) : esc(r[c.k] ?? '')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="muted">${tr('لا توجد بيانات', 'No records yet')}</td></tr>`}</tbody></table></div>`);
  const edit = async row => {
    const fs = await fields(row);
    const m = modal(`<h2>${row ? tr('تعديل', 'Edit') : tr('إضافة', 'Add')} — ${title}</h2>${table === 'employees' && row ? `<p><b>${esc(row.name)}</b> · ${tr('الرقم الوظيفي', 'Employee No.')}: <b dir="ltr">${esc(row.employee_no || '')}</b></p>` : ''}<div class="f2">${fs.map(f => field(f, row?.[f.k] ?? f.def)).join('')}</div>
      <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button><span class="sp"></span>${row ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}</div>`);
    $('#cancel', m).onclick = closeModal; if (onModal) onModal(m, row);
    $('#save', m).onclick = guard(async () => {
      const body = {}; fs.forEach(f => body[f.k] = val(m, f.k));
      for (const f of fs) if (f.req && !body[f.k]) throw new Error(tr('أكمل الحقول المطلوبة', 'Fill the required fields'));
      row ? await api('PUT', `${table}/${row.id}`, body) : await api('POST', table, body);
      closeModal(); refresh();
    });
    if (row) $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', `${table}/${row.id}`); closeModal(); refresh(); } });
  };
  if ($('#add')) $('#add').onclick = guard(() => edit(null));
  document.querySelectorAll('tr.click').forEach(tr_ => tr_.onclick = guard(() => (extra_row ? extra_row(+tr_.dataset.id) : edit(data.find(d => d.id === +tr_.dataset.id)))));
  let extra_row = null;
  return { data, edit, setRow: f => (extra_row = f) };
}

// ---- pages ------------------------------------------------------------------
PAGES.dashboard = async () => {
  const d = await api('GET', 'dashboard');
  const mx = Math.max(1, ...d.months.flatMap(m => [m.in, m.out]));
  const kpi = (l, v, cls = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${cls}">${typeof v === 'number' ? money(v) : v}</div></div>`;
  main(`<h1>${tr('لوحة التحكم', 'Dashboard')}</h1>
  <div class="grid">${kpi(tr('مشاريع نشطة', 'Active projects'), String(d.active_projects))}${kpi(tr('إجمالي قيمة العقود', 'Total contract value'), d.contract_value)}
   ${kpi(tr('إجمالي الفواتير (بدون ضريبة)', 'Invoiced (ex VAT)'), d.invoiced)}${kpi(tr('إجمالي المصروفات (بدون ضريبة)', 'Expenses (ex VAT)'), d.expenses)}
   ${kpi(tr('الربح التشغيلي', 'Operating profit'), d.invoiced - d.expenses, d.invoiced - d.expenses >= 0 ? 'ok' : 'bad')}
   ${kpi(tr('الرصيد النقدي', 'Cash balance'), d.cash, d.cash >= 0 ? 'ok' : 'bad')}
   ${kpi(tr('مستحقات على العملاء', 'Receivables'), d.receivable)}${kpi(tr('محتجزات لدى العملاء', 'Retention held by clients'), d.retention_held)}
   ${kpi(tr('مستحقات للموردين', 'Payables'), d.payable)}</div>
  <div class="duo">${markChart(d)}<div class="card"><h2>${tr('التدفق النقدي — آخر ٦ أشهر', 'Cash flow — last 6 months')} <span class="muted" style="font-weight:400">(<span class="sw in"></span> ${tr('مقبوضات', 'In')} <span class="sw out"></span> ${tr('مدفوعات', 'Out')})</span></h2>
   <div class="bars">${d.months.map(m => `<div class="m"><div class="pair"><div class="b in" style="height:${m.in / mx * 100}%" title="${money(m.in)}"></div><div class="b out" style="height:${m.out / mx * 100}%" title="${money(m.out)}"></div></div>${m.month}</div>`).join('')}</div></div></div>
  ${d.alerts.length ? `<div class="card"><h2>${tr('تنبيهات الامتثال', 'Compliance alerts')} <a href="#compliance" style="font-size:12px">${tr('عرض الكل', 'view all')}</a></h2>${alertList(d.alerts.slice(0, 5))}</div>` : ''}
  ${d.overdue.length ? `<div class="card"><h2 class="neg">${tr('فواتير متأخرة', 'Overdue invoices')}</h2><div class="tw"><table><tbody>${d.overdue.map(i => `<tr class="click" onclick="go('invoices')"><td>${esc(i.number)}</td><td>${esc(i.client_name || '')}</td><td>${esc(i.due_date)}</td><td class="n neg">${money(i.balance)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  <h2>${tr('ربحية المشاريع', 'Project profitability')}</h2>${projTable(d.projects)}`);
};
// client balances as the three bars of the Trigon mark, all to one scale: overdue, not yet due, all open balances (from the dashboard figures)
function markChart(d) {
  const r2 = x => Math.round(x * 100) / 100, overdue = r2(d.overdue.reduce((t, i) => t + i.balance, 0)), total = r2(d.receivable), rows = [
    [tr('متأخرة السداد', 'Overdue'), overdue, 'late'], [tr('لم يحن موعدها', 'Not yet due'), r2(total - overdue), ''], [tr('كل الأرصدة المفتوحة', 'All open balances'), total, '']];
  return `<div class="card markchart"><h2>${tr('ذمم العملاء', 'Client balances')}</h2>${rows.map(([l, v, c]) => `<div class="mrow ${c}" data-v="${v}"><div class="ml"><span>${l}</span><b>${money(v)}</b></div><div class="track"><div class="fill" style="width:${total > 0 ? Math.max(0, Math.min(100, v / total * 100)).toFixed(2) : 0}%"></div></div></div>`).join('')}
    <div class="muted cap">${tr('أرصدة فواتير العملاء المفتوحة، بنفس المقياس.', 'Open client invoice balances, drawn to one scale.')} <a href="#aging">${tr('أعمار الديون', 'Ageing')}</a></div></div>`;
}
const projTable = rows => `<div class="tw"><table><thead><tr><th>${tr('المشروع', 'Project')}</th><th class="n">${tr('قيمة العقد', 'Contract')}</th><th class="n">${tr('المفوتر', 'Invoiced')}</th><th class="n">${tr('التكلفة', 'Cost')}</th><th class="n">${tr('الربح', 'Profit')}</th><th class="n">%</th><th class="n">${tr('مستحق التحصيل', 'Receivable')}</th></tr></thead><tbody>
  ${rows.map(p => `<tr class="click" onclick="go('projects/${p.id}')"><td>${esc(p.code || '')} ${esc(p.name)}</td><td class="n">${money(p.contract_value)}</td><td class="n">${money(p.invoiced)}</td><td class="n">${money(p.cost)}</td><td class="n ${p.profit >= 0 ? 'pos' : 'neg'}">${money(p.profit)}</td><td class="n">${p.margin}%</td><td class="n">${money(p.receivable)}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">${tr('لا توجد مشاريع', 'No projects yet')}</td></tr>`}</tbody></table></div>`;

const partyFields = async () => [
  { k: 'type', ar: 'النوع', en: 'Type', type: 'select', options: Object.entries(PTYPE).map(([k, v]) => [k, tr(...v)]) },
  { k: 'name', ar: 'الاسم', en: 'Name', req: 1 }, { k: 'code', ar: 'اختصار العميل بالإنجليزي في رقم عرض السعر (مثل ABC)', en: 'Client code in the quotation number (e.g. ABC)' }, { k: 'trn', ar: 'الرقم الضريبي (TRN)', en: 'Tax registration no. (TRN)' },
  { k: 'phone', ar: 'الهاتف', en: 'Phone' }, { k: 'email', ar: 'البريد', en: 'Email', type: 'email' }, { k: 'address', ar: 'العنوان (مطلوب في الفاتورة الضريبية)', en: 'Address (required on tax invoices)' },
  { k: 'bank_name', ar: 'اسم البنك', en: 'Bank name' }, { k: 'iban', ar: 'رقم الآيبان IBAN', en: 'IBAN' },
  { k: 'sp_division', ar: 'قسم أوراقه على SharePoint (الرخصة، الشهادة الضريبية)', en: 'Division of its papers in SharePoint (licence, TRN certificate)', type: 'select', options: [['', tr('تلقائي: حسب مشاريعه', 'Automatic: by its projects')], ['all', tr('كل الأقسام', 'All divisions')], ...(await divisionOpts()).filter(o => o[0] !== '')] },
  { k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea', full: 1 }];
PAGES.parties = () => crud({ title: tr('العملاء والموردون', 'Clients & suppliers'), table: 'parties', fields: partyFields, extra: xl('parties'), onModal: (m, row) => row && window.docsPanel && docsPanel(m, 'party', row.id, ['admin', 'accountant', 'manager', 'division_manager'].includes(ME.role)),
  cols: [{ ar: 'الاسم', en: 'Name', k: 'name' }, { ar: 'النوع', en: 'Type', f: r => tr(...PTYPE[r.type] || ['', '']) }, { ar: 'TRN', en: 'TRN', k: 'trn' }, { ar: 'الهاتف', en: 'Phone', k: 'phone' }, { ar: 'البريد', en: 'Email', k: 'email' }] });

const partyOpts = async types => refOpts((await api('GET', 'parties')).filter(p => !types || types.includes(p.type)), p => p.name);

// TRIGON's role on a job: decides the quotation print (main contractor: the standard one; subcontractor: the brand template)
const CROLE = { main: ['مقاول رئيسي', 'Main Contractor'], sub: ['مقاول باطن', 'Subcontractor'] };
const projectFields = async () => [
  { k: 'code', ar: 'رمز المشروع', en: 'Code', def: '' }, { k: 'name', ar: 'اسم المشروع', en: 'Project name', req: 1 },
  { k: 'division_id', ar: 'القسم', en: 'Division', type: 'select', options: await divisionOpts() },
  { k: 'client_id', ar: 'العميل', en: 'Client', type: 'select', options: await partyOpts(['client']) }, { k: 'location', ar: 'الموقع', en: 'Location' },
  { k: 'emirate', ar: 'الإمارة (لإقرار الضريبة)', en: 'Emirate (for VAT return)', type: 'select', options: Object.entries(EMIRATES).map(([k, v]) => [k, tr(...v)]) },
  { k: 'contract_role', ar: 'دورنا في العقد (يُقترح لعروض الأسعار)', en: 'Our contract role (default for quotations)', type: 'select', options: [['', '—'], ...Object.entries(CROLE).map(([k, v]) => [k, tr(...v)])] },
  { k: 'contract_value', ar: 'قيمة العقد (بدون ضريبة)', en: 'Contract value (ex VAT)', type: 'number', def: 0 }, { k: 'retention_pct', ar: 'نسبة المحتجزات % (للفواتير)', en: 'Retention % (on invoices)', type: 'number', def: 0 },
  { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: ['active', 'completed', 'hold', 'cancelled'].map(k => [k, tr(...STATUS[k])]) },
  { k: 'start_date', ar: 'تاريخ البدء', en: 'Start date', type: 'date' }, { k: 'end_date', ar: 'تاريخ الانتهاء', en: 'End date', type: 'date' },
  { k: 'advance_pct', ar: 'الدفعة المقدمة % من العقد', en: 'Advance payment % of contract', type: 'number', def: 0 }, { k: 'advance_recovery_pct', ar: 'استرداد المقدمة % من كل مستخلص (فارغ = نفس النسبة)', en: 'Advance recovery % per progress invoice (empty = same %)', type: 'number', def: 0 },
  { k: 'handover_date', ar: 'تاريخ التسليم (يُستحق جزء المحتجزات)', en: 'Handover date (first retention release)', type: 'date' }, { k: 'retention_handover_pct', ar: 'نسبة المحتجزات المفرج عنها عند التسليم %', en: 'Retention released at handover %', type: 'number', def: 50 },
  { k: 'dlp_months', ar: 'فترة الصيانة (أشهر) — الباقي بعدها', en: 'Defects liability period (months) — rest after it', type: 'number', def: 12 },
  { k: 'main_contract', ar: 'العقد الرئيسي (عند العمل كمقاول باطن)', en: 'Main contract (when working as a subcontractor)', full: 1 },
  { k: 'client_contract_ref', ar: 'رقم العقد / عقد الباطن / أمر الشراء من العميل (يُطبع على الفواتير)', en: 'Contract / sub-contract / PO no. from the client (printed on invoices)', full: 1 },
  { k: 'payment_terms_days', ar: 'مدة الدفع (أيام) — تاريخ استحقاق الفواتير', en: 'Payment terms (days) — invoice due date', type: 'number' },
  { k: 'vat_basis', ar: 'أساس الضريبة في شهادات الدفع (PC)', en: 'VAT basis on payment certificates (PC)', type: 'select', options: [['gross', tr('على قيمة الأعمال قبل المحتجزات (الافتراضي)', 'On the work value before retention (default)')], ['net', tr('على الصافي بعد المحتجزات والخصومات (مثل كثير من المقاولين الرئيسيين)', 'On the net after retention and contra charges (as many main contractors)')]] },
  { k: 'site_lat', ar: 'خط العرض للموقع (لحضور الجوال)', en: 'Site latitude (phone attendance)', type: 'number' }, { k: 'site_lng', ar: 'خط الطول للموقع', en: 'Site longitude', type: 'number' },
  { k: 'site_radius', ar: 'نطاق الموقع بالمتر', en: 'Site radius (m)', type: 'number', def: 300 },
  { k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea', full: 1 }];
// Edit / delete a project from its detail page (the list opens the detail page, not the CRUD modal)
async function editProject(id) {
  const p = await api('GET', 'projects/' + id), fs = await projectFields();
  const m = modal(`<h2>${tr('تعديل', 'Edit')} — ${tr('المشروع', 'Project')}</h2><div class="f2">${fs.map(f => field(f, p[f.k] ?? f.def)).join('')}</div>
    <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button><span class="sp"></span><button class="btn bad" id="del">${tr('حذف', 'Delete')}</button></div>`);
  $('#cancel', m).onclick = closeModal;
  $('#save', m).onclick = guard(async () => {
    const body = {}; fs.forEach(f => body[f.k] = val(m, f.k));
    for (const f of fs) if (f.req && !body[f.k]) throw new Error(tr('أكمل الحقول المطلوبة', 'Fill the required fields'));
    await api('PUT', 'projects/' + id, body); closeModal(); projectDetail(id);
  });
  $('#del', m).onclick = guard(async () => {
    if (!confirmDel()) return;
    try { await api('DELETE', 'projects/' + id); }
    catch (e) { throw /invoices or expenses/.test(e.message) ? new Error(tr('لا يمكن حذف مشروع عليه فواتير أو مصروفات — غيّر حالته إلى "ملغي" بدلاً من ذلك', 'A project with invoices or expenses cannot be deleted — set its status to Cancelled instead')) : e; }
    closeModal(); go('projects');
  });
}
PAGES.projects = async id => {
  if (id) return projectDetail(+id);
  if (!seesMoney()) {                                                     // site engineer: the list without contract values or costs
    const rows = await api('GET', 'projects');
    main(`<h1>${tr('المشاريع', 'Projects')}</h1><div class="tw"><table><thead><tr><th>${tr('الرمز', 'Code')}</th><th>${tr('المشروع', 'Project')}</th><th>${tr('الموقع', 'Location')}</th><th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
      ${rows.map(p => `<tr class="click" onclick="go('projects/${p.id}')"><td>${esc(p.code || '')}</td><td>${esc(p.name)}</td><td>${esc(p.location || '')}</td><td>${tag(p.status)}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">${tr('لا توجد مشاريع', 'No projects yet')}</td></tr>`}</tbody></table></div>`);
    return;
  }
  const [rows, divs] = await Promise.all([api('GET', 'project-summary'), api('GET', 'divisions').catch(() => [])]);
  const c = await crud({ title: tr('المشاريع', 'Projects'), table: 'projects', load: async () => rows, extra: xl('projects'),
    fields: projectFields,
    cols: [{ ar: 'الرمز', en: 'Code', k: 'code' }, { ar: 'المشروع', en: 'Project', k: 'name' }, { ar: 'القسم', en: 'Division', f: r => esc(divisionName(divs, r.division_id)) }, { ar: 'الحالة', en: 'Status', f: r => tag(r.status) },
      { ar: 'قيمة العقد', en: 'Contract', n: 1, f: r => money(r.contract_value) }, { ar: 'المفوتر', en: 'Invoiced', n: 1, f: r => money(r.invoiced) },
      { ar: 'التكلفة', en: 'Cost', n: 1, f: r => money(r.cost) }, { ar: 'الربح', en: 'Profit', n: 1, f: r => `<span class="${r.profit >= 0 ? 'pos' : 'neg'}">${money(r.profit)}</span>` }] });
  c.setRow(id => go('projects/' + id));
};
// ---- site diary: one entry per site per day (weather, manpower, work done, issues) ----
PAGES.sitediary = async () => {
  const [rows, projects] = await Promise.all([api('GET', 'site_reports'), api('GET', 'projects')]);
  const pname = id => { const p = projects.find(x => x.id === id); return p ? `${p.code || ''} ${p.name}` : ''; };
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  await crud({ title: tr('يومية الموقع', 'Site diary'), table: 'site_reports', load: async () => rows, noAdd: !['admin', 'accountant', 'manager', 'division_manager', ...SITER].includes(ME.role),
    intro: `<p class="muted">${tr('سجل يومي لكل موقع: الطقس، عدد العمال، الأعمال المنجزة، والعوائق. يُطبع بترويسة الشركة.', 'A daily record per site: weather, manpower, work done and issues. Prints on the letterhead.')}</p>`,
    fields: async () => [{ k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', req: 1, options: refOpts(projects.filter(p => p.status === 'active'), p => `${p.code || ''} ${p.name}`, false) },
      { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date', def: today() }, { k: 'weather', ar: 'الطقس', en: 'Weather' }, { k: 'labour_count', ar: 'عدد العمال', en: 'Manpower', type: 'number', def: 0 },
      { k: 'work_done', ar: 'الأعمال المنجزة', en: 'Work done', type: 'textarea', full: 1 }, { k: 'issues', ar: 'العوائق والملاحظات', en: 'Issues / delays', type: 'textarea', full: 1 }, { k: 'notes', ar: 'ملاحظات أخرى', en: 'Other notes', type: 'textarea', full: 1 }],
    cols: [{ ar: 'التاريخ', en: 'Date', k: 'date' }, { ar: 'المشروع', en: 'Project', f: r => esc(pname(r.project_id)) }, { ar: 'الطقس', en: 'Weather', k: 'weather' }, { ar: 'العمال', en: 'Manpower', n: 1, k: 'labour_count' },
      { ar: 'الأعمال المنجزة', en: 'Work done', k: 'work_done' }, { ar: 'العوائق', en: 'Issues', f: r => `<span class="neg">${esc(r.issues || '')}</span>` }] });
};
// site view of a project: progress on the BOQ (no rates or values), the site diary and documents
async function siteProjectDetail(id) {
  const [p, boq, reps] = await Promise.all([api('GET', 'projects/' + id), api('GET', 'boq_items?project_id=' + id).catch(() => []), api('GET', 'site_reports?project_id=' + id).catch(() => [])]);
  if (!p) return go('projects');
  const edit = ME.role === 'site_engineer';
  main(`<div class="bar"><button class="btn sec" onclick="go('projects')">←</button><h1 style="margin:0">${esc(p.code || '')} ${esc(p.name)} ${tag(p.status)}</h1></div>
    <h2>${tr('نسبة الإنجاز حسب البند', 'Progress by BOQ item')}</h2><div class="tw"><table><thead><tr><th>${tr('الوصف', 'Description')}</th><th>${tr('الوحدة', 'Unit')}</th><th class="n">${tr('الكمية', 'Qty')}</th><th class="n">${tr('إنجاز %', 'Done %')}</th></tr></thead><tbody>
    ${boq.map(i => `<tr><td>${esc(i.section ? i.section + ' — ' : '')}${esc(i.description)}</td><td>${esc(i.unit)}</td><td class="n">${money(i.qty)}</td><td class="n">${edit ? `<input type="number" min="0" max="100" step="any" style="width:80px" data-done="${i.id}" value="${i.done_pct}">` : i.done_pct + '%'}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">—</td></tr>`}</tbody></table></div>
    <h2 style="margin-top:16px">${tr('يومية الموقع', 'Site diary')}</h2><div class="tw"><table><tbody>${reps.slice(0, 10).map(r => `<tr><td>${esc(r.date)}</td><td class="n">${r.labour_count}</td><td>${esc(r.work_done || '')}</td><td class="neg">${esc(r.issues || '')}</td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div>
    <div class="card" id="pdocs" style="margin-top:16px"></div>`);
  document.querySelectorAll('[data-done]').forEach(x => x.onchange = guard(async () => { await api('PUT', 'boq_items/' + x.dataset.done, { done_pct: +x.value }); x.style.background = '#E9E7E1'; }));
  if (window.docsPanel) docsPanel($('#pdocs'), 'project', id, edit);
}
async function projectDetail(id) {
  if (!seesMoney()) return siteProjectDetail(id);
  const [rows, inv, bills, boq, vars] = await Promise.all([api('GET', 'project-summary'), api('GET', 'invoices'), api('GET', 'bills').catch(() => []), api('GET', 'boq_items?project_id=' + id), api('GET', 'variations?project_id=' + id)]);
  const p = rows.find(r => r.id === id); if (!p) return go('projects');
  const mine = inv.filter(i => i.project_id === id), bl = bills.filter(b => b.project_id === id);
  const kpi = (l, v, c = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${money(v)}</div></div>`;
  main(`<div class="bar"><button class="btn sec" onclick="go('projects')">←</button><h1 style="margin:0">${esc(p.code || '')} ${esc(p.name)} ${tag(p.status)}</h1><span class="sp"></span>
    ${['admin', 'accountant', 'manager', 'division_manager'].includes(ME.role) ? `<button class="btn sec" onclick="editProject(${id})">${tr('تعديل', 'Edit')}</button>` : ''}<button class="btn sec" onclick="progressInvoice(${id})">${tr('فاتورة إنجاز من الجدول', 'Progress invoice from BOQ')}</button><button class="btn sec" onclick="newInvoiceFor(${id})">+ ${tr('فاتورة', 'Invoice')}</button><button class="btn sec" onclick="newBillFor(${id})">+ ${tr('مصروف', 'Expense')}</button></div>
    <div class="grid">${kpi(tr('قيمة العقد', 'Contract value'), p.contract_value)}${kpi(tr('أوامر التغيير المعتمدة', 'Approved variations'), p.variations)}${kpi(tr('القيمة المعدّلة', 'Revised value'), p.revised_value)}${kpi(tr('المفوتر', 'Invoiced'), p.invoiced)}${kpi(tr('نسبة الفوترة', 'Billed %'), p.billed_pct).replace(money(p.billed_pct), p.billed_pct + '%')}
    ${kpi(tr('المحصّل', 'Collected'), p.collected, 'ok')}${kpi(tr('مستحق التحصيل', 'Receivable'), p.receivable, 'warn')}${kpi(tr('التكلفة', 'Cost'), p.cost)}
    ${kpi(tr('الربح', 'Profit'), p.profit, p.profit >= 0 ? 'ok' : 'bad')}${kpi(tr('هامش الربح', 'Margin'), p.margin).replace(money(p.margin), p.margin + '%')}</div>
    <div class="bar" style="margin-top:6px"><h2 style="margin:0">${tr('جدول الكميات (BOQ) ونسبة الإنجاز', 'Bill of quantities (BOQ) & progress')}</h2><span class="sp"></span><button class="btn sm" onclick="boqModal(${id})">+ ${tr('بند', 'Item')}</button></div>
    <div class="tw"><table><thead><tr><th>${tr('الوصف', 'Description')}</th><th>${tr('الوحدة', 'Unit')}</th><th class="n">${tr('الكمية', 'Qty')}</th><th class="n">${tr('السعر', 'Rate')}</th><th class="n">${tr('القيمة', 'Value')}</th><th class="n">${tr('تكلفة مقدّرة', 'Budget cost')}</th><th class="n">${tr('إنجاز %', 'Done %')}</th><th class="n">${tr('مفوتر %', 'Billed %')}</th></tr></thead><tbody>
    ${boq.map(i => `<tr class="click" onclick="boqModal(${id},${i.id})"><td>${esc(i.section ? i.section + ' — ' : '')}${esc(i.description)}</td><td>${esc(i.unit)}</td><td class="n">${money(i.qty)}</td><td class="n">${money(i.rate)}</td><td class="n">${money(i.qty * i.rate)}</td><td class="n">${money(i.qty * i.cost_rate)}</td><td class="n">${i.done_pct}%</td><td class="n">${i.billed_pct}%</td></tr>`).join('') || `<tr><td colspan="8" class="muted">${tr('لا توجد بنود — تُنسخ تلقائياً من عرض السعر عند التحويل لمشروع', 'No items — copied automatically from the quote when converted to a project')}</td></tr>`}</tbody>
    <tfoot><tr><td colspan="4"><b>${tr('الإجمالي', 'Total')}</b></td><td class="n"><b>${money(p.boq_value)}</b></td><td class="n"><b>${money(p.boq_budget_cost)}</b></td><td class="n"><b>${p.boq_progress}%</b></td><td></td></tr></tfoot></table></div>
    <p class="muted">${tr('الميزانية مقابل الفعلي', 'Budget vs actual')}: ${tr('التكلفة المقدّرة', 'budget cost')} ${money(p.boq_budget_cost)} — ${tr('التكلفة الفعلية', 'actual cost')} ${money(p.cost)} — <b class="${p.cost <= p.boq_budget_cost ? 'pos' : 'neg'}">${money(p.boq_budget_cost - p.cost)}</b></p>
    <div class="bar" style="margin-top:6px"><h2 style="margin:0">${tr('أوامر التغيير (Variations)', 'Variation orders')}</h2><span class="sp"></span><button class="btn sm" onclick="varModal(${id})">+ ${tr('أمر تغيير', 'Variation')}</button></div>
    <div class="tw"><table><tbody>${vars.map(v => `<tr class="click" onclick="varModal(${id},${v.id})"><td>${esc(v.number || '')}</td><td>${esc(v.date || '')}</td><td>${esc(v.description || '')}</td><td class="n">${money(v.amount)}</td><td>${tag(v.status)}</td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div>
    <div class="card" style="margin-top:16px"><h2>${tr('التكلفة حسب البند', 'Cost by category')}</h2><div class="tw"><table><tbody>${Object.entries(p.cost_by_category).map(([k, v]) => `<tr><td>${tr(...(CATS[k] || (k === 'payroll' ? ['رواتب', 'Payroll'] : k === 'eos' ? ['مخصص نهاية الخدمة', 'End-of-service provision'] : [k, k])))}</td><td class="n">${money(v)}</td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div></div>
    <h2>${tr('الفواتير', 'Invoices')}</h2><div class="tw"><table><tbody>${mine.map(i => `<tr class="click" onclick="openInvoice(${i.id})"><td>${esc(i.number)}</td><td>${esc(i.date)}</td><td class="n">${money(i.total)}</td><td class="n">${money(i.balance)}</td><td>${tag(i.status)}</td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div>
    <div id="ppricing"></div><div class="card" id="pdocs" style="margin-top:16px"></div>
    <h2 style="margin-top:16px">${tr('المصروفات', 'Expenses')}</h2><div class="tw"><table><tbody>${bl.map(b => `<tr class="click" onclick="openBill(${b.id})"><td>${esc(b.date)}</td><td>${esc(b.party_name || '')}</td><td>${esc(b.description || '')}</td><td>${tr(...(CATS[b.category] || [b.category, b.category]))}</td><td class="n">${money(b.amount)}</td></tr>`).join('') || `<tr><td class="muted">—</td></tr>`}</tbody></table></div>`);
  if (window.docsPanel) docsPanel($('#pdocs'), 'project', id, ['admin', 'accountant', 'manager', 'division_manager'].includes(ME.role));
  if (window.m365PricingLine) m365PricingLine($('#ppricing'), 'projects', id).catch(() => {});
}

// ---- documents (quotes & invoices) ------------------------------------------
function itemsEditor(items, boq = false) {                              // boq (quotations): a section per line and a 'provisional' tick (listed apart, outside the total)
  const row = (i = {}) => `<tr>${boq ? `<td style="width:130px"><input data-k="section" list="secs" placeholder="${tr('القسم', 'Section')}" value="${esc(i.section || '')}"></td>` : ''}<td><input data-k="description" placeholder="${tr('الوصف', 'Description')}" value="${esc(i.description || '')}"></td><td style="width:70px"><input data-k="unit" placeholder="${tr('الوحدة', 'Unit')}" value="${esc(i.unit || '')}"></td>
    <td style="width:90px"><input data-k="qty" type="number" step="any" inputmode="decimal" placeholder="${tr('الكمية', 'Qty')}" value="${i.qty ?? 1}"></td><td style="width:110px"><input data-k="rate" type="number" step="any" inputmode="decimal" placeholder="${tr('السعر', 'Rate')}" value="${i.rate ?? 0}"></td>
    <td style="width:105px"><select data-k="vat">${Object.entries(VATC).map(([k, v]) => `<option value="${k}" ${(i.vat || 'std') === k ? 'selected' : ''}>${tr(...v)}</option>`).join('')}</select></td>${boq ? `<td style="width:60px;text-align:center"><input data-k="provisional" type="checkbox" style="width:auto" title="${tr('بند احتياطي: يُدفع فقط إذا نُفّذ، ولا يدخل في الإجمالي', 'Provisional: payable only if executed, not in the total')}" ${i.provisional ? 'checked' : ''}></td>` : ''}<td class="n" style="width:110px" data-amt></td><td style="width:30px"><button type="button" class="x">×</button></td></tr>`;
  return { html: `<div class="tw items docitems"><table><thead><tr>${boq ? `<th>${tr('القسم', 'Section')}</th>` : ''}<th>${tr('الوصف', 'Description')}</th><th>${tr('الوحدة', 'Unit')}</th><th>${tr('الكمية', 'Qty')}</th><th>${tr('السعر', 'Rate')}</th><th>${tr('الضريبة', 'VAT')}</th>${boq ? `<th>${tr('احتياطي', 'Prov.')}</th>` : ''}<th class="n">${tr('المبلغ', 'Amount')}</th><th></th></tr></thead><tbody id="items">${(items.length ? items : [{}]).map(row).join('')}</tbody></table></div>${boq ? `<datalist id="secs">${[...new Set(items.map(i => i.section).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}
    <button type="button" class="btn sec sm" id="addrow" style="margin-top:6px">+ ${tr('بند', 'Line')}</button>`, row };
}
function bindDoc(m, rowFn, vatEl, retEl) {
  const calc = () => {
    let sub = 0, prov = 0, std = 0; const isProv = tr_ => !!$('[data-k=provisional]', tr_)?.checked;            // provisional lines (quotations): outside the total
    m.querySelectorAll('#items tr').forEach(tr_ => {
      const a = (+$('[data-k=qty]', tr_).value || 0) * (+$('[data-k=rate]', tr_).value || 0); $('[data-amt]', tr_).textContent = money(a);
      if (isProv(tr_)) { prov += a; return; }
      sub += a; if ($('[data-k=vat]', tr_).value === 'std') std += a;
    });
    const vat = std * (+val(m, 'vat_pct') || 0) / 100, ret = retEl ? sub * (+val(m, 'retention_pct') || 0) / 100 : 0;
    $('#tot', m).innerHTML = `<div><span>${tr('الإجمالي قبل الضريبة', 'Subtotal')}</span><span>${money(sub)}</span></div><div><span>${tr('ضريبة القيمة المضافة', 'VAT')}</span><span>${money(vat)}</span></div>
      <div class="t"><span>${tr('الإجمالي', 'Total')}</span><span>${money(sub + vat)}</span></div>${retEl ? `<div class="muted"><span>${tr('محتجزات', 'Retention')}</span><span>${money(ret)}</span></div>` : ''}${prov ? `<div class="muted"><span>${tr('بنود احتياطية (خارج الإجمالي)', 'Provisional items (not in the total)')}</span><span>${money(prov)}</span></div>` : ''}`;
  };
  m.addEventListener('input', calc); m.addEventListener('change', calc);
  m.addEventListener('click', e => { if (e.target.classList.contains('x')) { e.target.closest('tr').remove(); calc(); } });
  $('#addrow', m).onclick = () => { $('#items', m).insertAdjacentHTML('beforeend', rowFn()); calc(); };
  calc();
}
const readItems = m => [...m.querySelectorAll('#items tr')].map(r => ({ description: $('[data-k=description]', r).value, unit: $('[data-k=unit]', r).value, qty: +$('[data-k=qty]', r).value || 0, rate: +$('[data-k=rate]', r).value || 0, vat: $('[data-k=vat]', r).value,
  ...($('[data-k=section]', r) ? { section: $('[data-k=section]', r).value.trim(), ...($('[data-k=provisional]', r).checked ? { provisional: true } : {}) } : {}) })).filter(i => i.description || i.rate);

async function docModal(kind, row, preset = {}) {
  const DM = kind === 'quotes' && ME.role === 'division_manager';          // prepares drafts of their division; the administrator sends and awards
  const isQ = kind === 'quotes', e = itemsEditor(row?.items || (!row && Array.isArray(preset.items) ? preset.items : []), isQ);   // a draft's lines (assistant)
  const parties = await api('GET', 'parties'), projects = isQ ? [] : await api('GET', 'projects');
  const r = row || { date: today(), vat_pct: S.vat_registered === '0' ? 0 : S.vat_pct || 5, retention_pct: 0, validity_days: 30, status: 'draft', terms: S.terms, ...(isQ ? { contract_role: 'main', division_id: typeof divSel === 'function' ? divSel() : '' } : {}), ...preset };   // a new quote: the division chosen at the top
  const head = isQ ? [
    { k: 'number', ar: 'رقم العرض', en: 'Quote no.', def: '' }, { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date' },
    { k: 'client_id', ar: 'العميل', en: 'Client', type: 'select', options: refOpts(parties.filter(p => p.type === 'client'), p => p.name) },
    { k: 'project_name', ar: 'اسم المشروع', en: 'Project name' }, { k: 'division_id', ar: 'القسم', en: 'Division', type: 'select', options: await divisionOpts() }, { k: 'validity_days', ar: 'صلاحية العرض (يوم)', en: 'Validity (days)', type: 'number' },
    { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: ['draft', 'sent', 'accepted', 'rejected'].map(k => [k, tr(...STATUS[k])]) }, { k: 'vat_pct', ar: 'نسبة الضريبة %', en: 'VAT %', type: 'number' },
    { k: 'contract_role', ar: 'دورنا في العقد (يحدد شكل الطباعة)', en: 'Contract role (sets the print layout)', type: 'select', req: 1, options: Object.entries(CROLE).map(([k, v]) => [k, tr(...v)]) },
    { k: 'attention', ar: 'عناية (اسم الشخص)', en: 'Attention (person)' }, { k: 'location', ar: 'موقع المشروع', en: 'Project location' }, { k: 'plot_no', ar: 'رقم القطعة', en: 'Plot no.' }, { k: 'noc_ref', ar: 'مرجع شهادة عدم الممانعة (NOC)', en: 'NOC reference' },
    { k: 'scope', ar: 'نطاق العمل (يظهر في الغلاف)', en: 'Scope of work (on the cover)' }, { k: 'contract_basis', ar: 'أساس العقد (مثل: إعادة قياس)', en: 'Contract basis (e.g. re-measurable)' },
    { k: 'materials', ar: 'المواد (مقاول باطن، مثل: توريد من المقاول الرئيسي)', en: 'Materials (subcontractor, e.g. free issue by Main Contractor)' },
    { k: 'cover_title', ar: 'عنوان الغلاف: «Quotation for …» (مقاول باطن؛ فارغ = نطاق العمل)', en: 'Cover title: "Quotation for …" (subcontractor; empty = scope)' },
    { k: 'cover_subtitle', ar: 'سطر تحت العنوان (مقاول باطن؛ فارغ = المشروع)', en: 'Line under the title (subcontractor; empty = project)' }
  ].filter(f => !DM || !['division_id', 'status'].includes(f.k)) : [
    { k: 'number', ar: 'رقم الفاتورة', en: 'Invoice no.' }, { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date' },
    { k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', options: refOpts(projects, p => `${p.code || ''} ${p.name}`, false) },
    { k: 'due_date', ar: 'تاريخ الاستحقاق', en: 'Due date', type: 'date' }, { k: 'vat_pct', ar: 'نسبة الضريبة %', en: 'VAT %', type: 'number' }, { k: 'retention_pct', ar: 'نسبة المحتجزات %', en: 'Retention %', type: 'number' },
    { k: 'client_ref', ar: 'مرجع العميل (أمر شراء / PC)', en: 'Client reference (PO / PC no.)' }];
  const isCN = r.kind === 'credit_note', dead = !!r.voided, W = {
    customer_trn_missing: tr('العميل بدون رقم ضريبي (TRN) — مطلوب في الفاتورة الضريبية للشركات', 'Client has no TRN — required on tax invoices to VAT-registered businesses'),
    customer_address_missing: tr('عنوان العميل غير مسجّل — مطلوب في الفاتورة الضريبية', 'Client address missing — required on tax invoices') };
  const m = modal(`<h2>${isQ ? tr('عرض سعر', 'Quotation') : isCN ? tr('إشعار دائن', 'Credit note') : S.vat_registered === '0' ? tr('فاتورة', 'Invoice') : tr('فاتورة ضريبية', 'Tax invoice')} ${esc(r.number || '')} ${dead ? tag('void') : ''}</h2>
    ${dead ? `<p class="err">${tr('ملغاة', 'Voided')}: ${esc(r.void_reason || '')}</p>` : ''}
    ${isQ && r.accepted_at ? `<p class="ok">${MK.ok}${tr('قبله العميل إلكترونياً', 'Accepted online by the client')}: <b>${esc(r.accepted_by)}</b> — ${esc(r.accepted_at)}${/^data:image\/png;base64,/.test(r.signature || '') ? `<br><img src="${r.signature}" alt="" style="height:60px;background:#fff;border:1px solid #ddd">` : ''}</p>` : ''}
    ${isQ && r.rejected_at ? `<p class="err">${tr('رفضه العميل', 'Declined by the client')} — ${esc(r.rejected_at)}${r.client_comment ? `: ${esc(r.client_comment)}` : ''}</p>` : ''}${(r.warnings || []).map(w => `<p class="err" style="color:var(--warn)">${MK.warn}${W[w] || w}</p>`).join('')}<div class="f2">${head.map(f => field(f, r[f.k])).join('')}</div>
    ${e.html}<div class="totals" id="tot"></div>
    <div class="f2" style="margin-top:10px">${field({ k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea' }, r.notes)}${isQ ? field({ k: 'terms', ar: 'الشروط', en: 'Terms', type: 'textarea' }, r.terms) + field({ k: 'payment_terms', ar: 'شروط الدفع في الغلاف — دفعة في كل سطر، مثل: 25% - Upon signing of the agreement', en: 'Payment terms on the cover — one stage per line, e.g. 25% - Upon signing of the agreement', type: 'textarea' }, r.payment_terms) : ''}</div>
    <div class="acts">${dead || (DM && row && row.status !== 'draft') ? '' : `<button class="btn" id="save">${tr('حفظ', 'Save')}</button>`}
    ${row && !dead ? `<button class="btn sec" id="print">${tr('طباعة', 'Print')}</button><button class="btn sec" id="pdf">PDF</button>` : ''}${row && !dead && row.ipc ? `<button class="btn sec" id="ipc">${tr('شهادة الدفع (المستخلص)', 'Payment certificate')}</button><button class="btn sec" id="ipcpdf">${tr('المستخلص PDF', 'Certificate PDF')}</button>` : ''}
    ${row && !dead && !DM ? `<button class="btn sec" id="mail">${tr('إرسال بالإيميل', 'Email')}</button>` : ''}${row && !isQ && !isCN && !dead && row.balance > 0 && row.status === 'overdue' ? `<button class="btn sec" id="remind">${tr('تذكير بالسداد', 'Payment reminder')}</button>` : ''}
    ${row && !isQ && !isCN && !dead ? `<button class="btn sec" id="pay">${tr('تسجيل دفعة', 'Record payment')}</button><button class="btn sec" id="cn">${tr('إصدار إشعار دائن', 'Issue credit note')}</button>` : ''}
    ${row && isQ && !row.project_id ? `${DM ? '' : `<button class="btn sec" id="conv">${tr('تحويل إلى مشروع', 'Convert to project')}</button>`}<button class="btn sec" id="revise">${tr('نسخة معدّلة (‎-R)', 'Revise (-R)')}</button>` : ''}${row && isQ && !DM && !row.accepted_at && !row.rejected_at && !window.STANDALONE ? `<button class="btn sec" id="share">${ico('link')} ${tr('رابط القبول للعميل', 'Client acceptance link')}</button>` : ''}
    <button class="btn sec" id="cancel">${tr('إغلاق', 'Close')}</button><span class="sp"></span>${row && isQ && !DM ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}${row && !isQ && !dead && ME.role === 'admin' ? `<button class="btn bad" id="void">${tr('إلغاء الفاتورة', 'Void')}</button>` : ''}</div>`, true);
  if (dead) m.querySelectorAll('input,select,textarea').forEach(x => x.disabled = true);
  bindDoc(m, e.row, 1, !isQ);
  // a new quotation for a project that has a contract role takes it (until the user picks one)
  if (isQ && !row) { const pn = m.querySelector('[name="project_name"]'), cr = m.querySelector('[name="contract_role"]'); let touched = false;
    cr.addEventListener('change', () => { touched = true; });
    pn.addEventListener('change', guard(async () => { if (touched) return; const p = (await api('GET', 'projects')).find(x => (x.name || '').trim().toLowerCase() === pn.value.trim().toLowerCase() && CROLE[x.contract_role]); if (p) cr.value = p.contract_role; })); }
  // quotations: import a bill of quantities (Excel / CSV / PDF) into the lines — previewed and checked first (boqimport.js)
  if (isQ && !dead && window.boqImportDialog && !(row && row.accepted_at)) {
    $('#addrow', m).insertAdjacentHTML('afterend', ` <button type="button" class="btn sec sm" id="boqimp" style="margin-top:6px">${ico('doc')} ${tr('استيراد BOQ (Excel / PDF)', 'Import BOQ (Excel / PDF)')}</button>`);
    $('#boqimp', m).onclick = guard(async () => {
      const r = await boqImportDialog(); if (!r || !r.items.length) return;
      const has = [...m.querySelectorAll('#items tr')].some(t => $('[data-k=description]', t).value.trim());
      if (r.mode === 'replace' && has && !confirm(tr('استبدال كل الأسطر الحالية بأسطر الملف؟', 'Replace all the current lines with the lines from the file?'))) return;
      if (r.mode === 'replace' || !has) $('#items', m).innerHTML = '';
      $('#items', m).insertAdjacentHTML('beforeend', r.items.map(i => e.row({ ...i, vat: 'std' })).join(''));
      m.dispatchEvent(new Event('input', { bubbles: true }));                        // the totals
      toast(`${r.items.length} ${tr('بند أُضيف — راجعها ثم احفظ', 'line(s) added — check them, then save')}`);
    });
  }
  if (row && row.pc_id) {                                                 // issued from a main contractor's PC: the PC is the source — totals as certified
    m.querySelectorAll('#items input,#items select,[name=vat_pct],[name=retention_pct],[name=project_id]').forEach(x => x.disabled = true); m.querySelectorAll('#items .x,#addrow').forEach(x => x.remove());
    const drawTot = () => $('#tot', m).innerHTML = `<div><span>${tr('الإجمالي قبل الضريبة', 'Subtotal')}</span><span>${money(row.subtotal)}</span></div><div><span>${tr('ضريبة القيمة المضافة', 'VAT')}${row.vat_basis === 'net' ? ` <span class="muted">(${tr('على', 'on')} ${money(row.std_total)})</span>` : ''}</span><span>${money(row.vat)}</span></div>
      <div class="t"><span>${tr('الإجمالي', 'Total')}</span><span>${money(row.total)}</span></div><div class="muted"><span>${tr('محتجزات', 'Retention')}</span><span>${money(row.retention)}</span></div><div class="t"><span>${tr('المستحق الآن', 'Due now')}</span><span>${money(row.due_now)}</span></div>`;
    drawTot(); m.addEventListener('input', drawTot);                    // after bindDoc's own listener: keep the certified totals
    $('#tot', m).insertAdjacentHTML('afterend', `<p class="muted">${tr('صدرت من شهادة دفع المقاول الرئيسي — البنود والمبالغ تُعدَّل من الـ PC (ألغِ الفاتورة لتعديله).', 'Issued from the main contractor\'s payment certificate — lines and amounts come from the PC (void the invoice to change it).')}</p>`);
  }
  $('#cancel', m).onclick = closeModal;
  if (DM) $('.acts', m).insertAdjacentHTML('beforebegin', `<p class="muted">${row && row.status !== 'draft' ? tr('أُرسل هذا العرض. لتعديله اعمل نسخة معدّلة (‎-R).', 'This quotation was sent. To change it, make a revision (-R).') : tr('يُحفظ كمسودة في قسمك، والمدير يرسله للعميل.', 'Saved as a draft of your division; the administrator sends it to the client.')}</p>`);
  if ($('#save', m)) $('#save', m).onclick = guard(async () => {
    const body = { items: readItems(m) }; head.forEach(f => body[f.k] = val(m, f.k)); body.notes = val(m, 'notes'); if (isQ) { body.terms = val(m, 'terms'); body.payment_terms = val(m, 'payment_terms'); }
    if (row && row.pc_id) { body.items = row.items; body.vat_pct = row.vat_pct; body.retention_pct = row.retention_pct; body.project_id = row.project_id; }
    if (!isQ && !body.project_id) throw new Error(tr('اختر المشروع', 'Select a project'));
    if (!row) body.number = body.number || undefined;
    row ? await api('PUT', `${kind}/${row.id}`, body) : await api('POST', kind, body);
    closeModal(); render();
  });
  if (row) {
    if (window.m365DocPanel) m365DocPanel(m, kind, row.id).catch(() => {});   // SharePoint copy / Outlook (quotations, invoices)
    if ($('#print', m)) { $('#print', m).onclick = () => printDoc(kind, row); $('#pdf', m).onclick = () => pdfDoc(kind, row); }
    if ($('#ipc', m)) { $('#ipc', m).onclick = () => printDoc('ipc', row); $('#ipcpdf', m).onclick = () => pdfDoc('ipc', row); }
    if ($('#del', m)) $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', `${kind}/${row.id}`); closeModal(); render(); } });
    const sendMailTo = (reminder) => guard(async () => {
      const to = prompt(tr('أرسل إلى البريد:', 'Send to email:'), row.client_email || ''); if (!to) return;
      if (window.STANDALONE) { const sub = `${isQ ? 'Quotation' : 'Invoice'} ${row.number} — ${S.company_name || ''}`, txt = `${reminder ? 'Payment reminder — ' : ''}${sub}\nTotal: ${S.currency || 'AED'} ${money(row.total)}${reminder ? `\nOutstanding: ${money(row.balance)}` : ''}\n\n${S.company_name || ''}`; return standaloneMail(to, sub, txt); }
      await api('POST', `${kind}/${row.id}/email`, { to, reminder }); toast(tr('تم الإرسال', 'Email sent'));
    });
    if ($('#mail', m)) $('#mail', m).onclick = sendMailTo(false);
    if ($('#remind', m)) $('#remind', m).onclick = sendMailTo(true);
    if ($('#void', m)) $('#void', m).onclick = guard(async () => {
      const reason = prompt(tr('سبب الإلغاء (إلزامي — لا يمكن حذف الفاتورة الضريبية):', 'Reason for voiding (required — tax invoices cannot be deleted):'));
      if (reason) { await api('POST', `invoices/${row.id}/void`, { reason }); closeModal(); render(); }
    });
    if ($('#cn', m)) $('#cn', m).onclick = guard(async () => {
      const reason = prompt(tr('سبب الإشعار الدائن:', 'Reason for credit note:'));
      if (reason === null) return;
      const r2 = await api('POST', `invoices/${row.id}/credit-note`, { reason }); closeModal(); docModal('invoices', await api('GET', 'invoices/' + r2.id));
    });
    if ($('#pay', m)) $('#pay', m).onclick = () => paymentModal({ kind: 'in', invoice_id: row.id, amount: row.balance });
    if ($('#revise', m)) $('#revise', m).onclick = guard(async () => { const v = await api('POST', `quotes/${row.id}/revise`); closeModal(); render(); toast(`${tr('أُنشئت مسودة', 'Draft created')}: ${v.number}`); });
    if ($('#conv', m)) $('#conv', m).onclick = guard(async () => { const r2 = await api('POST', `quotes/${row.id}/convert`); closeModal(); go('projects/' + r2.project_id); });
    if ($('#share', m)) $('#share', m).onclick = guard(async () => {
      const s = await api('POST', `quotes/${row.id}/share`, {}), link = location.origin + s.path;
      const m2 = modal(`<h2>${tr('رابط القبول للعميل', 'Client acceptance link')}</h2><p class="muted">${tr('يفتح العميل الرابط دون تسجيل دخول، يراجع العرض، ثم يقبله بالاسم والتوقيع أو يرفضه بملاحظة. يصلك تنبيه فوراً.', 'The client opens the link without signing in, reviews the quotation, then accepts with name and signature or declines with a comment. You are notified right away.')}</p>
        <input id="lnk" dir="ltr" readonly value="${esc(link)}" onclick="this.select()"><div class="acts"><button class="btn" id="cp">${tr('نسخ', 'Copy')}</button><button class="btn sec" id="em">${ico('mail')} ${tr('إرسال بالبريد مع العرض', 'Email with the quotation')}</button><a class="btn sec" target="_blank" href="${esc(link)}">${tr('معاينة', 'Preview')}</a><button class="btn sec" id="cl">${tr('إغلاق', 'Close')}</button></div>`);
      $('#cp', m2).onclick = guard(async () => { await navigator.clipboard.writeText(link); toast(tr('تم النسخ', 'Copied')); });
      $('#em', m2).onclick = guard(async () => { const to = prompt(tr('أرسل إلى البريد:', 'Send to email:'), row.client_email || ''); if (!to) return; await api('POST', `quotes/${row.id}/email`, { to, message: `To accept this quotation online, open: ${link}\nلقبول العرض إلكترونياً افتح الرابط أعلاه.` }); toast(tr('تم الإرسال', 'Email sent')); });
      $('#cl', m2).onclick = closeModal;
    });
  }
}
window.openInvoice = guard(async id => docModal('invoices', await api('GET', 'invoices/' + id)));
window.newInvoiceFor = guard(async pid => docModal('invoices', null, { project_id: pid }));

// Claude connector (MCP): the address to add in Claude, and the connections made with it (own; an administrator sees all) to disconnect
async function mcpCard(el) {
  const d = await api('GET', 'mcp/connections');
  if (!d.enabled || (!d.allowed && !d.connections.length)) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="card"><h2>${tr('ربط Claude (Connector)', 'Claude connector')}</h2>
    ${d.allowed ? `<p class="muted">${tr('في Claude: الإعدادات ← Connectors ← Add custom connector، والصق هذا العنوان، ثم وافق هنا وأنت مسجّل الدخول. Claude يعمل بصلاحياتك، وكل تعديل يُسجَّل في سجل التدقيق «[via Claude]».', 'In Claude: Settings → Connectors → Add custom connector, paste this address, then approve here while signed in. Claude works with your permissions; every change is in the audit log as "[via Claude]".')}</p>
      <div class="f"><input readonly value="${esc(d.url)}" onclick="this.select()"></div>` : ''}
    ${d.connections.length ? `<div class="tw"><table><thead><tr><th>${tr('المستخدم', 'User')}</th><th>${tr('التطبيق', 'App')}</th><th>${tr('منذ', 'Since')}</th><th>${tr('آخر استخدام', 'Last used')}</th><th></th></tr></thead><tbody>
      ${d.connections.map(c => `<tr><td>${esc(c.username)}</td><td>${esc(c.client_name || 'Claude')}</td><td>${esc(String(c.created || '').slice(0, 10))}</td><td>${esc(String(c.last_used || '').slice(0, 16).replace('T', ' '))}</td><td><button class="btn bad sm" data-mcpx="${c.id}">${tr('فصل', 'Disconnect')}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="muted">${tr('لا يوجد ربط بعد.', 'Not connected yet.')}</p>`}</div>`;
  el.querySelectorAll('[data-mcpx]').forEach(b => b.onclick = guard(async () => { if (!confirm(tr('فصل Claude عن هذا الحساب؟', 'Disconnect Claude from this account?'))) return; await api('DELETE', 'mcp/connections/' + b.dataset.mcpx); mcpCard(el); }));
}

async function docPage(kind, roleFilter = '') {
  const isQ = kind === 'quotes', all = await api('GET', kind), rows = isQ && roleFilter ? all.filter(r => (r.contract_role || 'main') === roleFilter) : all;
  main(`<div class="bar"><h1>${isQ ? tr('عروض الأسعار', 'Quotations') : tr('فواتير العملاء', 'Sales invoices')}</h1><span class="sp"></span>${isQ ? `<select id="crole" style="width:auto" aria-label="${tr('دورنا في العقد', 'Contract role')}"><option value="">${tr('كل الأدوار', 'All roles')}</option>${Object.entries(CROLE).map(([k, v]) => `<option value="${k}" ${roleFilter === k ? 'selected' : ''}>${tr(...v)}</option>`).join('')}</select>` : xl('invoices')}<button class="btn" id="add">+ ${tr('جديد', 'New')}</button></div>
  <div class="tw"><table><thead><tr><th>${tr('الرقم', 'No.')}</th><th>${tr('التاريخ', 'Date')}</th><th>${tr('العميل', 'Client')}</th><th>${isQ ? tr('المشروع', 'Project') : tr('المشروع', 'Project')}</th>${isQ ? `<th>${tr('دورنا', 'Role')}</th>` : ''}
   <th class="n">${tr('الإجمالي', 'Total')}</th>${isQ ? '' : `<th class="n">${tr('الرصيد', 'Balance')}</th>`}<th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
   ${rows.map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.number)}</td><td>${esc(r.date)}</td><td>${esc(r.client_name || '')}</td><td>${esc((isQ ? r.project_name : r.project_name) || '')}</td>${isQ ? `<td>${tr(...CROLE[r.contract_role === 'sub' ? 'sub' : 'main'])}</td>` : ''}<td class="n">${money(r.total)}</td>${isQ ? '' : `<td class="n">${money(r.balance + r.retention_open)}</td>`}<td>${tag(r.status)}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">${tr('لا توجد بيانات', 'No records yet')}</td></tr>`}</tbody></table></div>`);
  $('#add').onclick = guard(() => docModal(kind, null));
  if (isQ) $('#crole').onchange = guard(() => docPage(kind, $('#crole').value));
  document.querySelectorAll('tr.click').forEach(t => t.onclick = guard(() => docModal(kind, rows.find(r => r.id === +t.dataset.id))));
}
PAGES.quotes = () => docPage('quotes');

// ---- Claude proposals: money entries, deletions and actions Claude prepared through the connector. Nothing has run until the user
// approves here; then every step runs in order through the user's own sign-in and the ERP's checks (it stops at the first refusal).
const PROP_ST = { pending: ['بانتظار موافقتك', 'Waiting for your approval'], applied: ['نُفّذ', 'Applied'], failed: ['توقف عند خطأ', 'Stopped at an error'], rejected: ['مرفوض', 'Rejected'] };
const PROP_M = { POST: ['إضافة', 'Create'], PUT: ['تعديل', 'Change'], DELETE: ['حذف', 'Delete'] };
PAGES.claude = async (id) => {
  const rows = await api('GET', 'mcp/proposals');
  main(`<div class="bar"><h1>${tr('مقترحات Claude', 'Claude proposals')}</h1></div>
    <p class="muted">${tr('ما يجهزه Claude من قيود مالية أو حذف أو إجراءات لا يُنفّذ إلا بعد موافقتك هنا، ويُنفّذ بصلاحياتك وبكل تحققات النظام، ويُسجّل في سجل التدقيق.', 'Money entries, deletions and actions Claude prepares run only after you approve them here, with your permissions and every check of the system, and are kept in the audit log.')}</p>
    <div class="tw"><table><thead><tr><th>#</th><th>${tr('التاريخ', 'Date')}</th><th>${tr('الملخص', 'Summary')}</th><th>${tr('الخطوات', 'Steps')}</th><th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
    ${rows.map(r => `<tr class="click" data-id="${r.id}"><td>${r.id}</td><td>${esc(String(r.created).slice(0, 16).replace('T', ' '))}</td><td>${esc(r.summary.split('\n')[0].slice(0, 140))}</td><td>${r.steps.length}</td><td>${tr(...(PROP_ST[r.status] || [r.status, r.status]))}</td></tr>`).join('') || `<tr><td colspan="5" class="muted">${tr('لا توجد مقترحات', 'No proposals yet')}</td></tr>`}</tbody></table></div>`);
  document.querySelectorAll('tr.click').forEach(t => t.onclick = guard(() => propModal(rows.find(r => r.id === +t.dataset.id))));
  const want = +String(location.hash).split('/')[1]; if (want) { const r = rows.find(x => x.id === want); if (r) propModal(r); }
};
function propModal(r) {
  const open = ['pending', 'failed'].includes(r.status);
  const m = modal(`<h2>${tr('مقترح Claude', 'Claude proposal')} #${r.id} — ${tr(...(PROP_ST[r.status] || [r.status, r.status]))}</h2>
    <div class="card" style="white-space:pre-wrap">${esc(r.summary)}</div>
    ${r.error ? `<p class="err">${esc(r.error)}</p>` : ''}
    <div class="tw"><table><thead><tr><th>#</th><th>${tr('العملية', 'Action')}</th><th>${tr('العنوان', 'Address')}</th><th>${tr('البيانات', 'Data')}</th><th>${tr('النتيجة', 'Result')}</th></tr></thead><tbody>
    ${r.steps.map((st, i) => { const res = r.results[i]; return `<tr><td>${i + 1}</td><td>${tr(...(PROP_M[st.method] || [st.method, st.method]))}</td><td dir="ltr">${esc(st.path)}${st.note ? `<div class="muted">${esc(st.note)}</div>` : ''}</td>
      <td dir="ltr" style="max-width:360px"><pre style="white-space:pre-wrap;margin:0;font-size:11px">${esc(st.body ? JSON.stringify(st.body, null, 1) : '—')}</pre></td>
      <td>${res ? (res.ok ? `<span class="pos">${MK.ok}${res.id != null ? ' #' + esc(res.id) : ''}</span>` : `<span class="neg">${esc(res.error)}</span>`) : i < r.applied_steps ? MK.ok : '—'}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="muted">${tr('أنشأه', 'Created by')} ${esc(r.user || '')} · ${esc(String(r.created).slice(0, 16).replace('T', ' '))}${r.decided_by ? ` · ${tr('قرار', 'Decided by')} ${esc(r.decided_by)} ${esc(String(r.decided_at).slice(0, 16).replace('T', ' '))}` : ''}</p>
    <div class="acts">${open ? `<button class="btn" id="pa">${r.status === 'failed' ? tr('إعادة المحاولة من الخطوة المتوقفة', 'Retry from the failed step') : tr('موافقة وتنفيذ', 'Approve and run')}</button><button class="btn bad" id="pr">${tr('رفض', 'Reject')}</button>` : ''}<button class="btn sec" id="pc">${tr('إغلاق', 'Close')}</button></div>`, true);
  $('#pc', m).onclick = closeModal;
  if (open) {
    $('#pa', m).onclick = guard(async () => { if (!confirm(tr(`تنفيذ ${r.steps.length - r.applied_steps} خطوة بصلاحياتك؟`, `Run ${r.steps.length - r.applied_steps} step(s) with your permissions?`))) return; $('#pa', m).disabled = true; const x = await api('POST', `mcp/proposals/${r.id}/approve`, {}); closeModal(); toast(x.status === 'applied' ? tr('تم التنفيذ', 'Applied') : tr('توقف: ', 'Stopped: ') + (x.error || '')); await PAGES.claude(); propModal(x); });
    $('#pr', m).onclick = guard(async () => { if (!confirm(tr('رفض هذا المقترح؟', 'Reject this proposal?'))) return; await api('POST', `mcp/proposals/${r.id}/reject`, {}); closeModal(); PAGES.claude(); });
  }
}
PAGES.invoices = () => docPage('invoices');

const printDoc = (kind, r) => window.open(`/api/doc/${kind}/${r.id}?print=1`, '_blank');
const pdfDoc = (kind, r) => window.open(`/api/doc/${kind}/${r.id}/pdf`, '_blank');

// ---- bills / payments -------------------------------------------------------
const billFields = async (pre = {}) => [
  { k: 'date', ar: 'التاريخ', en: 'Date', type: 'date', def: today() }, { k: 'party_id', ar: 'المورد', en: 'Supplier', type: 'select', options: await partyOpts(['supplier', 'subcontractor']) },
  { k: 'project_id', ar: 'المشروع', en: 'Project', type: 'select', def: pre.project_id, options: refOpts(await api('GET', 'projects'), p => `${p.code || ''} ${p.name}`) },
  { k: 'division_id', ar: 'القسم (لمصروف بدون مشروع؛ فارغ = مصروف عام للشركة)', en: 'Division (for an expense with no project; empty = company overhead)', type: 'select', options: await divisionOpts() },
  { k: 'category', ar: 'البند', en: 'Category', type: 'select', options: Object.entries(CATS).map(([k, v]) => [k, tr(...v)]) },
  { k: 'description', ar: 'الوصف', en: 'Description', full: 1 }, { k: 'amount', ar: 'المبلغ (بدون ضريبة)', en: 'Amount (ex VAT)', type: 'number', def: 0 },
  { k: 'vat_amount', ar: 'ضريبة القيمة المضافة (إن وجدت)', en: 'VAT amount (if any)', type: 'number', def: 0 }, { k: 'reference', ar: 'رقم فاتورة المورد', en: 'Supplier invoice no.' }];
async function billModal(row, pre) {
  const fs = await billFields(pre || {});
  const projOpts = fs.find(f => f.k === 'project_id').options.filter(o => o[0] !== ''), al = row?.allocation || [];
  const splitRow = (a = {}) => `<div class="bar" data-split><select style="flex:2">${projOpts.map(([k, l]) => `<option value="${k}" ${String(k) === String(a.project_id) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><input type="number" step="any" style="width:90px" placeholder="%" value="${a.pct ?? ''}"><span>%</span><button type="button" class="x">×</button></div>`;
  const m = modal(`<h2>${row ? tr('تعديل مصروف', 'Edit expense') : tr('مصروف / مشتريات جديدة', 'New expense / purchase')}</h2>${(row?.warnings || []).includes('input_vat_no_supplier_trn') ? `<p class="neg">${MK.warn} ${esc(TRN_WARN())}</p>` : ''}<div class="f2">${fs.map(f => field(f, row?.[f.k] ?? f.def)).join('')}</div>
    <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" style="width:auto" id="spl" ${al.length ? 'checked' : ''}> ${tr('توزيع المصروف على عدة مشاريع (إيجار، معدات مشتركة…)', 'Split this expense across several projects (rent, shared equipment…)')}</label>
    <div id="splitbox" style="${al.length ? '' : 'display:none'}">${(al.length ? al : [{}, {}]).map(splitRow).join('')}<button type="button" class="btn sec sm" id="spadd">+ ${tr('مشروع', 'Project')}</button> <span class="muted" id="sptot"></span></div>
    <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button>${row ? `<button class="btn sec" id="pay">${tr('تسجيل دفعة', 'Record payment')}</button>` : ''}<button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button><span class="sp"></span>${row ? `<button class="btn bad" id="del">${tr('حذف', 'Delete')}</button>` : ''}</div>`);
  const spTot = () => { const t = [...m.querySelectorAll('[data-split] input')].reduce((s, i) => s + (+i.value || 0), 0); $('#sptot', m).textContent = `${tr('المجموع', 'Total')} ${t}%`; $('#sptot', m).className = Math.abs(t - 100) < 0.01 ? 'pos' : 'neg'; };
  $('#spl', m).onchange = e => { $('#splitbox', m).style.display = e.target.checked ? '' : 'none'; m.querySelector('[name=project_id]').disabled = e.target.checked; };
  if (al.length) m.querySelector('[name=project_id]').disabled = true;
  $('#spadd', m).onclick = () => { $('#spadd', m).insertAdjacentHTML('beforebegin', splitRow()); spTot(); };
  $('#splitbox', m).addEventListener('input', spTot); $('#splitbox', m).addEventListener('click', e => { if (e.target.classList.contains('x')) { e.target.closest('[data-split]').remove(); spTot(); } }); spTot();
  $('#cancel', m).onclick = closeModal;
  $('#save', m).onclick = guard(async () => {
    const b = {}; fs.forEach(f => b[f.k] = val(m, f.k));
    b.allocation = $('#spl', m).checked ? [...m.querySelectorAll('[data-split]')].map(r => ({ project_id: +r.querySelector('select').value, pct: +r.querySelector('input').value || 0 })) : [];
    const sv = row ? await api('PUT', 'bills/' + row.id, b) : await api('POST', 'bills', b); closeModal(); render();
    warnTrn(await api('GET', 'bills/' + (row ? row.id : sv.id)).catch(() => null));
  });
  if (row) {
    $('#pay', m).onclick = () => paymentModal({ kind: 'out', bill_id: row.id, amount: row.balance });
    $('#del', m).onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'bills/' + row.id); closeModal(); render(); } });
  }
}
window.openBill = guard(async id => billModal(await api('GET', 'bills/' + id)));
window.newBillFor = pid => guard(billModal)(null, { project_id: pid });
PAGES.bills = async () => {
  const rows = await api('GET', 'bills');
  main(`<div class="bar"><h1>${tr('المصروفات والمشتريات', 'Expenses & purchases')}</h1><span class="sp"></span>${xl('bills')}<button class="btn" id="add">+ ${tr('جديد', 'New')}</button></div>
  <div class="tw"><table><thead><tr><th>${tr('التاريخ', 'Date')}</th><th>${tr('المورد', 'Supplier')}</th><th>${tr('المشروع', 'Project')}</th><th>${tr('البند', 'Category')}</th><th>${tr('الوصف', 'Description')}</th><th class="n">${tr('الإجمالي', 'Total')}</th><th class="n">${tr('المتبقي', 'Balance')}</th><th>${tr('الحالة', 'Status')}</th></tr></thead><tbody>
  ${rows.map(b => `<tr class="click" data-id="${b.id}"><td>${esc(b.date)}</td><td>${esc(b.party_name || '')}${(b.warnings || []).includes('input_vat_no_supplier_trn') ? ` <span title="${esc(TRN_WARN())}">${MK.warn}</span>` : ''}</td><td>${b.allocation && b.allocation.length ? `${tr('موزّع على', 'Split across')} ${b.allocation.length} ${tr('مشاريع', 'projects')}` : esc(b.project_name || tr('مصاريف عامة', 'Overhead'))}</td><td>${tr(...(CATS[b.category] || [b.category, b.category]))}</td><td>${esc(b.description || '')}</td><td class="n">${money(b.total)}</td><td class="n">${money(b.balance)}</td><td>${tag(b.status)}</td></tr>`).join('') || `<tr><td colspan="8" class="muted">${tr('لا توجد بيانات', 'No records yet')}</td></tr>`}</tbody></table></div>`);
  $('#add').onclick = guard(() => billModal(null));
  document.querySelectorAll('tr.click').forEach(t => t.onclick = guard(() => billModal(rows.find(r => r.id === +t.dataset.id))));
};

async function paymentModal(pre = {}) {
  const [invs, bills, BANKS] = await Promise.all([api('GET', 'invoices'), api('GET', 'bills'), api('GET', 'bank_accounts').catch(() => [])]);
  const kind = pre.kind || 'in';
  const m = modal(`<h2>${tr('تسجيل دفعة', 'Record payment')}</h2><div class="f2">
    <div class="f"><label>${tr('النوع', 'Type')}</label><select name="kind"><option value="in" ${kind === 'in' ? 'selected' : ''}>${tr('مقبوضات من عميل', 'Receipt from client')}</option><option value="out" ${kind === 'out' ? 'selected' : ''}>${tr('دفعة لمورد', 'Payment to supplier')}</option></select></div>
    <div class="f"><label>${tr('مرتبطة بـ', 'Against')}</label><select name="ref"></select></div>
    ${field({ k: 'date', ar: 'التاريخ', en: 'Date', type: 'date' }, today())}${field({ k: 'amount', ar: 'المبلغ', en: 'Amount', type: 'number', req: 1 }, pre.amount || '')}
    <div class="f"><label>${tr('طريقة الدفع', 'Method')}</label><select name="method">${opts(METHODS)}</select></div>
    ${BANKS.length > 1 ? `<div class="f bk"><label>${tr('الحساب البنكي', 'Bank account')}</label><select name="bank_account_id">${BANKS.map(k => `<option value="${k.id}">${esc(k.name)}</option>`).join('')}</select></div>` : ''}
    <div class="f ck"><label>${tr('تاريخ استحقاق الشيك', 'Cheque date')}</label><input type="date" name="cheque_date"></div><div class="f ck"><label>${tr('حالة الشيك', 'Cheque status')}</label><select name="cheque_status"><option value="pending">${tr(...STATUS.pending)}</option><option value="cleared">${tr(...STATUS.cleared)}</option><option value="bounced">${tr(...STATUS.bounced)}</option></select></div>${field({ k: 'reference', ar: 'المرجع / رقم الشيك', en: 'Reference / cheque no.' }, '')}
    <div class="f full" id="retbox"><label><input type="checkbox" name="is_retention" style="width:auto"> ${tr('هذه دفعة تحرير محتجزات', 'This is a retention release')}</label></div></div>
    <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
  const fill = () => {
    const k = val(m, 'kind'), sel = $('[name=ref]', m);
    const list = k === 'in' ? invs.filter(i => i.balance > 0.005 || i.retention_open > 0.005) : bills.filter(b => b.balance > 0.005);
    sel.innerHTML = list.map(x => `<option value="${x.id}" ${(pre.invoice_id === x.id || pre.bill_id === x.id) ? 'selected' : ''}>${k === 'in' ? `${esc(x.number)} — ${esc(x.client_name || '')} — ${money(x.balance)}` : `${esc(x.date)} — ${esc(x.party_name || '')} ${esc(x.description || '')} — ${money(x.balance)}`}</option>`).join('');
    $('#retbox', m).style.display = k === 'in' ? '' : 'none';
  };
  $('[name=kind]', m).onchange = fill; fill();
  const ck = () => { m.querySelectorAll('.ck').forEach(x => x.style.display = val(m, 'method') === 'cheque' ? '' : 'none'); m.querySelectorAll('.bk').forEach(x => x.style.display = ['bank', 'cheque', 'card'].includes(val(m, 'method')) ? '' : 'none'); }; $('[name=method]', m).onchange = ck; ck();
  $('#cancel', m).onclick = closeModal;
  $('#save', m).onclick = guard(async () => {
    const k = val(m, 'kind'), ref = +val(m, 'ref');
    if (!ref) throw new Error(tr('اختر الفاتورة', 'Select a document'));
    if (!(+val(m, 'amount') > 0)) throw new Error(tr('أدخل المبلغ', 'Enter an amount'));
    await api('POST', 'payments', { kind: k, date: val(m, 'date'), amount: val(m, 'amount'), method: val(m, 'method'), reference: val(m, 'reference'),
      invoice_id: k === 'in' ? ref : null, bill_id: k === 'out' ? ref : null, is_retention: k === 'in' && $('[name=is_retention]', m).checked ? 1 : 0, bank_account_id: ['bank', 'cheque', 'card'].includes(val(m, 'method')) && val(m, 'bank_account_id') ? +val(m, 'bank_account_id') : null,
      ...(val(m, 'method') === 'cheque' ? { cheque_date: val(m, 'cheque_date'), cheque_status: val(m, 'cheque_status') } : { cheque_status: 'cleared' }) });
    closeModal(); render();
  });
}
PAGES.payments = async () => {
  const rows = await api('GET', 'payments');
  main(`<div class="bar"><h1>${tr('المدفوعات والمقبوضات', 'Payments & receipts')}</h1><span class="sp"></span>${xl('payments')}<button class="btn" id="add">+ ${tr('تسجيل دفعة', 'Record payment')}</button></div>
  <div class="tw"><table><thead><tr><th>${tr('التاريخ', 'Date')}</th><th>${tr('النوع', 'Type')}</th><th>${tr('الطرف', 'Party')}</th><th>${tr('المرجع', 'Ref')}</th><th>${tr('الطريقة', 'Method')}</th><th class="n">${tr('المبلغ', 'Amount')}</th><th>${tr('الشيك', 'Cheque')}</th><th></th></tr></thead><tbody>
  ${rows.map(p => `<tr><td>${esc(p.date)}</td><td><span class="${p.kind === 'in' ? 'pos' : 'neg'}">${p.kind === 'in' ? tr('مقبوض', 'Receipt') : tr('مدفوع', 'Payment')}${p.is_retention ? ' (' + tr('محتجزات', 'retention') + ')' : ''}</span></td><td>${esc(p.party_name || '')}</td><td>${esc(p.ref_label || '')} ${esc(p.reference || '')}</td><td>${tr(...(METHODS[p.method] || [p.method, p.method]))}</td><td class="n">${money(p.amount)}</td><td>${p.method === 'cheque' ? `<select data-ck="${p.id}" style="width:auto">${['pending', 'cleared', 'bounced'].map(k => `<option value="${k}" ${p.cheque_status === k ? 'selected' : ''}>${tr(...STATUS[k])}</option>`).join('')}</select> ${esc(p.cheque_date || '')}` : ''}</td><td><button class="btn sec sm" data-del="${p.id}">×</button></td></tr>`).join('') || `<tr><td colspan="8" class="muted">${tr('لا توجد بيانات', 'No records yet')}</td></tr>`}</tbody></table></div><p class="muted">${tr('الشيكات قيد التحصيل أو المرتجعة لا تُحتسب في الرصيد النقدي؛ الشيك المرتجع لا يسدّد الفاتورة.', 'Pending or bounced cheques are excluded from the cash balance; a bounced cheque does not settle the invoice.')}</p>`);
  document.querySelectorAll('[data-ck]').forEach(x => x.onchange = guard(async () => { await api('PUT', 'payments/' + x.dataset.ck, { cheque_status: x.value }); render(); }));
  $('#add').onclick = guard(() => paymentModal());
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'payments/' + b.dataset.del); render(); } }));
};

// ---- VAT --------------------------------------------------------------------
PAGES.vat = async () => {
  const now = new Date(), q = Math.floor(now.getMonth() / 3);
  const from = new Date(Date.UTC(now.getFullYear(), q * 3, 1)).toISOString().slice(0, 10), to = new Date(Date.UTC(now.getFullYear(), q * 3 + 3, 0)).toISOString().slice(0, 10);
  main(`<h1>${tr('تقرير ضريبة القيمة المضافة (نموذج إقرار VAT 201)', 'VAT report (VAT 201 working)')}</h1><div class="bar"><div><label>${tr('من', 'From')}</label><input type="date" id="f" value="${from}"></div><div><label>${tr('إلى', 'To')}</label><input type="date" id="t" value="${to}"></div><button class="btn" id="go" style="margin-top:16px">${tr('عرض', 'Show')}</button><a class="btn sec sm noprint" id="vx" target="_blank" style="margin-top:16px">Excel</a></div><div id="vatout"></div>
  <p class="muted">${tr('هذا التقرير أرقام عمل تساعدك في تعبئة الإقرار في بوابة الهيئة الاتحادية للضرائب (EmaraTax) وهو ليس إقراراً رسمياً. يجب مراجعته مع محاسب قانوني. الإقرار يُقدَّم خلال ٢٨ يوماً من نهاية الفترة الضريبية. المحتجزات: تأكد من توقيت توريد الضريبة عليها مع مستشارك الضريبي.', 'Working figures to help you complete the return in the FTA EmaraTax portal — not an official return; review with a qualified accountant. Returns are due within 28 days after the tax period ends. Retention: confirm the time-of-supply treatment with your tax adviser.')}</p>`);
  const run = guard(async () => {
    $('#vx').href = `/api/export/vat?from=${$('#f').value}&to=${$('#t').value}`;
    const r = await api('GET', `vat?from=${$('#f').value}&to=${$('#t').value}`);
    const k = (l, v, c = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${money(v)}</div></div>`;
    $("#vatout").innerHTML = `<div class="grid">${k(tr('مبيعات خاضعة للنسبة الأساسية', 'Standard-rated sales'), r.standard_sales)}${k(tr('مبيعات صفرية', 'Zero-rated sales'), r.zero_rated_sales)}${k(tr('مبيعات معفاة', 'Exempt sales'), r.exempt_sales)}${k(tr('ضريبة المخرجات', 'Output VAT'), r.output_vat)}
      ${k(tr('المشتريات (بدون ضريبة)', 'Purchases (ex VAT)'), r.purchases_total)}${k(tr('ضريبة المدخلات القابلة للاسترداد', 'Recoverable input VAT'), r.input_vat)}
      ${k(r.net_vat >= 0 ? tr('صافي الضريبة المستحقة للهيئة', 'Net VAT payable to FTA') : tr('صافي الضريبة المستردة', 'Net VAT refundable'), Math.abs(r.net_vat), r.net_vat >= 0 ? 'bad' : 'ok')}</div>
      <h2>${tr('المبيعات الخاضعة للضريبة حسب الإمارة (البند ١)', 'Standard-rated sales by emirate (Box 1)')}</h2><div class="tw"><table><thead><tr><th>${tr('الإمارة', 'Emirate')}</th><th class="n">${tr('المبلغ', 'Amount')}</th><th class="n">${tr('الضريبة', 'VAT')}</th></tr></thead><tbody>${Object.entries(r.by_emirate).map(([e, v]) => `<tr><td>${tr(...EMIRATES[e])}</td><td class="n">${money(v.amount)}</td><td class="n">${money(v.vat)}</td></tr>`).join('')}</tbody></table></div>
      ${r.warnings.length ? `<div class="card" style="margin-top:14px"><h2 class="neg">${tr('تنبيهات', 'Warnings')}</h2>${r.warnings.map(w => `<div>${MK.warn}${tr('ضريبة مدخلات بدون رقم ضريبي للمورد (قد لا تكون قابلة للاسترداد)', 'Input VAT without supplier TRN (may not be recoverable)')}: ${esc(w.label)}</div>`).join('')}</div>` : ''}`;
  });
  $('#go').onclick = run; run();
};

// ---- employees ----------------------------------------------------------------
PAGES.employees = async () => {
  const projects = await api('GET', 'projects');
  const rows = await api('GET', 'employees');
  const managers = (await api('GET', 'users').catch(() => [])).filter(u => u.role !== 'employee' || u.employee_id);
  const grat = {}; await Promise.all(rows.filter(e => !e.restricted).map(async e => grat[e.id] = (await api('GET', `employees/${e.id}/gratuity`)).amount));   // restricted persons: no figures for the office administrator
  const c = await crud({ title: tr('الموظفون والعمال', 'Employees & labour'), table: 'employees', load: async () => rows, noAdd: ME.role === 'division_manager', extra: xl('employees'), onModal: (m, row) => window.employeeExtras && employeeExtras(m, row),
    intro: `<p class="muted">${tr('أدخل بيانات كل موظف كما هي في عقد العمل وبطاقة العمل وحسابه البنكي — هذه البيانات مطلوبة لملف حماية الأجور (WPS). مكافأة نهاية الخدمة التقديرية حسب المرسوم بقانون اتحادي رقم ٣٣ لسنة ٢٠٢١.', 'Enter each employee exactly as on their contract, labour card and bank account — required for the WPS file. Estimated end-of-service gratuity per Federal Decree-Law 33/2021.')}</p>`,
    fields: async row => [
      ...(row && ME.role === 'admin' ? [{ k: 'employee_no', ar: 'الرقم الوظيفي (تصحيح من المسؤول فقط)', en: 'Employee No. (administrator correction only)' }] : []),
      { k: 'name', ar: 'الاسم (كما في جواز السفر)', en: 'Name (as per passport)', req: 1 }, { k: 'designation', ar: 'المهنة', en: 'Designation' },
      { k: 'person_code', ar: 'رقم بطاقة العمل / Person Code (١٤ رقم)', en: 'Labour card / Person code (14 digits)' }, { k: 'emirates_id', ar: 'رقم الهوية الإماراتية', en: 'Emirates ID' },
      { k: 'passport_no', ar: 'رقم الجواز', en: 'Passport no.' }, { k: 'nationality', ar: 'الجنسية', en: 'Nationality' },
      { k: 'join_date', ar: 'تاريخ الالتحاق', en: 'Join date', type: 'date' }, { k: 'end_date', ar: 'تاريخ انتهاء الخدمة', en: 'End of service date', type: 'date' },
      { k: 'status', ar: 'الحالة', en: 'Status', type: 'select', options: [['active', tr(...STATUS.active)], ['left', tr(...STATUS.left)]] },
      { k: 'division_id', ar: 'القسم (لمن ليس على مشروع: المكتب، الورشة)', en: 'Division (for staff not on a project: office, workshop)', type: 'select', options: await divisionOpts() },
      { k: 'project_id', ar: 'تحميل التكلفة على', en: 'Cost charged to', type: 'select', options: [['', tr('عمومي — الإدارة / كل الشركة (مصاريف عمومية)', 'General — head office / whole company (overheads)')], ...refOpts(projects, p => `${p.code || ''} ${p.name}`, false)] },
      ...(ME.role === 'office_admin' ? [] : [                         // pay and bank details: set by the administrator / HR (the server ignores them from her)
      { k: 'basic', ar: 'الراتب الأساسي', en: 'Basic wage', type: 'number', def: 0 }, { k: 'housing', ar: 'بدل سكن', en: 'Housing allowance', type: 'number', def: 0 }, { k: 'transport', ar: 'بدل مواصلات', en: 'Transport allowance', type: 'number', def: 0 },
      { k: 'other_allowance', ar: 'بدلات أخرى', en: 'Other allowances', type: 'number', def: 0 }, { k: 'bank_name', ar: 'البنك / شركة الصرافة', en: 'Bank / exchange house' },
      { k: 'routing_code', ar: 'رمز التوجيه (٩ أرقام)', en: 'Routing code (9 digits)' }, { k: 'iban', ar: 'الآيبان IBAN', en: 'IBAN' }]),
      { k: 'eid_expiry', ar: 'انتهاء الهوية', en: 'Emirates ID expiry', type: 'date' }, { k: 'visa_expiry', ar: 'انتهاء الإقامة', en: 'Residence visa expiry', type: 'date' },
      { k: 'passport_expiry', ar: 'انتهاء الجواز', en: 'Passport expiry', type: 'date' }, { k: 'card_expiry', ar: 'انتهاء بطاقة العمل', en: 'Labour card expiry', type: 'date' },
      { k: 'phone', ar: 'الهاتف', en: 'Phone' }, { k: 'email', ar: 'البريد', en: 'Email' }, { k: 'emergency_contact', ar: 'جهة اتصال للطوارئ', en: 'Emergency contact' },
      { k: 'leave_opening', ar: 'رصيد إجازات افتتاحي (أيام)', en: 'Opening leave balance (days)', type: 'number', def: 0 },
      ...(ME.role === 'office_admin' ? [] : [      { k: 'manager_user_id', ar: 'المدير المباشر (يعتمد الإجازات أولاً)', en: 'Line manager (approves leave first)', type: 'select', options: refOpts(managers, u => `${u.display_name || u.username} (${tr(...(ROLE[u.role] || [u.role, u.role]))})`) }]),   // the user list is not hers: the field is left as it is
      { k: 'probation_end', ar: 'نهاية فترة التجربة (حتى ٦ أشهر)', en: 'Probation ends (max 6 months)', type: 'date' },
      { k: 'notes', ar: 'ملاحظات', en: 'Notes', type: 'textarea', full: 1 }],
    cols: [{ ar: 'الرقم الوظيفي', en: 'Employee No.', f: r => `<span dir="ltr">${esc(r.employee_no || '')}</span>` }, { ar: 'الاسم', en: 'Name', k: 'name' }, { ar: 'المهنة', en: 'Role', k: 'designation' }, { ar: 'الحالة', en: 'Status', f: r => tag(r.status) },
      { ar: 'تحميل التكلفة', en: 'Cost charged to', f: r => { const p = projects.find(x => x.id === r.project_id); return p ? esc(p.name) : `<span class="muted">${tr('عمومي', 'General')}</span>`; } }, { ar: 'الإجمالي الشهري', en: 'Monthly total', n: 1, f: r => r.restricted ? '—' : money(r.basic + r.housing + (+r.transport || 0) + r.other_allowance) }, { ar: 'نهاية الخدمة (تقديري)', en: 'Gratuity (est.)', n: 1, f: r => r.restricted ? '—' : money(grat[r.id]) },
      { ar: 'IBAN', en: 'IBAN', f: r => r.restricted ? '—' : r.iban ? esc(r.iban) : `<span class="neg">${tr('ناقص', 'missing')}</span>` }] });
  // search (number, name, designation) and sorting by number or name: on the rows already shown, nothing fetched again
  const bar = $('#main .bar'), tbody = $('#main tbody'); if (!bar || !tbody) return c;
  bar.insertAdjacentHTML('beforeend', `<input id="empq" type="search" style="width:200px" placeholder="${tr('بحث بالرقم أو الاسم', 'Search number or name')}">`);
  const byId = Object.fromEntries(rows.map(r => [r.id, r])), trs = [...tbody.querySelectorAll('tr.click')];
  $('#empq').oninput = e => { const t = e.target.value.trim().toLowerCase(); for (const x of trs) { const r = byId[+x.dataset.id]; x.style.display = !t || [r.employee_no, r.name, r.designation].some(v => String(v || '').toLowerCase().includes(t)) ? '' : 'none'; } };
  const ths = $('#main thead tr').children, num = v => +(/^T(\d+)$/.exec(v || '') || [0, 0])[1];
  let dir = {};
  [[0, (a, b) => num(a.employee_no) - num(b.employee_no)], [1, (a, b) => String(a.name || '').localeCompare(String(b.name || ''))]].forEach(([i, cmp]) => {
    ths[i].style.cursor = 'pointer'; ths[i].title = tr('ترتيب', 'Sort');
    ths[i].onclick = () => { dir[i] = -(dir[i] || -1); trs.sort((x, y) => dir[i] * cmp(byId[+x.dataset.id], byId[+y.dataset.id])).forEach(x => tbody.appendChild(x)); };
  });
  return c;
};

// ---- payroll & WPS ----------------------------------------------------------------
PAGES.payroll = async () => {
  const month = sessionStorage.pm || new Date().toISOString().slice(0, 7);
  const [rows, issues] = await Promise.all([api('GET', `payroll?month=${month}`), api('GET', `payroll/check?month=${month}`).catch(() => [])]);
  const final = rows.length && rows.every(r => r.status === 'final'), paid = final && rows.every(r => r.paid_date), oa = ME.role === 'office_admin', divv = divActive(), ro = ME.role === 'division_manager' || divv;   // divv: one division chosen at the top: lines of that division only, no action on the month   // division manager: reads their staff's lines only. office administrator: prepares, the administrator finalizes and pays
  const num = (r, k) => final || ro ? money(r[k]) : `<input type="number" step="any" style="width:80px" data-id="${r.id}" data-k="${k}" value="${r[k]}">`;
  main(`<div class="bar"><h1>${tr('الرواتب ونظام حماية الأجور (WPS)', 'Payroll & WPS')}</h1><span class="sp"></span>${xl('payroll', '?month=' + month)}<input type="month" id="m" value="${month}" style="width:auto">
    ${final || ro ? '' : `<button class="btn sec" id="gen">${tr('إنشاء كشف الشهر', 'Generate month')}</button>${rows.some(r => r.status !== 'final') ? `<button class="btn sec" id="refr" title="${tr('إعادة قراءة الحضور والإضافي والإجازات والسلف في المسودة (المكافآت والخصومات اليدوية تبقى)', 'Re-read attendance, overtime, leave and advances into the draft (bonus and manual deductions are kept)')}">${tr('تحديث من الحضور', 'Refresh from attendance')}</button>` : ''}`}</div>
    <p class="muted">${tr('الراتب اليومي = الراتب الإجمالي ÷ ٣٠. الأوفرتايم: أجر الساعة (الأساسي ÷ ٣٠ ÷ ٨) + ٢٥٪ نهاراً، +٥٠٪ ليلاً (١٠م–٤ص) أو في الراحة/الإجازات الرسمية. يجب دفع الأجور عبر نظام حماية الأجور في موعدها؛ التأخير أكثر من ١٥ يوماً يُعرّض المنشأة لإيقاف التصاريح والغرامات.', 'Daily wage = total wage ÷ 30. Overtime: hourly rate (basic ÷ 30 ÷ 8) + 25% by day, +50% at night (10pm–4am) or on rest days/public holidays. Wages must be paid through WPS on time; delays beyond 15 days risk permit freezes and fines.')}</p>
    ${issues.length ? `<div class="card"><h2 class="neg">${tr('بيانات ناقصة / تنبيهات', 'Missing data / warnings')}</h2>${issues.map(i => `<div style="color:${i.warn ? 'var(--warn)' : 'var(--bad)'}">• <b>${esc(i.who)}</b>: ${esc(i.msg)}</div>`).join('')}</div>` : ''}
    <div class="tw"><table><thead><tr><th>${tr('الموظف', 'Employee')}</th><th class="n">${tr('أيام العمل', 'Days')}</th><th class="n">${tr('أيام إجازة', 'Leave days')}</th><th class="n">${tr('ساعات إضافية عادية', 'OT hrs (+25%)')}</th><th class="n">${tr('ساعات ليلية/راحة', 'OT hrs (+50%)')}</th><th class="n">${tr('مكافآت', 'Bonus')}</th><th class="n">${tr('خصومات', 'Deductions')}</th><th class="n">${tr('الثابت', 'Fixed')}</th><th class="n">${tr('الصافي', 'Net')}</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${empNo(r.employee_no)}${esc(r.name)}</td><td class="n">${num(r, 'days_worked')}</td><td class="n">${num(r, 'leave_days')}</td><td class="n">${num(r, 'ot_normal_hours')}</td><td class="n">${num(r, 'ot_special_hours')}</td><td class="n">${num(r, 'bonus')}</td><td class="n">${num(r, 'deductions')}</td><td class="n">${money(r.fixed)}</td><td class="n"><b>${money(r.net)}</b></td></tr>`).join('') || `<tr><td colspan="9" class="muted">${tr('لا يوجد كشف لهذا الشهر — اضغط "إنشاء كشف الشهر"', 'No payroll for this month — click "Generate month"')}</td></tr>`}
    </tbody>${rows.length ? `<tfoot><tr><td colspan="8"><b>${tr('الإجمالي', 'Total')}</b></td><td class="n"><b>${money(rows.reduce((s, r) => s + r.net, 0))}</b></td></tr></tfoot>` : ''}</table></div>
    ${divv ? `<p class="muted">${tr('معروض كشف القسم المختار فقط. إنشاء الكشف واعتماده ودفعه وملف البنك من عرض «الكل».', 'Only the chosen division\'s lines are shown. Generating, finalizing and paying the payroll and the bank file are done from the «All» view.')}</p>` : ''}
    ${oa ? `<p class="muted">${tr('يُجهَّز الكشف هنا؛ الاعتماد والدفع وملف البنك عند مدير النظام. الإجمالي يشمل الأسطر المعروضة فقط.', 'You prepare the run; finalizing, paying and the bank file are for the administrator. The total covers the lines shown only.')}</p>` : ''}
    <div class="bar" style="margin-top:14px">${rows.length && !final && !oa && !ro ? `<button class="btn" id="fin">${tr('اعتماد الكشف', 'Finalize payroll')}</button> <button class="btn sec" id="delpay">${tr('حذف الكشف', 'Delete payroll')}</button>` : ''}
    ${final && !oa && !ro ? `<a class="btn" href="/api/payroll/sif?month=${month}" style="text-decoration:none">${tr('تحميل ملف SIF للبنك', 'Download WPS SIF file')}</a>` : ''}
    ${final && !paid && !oa && !ro ? `<button class="btn sec" id="paid">${tr('تم تحويل الرواتب', 'Mark salaries paid')}</button>` : ''}${paid ? `<span class="tag paid">${tr('مدفوع', 'Paid')} ${esc(rows[0].paid_date)}</span>` : ''}</div>
    <p class="muted">${tr('ملف SIF يُرفع عبر بوابة البنك أو شركة الصرافة المعتمدة لدى وزارة الموارد البشرية والتوطين. تختلف بعض تفاصيل الصيغة واسم الملف من بنك لآخر — اعرضه على البنك للتأكد قبل أول استخدام.', 'Upload the SIF file through your MOHRE-approved bank or exchange house. Small format/file-name details vary by bank — have your bank validate the first file.')}</p>`);
  $('#m').onchange = e => { sessionStorage.pm = e.target.value; render(); };
  if ($('#gen')) $('#gen').onclick = guard(async () => { const r = await api('POST', 'payroll/generate', { month }); toast(`${r.created} ${tr('سجل جديد', 'new rows')}`); render(); });
  if ($('#refr')) $('#refr').onclick = guard(async () => { const r = await api('POST', 'payroll/refresh', { month }); toast(`${r.updated} ${tr('سجل محدَّث', 'rows updated')}`); render(); });
  document.querySelectorAll('input[data-id]').forEach(i => i.onchange = guard(async () => { await api('PUT', 'payroll/' + i.dataset.id, { [i.dataset.k]: i.value }); render(); }));
  if ($('#fin')) $('#fin').onclick = guard(async () => { if (confirm(tr('بعد الاعتماد لا يمكن تعديل الكشف. متابعة؟', 'Payroll cannot be edited after finalizing. Continue?'))) { await api('POST', 'payroll/finalize', { month }); render(); } });
  if ($('#delpay')) $('#delpay').onclick = guard(async () => { if (confirm(tr(`حذف كشف ${month} غير المعتمد؟ لا يمكن التراجع.`, `Delete the unfinalized ${month} payroll? This cannot be undone.`))) { const r = await api('DELETE', `payroll?month=${month}`); toast(`${r.deleted} ${tr('سجل محذوف', 'rows deleted')}`); render(); } });
  if ($('#paid')) $('#paid').onclick = guard(async () => { await api('POST', 'payroll/pay', { month, date: today() }); render(); });
};

// ---- corporate tax -------------------------------------------------------------------
PAGES.ctax = async () => {
  const y = sessionStorage.cy || new Date().getFullYear();
  const r = await api('GET', `corporate-tax?from=${y}-01-01&to=${y}-12-31`);
  const k = (l, v, c = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${money(v)}</div></div>`;
  main(`<div class="bar"><h1>${tr('ضريبة الشركات (تقدير)', 'Corporate tax (estimate)')}</h1><span class="sp"></span><input type="number" id="y" value="${y}" style="width:100px"></div>
  <div class="grid">${k(tr('الإيرادات (بدون ضريبة)', 'Revenue (ex VAT)'), r.revenue)}${k(tr('المصروفات (مشتريات)', 'Expenses (purchases)'), r.bills_cost)}${k(tr('تكلفة الرواتب', 'Payroll cost'), r.payroll_cost)}
   ${k(tr('الربح المحاسبي', 'Accounting profit'), r.profit, r.profit >= 0 ? 'ok' : 'bad')}${k(tr('الدخل الخاضع للضريبة (تقدير)', 'Taxable income (est.)'), r.taxable_income)}
   ${k(tr('ضريبة الشركات ٩٪ فوق ٣٧٥٬٠٠٠', 'Corporate tax 9% above AED 375,000'), r.tax, 'warn')}</div>
  ${r.sbr_possible ? `<div class="card"><b>${tr('إعفاء المنشآت الصغيرة (SBR)', 'Small Business Relief (SBR)')}</b>: ${tr('إيراداتك أقل من ٣ ملايين درهم — يمكنك اختيار الإعفاء (ضريبة = صفر) عن الفترات الضريبية المنتهية حتى ٣١ ديسمبر ٢٠٢٦ فقط، وهو اختياري ويتطلب تقديمه في الإقرار.', 'Revenue is under AED 3m — you may elect relief (tax = 0) for tax periods ending on or before 31 Dec 2026 only. It is elective and must be claimed in the return.')}</div>` : ''}
  <div class="card"><h2>${tr('ملاحظات مهمة', 'Important notes')}</h2><ul>
   <li>${tr('هذا تقدير مبسّط (أساس الاستحقاق من الفواتير والمصروفات المدخلة). لا يشمل التعديلات الضريبية: المصروفات غير القابلة للخصم (٥٠٪ ترفيه، الغرامات)، الخسائر المرحّلة، المنشآت المرتبطة، المناطق الحرة.', 'Simplified estimate (accrual basis from invoices and expenses entered). Excludes tax adjustments: non-deductible costs (50% entertainment, fines), carried-forward losses, related parties, free-zone rules.')}</li>
   <li>${tr('لا تدخل رواتب الموظفين مرتين: استخدم وحدة الرواتب، ولا تسجّلها أيضاً كمصروف "عمالة".', 'Do not count salaries twice: use the Payroll module and do not also enter them as "Labour" expenses.')}</li>
   <li>${tr('التسجيل لدى الهيئة الاتحادية للضرائب إلزامي لكل شركة (حتى لو كانت الضريبة صفراً)، والإقرار خلال ٩ أشهر من نهاية السنة المالية. الاحتفاظ بالسجلات ٧ سنوات.', 'Registration with the FTA is mandatory for every company (even if tax is nil); return due within 9 months of financial year-end. Keep records for 7 years.')}</li></ul></div>`);
  $('#y').onchange = e => { sessionStorage.cy = e.target.value; render(); };
};

// ---- compliance & audit ---------------------------------------------------------------
const ALERT = {
  company_trn: () => tr('أدخل الرقم الضريبي للشركة (TRN) في الإعدادات — مطلوب لإصدار الفواتير الضريبية', 'Enter your company TRN in Settings — required to issue tax invoices'),
  mohre_id: () => tr('أدخل رقم المنشأة لدى وزارة الموارد البشرية (١٣ رقم) في الإعدادات — مطلوب لملف WPS', 'Enter MOHRE establishment ID (13 digits) in Settings — required for WPS'),
  employer_routing: () => tr('أدخل رمز توجيه بنك الشركة (٩ أرقام) في الإعدادات', 'Enter employer bank routing code (9 digits) in Settings'),
  license_expired: a => `${tr('الرخصة التجارية منتهية', 'Trade licence expired')}: ${a.date}`, license_soon: a => `${tr('الرخصة التجارية تنتهي قريباً', 'Trade licence expires soon')}: ${a.date}`,
  doc_eid: a => `${tr('هوية إماراتية', 'Emirates ID')} — ${a.who}: ${a.date}`, doc_visa: a => `${tr('إقامة', 'Residence visa')} — ${a.who}: ${a.date}`,
  doc_file: a => `${tr('مستند منتهٍ/ينتهي', 'Document expiring')} — ${a.who}: ${a.date}`,
  doc_passport: a => `${tr('جواز سفر', 'Passport')} — ${a.who}: ${a.date}`, doc_card: a => `${tr('بطاقة عمل', 'Labour card')} — ${a.who}: ${a.date}`,
  wps_late: a => `${tr('رواتب شهر', 'Salaries for')} ${a.month} ${tr('لم تُدفع بعد ١٥ يوماً من نهاية الشهر — مخالفة محتملة لنظام حماية الأجور', 'unpaid more than 15 days after month-end — possible WPS violation')}`,
  bounced: a => `${a.count} ${tr('شيك مرتجع — تابع التحصيل', 'bounced cheque(s) — follow up')}`,
  pdc_overdue_in: a => `${a.count} ${tr('شيك وارد فات تاريخه ولم يُحصَّل', 'received cheque(s) past their date, not cleared')} — ${money(a.amount)}`,
  pdc_overdue_out: a => `${a.count} ${tr('شيك صادر فات تاريخه — تأكد من الرصيد وحدّث حالته', 'issued cheque(s) past their date — check the balance and update the status')} — ${money(a.amount)}`,
  pdc_soon_in: a => `${a.count} ${tr('شيك وارد يستحق خلال ٧ أيام', 'cheque(s) to collect within 7 days')} — ${money(a.amount)}`,
  pdc_soon_out: a => `${a.count} ${tr('شيك صادر يستحق خلال ٧ أيام — جهّز الرصيد', 'cheque(s) to pay within 7 days — fund the account')} — ${money(a.amount)}`,
  backup_stale: a => a.days == null ? tr('لا توجد نسخة احتياطية — تحقق من الإعدادات', 'No backup exists — check Settings') : `${tr('آخر نسخة احتياطية منذ', 'Last backup was')} ${a.days} ${tr('يوم — تحقق من جهاز الخادم', 'days ago — check the server')}`,
  guarantee_expired: a => `${tr('ضمان بنكي منتهٍ وما زال سارياً في السجل — اطلب الإفراج', 'Bank guarantee past its expiry and still active — get it released')}: ${a.who} (${a.date})`,
  guarantee_soon: a => `${tr('ضمان بنكي ينتهي خلال ٣٠ يوماً — جدّده أو اطلب الإفراج', 'Bank guarantee expires within 30 days — extend it or get it released')}: ${a.who} (${a.date})`,
  over_budget: a => `${tr('مشروع متوقع أن يتجاوز ميزانيته', 'Project forecast to exceed its budget')}: ${a.who} — ${money(a.amount)}`,
  cash_short: a => `${tr('عجز نقدي متوقع في', 'Cash shortfall expected in')} ${a.month}: ${money(a.amount)} — ${tr('راجع توقع التدفق النقدي', 'see the cash-flow forecast')}`,
  hire_overdue: a => `${tr('مستأجَر تجاوز تاريخ انتهائه وما زال مفتوحاً — أرجعه أو مدّد', 'Hired item past its end date and still open — return it or extend')}: ${a.who} (${a.date})`,
  hire_idle: a => `${tr('معدة مستأجرة بلا ساعات تشغيل منذ 5 أيام', 'Rented machine with no hours for 5 days')}: ${a.who}`,
  service_overdue: a => `${tr('صيانة معدة متأخرة', 'Equipment service overdue')}: ${a.who}`,
  service_soon: a => `${tr('صيانة معدة قريبة', 'Equipment service due soon')}: ${a.who}${a.date ? ' (' + a.date + ')' : ''}`,
  schedule_late: a => `${tr('أنشطة تجاوزت تاريخ انتهائها في الجدول الزمني', 'Programme activities past their finish date')}: ${a.who} (${a.count})`,
  m365_fault: () => tr('وضع اختبار: TRIGON_M365_FAULT=sharepoint مفعّل — كل الحفظ في SharePoint يفشل عمداً. احذفه من ‎.env وأعد التشغيل', 'Test mode: TRIGON_M365_FAULT=sharepoint is on — every SharePoint upload fails on purpose. Remove it from .env and restart'),
  m365_sync_failed: a => `${a.count} ${tr('مستند لم يُحفظ في SharePoint رغم إعادة المحاولة — راجع الإعدادات ← Microsoft 365', 'document(s) could not be saved to SharePoint after retrying — see Settings → Microsoft 365')}`,
  spend_pending: a => `${a.count} ${tr('طلب اعتماد صرف بانتظار قرارك', 'spend approval request(s) waiting')}`,
  backup_copy: a => `${tr('تعذّر نسخ النسخة الاحتياطية إلى المجلد الثاني', 'The backup could not be copied to the second folder')}: ${a.who}`,
  customer_trn: a => `${tr('عملاء بدون رقم ضريبي', 'Clients missing TRN')}: ${a.who}`,
};
const alertList = al => al.map(a => `<div class="alert ${a.level === 'bad' ? 'bad' : 'warn'}">${esc((ALERT[a.key] || (() => a.key))(a))}</div>`).join('');
PAGES.compliance = async () => {
  const [al, audit, ei] = await Promise.all([api('GET', 'compliance'), api('GET', 'audit').catch(() => []), api('GET', 'einvoice').catch(() => null)]);
  main(`<h1>${tr('الامتثال والتدقيق', 'Compliance & audit')}</h1>
  <div class="card"><h2>${tr('تنبيهات', 'Alerts')}</h2>${al.length ? alertList(al) : `<span class="pos">${MK.ok}${tr('لا توجد تنبيهات', 'No alerts')}</span>`}</div>
  <div class="card"><h2>${tr('المواعيد الأساسية', 'Key deadlines')}</h2><ul>
   <li>${tr('إقرار ضريبة القيمة المضافة (VAT 201): خلال ٢٨ يوماً من نهاية الفترة (ربع سنوي غالباً) — عبر EmaraTax', 'VAT return (VAT 201): within 28 days of period end (usually quarterly) — via EmaraTax')}</li>
   <li>${tr('ضريبة الشركات: إقرار خلال ٩ أشهر من نهاية السنة المالية', 'Corporate tax return: within 9 months of financial year-end')}</li>
   <li>${tr('الرواتب: عبر WPS في موعدها المتفق عليه؛ تأخير ١٥ يوماً يستوجب مخالفة', 'Salaries: via WPS by the contractual due date; a 15-day delay triggers violations')}</li>
   <li>${tr('الاحتفاظ بالسجلات: ٥ سنوات للقيمة المضافة (١٥ سنة للعقارات)، ٧ سنوات لضريبة الشركات', 'Record retention: 5 years for VAT (15 for real estate), 7 years for corporate tax')}</li></ul></div>
  <div class="card"><h2>${tr('ما يطبّقه النظام', 'What the system enforces')}</h2><ul>
   <li>${tr('الفاتورة الضريبية: عنوان "فاتورة ضريبية"، TRN البائع والمشتري، ترقيم تسلسلي، ضريبة لكل بند، المبالغ بالدرهم. لا يمكن حذف الفواتير — فقط الإلغاء بسبب أو إشعار دائن.', 'Tax invoice: "Tax Invoice" title, supplier/customer TRN, sequential numbering, VAT per line, AED amounts. Invoices cannot be deleted — only voided with a reason or credited.')}</li>
   <li>${tr('التحقق من: TRN (١٥ رقم)، الهوية الإماراتية، رقم بطاقة العمل (١٤)، رمز التوجيه (٩)، IBAN (فحص المجموع MOD-97)، رقم المنشأة (١٣).', 'Validation of TRN (15), Emirates ID, person code (14), routing code (9), IBAN (MOD-97 checksum), establishment ID (13).')}</li>
   <li>${tr('سجل تدقيق لكل إنشاء/تعديل/حذف، واعتماد الرواتب يقفلها.', 'Audit log of every create/update/delete; finalizing payroll locks it.')}</li></ul>
   <p class="muted"><b>${tr('إخلاء مسؤولية', 'Disclaimer')}:</b> ${tr('النظام مبني ليتوافق مع الأنظمة المعمول بها وقت إعداده، لكنه ليس معتمداً رسمياً من الهيئة الاتحادية للضرائب أو وزارة الموارد البشرية أو المصرف المركزي. القوانين والنسب وصيغ ملفات البنوك تتغيّر؛ راجع محاسبك القانوني ومستشارك الضريبي وبنكك قبل تقديم أي إقرار أو رفع ملف رواتب. الفوترة الإلكترونية (E-Invoicing) الإلزامية قيد التطبيق تدريجياً في الإمارات وغير مدعومة بعد في هذا الإصدار.', 'Built to align with the rules in force when it was written, but it is not certified by the FTA, MOHRE or the Central Bank. Laws, rates and bank file formats change — confirm with your accountant, tax adviser and bank before filing a return or uploading a payroll file. UAE mandatory e-invoicing (Peppol) is being phased in and is not yet supported in this version.')}</p></div>
  ${ei ? `<div class="card"><h2>${tr('جاهزية الفوترة الإلكترونية (E-Invoicing)', 'E-invoicing readiness')}</h2><p class="muted">${tr('الفوترة الإلكترونية في الإمارات تتم عبر مزوّد خدمة معتمد (شبكة Peppol) ولا يرسل هذا النظام الفواتير إليها بعد. هذا الفحص يتأكد من اكتمال البيانات التي سيحتاجها المزوّد.', 'UAE e-invoicing is transmitted through an accredited service provider (Peppol network); this system does not transmit invoices yet. This check verifies the data a provider will need is complete.')}</p>
    <div>${ei.company_trn ? MK.ok : MK.bad} ${tr('الرقم الضريبي للشركة', 'Company TRN')} · ${ei.invoices} ${tr('فاتورة', 'invoices')} · <b class="${ei.with_issues ? 'neg' : 'pos'}">${ei.with_issues}</b> ${tr('ببيانات ناقصة', 'with missing data')}</div>
    ${ei.issues.slice(0, 15).map(i => `<div class="muted">• ${esc(i.number)}: ${esc(i.missing.join(', '))}</div>`).join('')}</div>` : ''}
  <div class="card"><h2>${tr('سجل التدقيق (آخر ٣٠٠)', 'Audit log (latest 300)')}</h2><div class="tw"><table><thead><tr><th>${tr('الوقت', 'Time')}</th><th>${tr('المستخدم', 'User')}</th><th>${tr('الإجراء', 'Action')}</th><th>${tr('السجل', 'Record')}</th><th>${tr('تفاصيل', 'Detail')}</th></tr></thead><tbody>${audit.map(a => `<tr><td>${esc(a.ts.replace('T', ' ').slice(0, 19))}</td><td>${esc(a.user)}</td><td>${esc(a.action)}</td><td>${esc(a.tbl)} ${a.rec || ''}</td><td>${esc(a.detail)}</td></tr>`).join('')}</tbody></table></div></div>`);
};

// ---- settings ---------------------------------------------------------------
PAGES.settings = async () => {
  const s = await api('GET', 'settings'), admin = ME.role === 'admin';
  const F = [['company_name', 'اسم الشركة (إنجليزي)', 'Company name (English)'], ['company_name_ar', 'اسم الشركة (عربي)', 'Company name (Arabic)'], ['legal_name', 'الاسم القانوني كما في الرخصة وشهادة الضريبة (يُطبع أعلى الفواتير الضريبية)', 'Legal name as on the trade licence / TRN certificate (top of tax invoices)'], ['trn', 'الرقم الضريبي للقيمة المضافة (TRN) — ١٥ رقم', 'VAT TRN (15 digits)'], ['ct_trn', 'رقم تسجيل ضريبة الشركات', 'Corporate tax TRN'],
    ['phone', 'الهاتف', 'Phone'], ['email', 'البريد', 'Email'], ['website', 'الموقع الإلكتروني', 'Website'], ['po_box', 'ص.ب', 'P.O. Box'], ['address', 'العنوان (إنجليزي)', 'Address (English)'], ['address_ar', 'العنوان (عربي)', 'Address (Arabic)'],
    ['doc_prefix', 'بادئة أرقام المستندات (مثل TC)', 'Document reference prefix (e.g. TC)'], ['license_authority', 'جهة إصدار الرخصة', 'Licence authority'], ['vat_pct', 'نسبة الضريبة الافتراضية %', 'Default VAT %'], ['currency', 'العملة', 'Currency'], ['license_no', 'رقم الرخصة التجارية', 'Trade licence no.'], ['license_expiry', 'انتهاء الرخصة', 'Licence expiry', 'date'],
    ['mohre_id', 'رقم المنشأة — وزارة الموارد البشرية (١٣ رقم)', 'MOHRE establishment ID (13 digits)'], ['employer_bank', 'بنك الشركة', 'Company bank'], ['employer_routing', 'رمز توجيه بنك الشركة (٩ أرقام)', 'Company bank routing code (9 digits)'], ['employer_iban', 'آيبان الشركة', 'Company IBAN'],
    ['footer_text', 'نص تذييل المستندات', 'Document footer text'], ['sub_cert_signatories', 'خانات التوقيع في شهادات دفع مقاولي الباطن (مفصولة بفاصلة)', 'Signature boxes on subcontractor payment certificates (comma-separated)'], ['sc_signatory', 'الموقّع على عقود الباطن عن الشركة (الاسم، المنصب)', 'Signs sub-contract agreements for the company (name, position)']];
  const E = [['smtp_host', 'خادم البريد (SMTP)', 'SMTP server'], ['smtp_port', 'المنفذ (587 أو 465)', 'Port (587 or 465)'], ['smtp_user', 'اسم مستخدم البريد', 'SMTP username'], ['smtp_pass', 'كلمة مرور البريد', 'SMTP password', 'password'], ['smtp_from', 'عنوان المرسِل (مثل accounts@شركتك.com)', 'From address (e.g. accounts@yourco.com)']];
  const poDef = admin ? await api('GET', 'po-defaults').catch(() => ({})) : {}, scDef = admin ? await api('GET', 'sc-template').catch(() => ({})) : {};
  const users = admin ? await api('GET', 'users') : [], prof = ME.role !== 'employee' ? await api('GET', 'profile') : {};
  const brands = admin ? await api('GET', 'brand') : [], has = n => brands.some(b => b.name === n);
  const BRX = [['logo', 'الشعار الأساسي', 'Primary logo'], ['logo_ar', 'الشعار العربي (الترويسة الرسمية)', 'Arabic logo (official letterhead)'], ['logo_white', 'الشعار المعكوس (للخلفيات الزرقاء)', 'Reversed logo (for blue backgrounds)'], ['logo_line', 'سطر الشعار (توقيع الإيميل)', 'Logo line (e-mail signature)'], ['mark', 'العلامة فقط', 'Mark only'], ['stamp', 'الختم الرسمي', 'Official stamp'], ['signature', 'التوقيع المعتمد', 'Authorised signature']];
  main(`<h1>${tr('الإعدادات', 'Settings')}</h1>
  ${admin ? `<div class="card" id="sf"><div class="f2">${F.map(([k, a, e, t]) => field({ k, ar: a, en: e, type: t }, s[k])).join('')}
    ${field({ k: 'vat_registered', ar: 'مسجّل في ضريبة القيمة المضافة؟', en: 'VAT registered?', type: 'select', options: [['1', tr('نعم', 'Yes')], ['0', tr('لا', 'No')]] }, s.vat_registered ?? '1')}
    ${field({ k: 'print_arabic', ar: 'العناوين العربية في المستندات المطبوعة (مثل: Quotation / عرض سعر)', en: 'Arabic labels on printed documents (e.g. Quotation / عرض سعر)', type: 'select', options: [['0', tr('لا — إنجليزي فقط', 'No — English only')], ['1', tr('نعم — إنجليزي وعربي', 'Yes — English and Arabic')]] }, s.print_arabic ?? '0')}
    ${field({ k: 'bank_details', ar: 'بيانات البنك (تظهر في الفاتورة)', en: 'Bank details (shown on invoices)', type: 'textarea', full: 1 }, s.bank_details)}${field({ k: 'terms', ar: 'الشروط الافتراضية لعروض الأسعار', en: 'Default quotation terms', type: 'textarea', full: 1 }, s.terms)}
    ${field({ k: 'po_notes', ar: 'ملاحظات ثابتة على أوامر الشراء (سطر لكل ملاحظة)', en: 'Standard notes on purchase orders (one per line)', type: 'textarea', full: 1 }, s.po_notes ?? poDef.notes)}${field({ k: 'sc_template', ar: 'نص اتفاقية عقد الباطن القياسي ({{ }} خانات تُعبّأ تلقائياً)', en: 'Standard sub-contract agreement wording ({{ }} fields fill in)', type: 'textarea', full: 1 }, s.sc_template ?? scDef.text)}${field({ k: 'po_conditions', ar: 'الشروط العامة لأوامر الشراء (صفحة ثانية — اتركها فارغة لعدم طباعتها)', en: 'General conditions of purchase (second page — leave empty for none)', type: 'textarea', full: 1 }, s.po_conditions ?? poDef.conditions)}</div>
    <button class="btn" id="save">${tr('حفظ', 'Save')}</button></div>
  <div class="card"><h2>${tr('هوية الشركة: الشعار والختم والتوقيع', 'Company identity: logo, stamp & signature')}</h2><p class="muted">${tr('تظهر تلقائياً في عروض الأسعار والفواتير وأوامر الشراء والخطابات والتقارير المطبوعة. استخدم صورة PNG بخلفية شفافة للختم والتوقيع (حتى ٢ ميجابايت). الختم والتوقيع يُطبعان فقط على المستندات الصادرة من النظام، فاحرص على صلاحيات المستخدمين.', 'Used automatically on quotations, invoices, purchase orders, letters and printed reports. Use a transparent PNG for the stamp and signature (up to 2 MB). The stamp and signature are applied to documents issued by the system — keep user roles tight.')}</p>
    <div class="bar"><button type="button" class="btn" id="pack">${tr('تركيب هوية تريجون الجاهزة (الشعار والختم والبيانات القانونية)', 'Install the Trigon brand pack (logos, stamp, legal details)')}</button></div><div class="grid">${BRX.map(([k, a, e]) => `<div class="kpi"><div class="l">${tr(a, e)}</div><div style="height:90px;display:flex;align-items:center;justify-content:center;background:repeating-conic-gradient(#e6e3dc 0 25%,#fff 0 50%) 0 0/16px 16px;margin:8px 0">${has(k) ? `<img src="/api/brand/${k}?t=${Date.now()}" style="max-height:84px;max-width:100%">` : `<span class="muted">${tr('لم يُرفع', 'not uploaded')}</span>`}</div>
      <input type="file" accept="image/png,image/jpeg,image/webp" data-brand="${k}">${has(k) ? `<button class="btn sec sm" data-brand-del="${k}" style="margin-top:6px">${tr('حذف', 'Remove')}</button>` : ''}</div>`).join('')}</div></div>
  ${window.STANDALONE ? '' : `<div class="card" id="ef"><h2>${tr('إرسال البريد الإلكتروني', 'Email sending')}</h2>
    <div class="f2">${field({ k: 'mail_method', ar: 'طريقة الإرسال', en: 'Sending method', type: 'select', options: [['smtp', tr('SMTP (اسم مستخدم وكلمة مرور)', 'SMTP (username and password)')], ['graph', tr('Microsoft 365 (موصى به لبريد Outlook / Microsoft 365)', 'Microsoft 365 (recommended for Outlook / Microsoft 365 mail)')]] }, s.mail_method || 'smtp')}
      ${field({ k: 'smtp_from', ar: 'عنوان المرسِل (مثل accounts@شركتك.com)', en: 'From address (e.g. accounts@yourco.com)' }, s.smtp_from)}</div>
    <div data-mm="graph"><p class="muted">${tr('سجّل تطبيقاً في Microsoft Entra (entra.microsoft.com ← App registrations ← New registration)، ثم API permissions ← Microsoft Graph ← Application permissions ← Mail.Send ← Grant admin consent، ثم Certificates & secrets ← New client secret وانسخ القيمة (Value). يعمل مع التحقق الثنائي وSecurity defaults، ولا يحتاج كلمة مرور البريد.', 'Register an app in Microsoft Entra (entra.microsoft.com → App registrations → New registration), then API permissions → Microsoft Graph → Application permissions → Mail.Send → Grant admin consent, then Certificates & secrets → New client secret and copy its Value. Works with MFA and security defaults; no mailbox password needed.')}</p>
      <div class="f2">${field({ k: 'graph_tenant', ar: 'Directory (tenant) ID', en: 'Directory (tenant) ID' }, s.graph_tenant)}${field({ k: 'graph_client', ar: 'Application (client) ID', en: 'Application (client) ID' }, s.graph_client)}${field({ k: 'graph_secret', ar: 'Client secret (Value)', en: 'Client secret (Value)', type: 'password' }, '')}</div>
      ${s.graph_secret_set ? `<p class="muted">${tr('السر محفوظ — اتركه فارغاً للإبقاء عليه.', 'Secret saved — leave blank to keep it.')}</p>` : ''}</div>
    <div data-mm="smtp"><p class="muted">${tr('استخدم بيانات SMTP من مزوّد بريد شركتك (Google Workspace أو استضافة الدومين). المنفذ 587 للتشفير STARTTLS و465 للتشفير المباشر.', 'Use the SMTP details from your mail provider (Google Workspace or your domain host). Port 587 uses STARTTLS, 465 uses implicit TLS.')}</p>
    <div class="f2">${E.filter(f => f[0] !== 'smtp_from').map(([k, a, e, t]) => field({ k, ar: a, en: e, type: t }, k === 'smtp_pass' ? '' : s[k])).join('')}${field({ k: 'smtp_secure', ar: 'التشفير', en: 'Encryption', type: 'select', options: [['0', 'STARTTLS (587)'], ['1', 'SSL/TLS (465)']] }, s.smtp_secure ?? '0')}</div>
    ${s.smtp_pass_set ? `<p class="muted">${tr('كلمة المرور محفوظة — اتركها فارغة للإبقاء عليها.', 'Password saved — leave blank to keep it.')}</p>` : ''}</div>
    <button class="btn" id="saveE">${tr('حفظ', 'Save')}</button> <input id="testTo" placeholder="${tr('بريد لإرسال رسالة تجريبية', 'Email for a test message')}" style="width:260px;margin-inline-start:10px"> <button class="btn sec" id="test">${tr('إرسال تجربة', 'Send test')}</button></div>`}
  <div class="card"><div class="bar"><h2 style="margin:0">${tr('المستخدمون والصلاحيات', 'Users & roles')}</h2><span class="sp"></span><button class="btn sm" id="addU">+ ${tr('مستخدم', 'User')}</button></div>
    <div class="tw"><table><thead><tr><th>${tr('المستخدم', 'User')}</th><th>${tr('الدور', 'Role')}</th><th></th></tr></thead><tbody>${users.map(u => `<tr><td>${esc(u.username)}${u.employee_name ? ` <span class="muted">(${esc(u.employee_name)})</span>` : ''}${u.m365_linked ? ` <span class="muted" title="${tr('مربوط بحساب Microsoft 365', 'Linked to a Microsoft 365 account')}">· Microsoft</span>` : ''}</td><td>${tr(...ROLE[u.role])}</td><td><button class="btn sec sm" data-pw="${u.id}">${tr('كلمة مرور', 'Reset password')}</button> <button class="btn sec sm" data-urole="${u.id}">${tr('تغيير الدور', 'Change role')}</button> ${u.role !== 'employee' ? `<button class="btn sec sm" data-ulink="${u.id}" title="${tr('ربط الحساب بملف الموظف (كشف حسابه ومطالباته)', 'Link the account to its employee record (own statement and claims)')}">${tr('الموظف', 'Employee')}</button> ` : ''}${u.two_step ? `<button class="btn sec sm" data-u2fa="${u.id}" title="${tr('المستخدم فقد هاتفه: أوقف التحقق بخطوتين عن حسابه', 'The user lost the phone: switch two-step sign-in off for this account')}">${ico('lock')} ${tr('إيقاف التحقق بخطوتين', 'Reset two-step')}</button> ` : ''}${u.role === 'division_manager' ? `<button class="btn sec sm" data-udiv="${u.id}">${tr('القسم', 'Division')}${u.division_id ? '' : ' (—)'}</button> ` : ''}${['site_engineer', 'foreman', 'manager'].includes(u.role) ? `<button class="btn sec sm" data-uproj="${u.id}">${tr('مشاريعه', 'Projects')} (${u.projects.length})</button> ` : ''}${u.username === ME.username ? '' : `<button class="btn sec sm" data-du="${u.id}">×</button>`}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">${tr('مدير النظام: كل شيء • محاسب: المالية والمحاسبة دون المستخدمين والإعدادات • مدير مشاريع: مشاريعه المسندة إليه فقط بأرقامها ومشترياتها وحضور عمالها، دون أرقام الشركة العامة والرواتب والضرائب • موارد بشرية: الموظفون والإجازات والطلبات والرواتب والخطابات دون الحسابات • عرض فقط: قراءة فقط • موظف: بوابته الخاصة فقط.', 'Admin: everything • Accountant: finance & accounting, no users/settings • Project manager: only the projects assigned to them, with their money, purchasing and crews — no company-wide figures, payroll or tax • HR: employees, leave, requests, payroll, letters — no finance • Viewer: read-only • Employee: own portal only.')}</p></div>` : ''}
    ${ME.role !== 'employee' ? `<div class="card" id="pf"><h2>${tr('ملفي الشخصي (يظهر في توقيع الإيميل)', 'My profile (shown in my e-mail signature)')}</h2><div class="f2">${field({ k: 'display_name', ar: 'الاسم الكامل', en: 'Full name' }, prof.display_name)}${field({ k: 'job_title', ar: 'المسمى الوظيفي', en: 'Job title' }, prof.job_title)}${field({ k: 'mobile', ar: 'الجوال', en: 'Mobile' }, prof.mobile)}${field({ k: 'email', ar: 'بريدي الإلكتروني (تحت اسمي في التوقيع؛ الترويسة تبقى على بريد الشركة من الإعدادات)', en: 'My e-mail (under my name in signatures; the letterhead keeps the company e-mail from Settings)', type: 'email' }, prof.email)}</div><button class="btn sec" id="savepf">${tr('حفظ', 'Save')}</button></div>` : ''}
    <div id="mcpcard"></div>
    <div class="card"><h2>${tr('تغيير كلمة المرور', 'Change password')}</h2><div class="f"><input type="password" id="op" autocomplete="current-password" placeholder="${tr('كلمة المرور الحالية', 'Current password')}"></div><div class="f"><input type="password" id="np" minlength="6" autocomplete="new-password" placeholder="${tr('كلمة مرور جديدة', 'New password')}"></div><button class="btn sec" id="cp">${tr('تغيير', 'Change')}</button></div><div id="tfacard"></div>
    ${admin ? `<div class="card"><h2>${tr('نسخة احتياطية', 'Backup')}</h2><p class="muted">${tr('حمّل نسخة من قاعدة البيانات (تشمل المستندات المرفقة والشعار) واحتفظ بها بشكل دوري. السجلات المالية يجب حفظها ٥–٧ سنوات، وتحتوي النسخة على كلمة مرور البريد فاحفظها في مكان آمن.', 'Download a copy of the database (it includes attached documents and your logo) and keep it safe regularly. Financial records must be kept 5–7 years; the copy contains the SMTP password — store it securely.')}</p><a class="btn sec" href="/api/backup" style="text-decoration:none;display:inline-block">${tr('تحميل النسخة الاحتياطية', 'Download backup')}</a></div><div id="spendcard"></div><div id="restrictedcard"></div><div id="ctlcards"></div>` : ''}<div id="m365card"></div>`);
  if ($('#ctlcards') && window.controlsCards) controlsCards($('#ctlcards')).catch(() => {});
  if ($('#spendcard') && window.spendCard) spendCard($('#spendcard'));
  if ($('#restrictedcard') && window.restrictedCard) restrictedCard($('#restrictedcard')).catch(() => {});
  if ($('#m365card') && window.m365Card) m365Card($('#m365card')).catch(() => {});
  if ($('#tfacard') && window.twoStepCard) twoStepCard($('#tfacard')).catch(() => {});
  if ($('#mcpcard') && !window.STANDALONE) mcpCard($('#mcpcard')).catch(() => {});
  $('#cp').onclick = guard(async () => { await api('POST', 'password', { current: $('#op').value, password: $('#np').value }); $('#np').value = ''; $('#op').value = ''; toast(tr('تم التغيير', 'Password changed')); });
  if ($('#savepf')) $('#savepf').onclick = guard(async () => { const b = {}; ['display_name', 'job_title', 'mobile', 'email'].forEach(k => b[k] = val($('#pf'), k)); await api('PUT', 'profile', b); toast(tr('تم الحفظ', 'Saved')); });
  if (!admin) return;
  $('#pack').onclick = guard(async () => { if (!confirm(tr('سيُركَّب الشعار والختم وتُحدَّث بيانات الشركة القانونية (الاسم، الرخصة، العنوان، ص.ب). متابعة؟', 'This installs the logos and stamp and sets the legal company details (name, licence, address, P.O. Box). Continue?'))) return; await api('POST', 'brand/pack'); S = { ...S, ...(await api('GET', 'settings')) }; toast(tr('تم تركيب الهوية', 'Brand pack installed')); boot(); });
  $('#save').onclick = guard(async () => { const b = {}; [...F.map(f => f[0]), 'vat_registered', 'print_arabic', 'bank_details', 'terms', 'po_notes', 'po_conditions', 'sc_template'].forEach(k => b[k] = val($('#sf'), k)); S = { ...S, ...(await api('PUT', 'settings', b)) }; paintBrand(); toast(tr('تم الحفظ', 'Saved')); });
  if ($('#saveE')) $('#saveE').onclick = guard(async () => { const b = {}; [...E.map(f => f[0]), 'smtp_secure', 'mail_method', 'graph_tenant', 'graph_client', 'graph_secret'].forEach(k => b[k] = val($('#ef'), k)); if (!b.graph_secret) delete b.graph_secret; if (!b.smtp_pass) delete b.smtp_pass; await api('PUT', 'settings', b); toast(tr('تم الحفظ', 'Saved')); render(); });
  if ($('#ef')) { const mm = $('#ef [name=mail_method]'), sync = () => $('#ef').querySelectorAll('[data-mm]').forEach(d => { d.style.display = d.dataset.mm === mm.value ? '' : 'none'; }); mm.onchange = sync; sync(); }
  if ($('#test')) $('#test').onclick = guard(async () => { await api('POST', 'settings/test-email', { to: $('#testTo').value }); toast(tr('تم إرسال رسالة التجربة', 'Test email sent')); });
  document.querySelectorAll('[data-brand]').forEach(inp => inp.onchange = guard(async () => {
    const f = inp.files[0]; if (!f) return;
    if (f.size > 2 * 1024 * 1024) throw new Error(tr('الصورة أكبر من ٢ ميجابايت', 'Image is larger than 2 MB'));
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
    await api('PUT', 'brand/' + inp.dataset.brand, { data }); toast(tr('تم الرفع', 'Uploaded')); render();
  }));
  document.querySelectorAll('[data-brand-del]').forEach(b => b.onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'brand/' + b.dataset.brandDel); render(); } }));
  $('#addU').onclick = guard(async () => {
    const emps = await api('GET', 'employees').catch(() => []);
    const m = modal(`<h2>${tr('مستخدم جديد', 'New user')}</h2><div class="f2">${field({ k: 'username', ar: 'اسم المستخدم', en: 'Username', req: 1 }, '')}${field({ k: 'password', ar: 'كلمة المرور (٦ أحرف على الأقل)', en: 'Password (min 6)', type: 'password', req: 1 }, '')}
      ${field({ k: 'role', ar: 'الدور', en: 'Role', type: 'select', options: Object.keys(ROLE).map(k => [k, tr(...ROLE[k])]) }, 'accountant')}
      <div id="empbox">${field({ k: 'employee_id', ar: 'الموظف المرتبط (إلزامي لحساب موظف، اختياري لغيره: كشف حسابه ومطالباته)', en: 'Linked employee (required for an employee account, optional otherwise: own statement and claims)', type: 'select', options: refOpts(emps, e => e.name, true) }, '')}</div></div>
      <div class="acts"><button class="btn" id="save">${tr('إنشاء', 'Create')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { await api('POST', 'users', { username: val(m, 'username'), password: val(m, 'password'), role: val(m, 'role'), employee_id: val(m, 'employee_id') }); closeModal(); render(); });
  });
  document.querySelectorAll('[data-pw]').forEach(b => b.onclick = guard(async () => { const p = prompt(tr('كلمة المرور الجديدة:', 'New password:')); if (p) { await api('PUT', 'users/' + b.dataset.pw, { password: p }); toast(tr('تم', 'Done')); } }));
  document.querySelectorAll('[data-u2fa]').forEach(b => b.onclick = guard(async () => { if (!confirm(tr('إيقاف التحقق بخطوتين عن هذا الحساب؟', 'Switch two-step sign-in off for this account?'))) return; await api('POST', '2fa/reset', { user_id: +b.dataset.u2fa }); toast(tr('تم', 'Done')); render(); }));
  document.querySelectorAll('[data-ulink]').forEach(b => b.onclick = guard(async () => {
    const emps = await api('GET', 'employees'), u = users.find(x => x.id === +b.dataset.ulink);
    const m = modal(`<h2>${tr('الموظف المرتبط', 'Linked employee')} — ${esc(u.username)}</h2><div class="f2">${field({ k: 'employee_id', ar: 'الموظف', en: 'Employee', type: 'select', options: refOpts(emps, e => e.name, true) }, u.employee_id || '')}</div>
      <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { await api('PUT', 'users/' + u.id, { employee_id: val(m, 'employee_id') || null }); closeModal(); render(); });
  }));
  document.querySelectorAll('[data-urole]').forEach(b => b.onclick = guard(async () => { const r = prompt(tr('الدور:\n', 'Role:\n') + Object.keys(ROLE).join(' / ')); if (r) { await api('PUT', 'users/' + b.dataset.urole, { role: r }); render(); } }));
  document.querySelectorAll('[data-udiv]').forEach(b => b.onclick = guard(async () => {   // the division a division manager runs
    const u = users.find(x => x.id === +b.dataset.udiv), opts = await divisionOpts();
    const m = modal(`<h2>${tr('قسم', 'Division of')} ${esc(u.username)}</h2><p class="muted">${tr('مدير القسم يرى كل مشاريع هذا القسم وموظفيه ورواتبهم ومصروفاته، ولا يرى الأقسام الأخرى ولا أرقام الشركة العامة.', 'A division manager sees every project of this division, its staff with their pay and its expenses — not the other divisions or the company-wide figures.')}</p>
      <select id="udv">${opts.map(([v, l]) => `<option value="${v}" ${+v === +u.division_id ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { await api('PUT', 'users/' + u.id, { division_id: $('#udv', m).value || null }); closeModal(); render(); });
  }));
  document.querySelectorAll('[data-uproj]').forEach(b => b.onclick = guard(async () => {
    const u = users.find(x => x.id === +b.dataset.uproj), projects = await api('GET', 'projects');
    const m = modal(`<h2>${tr('المشاريع المسندة إلى', 'Projects assigned to')} ${esc(u.username)}</h2><p class="muted">${tr('مهندس الموقع والفورمان يرون هذه المشاريع فقط وعمالها. مدير المشاريع يرى أرقام هذه المشاريع فقط (العقد والميزانية والفواتير والدفعات والمشتريات)، دون أرقام الشركة العامة.', 'Site engineers and foremen see only these projects and their crews. A project manager sees the money of these projects only (contract, budget, invoices, payments, purchases), not the company-wide figures.')}</p>
      ${projects.map(p => `<label style="display:block;padding:4px 0"><input type="checkbox" value="${p.id}" ${u.projects.includes(p.id) ? 'checked' : ''}> ${esc(p.code || '')} ${esc(p.name)}</label>`).join('')}
      <div class="acts"><button class="btn" id="save">${tr('حفظ', 'Save')}</button><button class="btn sec" id="cancel">${tr('إلغاء', 'Cancel')}</button></div>`);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = guard(async () => { await api('PUT', 'users/' + u.id, { projects: [...m.querySelectorAll('input[type=checkbox]:checked')].map(x => +x.value) }); closeModal(); render(); });
  }));
  document.querySelectorAll('[data-du]').forEach(b => b.onclick = guard(async () => { if (confirmDel()) { await api('DELETE', 'users/' + b.dataset.du); render(); } }));
};
