// Central role-based access table. Enforced on the server for every API call.
// Contracting roles: site engineer (progress, site diary, crews, material requests), foreman (crew attendance, site diary),
// quantity surveyor (BOQ, variations, quotations, tenders, subcontract valuations), procurement (suppliers, RFQs, POs, stock),
// storekeeper (stock and deliveries). Site roles never see money (contract values, costs, profit).
// Office administrator (office_admin): prepares and follows up; the administrator approves, pays and posts. She keeps clients and
// suppliers, tenders and quotations, RFQs and POs, employees (personal data), leave / requests / letters / attendance, prepares the
// payroll run (never finalizes, pays or makes the bank file), enters supplier bills as drafts and petty-cash expenses as claims
// waiting for approval; she only views projects, sales invoices, ageing / statements, stock, equipment and hire; no ledger, bank,
// tax, partners, users or settings, and no approve / post / pay / void / convert / delete. The personal money of the "restricted
// persons" (Settings) is removed from everything she can read (lib/restricted.js).
// Partner (partner): a read-only account for the company's partners. Reads every money screen the accountant reads (banks, ledger,
// trial balance, financial statements, VAT and corporate tax, partners' accounts, projects and their costs, invoices, bills, petty cash
// in totals) and prints / exports them; never changes, approves, pays, posts or deletes anything. Staff pay only in totals: no
// employee records, payroll lines, payslips, employee statements or HR, and no petty cash or expense-claim screens per employee
// (PARTNER_NO): both reach them through the ledger and the statements (salaries as monthly totals, petty cash on 1030).
const PARTNER = 'partner';
const PARTNER_NO = ['employees', 'payroll', 'staff_statements', 'hr', 'leave_requests', 'hr_requests', 'letters', 'attendance', 'bill-drafts', 'reminder-drafts', 'zoho', 'users',
  'petty_custody', 'petty_topups', 'petty_requests', 'expense_claims'];
const PARTNER_OWN = ['push', 'notifications', 'password', '2fa', 'm365', 'profile', 'mcp', 'me'];   // own devices, inbox, sign-in, connector and self-service
const DOC_RES = { trial_balance: 'ledger', journal: 'ledger', financials: 'ledger', assets: 'fixed_assets', stock: 'stock_items', payslips: 'payroll', partner_statement: 'partners', employee_statement: 'staff_statements', custody_receipt: 'petty_custody', ipc: 'invoices', pay_app: 'claims', sc_agreement: 'subcontracts' };
const FIN = ['admin', 'accountant'];
const OPS = ['admin', 'accountant', 'manager'];
const READERS = ['admin', 'accountant', 'manager', 'viewer', PARTNER];
const HR = ['admin', 'hr'];
const SITE = ['site_engineer', 'foreman'];
// company-wide money (cash, banks, cheques, cash flow, guarantees, ageing, statements, the dashboard totals, the tenders pipeline): not the
// project manager's, who sees only the money of the projects assigned to them (server.js siteScope / MONEY_ROWS)
const COMPANY = ['admin', 'accountant', 'viewer', PARTNER];
const MONEY = [...READERS, 'qs'];                                          // may see contract values, costs, margins
const OA = 'office_admin';
const ROLES = ['admin', 'accountant', 'manager', 'division_manager', 'qs', 'site_engineer', 'foreman', 'procurement', 'storekeeper', 'hr', OA, 'viewer', PARTNER, 'employee'];
const STAFF = ROLES.filter(r => r !== 'employee');

