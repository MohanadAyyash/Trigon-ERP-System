# Global search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One search box (the existing Ctrl K "Go to") that finds pages and records across the ERP by number, name, date/month or amount, within each user's permissions.

**Architecture:**
- The server side is a new module, `modules/search.js`, that handles `GET /api/search?q=` (resource `search`, open to every staff role).
- It builds results per kind from `enrich()`, `ctx.poView` and the tables. Each kind is filtered by `can(role,'GET',<resource>)`, by `ctx.siteScope(me)` and by `ctx.restricted`.
- The client keeps the page-name hits and adds record hits from the endpoint. Clicking a hit opens the record.

**Tech Stack:** Node ≥ 22.5 with `node:sqlite`; plain browser JS; no new dependency.

**Spec:** `docs/superpowers/specs/2026-12-13-global-search-design.md`

## Global Constraints
- No runtime dependency. `npm run build:standalone` must keep building, so no Node-only API may run at module top level.
- AR and EN text must stay in step. No emoji in `public/*.js`.
- Never show a record the user cannot open in its section. Site roles: their projects only, no amounts. office_admin: nothing of restricted persons' pay.
- Limits: at most 8 hits per kind and 60 in total. The query is trimmed and must be at least 2 characters (digits-only queries count). It is cut at 80 characters.
- Amount match: the number equals `total`, the amount without VAT (`subtotal` / `amount`) or `balance`, to 0.005.

## Review Focus
- A query with commas, Arabic-Indic digits or "AED", e.g. `١٢,٥٠٠` or `AED 12,500.00`, must find 12500.
- A site engineer searching a client name or an amount must get no money values and no other projects' records.
- office_admin searching the administrator's name or salary amount must get the employee row without pay and no payroll hit for that salary.
- An Arabic query with hamza or taa marbuta variations (`احمد` vs `أحمد`, `مؤسسة` vs `مؤسسه`) must match.
- Clicking a hit for the page already open must still open the record (the hash is unchanged, so no hashchange fires).

---

### Task 1: Server search endpoint

**Files:**
- Create: `modules/search.js`
- Create: `test-search.js`
- Modify: `server.js` (MODULES list); `lib/acl.js` (`search: [STAFF, []]`); `package.json` (add `test-search.js` to `npm test`)

**Interfaces:**
- Produces: `GET /api/search?q=<text>` returns `{ q, hits: [{ kind, id, title, sub, date, amount|null, route, open }] }`.
  - `kind` is one of `invoice, quote, bill, payment, po, rfq, subcontract, project, party, employee, payroll, tender, document, task`.
  - `route` is the page route to open (e.g. `invoices`, `projects/12`, `payroll`).
  - `open` is one of `{ type:'invoice'|'quote'|'bill', id }`, `{ type:'row', id }` or `{ type:'month', month:'YYYY-MM' }`.
  - `amount` is `null` when the role may not see money (not `ACLX.MONEY.includes(role)` or a site role).
- Produces: `ctx.searchNorm(s) -> string`: lower case, Arabic letter folding (أإآ→ا, ة→ه, ى→ي, tatweel and diacritics removed), Arabic-Indic digits→Latin.

- [ ] **Step 1: Write the failing tests** in `test-search.js` (pattern of `test-office-admin.js`; fake data):
  - `search?q=INV-0001` → the first hit is `kind:'invoice'` with that number.
  - Client name, partial and case-insensitive → its invoices, quotes and party.
  - `q=12,500` and `q=١٢٥٠٠` → an invoice and a bill whose total is 12500, and a PO with total 12500.
  - `q=2026-10` and `q=October 2026` → `{kind:'payroll', open:{type:'month', month:'2026-10'}}` for admin.
  - `q=T00` → employees by number.
  - Arabic folding: an employee named `أحمد` is found by `احمد`.
  - Roles:
    - site_engineer: no hits outside the assigned project, and every `amount === null`;
    - viewer: no payroll or employee kinds (viewer cannot read payroll);
    - office_admin: the restricted admin's salary amount gives no payroll hit, and the admin's employee hit has no amount.
  - `q=a` (1 character) → `hits: []`, status 200. An unauthenticated request → 401.
- [ ] **Step 2: Run** `node --no-warnings test-search.js`. Expected: FAIL (404 / route missing).
- [ ] **Step 3: Implement `modules/search.js`.** It exports `ctx => ({ handle(req,res,url,[a],me) })` and handles `a==='search' && GET`.
  - Build per-kind candidate lists only for readable resources: `invoices, quotes, bills, payments, purchase_orders, rfqs, subcontracts, projects, parties, employees, payroll, tenders, documents, tasks`. Use document-module rules for documents and the collab rules for tasks.
  - Match every query word against the normalised text. Rank: exact reference = 0, amount = 1, prefix = 2, contains = 3; then the newest date.
  - Parse a number from the query by stripping `AED`, `درهم`, commas and spaces.
  - Parse months from `YYYY-MM`, `MM/YYYY`, or month names in AR and EN (current year if none given).
  - Apply `ctx.siteScope(me)` project sets, and `ctx.restricted.filter/employee` for employee and payroll kinds.
- [ ] **Step 4: Run** `node --no-warnings test-search.js`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 2: Search in the Ctrl K box and opening a hit

**Files:**
- Modify: `public/app.js` (`openGoto`, `render`, box label "بحث… / Search…"); `public/style.css` (result group heading, highlighted row `.found`)
- Test: browser smoke script (Playwright, scratch, not committed) plus `test-ui-shell.js` / `test-nav.js` unchanged and passing

**Interfaces:**
- Consumes: `GET /api/search` (Task 1).
- Produces: `openHit(hit)`:
  - `invoice` → `openInvoice(id)` after `go('invoices')`;
  - `quote` → the docModal of the quotes page;
  - `bill` → `openBill(id)`;
  - `month` → `sessionStorage.pm = month; go('payroll')`;
  - `row` → set `FOCUS = {route, id}` and go to the route. If the route is the current one, call `render()`. After `render()`, if `FOCUS` matches, find `#main tr[data-id="<id>"]`, scroll it into view, add the class `found` and click it.

- [ ] **Step 1:** Change `openGoto`: page hits first (as today). Then, after 200 ms of no typing with ≥ 2 characters, fetch `search?q=` and append groups. Each group has a heading (AR/EN kind name) and rows showing title, sub, date and amount when not null. Arrow keys and Enter move over all rows. A stale response is ignored (compare the query).
- [ ] **Step 2:** Add `openHit` and the `FOCUS` handling in `render()`.
- [ ] **Step 3:** Run the smoke script.
  - As admin: type an invoice number → Enter opens the invoice modal.
  - Type `2026-10` → payroll for that month.
  - Type an amount → hits of several kinds.
  - As site_engineer: no amounts shown.
  - Expect no page errors.
- [ ] **Step 4:** Run `SKIP_PDF=1 npm test` and `npm run build:standalone`. Both pass.
- [ ] **Step 5:** Guide: in the AR/EN section that explains the Go to box (search `Ctrl K` in `docs/USER-GUIDE-*.md`), add what can be searched and the amount search. Run `npm run build:guide`. Commit, push the branch, open the PR.
