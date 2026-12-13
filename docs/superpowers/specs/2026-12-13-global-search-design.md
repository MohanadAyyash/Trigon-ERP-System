# Global search (design)

## Intent
Find any record from anywhere, including the home page, without opening its section first. Examples: a sales invoice by number or
client, a payroll month, an employee, or every document with a given amount. The owner usually searches by **invoice number**, by
**client name** or by **amount**, and wants to see invoices and purchases that carry the same amount.

## Goals
- One box: the existing "Go to… (Ctrl K)" box in the side menu becomes "Search…" and still finds pages.
- Records it finds:
  - sales invoices and credit notes; quotations;
  - supplier bills, payments and receipts;
  - purchase orders, RFQs and subcontracts;
  - projects, clients and suppliers, tenders;
  - employees and payroll months;
  - documents and tasks.
- **Amount search:** typing a number (commas or Arabic digits are fine) lists invoices, bills, POs, quotations and payments whose total
  (with VAT), amount without VAT or open balance equals that number to the fils.
- Each result shows its kind, number or name, date and party, plus the amount when the user's role may see money. Clicking it opens the
  record: the invoice modal, the page with the row opened and highlighted, or payroll on that month.

## Non-goals
- Searching inside attachment contents.
- Searching ledger lines or journals as their own kind. Accounting roles can still reach those pages through the box.
- Fuzzy or typo-tolerant matching.

## Anti-goals (a failure even if it works)
- Showing anything the user cannot open in its own section. Every result is checked against:
  - the same role rules (`can(role,'GET',resource)`);
  - the site scope of site roles (their projects only, never amounts);
  - the office administrator's restricted persons (no salary or payroll line of a restricted person).
- Slowing the server noticeably for one keystroke.

## Approach (agreed)
- A server endpoint `GET /api/search?q=` in a new module `modules/search.js`. It builds results per kind from the same data the
  sections use (`enrich()`, the PO view and the tables), filters by role, scope and restriction, ranks, and returns up to 8 per kind.
- The client calls it from the Ctrl K box with a short debounce. Page-name hits stay first.

Other approaches considered:
- A separate search page: one more place to go, which is what the owner wants to avoid.
- Client-side search over downloaded lists: it would need every list loaded in the browser, and it is harder to keep inside the
  role rules.

## Builder's calls
- Matching:
  - case-insensitive, Arabic normalised (أ/إ/آ→ا, ة→ه, ى→ي) and Arabic-Indic digits→Latin;
  - every word of the query must appear somewhere in the record's text;
  - an exact number or reference match ranks first.
- Month search: `2026-10`, `10/2026`, or a month name (Arabic or English) with or without a year. It gives the payroll month for roles
  that can read payroll.
- Opening a record: invoices and quotations through their existing modals; other kinds through the page route plus the row id. The page
  opens that row when it is a standard list, otherwise it scrolls to the row and highlights it.
- The search request is not audited (read only).
- Guide: a short paragraph in the AR and EN sections about the Go to box.