// resource: [roles that can read, roles that can write]
const ACL = {
  parties: [[...READERS, 'qs', 'procurement', OA], [...OPS, 'procurement', OA]], projects: [[...READERS, 'hr', 'qs', ...SITE, 'procurement', 'storekeeper', OA], OPS],
  quotes: [[...MONEY, OA], [...FIN, 'qs', OA]], invoices: [[...MONEY, OA], FIN], bills: [[...READERS, 'procurement'], FIN], payments: [READERS, FIN],
  boq_items: [[...MONEY, 'site_engineer'], [...OPS, 'qs', 'site_engineer']], variations: [[...MONEY, 'site_engineer'], [...OPS, 'qs']],
  site_reports: [[...READERS, 'qs', ...SITE], [...OPS, ...SITE]],
  purchase_orders: [[...READERS, 'procurement', 'storekeeper', OA], [...OPS, 'procurement', OA]], rfqs: [[...READERS, 'procurement', 'site_engineer', OA], [...OPS, 'procurement', 'site_engineer', OA]],
  subcontracts: [[...MONEY, 'procurement'], [...OPS, 'qs']], sub_certs: [MONEY, [...OPS, 'qs']],
  stock_items: [[...READERS, 'procurement', 'storekeeper', 'site_engineer', OA], [...OPS, 'procurement', 'storekeeper']], stock_moves: [[...READERS, 'procurement', 'storekeeper', 'site_engineer', OA], [...OPS, 'procurement', 'storekeeper']],
  fixed_assets: [[...FIN, 'manager'], FIN], petty_topups: [FIN, FIN], partners: [FIN, FIN], partner_txns: [FIN, FIN], partner_allocations: [FIN, FIN], expense_claims: [[...OPS, OA], [...OPS, OA]], petty_requests: [OPS, OPS], petty_custody: [['admin', 'accountant', OA], FIN], staff_statements: [['admin', 'accountant', 'hr'], []],
  employees: [['admin', 'accountant', 'hr', OA], [...HR, OA]], payroll: [['admin', 'accountant', 'hr', OA], ['admin', 'accountant', 'hr', OA]],
  leave_requests: [[...HR, OA], [...HR, OA]], hr_requests: [[...HR, OA], [...HR, OA]], attendance: [['admin', 'hr', 'manager', ...SITE, OA], ['admin', 'hr', 'manager', ...SITE, OA]], hr: [[...HR, OA], [...HR, OA]], letters: [[...HR, OA], [...HR, OA]],
  'bill-drafts': [[...FIN, OA], [...FIN, OA]], 'reminder-drafts': [[...FIN, OA], [...FIN, OA]], search: [STAFF, []], divisions: [STAFF, []],
  accounts: [FIN, FIN], journal_entries: [FIN, FIN], ledger: [FIN, FIN], bank: [FIN, FIN], bank_accounts: [COMPANY, FIN], financials: [FIN, FIN],
  dashboard: [COMPANY, []], 'project-summary': [MONEY, []], vat: [['admin', 'accountant', 'viewer'], []], 'corporate-tax': [FIN, []], compliance: [[...FIN, OA], []], einvoice: [FIN, []],
  claims: [MONEY, [...OPS, 'qs']], 'sc-agreement': [[...MONEY, 'procurement'], [...OPS, 'qs']], 'sc-template': [['admin'], []], zoho: [FIN, FIN], aging: [[...COMPANY, OA], []], statement: [[...COMPANY, OA], FIN], tenders: [[...COMPANY, 'qs', OA], ['admin', 'accountant', 'qs', OA]],
  audit: [['admin'], []], backup: [['admin'], ['admin']], cheques: [COMPANY, []], cashflow: [COMPANY, []], 'report-pdf': [STAFF, STAFF], hire: [[...READERS, 'qs', 'procurement', ...SITE, 'storekeeper', OA], [...OPS, 'procurement', ...SITE]], equipment: [[...READERS, 'qs', ...SITE, 'storekeeper', OA], [...OPS, ...SITE, 'storekeeper']], schedule: [[...READERS, 'qs', ...SITE, OA], [...OPS, 'qs', 'site_engineer', OA]], 'spend-approvals': [[...OPS, 'procurement', 'qs', OA], [...OPS, 'procurement', 'qs', OA]], bank_guarantees: [[...COMPANY, 'qs'], FIN], period: [FIN, ['admin']], users: [['admin', 'hr'], ['admin', 'hr']],
};

