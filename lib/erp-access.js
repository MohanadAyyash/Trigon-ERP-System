// Reading and writing the ERP on behalf of a signed-in user (the Claude assistant inside the ERP, and the Claude connector / MCP).
// Every call goes to this server's own /api with THAT user's session, so each route applies its own role, project and record checks,
// validation, numbering and audit log: nothing here widens what the user can do. On top of that:
//   reads   GET, JSON only, from READ_AREAS; secrets always removed, personal identifiers masked (unless allowed), long lists cut
//   writes  POST (create) on WRITE_AREAS or PUT (change) of one record there; never DELETE, never an action route (approve, convert,
//           send, void, pay, award, receive…), never tax invoices, payments, bills, journals, payroll, HR, users or settings
const fail = (status, message) => Object.assign(new Error(message), { status });

const READ_AREAS = new Set(['projects', 'employees', 'parties', 'tasks', 'bills', 'invoices', 'boq_items', 'bank_accounts', 'staff_statements', 'partners',
  'claims', 'accounts', 'variations', 'site_reports', 'quotes', 'purchase_orders', 'project-summary', 'hr', 'documents', 'attendance', 'vat', 'tenders',
  'subcontracts', 'sub_certs', 'stock_moves', 'stock_items', 'statement', 'spend-approvals', 'schedule', 'rfqs', 'petty_topups', 'petty_requests',
  'petty_custody', 'period', 'payroll', 'payments', 'notes', 'ledger', 'journal_entries', 'hire', 'fixed_assets', 'financials', 'expense_claims',
  'equipment', 'einvoice', 'dashboard', 'corporate-tax', 'compliance', 'cheques', 'cashflow', 'bank_guarantees', 'bank', 'approvals', 'aging', 'audit', 'me']);
// records an assistant may create or change (each still through the route's own checks). Money documents, approvals and people are not here.
const WRITE_AREAS = new Set(['parties', 'projects', 'quotes', 'tasks', 'site_reports', 'variations', 'boq_items', 'rfqs', 'purchase_orders', 'notes', 'tenders', 'stock_items']);
// purchase orders: a draft only (sending / receiving / closing goes through spend approval on the screens)
const WRITE_FIELD_RULES = { purchase_orders: b => { if ('status' in b && b.status !== 'draft') throw fail(400, 'A purchase order can be created or changed as a draft only; send it from the ERP after its approval'); } };
const SECRET_KEY = /pass(word)?|hash|salt|token|secret|api_?key|webhook|cookie|totp|otp|private|signature|credential|session|^sid$/i;
const PERSONAL_KEY = /iban|emirates_?id|passport|bank_?account|account_?no|account_?number|routing|person_code|labou?r_?card|visa_?no|uid_?no/i;
const BLOCKED_SEGMENT = /(^|\/)(pdf|file|download|export|backup|print|doc)(\/|$)/i;

function scrub(v, personal = false, depth = 0) {
  if (depth > 10) return null;
  if (Array.isArray(v)) return v.map(x => scrub(x, personal, depth + 1));
  if (typeof v === 'string') return /^data:[\w/+.-]+;base64,/.test(v) ? '[file]' : v.length > 4000 ? v.slice(0, 4000) + '…' : v;
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (SECRET_KEY.test(k)) continue;
    if (PERSONAL_KEY.test(k) && !personal) { out[k] = x == null || x === '' ? x : '[masked]'; continue; }
    out[k] = scrub(x, personal, depth + 1);
  }
  return out;
}
function fit(data, max = 60000) {
  if (JSON.stringify(data).length <= max) return data;
  if (Array.isArray(data)) { let n = data.length; while (n > 1 && JSON.stringify(data.slice(0, n)).length > max) n = Math.floor(n * 0.7); return { total: data.length, returned: n, rows: data.slice(0, n) }; }
  if (data && typeof data === 'object') { const out = {}; for (const [k, x] of Object.entries(data)) out[k] = Array.isArray(x) || (x && typeof x === 'object') ? fit(x, Math.floor(max / Math.max(1, Object.keys(data).length))) : x; return out; }
  return String(data).slice(0, max);
}
const cleanPath = p => String(p || '').trim().replace(/^\/?(api\/)?/, '').replace(/\/+$/, '');
const query = params => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params && typeof params === 'object' ? params : {}).slice(0, 12)) if (/^[a-z0-9_]{1,40}$/i.test(k) && ['string', 'number', 'boolean'].includes(typeof v)) qs.set(k, String(v).slice(0, 200));
  return qs.size ? '?' + qs : '';
};
async function call({ port, cookie, via, proposal, method, path, body }) {
  let r;
  try {
    r = await fetch(`http://127.0.0.1:${port}/api/${path}`, { method, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { cookie, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...(via ? { 'x-trigon-via': via } : {}), ...(proposal ? { 'x-trigon-proposal': String(proposal) } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw fail(502, 'The ERP could not be reached'); }
  const raw = await r.text();
  if (raw.length > 5e6) throw fail(413, 'That page is too large; narrow it with params');
  let data = null; try { data = raw ? JSON.parse(raw) : null; } catch { /* not JSON */ }
  if (r.status === 401) throw fail(403, 'The user\'s sign-in is no longer valid');
  if (r.status === 403) throw fail(403, method === 'GET' ? 'The user\'s role cannot open this page' : (data && data.error) || 'The user\'s role cannot do this');
  if (r.status === 404) throw fail(404, 'No such page or record');
  if (r.status === 400 || r.status === 409 || r.status === 422) throw fail(r.status, (data && data.error) || 'The ERP refused it');   // the ERP's own rule, word for word
  if (!r.ok) throw fail(502, `The ERP returned an error (${r.status})`);
  if (!/application\/json/i.test(r.headers.get('content-type') || '')) throw fail(400, 'That page is not data that can be read here');
  return data;
}
// GET a page as the user: { port, cookie } of a session of that user
async function read(session, input, personal = false) {
  const p = cleanPath(input.path);
  if (!/^[a-z0-9_-]+(\/[a-z0-9_-]+){0,3}$/i.test(p) || !READ_AREAS.has(p.split('/')[0]) || BLOCKED_SEGMENT.test(p)) throw fail(400, 'That page cannot be read by the assistant');
  return fit(scrub(await call({ ...session, method: 'GET', path: p + query(input.params) }), personal));
}
// create (POST area) or change (PUT area/id) one record as the user
async function write(session, input) {
  const p = cleanPath(input.path), method = String(input.method || '').toUpperCase(), [area, id, more] = p.split('/');
  if (!WRITE_AREAS.has(area) || more !== undefined || !/^[a-z_]+$/.test(area)) throw fail(400, `Writing is allowed only on: ${[...WRITE_AREAS].join(', ')} (create, or change one record). Invoices, payments, bills, journals, payroll, HR, approvals and deletions stay with the user in the ERP.`);
  if (method === 'POST' ? id !== undefined : method === 'PUT' ? !/^\d+$/.test(id || '') : true) throw fail(400, 'Use POST <area> to create, or PUT <area>/<id> to change one record');
  const body = input.body && typeof input.body === 'object' && !Array.isArray(input.body) ? input.body : null;
  if (!body || !Object.keys(body).length) throw fail(400, 'Nothing to write: give the fields in body');
  if (JSON.stringify(body).length > 200000) throw fail(413, 'Too much data in one write');
  WRITE_FIELD_RULES[area]?.(body);
  return call({ ...session, method, path: p, body });
}
// ---- proposals: any other change (money documents, deletions, actions) is stored as a proposal and runs only when the user approves
// it in the ERP (modules/mcp.js), as that user. Some areas are never reachable, not even as a proposal: sign-in, users, two-step,
// passwords, settings and integrations (keys, tokens), backups, Claude's own connections, printing / export endpoints.
const NEVER = new Set(['settings', 'users', '2fa', 'password', 'profile', 'setup', 'login', 'logout', 'backup', 'm365', 'mcp', 'copilot',
  'auth', 'push', 'brand', 'doc', 'export', 'report-pdf', 'zoho', 'zoho-sync', 'health', 'audit']);
const PLACEHOLDER = /^\$(\d{1,3})\.id$/;                       // "$2.id" = the id returned by step 2 of the same proposal
function checkStep(st, n) {
  const method = String(st && st.method || '').toUpperCase(), p = cleanPath(st && st.path);
  if (!['POST', 'PUT', 'DELETE'].includes(method)) throw fail(400, `Step ${n}: method must be POST, PUT or DELETE`);
  const segs = p.split('/');
  if (!p || segs.length > 5 || !segs.every((x, i) => /^[a-z0-9_-]{1,40}$/i.test(x) || (i > 0 && PLACEHOLDER.test(x)))) throw fail(400, `Step ${n}: path "${p}" is not an ERP address`);
  if (NEVER.has(segs[0].toLowerCase())) throw fail(400, `Step ${n}: "${segs[0]}" cannot be changed by Claude, not even as a proposal`);
  if (BLOCKED_SEGMENT.test(p)) throw fail(400, `Step ${n}: printing, files and exports are not changes`);
  const body = st.body == null ? null : st.body;
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) throw fail(400, `Step ${n}: body must be an object`);
  if (method !== 'DELETE' && (!body || !Object.keys(body).length)) throw fail(400, `Step ${n}: nothing to write (body is empty)`);
  if (JSON.stringify(body || {}).length > 200000) throw fail(413, `Step ${n}: too much data`);
  return { method, path: p, body, note: String(st.note || '').slice(0, 300) };
}
// "$2.id" in a path segment or a body value → the id the 2nd step returned
function fillIds(v, results) {
  if (typeof v === 'string') { const m = PLACEHOLDER.exec(v); if (!m) return v; const r = results[+m[1] - 1]; if (!r || r.id == null) throw fail(400, `"${v}" refers to a step without a new id`); return r.id; }
  if (Array.isArray(v)) return v.map(x => fillIds(x, results));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillIds(x, results)]));
  return v;
}
module.exports = { READ_AREAS, WRITE_AREAS, NEVER, scrub, fit, read, write, call, checkStep, fillIds, cleanPath, fail };