// office administrator: the actions that approve, post, pay, send to the bank, convert, void or undo — never hers, whatever the resource
const OA_NEVER = ['decide', 'approve', 'finalize', 'pay', 'sif', 'void', 'convert', 'credit-note', 'reimburse', 'handover', 'return', 'undo', 'post', 'progress-invoice', 'advance-invoice', 'pc-invoice', 'allocate', 'reverse', 'send'];
// …and no deletion, except her own inbox / devices / tasks / notes, withdrawing her own petty cash request (me/…) or her own waiting draft bill / spend request
const OA_DELETE = ['push', 'notifications', 'tasks', 'notes', 'me', 'bill-drafts', 'reminder-drafts', 'spend-approvals'];
function can(role, method, a, b, c, d) {
  const read = method === 'GET';
  if (role === 'admin') return true;
  if (role === PARTNER) {                                                // read-only: nothing is ever changed, approved or deleted
    if (!read) return PARTNER_OWN.includes(a) && (a !== 'me' || ['statement', 'claims', 'petty'].includes(b));
    if (PARTNER_NO.includes(a) || ((a === 'doc' || a === 'export') && PARTNER_NO.includes(DOC_RES[b] || b))) return false;
    if (a === 'doc' && b === 'letter') return false;
    role = 'accountant';                                                 // …and reads what the accountant reads
  }
  // division manager: what a project manager may do, on every project of their division (server.js siteScope), plus reading their
  // division's staff and payroll lines (each employee's pay — the owner's decision). Never the bank file or any payroll action.
  if (role === 'division_manager') {
    if (read && a === 'employees') return true;
    if (read && a === 'payroll' && !b) return true;
    // quotations of their division: prepare them (new, change a draft, revise). Sending, the acceptance link, converting to a project and
    // deleting stay with the administrator / accountant. No `b` on a PUT = "may they send / store it" (Outlook, SharePoint, share link): no.
    if (a === 'quotes' && !read) return (method === 'POST' && (!b || c === 'revise')) || (method === 'PUT' && !!b && !c);
    role = 'manager';
  }
  if (role === OA && !read && ([b, c, d].some(x => OA_NEVER.includes(x)) || (method === 'DELETE' && !OA_DELETE.includes(a)))) return false;
  if (role === OA && a === 'payroll' && b === 'sif') return false;                       // the bank (WPS) file: never hers, not even to download
  if (role === OA && a === 'hr' && !read && ['loans', 'flows'].includes(b)) return false;   // advances pay money out; approval flows are settings
  if (role === OA && a === 'hr' && b === 'offboarding' && d === 'complete') return false;   // completing offboarding books the end-of-service settlement
  if (role === OA && a === 'approvals' && !read) return false;                           // never decides an approval step
  if (role === OA && a === 'purchase_orders' && c === 'receive') return false;            // receiving goods records the supplier bill (ledger)
  if (['push', 'notifications', 'approvals', 'tasks', 'notes'].includes(a)) return true;   // own devices/inbox/tasks; the modules check each record
  if (role === 'employee') return ['me', 'password', 'profile', '2fa', 'm365'].includes(a) || (a === 'brand' && read) || (a === 'settings' && read);
  if (a === 'password' || a === '2fa' || a === 'm365' || a === 'mcp' || a === 'documents' || a === 'profile') return true;   // mcp: own Claude connector connections (the module checks each one)
     // m365: own Microsoft link only (Phase 1C)                 // documents enforce per-entity rules in their own module
  if (a === 'brand') return read;
  if (a === 'settings') return read && b !== 'test-email';
  if (a === 'me' && (b === 'statement' || b === 'claims' || b === 'petty')) return true;   // own statement and expense claims: any user linked to an employee (the module checks the link)
  if (a === 'me') return false;                                           // self-service endpoints are for linked employee accounts only
  // printable documents and exports follow the read rule of the underlying resource
  if (a === 'doc' || a === 'export') {
    const target = a === 'doc' ? b : b;
    const rule = ACL[target] || ACL[DOC_RES[target]];
    if (target === 'letter') return HR.includes(role) || role === OA;
    return !!rule && rule[0].includes(role);
  }
  const rule = ACL[a];
  if (!rule) return false;
  if (a === 'invoices' && c === 'void') return false;                                      // voiding a tax invoice: administrator only (others issue a credit note)
  if (c === 'progress-invoice' || c === 'advance-invoice' || c === 'approve') return FIN.includes(role);
  if (a === 'claims' && b === 'pc-invoice') return FIN.includes(role);                     // tax invoice from a main contractor's PC
  if (a === 'projects' && ['contract', 'budget', 'updates'].includes(c)) return read ? MONEY.includes(role) : OPS.includes(role);   // money views of a project
  return read ? rule[0].includes(role) : rule[1].includes(role);
}
module.exports = { can, ACL, ROLES, STAFF, FIN, OPS, READERS, HR, SITE, MONEY, OA, COMPANY, PARTNER, PARTNER_NO };
