# Trigon ERP — User Guide (English)

> Arabic version: [USER-GUIDE-AR.md](USER-GUIDE-AR.md)
>
> This guide follows the screens of the system step by step, in the order a contracting company normally works:
> set up the company → clients → tender → quotation → project → invoicing and collection → purchasing → HR and payroll → accounting and tax.
> Button and menu names are written **in bold**, exactly as they appear in the English interface.
>
> **Searchable guide inside the system:** click **📘 User guide** in the side menu, or **❓ Help** on any page to open the part that explains it. Type any word in the search box (e.g. retention, add employee, SIF) to show only the matching sections, with the word highlighted.
>
> **Reading the screenshots:** every image is taken from the system itself with demo data. A red box marks the button or field, its number matches the numbered explanation under the image, and the arrow links each callout to its place on the screen.

---

## Contents

1. [Getting started](#1-getting-started)
2. [First-time setup (administrator)](#2-first-time-setup-administrator)
3. [Users and roles](#3-users-and-roles)
4. [Clients and suppliers](#4-clients-and-suppliers)
5. [Tenders and opportunities](#5-tenders-and-opportunities)
6. [Quotations](#6-quotations)
7. [Projects](#7-projects)
8. [Sales invoices](#8-sales-invoices)
9. [Payments and receipts](#9-payments-and-receipts)
10. [Ageing and statements of account](#10-ageing-and-statements-of-account)
11. [Site diary](#11-site-diary)
12. [Requests for quotation (RFQ) and purchase orders](#12-requests-for-quotation-rfq-and-purchase-orders)
13. [Expenses and purchases](#13-expenses-and-purchases)
14. [Subcontracts and payment certificates](#14-subcontracts-and-payment-certificates)
15. [Stock](#15-stock)
16. [Assets and equipment](#16-assets-and-equipment)
17. [Petty cash](#17-petty-cash)
18. [Adding an employee](#18-adding-an-employee)
19. [Attendance and overtime](#19-attendance-and-overtime)
20. [Leave](#20-leave)
21. [Employee requests and salary advances](#21-employee-requests-and-salary-advances)
22. [Approvals](#22-approvals)
23. [Official letters](#23-official-letters)
24. [Payroll and WPS](#24-payroll-and-wps)
25. [Employee leaving and final settlement](#25-employee-leaving-and-final-settlement)
26. [HR dashboard: approval chains and attendance rules](#26-hr-dashboard-approval-chains-and-attendance-rules)
27. [Employee portal (for staff)](#27-employee-portal-for-staff)
28. [Accounting](#28-accounting)
29. [Zoho Books link](#29-zoho-books-link)
30. [Tax and compliance](#30-tax-and-compliance)
31. [Tasks, notes and notifications](#31-tasks-notes-and-notifications)
32. [Printing, PDF, Excel and mobile](#32-printing-pdf-excel-and-mobile)
33. [Backup and good practice](#33-backup-and-good-practice)
34. [Common questions](#34-common-questions)
35. [Post-dated cheques](#35-post-dated-cheques)
36. [Cash-flow forecast](#36-cash-flow-forecast)
37. [Bank guarantees](#37-bank-guarantees)
38. [Spend approvals](#38-spend-approvals)
39. [Closing the accounting period](#39-closing-the-accounting-period)
40. [Two-step sign-in](#40-two-step-sign-in)
41. [Equipment log](#41-equipment-log)
42. [Project programme (Gantt)](#42-project-programme-gantt)
43. [Hired labour and rented equipment](#43-hired-labour-and-rented-equipment)
44. [Microsoft 365: SharePoint, Outlook and Teams](#44-microsoft-365-sharepoint-outlook-and-teams)
45. [Partners: capital, loans and current accounts](#45-partners-capital-loans-and-current-accounts)
46. [Expense claims and employee statements](#46-expense-claims-and-employee-statements)
47. [Petty cash held by employees](#47-petty-cash-held-by-employees)
48. [Trigon Copilot (read-only assistant)](#48-trigon-copilot-read-only-assistant)

---

## 1. Getting started

### 1.1 Opening the system
1. Open the system's address in Chrome, Edge or Safari:
   - In the office: `http://<server-IP>:3000`
   - Online: your sub-domain, for example `https://erp.trigon.ae`
2. Enter your **Username** and **Password**, then press **Sign in**.
3. After 8 wrong passwords the account is locked for a while. Ask the administrator to reset your password if you forgot it.

<!--img-->

**📷 Sign-in screen**

![Sign-in screen](../public/guide/img/en/02-login.jpg)

1. The username the administrator gave you.
2. Your password. After 8 wrong attempts the account is locked for a while.
3. Press Sign in.
4. Switch between Arabic and English.

<!--/img-->

### 1.2 Language
- On the sign-in screen, click **English / عربي** under the button.
- After signing in, use the **English / عربي** button at the bottom of the side menu. The whole interface switches direction (RTL/LTR).

### 1.3 The screen
- **Side menu** (on the right in Arabic, on the left in English) grouped as: Projects & sales, Procurement & stock, Accounting, Human resources, Tax & compliance.
- You only see the pages your role allows (see section 3).
- Each group of the menu is collapsed: click its title to open it, and the group that was open closes. The group of the page you are on opens by itself, and the menu stays where it is when you move between pages.
- **🔍 Search…** at the top of the menu (or **Ctrl+K**, **⌘K** on a Mac), from any page including the home page. You can type:
  - part of a page name (e.g. payroll, cheque, VAT);
  - a document number (`INV-2026-014`, `PO-…`);
  - a client, supplier, project or employee name, or an employee number (`T007`);
  - a payroll month (`2026-10`, `10/2026`, `October 2026`, `رواتب أكتوبر`);
  - **an amount** (`12500`, `12,500` or `AED 12,500.00`). An amount lists every sales invoice, supplier bill, purchase order, quotation and payment of that amount: total with VAT, amount without VAT or open balance.

  Results are grouped by kind. **Enter** or a click opens the record: the invoice itself, the payroll of that month, or the page with that row opened and highlighted. The arrow keys move between results and **Esc** closes the box. Only what your role may open is found. Site engineers and foremen see their projects only and no amounts, and the office administrator never sees a restricted person's pay.
- On a phone the menu opens from the **☰** button at the top.
- Most lists work the same way: **+ Add** (or **+ New**) opens a form; click any row to open and edit it; **Save** stores it; **Delete** removes it (when allowed).
- Every page has a **🖨 Print on letterhead** button, and most lists have an **Excel** button.
- **Logout** is at the bottom of the side menu.

<!--img-->

**📷 The dashboard after signing in**

![The dashboard after signing in](../public/guide/img/en/03-dashboard.jpg)

1. The side menu: every section of the system in collapsible groups (click a title to open it), with **Go to…** above them; you only see what your role allows. Language and Logout buttons are at its bottom.
2. Company KPIs: active projects, contract value, invoiced, expenses, profit, cash, receivables and retention. Below: **Client balances** as three bars to one scale (overdue, not yet due, all open balances), cash flow, compliance alerts, overdue invoices and profit per project.
3. Prints the current page on the company letterhead with stamp and signature. It is on every page.

<!--/img-->

---

## 2. First-time setup (administrator)

### 2.1 Create the administrator account
1. The first time the system opens, it shows **First-time setup**.
2. Enter **Username**, **Password** (at least 6 characters) and **Company name**.
3. On an online server you may be asked for a **Setup token** — it is the `SETUP_TOKEN` value in the server's `.env` file.
4. Press **Create account**. You are now signed in as administrator.

<!--img-->

**📷 First-time setup screen**

![First-time setup screen](../public/guide/img/en/01-setup.jpg)

1. Type an administrator username, e.g. admin. You will use it every time you sign in.
2. A strong password of at least 6 characters. Do not share it.
3. The company name as it will show in the system (you can change it later in Settings).
4. Press Create account; you are signed in as administrator right away.
5. Switches the interface language before you start.

<!--/img-->

### 2.2 Company details
Menu: **Settings** → first card.
1. Fill in:
   - **Company name (English)** and **Company name (Arabic)**
   - **Legal name as on the trade licence / TRN certificate** — printed with the TRN at the top of tax invoices, credit notes and subcontractor certificates, and in their footer (the logo and other documents keep the brand name)
   - **VAT TRN (15 digits)** — required to issue tax invoices
   - **Corporate tax TRN**
   - **Phone**, **Email**, **Website**, **P.O. Box**, **Address (English)**, **Address (Arabic)**
   - **Document reference prefix (e.g. TC)** — quotations are numbered like `TC26/12-CLIENT` (year / month - client code, see 6.1), letters like `TC26/01-CLIENT` (year / running number)
   - **Licence authority**, **Trade licence no.**, **Licence expiry** (you get an alert before it expires)
   - **Default VAT %** (normally 5) and **Currency** (AED)
   - **MOHRE establishment ID (13 digits)**, **Company bank**, **Company bank routing code (9 digits)**, **Company IBAN** — all needed for the WPS salary file
   - **Document footer text**
2. **VAT registered?** — choose **No** if the company is not registered yet: invoices then default to 0% VAT and are titled "Invoice" instead of "Tax invoice".
   - **Arabic labels on printed documents** — default **No — English only**: invoices, quotations and statements print in English only. Choose **Yes** to print the titles in both languages (e.g. `Quotation / عرض سعر`) and the Arabic title on the quotation cover. Official letters stay on the bilingual letterhead.
3. **Bank details (shown on invoices)** — the text printed on every invoice for clients to pay you.
4. **Default quotation terms** — pre-filled into every new quotation.
5. Press **Save**.

<!--img-->

**📷 Settings — company details**

![Settings — company details](../public/guide/img/en/04-settings-company.jpg)

1. Company name in English and Arabic as on the licence; printed on every document.
2. VAT TRN (15 digits). Without it tax invoices are not valid.
3. Numbering prefix, e.g. TC, so quotations are numbered TC26/12-CLIENT.
4. MOHRE establishment ID, company bank, routing code and IBAN: all required for the WPS salary file.
5. If the company is not VAT-registered yet choose No: VAT becomes 0% and documents are titled Invoice.
6. Bank details printed at the bottom of every invoice so clients can pay you.
7. Remember to press Save after any change.

<!--/img-->

### 2.3 Logo, stamp and signature
Menu: **Settings** → **Company identity: logo, stamp & signature**.
1. Quick way: press **Install the Trigon brand pack (logos, stamp, legal details)** and confirm. This installs the Trigon logos and the legal details (name, licence, address, P.O. Box).
2. Or upload each image yourself (PNG with transparent background, up to 2 MB): **Primary logo**, **Arabic logo (official letterhead)**, **Reversed logo**, **Logo line (e-mail signature)**, **Mark only**, **Official stamp**, **Authorised signature**.
3. The official stamp is not shipped with the code — upload it here. It prints only on documents issued by the system, so give printing rights only to authorised people.
4. To replace an image, upload a new one; to remove it, press **Remove**.

<!--img-->

**📷 Settings — company identity**

![Settings — company identity](../public/guide/img/en/05-settings-brand.jpg)

1. Installs the Trigon logos and legal details in one click.
2. Choose the stamp image (transparent PNG, up to 2 MB); it uploads at once and shows in the preview.
3. Upload the authorised signature the same way. Stamp and signature print on invoices, letters and reports.

<!--/img-->

### 2.4 Email sending (server edition)
Menu: **Settings** → **Email sending**.
1. **Sending method**:
   - **Microsoft 365** (recommended for Outlook mail): enter **Directory (tenant) ID**, **Application (client) ID**, **Client secret (Value)** from an app registered in Microsoft Entra with the *Mail.Send* application permission.
   - **SMTP**: enter **SMTP server**, **Port (587 or 465)**, **SMTP username**, **SMTP password** and **Encryption**.
2. Enter **From address** (e.g. `accounts@trigon.ae`).
3. Press **Save**, then type your email in the test box and press **Send test**.

<!--img-->

**📷 Settings — email sending**

![Settings — email sending](../public/guide/img/en/06-settings-email.jpg)

1. Sending method: SMTP (username & password) or Microsoft 365 (best for Outlook mail). The fields change with your choice.
2. The address clients and suppliers receive mail from, e.g. accounts@trigon.ae.
3. Mail-server details from your mail provider (server, port, user, password, encryption).
4. Save the settings.
5. Type your email in the box and press Send test to check sending works.

<!--/img-->

### 2.5 My profile (email signature)
Menu: **Settings** → **My profile**. Enter **Full name**, **Job title**, **Mobile** and **My e-mail** → **Save**. These appear in the signature of every email you send from the system and under your name on quotation covers. The letterhead at the top keeps the company e-mail from Settings (e.g. info@…); without your own e-mail, the company one is used in the signature too.

### 2.6 Change your password
Menu: **Settings** → **Change password** → type your **current password**, then the new one → **Change**. Your other devices are signed out automatically. For stronger protection switch on **two-step sign-in** (section 40).

---

### 2.7 Document texts and signatories
Menu: **Settings** → company card (administrator). These texts are printed on documents automatically:
1. **Signature boxes on subcontractor payment certificates** — comma-separated, e.g. `QS / SQS, Site Engineer, Project Manager, General Manager`.
2. **Signs sub-contract agreements for the company** — `Name, Position`.
3. **Standard sub-contract agreement wording** — the clauses of every sub-contract agreement. Words between `{{ }}` fill in by themselves (e.g. `{{subcontractor}}`, `{{value}}`, `{{retention_pct}}`, `{{payment_days}}`). A line that starts with a number and a dot (e.g. `6. Payment`) is a clause heading.
4. **Standard notes on purchase orders** — one per line.
5. **General conditions of purchase** — printed as the second page of every purchase order; leave it empty for no conditions page.
6. Press **Save**. Have a lawyer review the agreement and purchase conditions before you rely on them — they are a general starting text.

<!--img-->

**📷 Settings — legal name and signatories**

![Settings — legal name and signatories](../public/guide/img/en/81-settings-legal.jpg)

1. Legal name as on the licence and TRN certificate: shown with the TRN at the top of tax invoices, credit notes and subcontractor certificates.
2. Signature boxes on subcontractor payment certificates, comma-separated.
3. Name and position of whoever signs sub-contract agreements for the company.

<!--/img-->
<!--img-->

**📷 Settings — agreement and purchase-order texts**

![Settings — agreement and purchase-order texts](../public/guide/img/en/82-settings-texts.jpg)

1. Standard sub-contract wording: words between {{ }} fill in from each subcontract.
2. Standard notes printed on every purchase order.
3. General conditions of purchase: page 2 of every purchase order; empty = no page.

<!--/img-->

---

## 3. Users and roles

### 3.1 Roles
| Role | What it can do |
|---|---|
| **Admin** | Everything, including settings, users and voiding tax invoices |
| **Accountant** | Finance and accounting; no users or settings |
| **Project manager** | Only the projects assigned to them, with their money, purchasing and crews; no company-wide figures, payroll or tax. See 3.1.3 |
| **Division manager** | Every project of their division, its staff with their pay and its expenses; not the other divisions or company-wide figures. See 3.1.4 |
| **Quantity surveyor** | Tenders, quotations, projects, invoices (sees values) |
| **Site engineer** | Assigned projects only, BOQ progress, site diary, RFQs, stock — no money figures |
| **Foreman** | Attendance of their crew and site diary of assigned projects |
| **Procurement officer** | RFQs, purchase orders, subcontracts, expenses, suppliers |
| **Storekeeper** | Stock and purchase orders |
| **HR** | Employees, leave, requests, letters, payroll; no accounts |
| **Office Administrator** | Prepares and follows up; the admin approves, pays and posts. See 3.1.1 |
| **Viewer** | Read only |
| **Partner (accounts, view only)** | Sees all the accounts without changing anything: banks, general ledger, trial balance, financial statements, tax, partners' accounts, projects with their figures, invoices and expenses, with printing and Excel. Salaries, petty cash and expense claims only in totals (through the general ledger), without the employee, payroll, petty cash or expense-claim screens per employee. Never changes, approves, pays or deletes anything |
| **Employee (portal)** | Their own portal only (leave, payslips, requests, attendance) |

#### 3.1.1 Office Administrator
The office administrator prepares the work; the **admin approves, pays and posts**.

| | |
|---|---|
| **Prepares (create and edit)** | Clients and suppliers · tenders and quotations (print and send quotations) · RFQs and purchase orders (the spend approval rule as before) · **draft supplier bills** (menu **Draft supplier bills**: no effect on the accounts until the admin approves one, then it becomes a normal supplier bill) · employees' personal data, documents and expiry dates (Emirates ID, residence, passport) · leave, employee requests, letters, attendance · **payroll: generate, refresh and edit the draft lines** · petty cash expenses (below) · documents, tasks, programme, notes, compliance (licences and renewals) · follow-up notes on sales invoices and **payment reminder drafts** (menu **Payment reminder drafts**: the admin or the accountant sends them) |
| **Views only** | Projects and their status · sales invoices, client balances, ageing and client statements · stock, equipment, hired labour and rentals |
| **Never** | General ledger, journals, chart of accounts, financial statements, cash flow · bank, bank accounts, cheques, guarantees, recording payments or receipts · VAT and corporate tax · partners · any approve, finalize, pay, bank (WPS) file, convert, void or delete · users and settings · salaries and bank details of employees (entering them is for the admin / HR) |

**Petty cash.** On **Petty cash** the office administrator sees their own custody and the admin's, and enters what was spent from it (**+ Expense from petty cash**, with the receipt). Each expense waits for the admin's approval. Anything the admin pays personally is recorded **from the admin's petty cash custody**, never as a reimbursement owed to the admin. Approving an expense on one's own custody needs the self-approver setting (`SELF_APPROVER_USERNAME` on the server), as for every self-approval.

#### 3.1.2 Restricted persons
**Settings → Restricted persons** (admin only) lists the people whose personal money the office administrator never sees: salary and allowances, contract and bank details, salary documents, their payroll line (**the payroll totals the office administrator sees leave it out**), payslips, staff statements, expense claims and reimbursements, advances, end-of-service. This is enforced on the server: screens, reports, exports, printable documents, notes, the assistant and Claude all get the same filtered data.
- **Not set** (the default): every admin account and the employee linked to it. Link each admin account to its employee record (**Users & roles**), or the card warns you.
- **Set**: choose employees and / or user accounts and press **Save the list**. **Back to the default** clears it.
- The person's name still appears where they approve or hold petty cash, and **their petty cash custody stays open** for expenses entered for their approval.
- The admin prepares and approves the restricted persons' payroll lines.

#### 3.1.3 Project manager
A project manager is an employee like the others: they see **the money of their own projects only**, the projects the admin assigns in **Settings → Users → Projects**.

| | |
|---|---|
| **Sees and works on (own projects)** | The project, its contract value, budget and costs · sales invoices and their receipts · supplier bills and their payments · RFQs and purchase orders (a new purchase order must be on one of their projects) · subcontracts, certificates and payment applications · files attached to their projects' records · attendance of their projects' crews, and expense claims and petty cash requests of those crews only |
| **Does not see** | The dashboard with company figures · cash-flow forecast · post-dated cheques · bank guarantees · ageing and statements · bank accounts · tenders · everyone's petty cash · any quotation, supplier bill, purchase order or payment **with no project** or of a project not assigned to them · supplier payment approvals |

After the update, a project manager with no assigned projects **sees no project**. Assign each project manager their projects in **Settings → Users → Projects**.

#### 3.1.4 Division manager
A division manager sees **everything of their division** (Buildings, for example). The admin sets the division in **Settings → Users → Division**. To upgrade a project manager: **Change role** to `division_manager`, then choose the division.

| | |
|---|---|
| **Sees and works on** | Everything a project manager does (3.1.3), but on **every project of the division** automatically, with no project-by-project assignment · a new project they create is in their division · the division's expenses with no project and their payments · **the division's staff** (its projects' crews and its office staff) **with each employee's pay** and payroll lines, read only · their division's line in **Division performance** · expense claims and petty cash requests of their division's staff |
| **Quotations and RFQs** | New quotations of their division, saved as a **draft**; change a draft; make a revision (-R); RFQs before there is a project. The administrator sends the quotation, records the answer, converts it to a project and deletes. Awarding an RFQ needs its project |
| **Does not see or do** | Other divisions · company-wide figures (dashboard, cash flow, cheques, guarantees, ageing, banks, tenders) · the ledger, financial statements, partners and tax · editing employees or payroll, finalizing or paying payroll, the bank (SIF) file · actual payments and voiding tax invoices |

With no division set, a division manager **sees nothing**. They approve expense claims and petty cash requests of their staff **up to their limit**: **Human resources → Expense claims → Division manager's limit** (admin). Before the limit is set, or above it, the admin approves. Purchase orders above the approval limit are still approved by the admin.

### 3.2 Add a user
1. **Settings** → **Users & roles** → **+ User**.
2. Enter **Username** and **Password (min 6)**, choose the **Role**.
3. If the user is also an employee, choose **Linked employee** (needed for leave approvals and the portal).
4. Press **Create**.

<!--img-->

**📷 Settings — users & roles**

![Settings — users & roles](../public/guide/img/en/07-settings-users.jpg)

1. Opens the new-user form.
2. Sets a new password for a user who forgot theirs.
3. Changes the user's role, which changes the pages they see.
4. Site engineers and foremen only: choose the projects they see.
5. Your profile: name, title and mobile appear in the signature of emails you send.

<!--/img-->
<!--img-->

**📷 New user form**

![New user form](../public/guide/img/en/08-user-new.jpg)

1. The username they will sign in with (no spaces).
2. A temporary password (6+ characters). Ask them to change it in Settings.
3. The role decides the permissions (see the table above).
4. If they are staff, link their employee record so the portal and line-manager approvals work.
5. Press Create.

<!--/img-->

### 3.3 Manage a user
In the users table:
- **Reset password** — type the new password.
- **Change role** — type/choose the new role.
- **Projects** (site engineers and foremen only) — tick the projects they may see. They see only these projects and their crews.

---

## 4. Clients and suppliers

Menu: **Clients & suppliers**. Do this before quotations, invoices and purchases.

1. Press **+ Add**.
2. **Type**: **Client**, **Supplier** or **Subcontractor**.
3. **Name** (required). For a client also fill **Client code**: the short English code in the quotation number (e.g. `ABC` gives `TC26/12-ABC`); up to 12 letters and digits, ending with a letter.
4. **Tax registration no. (TRN)** — required for tax invoices to VAT-registered businesses, and for recovering input VAT from suppliers.
5. **Phone**, **Email** (used when emailing quotations/invoices), **Address** (required on tax invoices).
6. **Bank name**, **IBAN**, **Notes**. **Division of its papers in SharePoint**: leave it on *Automatic* (by its projects), or choose one division or all of them (section 44).
7. Press **Save**.
8. Open the record again to attach documents (trade licence, VAT certificate…) in the **Attached documents** panel.

<!--img-->

**📷 Adding a client**

![Adding a client](../public/guide/img/en/09-party-new.jpg)

1. Type: client, supplier or subcontractor. Decides where it appears (quotes & invoices, or purchasing).
2. The legal name as on the licence (required).
3. 15-digit TRN: shown on tax invoices and needed to recover input VAT.
4. The address is required on tax invoices. Also fill phone, email and bank.
5. Save. Then open the record to attach the licence and VAT certificate.

<!--/img-->

---

## 5. Tenders and opportunities

Menu: **Tenders & opportunities**. The board shows each stage with its value, plus **Open pipeline**, **Weighted (value × probability)**, **Won this year** and **Win rate**.

<!--img-->

**📷 Tender board**

![Tender board](../public/guide/img/en/10-tenders.jpg)

1. Summary: open count, pipeline value, weighted value (value × probability), won this year, win rate.
2. Each column is a stage (lead, invited, preparing, submitted, negotiation); each card is a tender. Click a card to open it.
3. Add a new tender or opportunity.

<!--/img-->

### 5.1 Add a tender
1. Press **+ Tender / opportunity**.
2. Fill in: **Tender / opportunity** (title), **Client** — or type **Or a new organisation name** (the client is created for you), **Source** (invitation, referral, tender portal…).
3. **Stage**: Lead → Invited → Preparing → Submitted → Negotiation → Won / Lost.
4. **Estimated value**, **Win probability %**, **Submission date**, **Expected close**, **Owner**, **Notes**.
5. **Save**.

### 5.2 Move it forward
1. Click the tender card to open it and change the **Stage** as it progresses.
2. **Create quotation** — makes a quotation linked to the tender (then **Open quotation** to work on it).
3. When you win: **Won — convert to project** — converts the quotation to a project and marks the tender as won.
4. When you lose: set the stage to **Lost** and fill **Lost reason**.

<!--img-->

**📷 Tender window**

![Tender window](../public/guide/img/en/11-tender-modal.jpg)

1. The tender or opportunity title.
2. The current stage. Change it as it moves; the card moves to the right column.
3. Estimated project value.
4. Win probability %: used for the weighted value.
5. Create quotation makes a quotation linked to the tender; afterwards it becomes Open quotation.
6. 🏆 Won — convert to project: turns the linked quotation into a project and marks the tender as won.
7. Save the changes.

<!--/img-->

---

## 6. Quotations

Menu: **Quotations**.

### 6.1 Create a quotation
1. Press **+ New**.
2. **Quote no.** — leave empty to get the automatic number: prefix and year / **month of the quotation** - client code, e.g. `TC26/12-CLIENT`. A second offer to the same client in the same month becomes `TC26/12-CLIENT2`, then `3`… The client code comes from the client's record (section 4); without one, the first letters of the first three words of the name are used, without LLC (Alpha Omega Contracting LLC → `AOC`; a one-word name is used whole).
3. **Date**, **Client**, **Project name**, **Validity (days)** (default 30), **Status** (Draft), **VAT %**.
4. Lines: for each line fill **Description**, **Unit**, **Qty**, **Rate** and choose VAT (**Standard 5%**, **Zero-rated** or **Exempt**). Press **+ Line** for more lines and **×** to delete a line. The subtotal, VAT and total update as you type.
5. **Notes** and **Terms** (pre-filled from Settings).
6. Press **Save**.

<!--img-->

**📷 Quotation list**

![Quotation list](../public/guide/img/en/12-quotes.jpg)

1. New quotation.
2. Click any quotation to open, edit, print or send it.
3. Status: draft, sent, accepted, rejected.

<!--/img-->
<!--img-->

**📷 New quotation form**

![New quotation form](../public/guide/img/en/13-quote-new.jpg)

1. Leave the number empty to get an automatic number from the prefix.
2. Choose the client (it must exist in Clients & suppliers).
3. Validity in days; printed on the cover.
4. Lines: type description, unit, qty, rate and pick the VAT type per line. The amount is calculated; × deletes a line.
5. + Line adds a row.
6. Subtotal, VAT and total update instantly.
7. Terms come from Settings and can be edited for this quotation.
8. Save stores the quotation in the list.

**Cover fields (optional):** attention, project location, plot no., NOC reference, scope of work, contract basis. Whatever is left empty is not printed. **Payment terms on the cover**: one stage per line, e.g. `25% - Upon signing of the agreement`, `50% advance payment` or `AED 5,000 on mobilisation`. Every line appears on the cover, in order, with the percentage or amount at its start in larger type. A line that does not start with a figure is shown as text only.

**Contract role (sets the print layout):** a required field on every quotation: **Main Contractor** (default) or **Subcontractor**. A new quotation takes the role of the project with the same name when the project has one. The role shows in the quotation list, which can be filtered by it.
- **Main Contractor:** printed exactly as before (the usual cover and bill of quantities).
- **Subcontractor:** the brand template on the Letterhead A background on every page. Page 1 is a cover: reference, "Quotation for …" (from "Cover title", else the scope), a line under it, the summary (Project, Submitted to, Attention, Scope, **Materials**, Contract basis, Date, Validity), the totals box, payment terms, signature and stamp. From page 2 the bill of quantities with "<ref> · Page n", sections, "Rate only" lines (qty 0: shown as "—" and "Rate only", never counted in the total), then "Notes & Exclusions" from the notes and terms: a line like `Basis:` is a heading, every line after it a bullet.
- Signed by the person who prints it (name, job title and mobile from their profile).

**Bill of quantities:**
- **Section** — type the section name on each line (e.g. `Phase 1 — Pre-construction`). Lines with the same name are grouped in the print, numbered A1, A2, B1… with a sub-total per section. With no section on any line they print numbered 1, 2, 3 without sections.
- **Prov.** — tick a line that is payable only if executed. It prints in its own table (P1, P2…) and is **not part of the quotation total**, nor of the contract value when the quotation is converted to a project.
- **Terms** and **Notes** print under the table as a numbered NOTES list, one note per line.

**Import BOQ (Excel / PDF):** in the quotation form press **Import BOQ (Excel / PDF)** and choose an `.xlsx`, `.csv` or `.pdf` file. The file is read in the browser; it is not uploaded to the server.
1. The header row is found (Ref / Description / Unit / Qty / Rate / Amount, or the Arabic headings) and each column is matched to a column of the lines table. When the file has several sheets, the one with the most lines is chosen; you can change it.
2. **Preview**: the lines are shown before anything is inserted. Lines without quantity and rate become **sections** and go into the **Section** of the lines under them; a continued description is added to the line above; total and VAT lines are skipped. You can change the column matching and the type of each line (Line / Section / Skip).
3. Flagged for checking: a line where qty × rate is not the amount, a lump sum (LS) entered as qty 1 with rate = amount, and a "Rate only" line entered with qty 0 for you to price. Lines under a section named "Provisional / احتياطي" are ticked **Prov.**
4. Choose **Add after the current lines** or **Replace the current lines**, then **Add**. Lines come in as **Standard 5%** VAT; check them, then press **Save**.

Limits: old `.xls` files must first be saved as `.xlsx`. A PDF must contain text (a scanned PDF without text cannot be read). PDF tables are read from the position of the text, so always check the preview; Arabic text inside a PDF may not read correctly (a warning is shown) — import the Excel file instead.

<!--/img-->

### 6.2 Send it to the client
Open the quotation, then:
- **Print** or **PDF** — prints with a cover sheet on the letterhead — reference and date, client, project summary, total excluding and including VAT, and the signature and stamp with the name and title of the person issuing it (from **Settings → My profile**) — followed by the items page. (Add `?cover=0` to the print link to print without the cover.)
- **Email** — type the client's email; the PDF is attached.
- **🔗 Client acceptance link** — gives a link the client opens without signing in. They review the quotation and either **accept** with their name and signature or **decline** with a comment. You are notified at once and the result shows on the quotation. Use **Copy**, **Email with the quotation** or **Preview**.
- Change **Status** to **Sent**, then **Accepted** or **Rejected** if you follow up by hand.

<!--img-->

**📷 Quotation buttons after saving**

![Quotation buttons after saving](../public/guide/img/en/14-quote-actions.jpg)

1. Print and PDF: the quotation with cover, letterhead and stamp.
2. Email: sends it to the client with a PDF.
3. After approval: Convert to project creates the project and copies the lines into the BOQ.
4. Client acceptance link: the client accepts with a signature or declines.
5. If you follow up by hand, set the status to sent, accepted or rejected and save.

<!--/img-->
<!--img-->

**📷 Online acceptance link**

![Online acceptance link](../public/guide/img/en/15-quote-link.jpg)

1. The link the client opens without an account.
2. Copy it, e.g. to send by WhatsApp.
3. Or email it with the quotation directly.

<!--/img-->

### 6.3 Revise a quotation
Open the quotation and press **Revise (-R)**. A new draft is created with the same content, today's date and the next revision number (`TC26/12-CLIENT-R`, then `-R2`, `-R3`…). Change it and send it; the quotation already issued stays as it is. A quotation already converted to a project cannot be revised: record the change as a variation.

### 6.4 Convert to a project
When the client accepts, open the quotation and press **Convert to project**. The project is created and the quotation lines are copied into the project's **BOQ**.

---

## 7. Projects

Menu: **Projects**.

### 7.1 Add a project
Either convert a quotation (6.4) or a tender (5.2), or:
1. Press **+ Add**.
2. **Code** (e.g. P-2026-01), **Project name** (required), **Client**, **Location**. **Division** (Buildings or Roads; see 49).
3. **Emirate (for VAT return)** — needed for box 1 of the VAT return.
4. **Contract value (ex VAT)**.
5. **Retention % (on invoices)** — e.g. 10.
6. **Status** (Active), **Start date**, **End date**.
7. Advance payment: **Advance payment % of contract** and **Advance recovery % per progress invoice** (empty = same %).
8. Retention release: **Handover date**, **Retention released at handover %** (default 50), **Defects liability period (months)** (default 12; the rest is released after it).
9. Phone attendance: **Site latitude**, **Site longitude**, **Site radius (m)** (default 300). The easiest way: open the project on your phone while on site and press **📍 Use my current location (while on site)**.
10. **Notes** → **Save**.

**Working as a subcontractor under a main contractor** — also fill:
- **Main contract** — the main contractor's contract name.
- **Contract / sub-contract / PO no. from the client** — printed on every invoice and proforma (clients reject invoices without it).
- **Payment terms (days)** — gives the due date of invoices issued from a PC.
- **VAT basis on payment certificates (PC)** — *On the net after retention and contra charges* if the main contractor certifies VAT that way (the retention is taxed when released), otherwise *On the work value*.

<!--img-->

**📷 Project list**

![Project list](../public/guide/img/en/16-projects.jpg)

1. Add a new project.
2. Click a project to open its full page.
3. Export the list to Excel.

<!--/img-->
<!--img-->

**📷 New project form**

![New project form](../public/guide/img/en/17-project-new.jpg)

1. Project code and name. The name is required; the code helps searching and reports.
2. The client who owns the project.
3. Emirate: used in box 1 of the VAT return.
4. Contract value ex VAT and the retention % deducted from each invoice.
5. Advance payment % and the recovery % per progress invoice.
6. Handover date, the retention % released then, and the defects period for the rest.
7. Site coordinates and radius for phone attendance.
8. Save.

<!--/img-->
<!--img-->

**📷 Fields for work under a main contractor**

![Fields for work under a main contractor](../public/guide/img/en/72-project-contract.jpg)

1. Main contract: the main contractor's contract name, printed on the proforma and invoice.
2. Contract / sub-contract / PO no. from the client: printed on every invoice.
3. Payment terms in days: due date of invoices issued from a PC.
4. VAT basis on PCs: on the net after retention and contra charges, or on the work value.

<!--/img-->

### 7.2 The project page
Click the project to open it. You see:
- Figures: **Contract value**, **Approved variations**, **Revised value**, **Invoiced**, **Billed %**, **Collected**, **Receivable**, **Cost**, **Profit**, **Margin**.
- Buttons: **Edit**, **Progress invoice from BOQ**, **+ Invoice**, **+ Expense**.

<!--img-->

**📷 Project page**

![Project page](../public/guide/img/en/18-project-page.jpg)

1. Live figures: contract, variations, invoiced and %, collected, receivable, cost, profit, margin.
2. Edit the project or change its status.
3. Issue a progress invoice from the BOQ completion.
4. Record an expense on the project (next to it, + Invoice for a manual invoice).

<!--/img-->

### 7.3 Bill of quantities (BOQ) and progress
1. Press **+ Item**.
2. **Section**, **Description**, **Unit**, **Quantity**, **Sell rate / unit**, **Budget cost / unit**, **Completion %**.
3. **Save**. Click an item later to update **Completion %** as work progresses (site engineers can update completion straight from their project page).
4. Below the table: **Budget vs actual** (budget cost against actual cost).

<!--img-->

**📷 BOQ and variation orders**

![BOQ and variation orders](../public/guide/img/en/19-project-boq.jpg)

1. Add a new BOQ item.
2. Click any item to edit it or update its completion %.
3. Totals: BOQ value, budget cost and overall progress.
4. Add a variation order.

<!--/img-->
<!--img-->

**📷 BOQ item window**

![BOQ item window](../public/guide/img/en/20-boq-item.jpg)

1. Item description (and the section above it to group items).
2. Quantity and sell rate: they give the item value.
3. Budget cost per unit: used in the budget and forecast.
4. Completion %: update it as work progresses; the progress invoice bills the change since the last one.
5. Save.

<!--/img-->

### 7.4 Variation orders
1. Press **+ Variation**.
2. **Number**, **Date**, **Description**, **Amount (ex VAT, negative for omission)**, **Status** (Pending / Approved / Rejected).
3. **Save**. Only **Approved** variations are added to the revised contract value.

<!--img-->

**📷 Variation order window**

![Variation order window](../public/guide/img/en/21-variation.jpg)

1. Variation number and date.
2. Amount ex VAT. For an omission use a negative amount.
3. Status: only Approved is added to the revised contract value.
4. Save.

<!--/img-->

### 7.5 Budget and forecast
In the **Budget & forecast** card on the project page:
1. Enter the budget for each cost category.
2. Press **Save budget**.
3. The card shows **Actual**, **Committed (POs & subcontracts)**, **Remaining**, **Forecast cost at completion** and **Forecast margin**. Forecast cost = actual so far + budget of the work not yet done. A warning appears when the forecast is over budget.

<!--img-->

**📷 Budget & forecast card**

![Budget & forecast card](../public/guide/img/en/22-budget.jpg)

1. After entering the figures press Save budget.
2. Enter the budget per category (materials, labour, subcontract…). Next to it: actual, committed and remaining.
3. Forecast cost at completion and forecast margin; a red warning shows when over budget.

<!--/img-->

### 7.6 Weekly updates
1. In **Weekly updates** press **+ Update**.
2. Choose the status, **Progress %**, **Date**, and write **How is it going? (done, issues, next steps)**.
3. **Save** — the budget, actual and forecast figures of that date are saved with the update.

<!--img-->

**📷 Weekly updates, notes and documents**

![Weekly updates, notes and documents](../public/guide/img/en/24-weekly-notes.jpg)

1. New weekly update: status, progress % and a summary.
2. Notes: write a note; mention a colleague with @username to notify them.
3. Attached documents: contract, drawings, permits, with expiry date.

<!--/img-->

### 7.7 Advance payment and retention
The **Advance payment & retention** card shows the advance invoiced, recovered and still to recover, and retention held, released, due at handover and after the defects period.
- **Issue the advance payment invoice** — creates the tax invoice for the advance (VAT applies). It is recovered automatically from each progress invoice.
- To release retention, record a receipt on the invoice and tick **This is a retention release** (section 9).

<!--img-->

**📷 Advance, retention and productivity**

![Advance, retention and productivity](../public/guide/img/en/23-advance-retention.jpg)

1. Advance: invoiced, recovered from progress invoices, remaining. Retention: held, released, due at handover and after the defects period.
2. Revenue per worker-day per month against the target.
3. Edit the target (AED per worker-day).

<!--/img-->

### 7.8 Revenue per worker-day
The card shows, per month: **Certified work** ÷ **Worker-days (attendance)** = **Per worker-day**, against the **Target**. Press **Edit target** to change it.

### 7.9 Notes, documents and other sections
- **Notes & follow-up**: write a note; mention a colleague with `@username` to notify them.
- **Attached documents**: choose **Type**, **Expiry date (optional)**, choose a file (max 8 MB) → **Upload**.
- The page also lists the project's **Invoices**, **Expenses** and **Cost by category**.

### 7.10 Editing or closing a project
**Edit** → change fields → **Save**. A project that has invoices or expenses cannot be deleted — set its **Status** to **Completed**, **On hold** or **Cancelled** instead.

---

## 8. Sales invoices

Menu: **Sales invoices**.

<!--img-->

**📷 Sales invoice list**

![Sales invoice list](../public/guide/img/en/25-invoices.jpg)

1. New manual invoice (progress invoices are created from the project page).
2. Balance owed by the client, including uncollected retention.
3. Status: paid, partial, overdue, void…

<!--/img-->

### 8.1 Progress invoice from the BOQ (recommended)
1. Update the **Completion %** of the BOQ items (7.3).
2. On the project page press **Progress invoice from BOQ**.
3. The system creates an invoice for the newly completed work, deducts retention and advance recovery, and opens it.
4. Check it and press **Save**.
5. **Payment certificate** / **Certificate PDF** prints the interim payment certificate (IPC): per item contract qty, previous, this period, cumulative and %, then retention, advance recovery, net, VAT and amount due.

### 8.2 Manual invoice
1. **+ New** (or **+ Invoice** on the project page).
2. **Invoice no.** (automatic, e.g. `INV-2026-001`), **Date**, **Project** (required), **Due date**, **VAT %**, **Retention %**.
3. Add lines as in quotations → **Save**.
4. Warnings appear if the client has no TRN or no address — fix them in **Clients & suppliers**.

### 8.3 After issuing
Open the invoice:
- **Print**, **PDF**, **Email**.
- **Payment reminder** (only when overdue) — emails a reminder with the outstanding balance.
- **Record payment** — see section 9.
- **Issue credit note** — enter the reason; a credit note is created against the invoice (use it to reduce or cancel an invoice).
- **Void** (administrator only) — enter the mandatory reason. Tax invoices are never deleted; they are voided or credited.

<!--img-->

**📷 An open progress invoice**

![An open progress invoice](../public/guide/img/en/26-invoice.jpg)

1. The project the invoice belongs to.
2. Retention % deducted on this invoice.
3. Totals, VAT and retention.
4. Payment certificate and PDF: the IPC with previous, current and cumulative.
5. Record payment when the client pays.
6. Issue credit note to reduce or reverse the invoice.
7. Void: administrator only, with a mandatory reason. Tax invoices are never deleted.

<!--/img-->

---

### 8.4 Working under a main contractor: proforma (payment application)
When you work for a main contractor the order is: **proforma → payment certificate (PC) from the main contractor → tax invoice equal to the PC**. Everything is on the project page, card **Proformas & payment certificates (PC)**.
1. Update the **Completion %** of the BOQ items (7.3).
2. Press **+ Proforma (payment application)**. It is filled from the BOQ: previous quantity (as last certified) and cumulative quantity to date.
3. Enter **For works up to**, **Materials on site (cumulative)** if any, and change any **cumulative quantity**. Press **Save & recalculate**.
4. The summary is cumulative, as on a PC: value of work done (A); retention, contra charges as last certified, previous payments (B); **net amount**.
5. **Print** / **PDF** — an English **PROFORMA INVOICE**: the BOQ with quantities and amounts, the summary and the net amount in words. It has **no VAT, TRN or bank details** and no accounting effect — it is for the main contractor to check against their records.
6. Send it, then press **Mark as submitted**.

<!--img-->

**📷 Proformas & payment certificates card on the project page**

![Proformas & payment certificates card on the project page](../public/guide/img/en/73-claims-card.jpg)

1. New proforma filled from the BOQ.
2. Record a PC received without a proforma (e.g. the first PC in the system).
3. Net claimed on each proforma.
4. Net certified on the PC and the difference from the claim (red when cut).
5. The tax invoice issued from the PC; click it to open.

<!--/img-->
<!--img-->

**📷 Proforma window**

![Proforma window](../public/guide/img/en/74-proforma.jpg)

1. For works up to.
2. Materials on site (cumulative), if any.
3. Cumulative quantity per item; the previous one comes from the last PC.
4. Cumulative summary: work (A), retention, contra and previous payments (B), and the net.
5. Print the proforma in English without VAT, TRN or bank details.
6. After sending it to the main contractor: mark as submitted.
7. When the PC arrives: record the PC received.

<!--/img-->
<!--img-->

**📷 The printed proforma**

![The printed proforma](../public/guide/img/en/p1-proforma.jpg)

1. BOQ: contract quantity, previous, this period, cumulative, amount and %.
2. Summary and the net in words — no VAT, TRN or bank details.

<!--/img-->

### 8.5 Recording the PC received
1. When the PC arrives, open the proforma and press **Record the PC received** (or **+ Record a PC received** on the card).
2. Enter the **PC no.**, **date of issue** and **works up to**, and the **cumulative figures exactly as printed on the PC**: value of work done, materials, advance recovery, retention, release of retention, contra charges, previous payments; and the **VAT certified** if shown.
3. **Previous certificate values** fill in from the last PC. If this is the first PC you record in the system (e.g. PC No. 6), enter the "previous" values once from the PC.
4. Under **Certified quantity per item** change what the main contractor cut, then **Use the item total as the value of work done**.
5. The summary works out the net and VAT live. After **Save**, the system checks the arithmetic (previous payments, VAT, item total) and shows the **difference between claimed and certified**. Attach the scanned PC in **Attached documents**.

<!--img-->

**📷 Recording a PC**

![Recording a PC](../public/guide/img/en/75-pc.jpg)

1. PC no. and date of issue.
2. The proforma this PC certifies.
3. The cumulative figures exactly as printed on the PC.
4. Previous payments: worked out from the earlier certificates; compare with the PC.
5. Certified quantity per item: change what the main contractor cut.
6. Use the item total as the value of work done.
7. Net, VAT and total as they will be invoiced, and the VAT summary.
8. Save; the Issue the tax invoice button then appears.

<!--/img-->

### 8.6 Tax invoice from the PC
1. In the PC window press **Issue the tax invoice** (accountant / administrator) and enter the invoice date.
2. The invoice equals the PC **to the fils**: value of work done this period, less contra charges, retention and advance recovery; VAT on the right basis; due date from the project's payment terms; the PC no. in **Your ref.** and the contract no. in the details.
3. The books stay right: revenue at the work value, retention as receivable (without VAT under the net basis), contra charges reduce revenue; the BOQ **Billed %** follows the certified quantities.
4. If the PC has differences the system asks before issuing. To change an invoiced PC, **void** the invoice (administrator) — the PC opens again.
5. Invoices from PCs are not sent to Zoho automatically yet — enter them in Zoho by hand.

<!--img-->

**📷 Tax invoice issued from a PC**

![Tax invoice issued from a PC](../public/guide/img/en/76-pc-invoice.jpg)

1. Client reference: the PC number.
2. Lines from the PC: work of the period and contra charges; not edited here.
3. VAT on the net after retention; due now equals the PC.

<!--/img-->
<!--img-->

**📷 The printed tax invoice**

![The printed tax invoice](../public/guide/img/en/p2-tax-invoice.jpg)

1. Legal name and TRN at the top; client with TRN, contract details and the PC.
2. Bank details beside the totals; the company stamp under the totals, over the "Authorised signatory" line (also on credit notes).

<!--/img-->

---

## 9. Payments and receipts

Menu: **Payments** (or **Record payment** inside an invoice or expense).

1. Press **+ Record payment**. The amount must be positive and cannot exceed the open balance of the invoice or expense. For post-dated cheques see section 35; for supplier payments above the approval limit see section 38.
2. **Type**: **Receipt from client** or **Payment to supplier**.
3. **Against**: choose the open invoice or bill.
4. **Date**, **Amount**.
5. **Method**: Bank transfer, Cheque, Cash or Card. If you have more than one bank account, choose the **Bank account**.
6. For cheques: **Cheque date** and **Cheque status** (Pending / Cleared / Bounced). Pending and bounced cheques are not counted in the cash balance, and a bounced cheque does not settle the invoice.
7. **Reference / cheque no.**
8. For a retention payment from the client tick **This is a retention release**.
9. **Save**. To update a cheque later (e.g. it cleared), open it in the payments list.

<!--img-->

**📷 Record payment window**

![Record payment window](../public/guide/img/en/27-payment.jpg)

1. Type: receipt from a client, or payment to a supplier.
2. The linked invoice or bill (only open ones, with their balance).
3. Amount (the remaining balance is suggested).
4. Method: transfer, cheque, cash, card; and the bank account if you have several.
5. For cheques: date and status. A pending cheque is not counted in cash until it clears.
6. Tick this if the payment is a retention release.
7. Save.

<!--/img-->

---

## 10. Ageing and statements of account

Menu: **Ageing & statements**.
1. Choose **Receivables (customers)** or **Payables (suppliers)** and the **As of** date.
2. Balances are split by days past due. Retention not yet due is shown apart.
3. Click a customer or supplier to open the **Statement of account**, choose **From** / **To**, then **Print** or **Email** (sent with a PDF).

<!--img-->

**📷 Ageing report**

![Ageing report](../public/guide/img/en/28-ageing.jpg)

1. The date ageing is calculated at.
2. Balances split by days overdue: current, 1–30, 31–60, 61–90, 90+, and retention.
3. Click a customer or supplier to open its statement.

<!--/img-->
<!--img-->

**📷 Customer statement**

![Customer statement](../public/guide/img/en/29-statement.jpg)

1. Choose the period.
2. Print the statement on the letterhead.
3. Email it to the client with a PDF.

<!--/img-->

---

## 11. Site diary

Menu: **Site diary**.
1. **+ Add**.
2. **Project**, **Date**, **Weather**, **Manpower**, **Work done**, **Issues / delays**, **Other notes**.
3. **Save**. It prints on the letterhead with **🖨 Print on letterhead**.

<!--img-->

**📷 Site diary form**

![Site diary form](../public/guide/img/en/30-sitediary.jpg)

1. Project and date.
2. Weather and manpower on site.
3. Work done today in detail.
4. Issues and delays (useful for claims later).
5. Save.

<!--/img-->

---

## 12. Requests for quotation (RFQ) and purchase orders

### 12.1 RFQ and supplier comparison
Menu: **RFQs**.
1. **+ New RFQ**.
2. Choose the **Project** and write a **Description**.
3. List the items: **Item**, **Unit**, **Qty** (**+ Item** for more).
4. Press **+ Supplier** for each supplier that quoted and type their rate for every item, plus **Delivery (days)**.
5. The system totals each supplier and highlights the lowest.
6. **Save**.
7. Press **Award + PO** under the chosen supplier — a purchase order is created automatically.

**Sending the request to suppliers.**
- Fill in **Quotations due by**, **Deliver to** and, if needed, **Terms and requirements for the supplier**. They are printed on the request.
- **Print request** / **PDF**: the request on the letterhead, with the items, units and quantities and empty price columns for the supplier to fill in. It never shows a price or another supplier.
- **Send to suppliers** (when Outlook is switched on and your Microsoft account is connected): tick the suppliers and add an optional message, then press **Send to the selected suppliers**. Your changes are saved first.
  - Each supplier receives a **separate** e-mail from your Outlook mailbox, at the e-mail address on their supplier card, with the request as a PDF addressed to them. No supplier sees the others.
  - A supplier with no e-mail on their card is skipped (add the address on the supplier card first).
  - The suppliers you sent to are added to the comparison, ready for their prices. Next to each supplier you see when it was sent, or why it failed.
  - Sending to the same supplier again within 7 days asks you to confirm. Suppliers reply to your mailbox; type their prices in the comparison as before.
- With SharePoint on, the request is saved in the project's **RFQs** folder once it has been sent. Prices typed in later do not change that copy.

<!--img-->

**📷 RFQ and supplier comparison**

![RFQ and supplier comparison](../public/guide/img/en/31-rfq.jpg)

1. Required items: description, unit, quantity.
2. One column per supplier: pick the supplier and type their rate per item. Totals are automatic.
3. Add another supplier to compare.
4. The lowest total is highlighted. Award + PO under the chosen supplier creates the purchase order at once.

<!--/img-->

### 12.2 Purchase order
Menu: **Purchase orders** (or created from the RFQ).
1. **+ New PO**: **Supplier**, **Project**, **Date**, **Delivery date**, **VAT %**.
2. **Terms of payment**, **Deliver to** and **Site contact (name / mobile)**, **Agreement period from / to**, **Purchase request ref. (PR)**, **Supplier quotation ref.**
3. Lines: **Item code**, **Description** (several lines allowed), **Unit**, **Qty**, **Unit price**, **Disc. %**, VAT. The net amount after the discount, the total discount and the totals update as you type.
4. **Special conditions for this order** and **Notes** if needed → **Save**.
5. **Print** / **PDF**: purchase order with the supplier's and Trigon's TRNs, net unit prices, total in words, the standard notes and signature lines for both parties; the **general conditions of purchase** print as page 2 (Settings, 2.7).
6. **Email supplier**. When the goods arrive press **Receive → create bill** — the bill uses the net amount after discounts.

<!--img-->

**📷 Purchase order window**

![Purchase order window](../public/guide/img/en/77-po.jpg)

1. Supplier and project.
2. Terms of payment.
3. Deliver to and the site contact.
4. Agreement period from / to.
5. Purchase request no. and the supplier's quotation.
6. Item code per line.
7. Discount % per line; the net after the discount.
8. Total discount and the totals before and after VAT.

<!--/img-->
<!--img-->

**📷 The printed purchase order (page 1)**

![The printed purchase order (page 1)](../public/guide/img/en/p4-purchase-order.jpg)

1. Supplier with TRN, Trigon with TRN, PR and quotation.
2. Lines with code and discount, total in words, standard notes and both signatures; the general conditions on page 2.

<!--/img-->

## 13. Expenses and purchases

Menu: **Expenses & purchases** (or **+ Expense** on the project page).
1. **+ New**.
2. **Date**, **Supplier**, **Project** (empty = overhead).
3. **Category**: Materials, Labour, Subcontractor, Equipment, Transport, Permits & fees, Accommodation, Visas & labour fees, Medical insurance, Overheads, Other — or **Fixed asset purchase (depreciated)** for assets.
4. **Description**, **Amount (ex VAT)**, **VAT amount (if any)**, **Supplier invoice no.**
5. Shared cost (rent, shared equipment…): tick **Split this expense across several projects**, add projects with **+ Project** and enter the % for each (must total 100%).
6. **Save**, then **Record payment** when you pay it.

> Do not enter salaries here as "Labour" — payroll is booked by the Payroll module.

> **VAT with no supplier TRN:** an expense, staff claim or petty cash expense with VAT whose supplier has no TRN (or no supplier at all) is saved, with a warning, and shows ⚠ next to the supplier in the list. The input VAT cannot be reclaimed from the FTA without the supplier's TRN: add the supplier with its TRN in **Clients & suppliers** and choose it on the expense.

<!--img-->

**📷 Expense split across two projects**

![Expense split across two projects](../public/guide/img/en/33-bill.jpg)

1. Supplier.
2. Category: sets the cost type in project reports (use Fixed asset purchase for assets).
3. Amount ex VAT and the VAT as on the supplier invoice.
4. Supplier invoice number for reference.
5. Tick to split the expense across projects.
6. Choose the projects and each %; the total must be 100% (shown in green).
7. Save, then Record payment when you pay.

<!--/img-->

---

## 14. Subcontracts and payment certificates

Menu: **Subcontracts & certificates**.

### 14.1 Subcontract
1. **+ Add**: **Subcontractor**, **Project**, **Scope of work**, **Contract value (ex VAT)**, **Retention %**, **Advance payment**, **Status**.
2. For the certificate and the agreement also fill: **Sub-contract agreement no.** and **date**, **Commencement / completion / extended completion dates**, **Approved variations (total)**, **VAT basis on certificates** (net after retention and contra charges, or on the work value) and **Contra charge uplift %** (e.g. 12) → **Save**.
3. **Advance to the subcontractor:** open the subcontract and press **Record the advance** (administrator and accountant). It is booked as payable to the subcontractor under “Advances to subcontractors” (an asset, not a project cost); then pay it under **Payments**. It is recovered afterwards through the certificates' advance recovery field.

<!--img-->

**📷 Subcontract and its certificates**

![Subcontract and its certificates](../public/guide/img/en/34-subcontract.jpg)

1. New payment certificate for this subcontract.
2. Previous certificates: cumulative, this period, retention, payable and status.

<!--/img-->
<!--img-->

**📷 Subcontract details**

![Subcontract details](../public/guide/img/en/78-subcontract-form.jpg)

1. Agreement no. and date.
2. Start, completion and extended completion dates.
3. Total of approved variations.
4. VAT basis on certificates.
5. Contra charge uplift (e.g. 12%).

<!--/img-->

### 14.2 Payment certificate
1. Open the subcontract → **+ New certificate**.
2. **Date of issue**, **For works up to**, **Value of work done to date (cumulative)** and **Materials on site (cumulative)**.
3. This certificate's **Advance recovery**, **Contra charges** (or type the cost in **Contra charges — cost** and the uplift is added), and **Release of retention**.
4. **Subcontractor payment application** reference, **Cost codes** (one per line: code then amount) and **Notes**.
5. The summary shows this certificate; after saving, the cumulative A, B, previous payments and VAT summary.
6. **Print** / **PDF** — **PAYMENT CERTIFICATE FOR SUBCONTRACTOR** in the usual PC layout: contract value, variations, VAT, adjusted value and dates; work done, materials, advance (A); retention, contra charges, release, previous payments (B); net, VAT, net certified incl. VAT, VAT summary (previous / this / cumulative), cost codes, notes, amount in words and the signature boxes from Settings.
7. **Approve & book cost** (accountant): the certificate is locked and the cost of the period (work + materials − contra) is booked with the VAT as certified. The VAT basis is fixed on each certificate when created, so issued certificates never change.
8. Pay it from **Payments**.

<!--img-->

**📷 Subcontractor payment certificate window**

![Subcontractor payment certificate window](../public/guide/img/en/79-subcert.jpg)

1. For works up to.
2. Work and materials to date, cumulative.
3. Contra cost: type it and the uplift is added into the contra charges.
4. Release of retention in this certificate.
5. The subcontractor's payment application; printed in the notes.
6. Cost codes: one per line, code then amount.
7. Certificate summary; after saving, the cumulative figures and VAT summary.
8. Print in the PC layout.

<!--/img-->
<!--img-->

**📷 The printed subcontractor payment certificate**

![The printed subcontractor payment certificate](../public/guide/img/en/p3-sub-pc.jpg)

1. Contract details and dates, then certified (A), deductions (B), net and VAT.
2. VAT summary, cost codes, notes, amount in words and signature boxes.

<!--/img-->

### 14.3 Sub-contract agreement
1. Open the subcontract → **📄 Sub-contract agreement**.
2. **Payment within (days)**, **Defects liability period (months)**, **Sub-contractor trade licence no.**, and who signs for Trigon (empty = from Settings).
3. **Appendix 1 — Bill of quantities**: item, description, unit, quantity, rate. Tick **Use the total as the contract value** if needed.
4. **Appendix 2 — Particular conditions & scope**.
5. **Appendix 3 — Responsibility matrix**: for each item choose Contractor, Sub-contractor, Both or N/A, and a comment.
6. **Agreement wording for this subcontract**: the standard wording from Settings; change it for this subcontract only, or **Back to the standard wording**.
7. **Save**, then **Print** / **PDF**: cover page, the agreement with the fields filled in (names, licence and TRN, value in figures and words, retention and its release, payment days, contra uplift, dates), signature and witness lines, and each appendix on its own page.

<!--img-->

**📷 Sub-contract agreement window**

![Sub-contract agreement window](../public/guide/img/en/80-sc-agreement.jpg)

1. Payment days and defects period.
2. Sub-contractor licence no. (printed in the opening of the agreement).
3. Appendix 1: bill of quantities.
4. Use the BOQ total as the contract value.
5. Appendix 2: particular conditions and scope.
6. Appendix 3: responsibility matrix — contractor / sub-contractor / both / N/A.
7. Print / PDF.

<!--/img-->
<!--img-->

**📷 A page of the printed agreement**

![A page of the printed agreement](../public/guide/img/en/p5-sc-agreement.jpg)

1. The parties and the clauses with the fields filled in from the subcontract.

<!--/img-->

## 15. Stock

Menu: **Stock**.
1. **+ Add** an item: **Code**, name, **Unit**, **Reorder level**, **Location**.
2. **Stock movement**: choose **Receive**, **Issue to project** or **Adjustment (+/−)**, the item, **Quantity**, **Unit cost (receipts)**, **Project**, **Reference** → **Save**.
3. The list shows quantity, **Avg cost**, **Value** and a **Low** flag under the reorder level.

> Stock tracks quantities and average cost only; material cost is booked through bills and purchase orders.

<!--img-->

**📷 Stock**

![Stock](../public/guide/img/en/36-stock.jpg)

1. Add a new item.
2. Stock movement: receive, issue to project, or adjust.
3. Quantities, average cost, value, and a flag under the reorder level.

<!--/img-->

---

## 16. Assets and equipment

Menu: **Assets & equipment**.
1. **+ Add**: **Asset**, **Category**, **Serial / plate**, **Purchase date**, **Cost**, **Salvage value**, **Useful life (years)**, **Current project**, **Status**, **Disposal date** → **Save**.
2. Depreciation is straight-line monthly from the purchase month; the list shows **Accum. dep.** and **Net book value**.
3. Record the purchase bill with category **Fixed asset purchase** for the same cost so it is not expensed in full. If the asset was **owned before the system started** (no bill), choose that under **Where it came from**; its cost enters the accounts against the owner's account.
4. If the warning **The asset register does not match the asset purchase bills** appears, an asset has no purchase bill (record its bill or mark it as owned before the system) or an asset bill has no asset card.
5. **Disposal or sale:** set the status to disposed and enter the disposal date and the **sale proceeds** (zero if not sold). The system takes the cost and accumulated depreciation out of the accounts, brings the proceeds into the bank, and books the difference as a gain or loss on disposal. Do not issue a separate sales invoice for the same sale.

<!--img-->

**📷 Assets & equipment**

![Assets & equipment](../public/guide/img/en/38-assets.jpg)

1. Add an asset (vehicle, plant, equipment).
2. Accumulated depreciation and book value are calculated monthly.

<!--/img-->

---

## 17. Petty cash

Menu: **Petty cash**.
1. **+ Top up**: **Date**, **Amount**, **Note** → **Save**.
2. **+ Cash expense**: **Date**, **Project**, **Category**, **Description**, **Amount (ex VAT)**, VAT → **Save**. It is booked as a project expense and paid from the float.
3. The page shows the **office float**. Keep a receipt or tax invoice for each expense.
4. Petty cash that an employee carries (engineer, foreman…) is kept in that employee's name further down the same page: see section 47.

<!--img-->

**📷 Petty cash**

![Petty cash](../public/guide/img/en/37-petty.jpg)

1. Top up the cash float.
2. Cash expense on a project (booked as an expense with VAT).
3. Remaining float balance.

<!--/img-->

---

## 18. Adding an employee

Menu: **Employees**.

### 18.1 Employee record
1. **+ Add**.
2. Identity: **Name (as per passport)** (required), **Designation**, **Labour card / Person code (14 digits)**, **Emirates ID**, **Passport no.**, **Nationality**.
3. Employment: **Join date**, **Status** (Active), **Cost charged to** (a project, or General — head office), **Probation ends (max 6 months)**, **Line manager (approves leave first)**.
4. Salary: **Basic wage**, **Housing allowance**, **Transport allowance**, **Other allowances**.
5. WPS bank: **Bank / exchange house**, **Routing code (9 digits)**, **IBAN** — required for the salary file.
6. Expiry dates: **Emirates ID expiry**, **Residence visa expiry**, **Passport expiry**, **Labour card expiry** — alerts appear before they expire.
7. **Phone**, **Email**, **Emergency contact**, **Opening leave balance (days)**, **Notes**.
8. **Save**. The list shows **Monthly total**, **Gratuity (est.)** and flags a missing IBAN.
9. **Employee No.** The system gives each new employee a fixed number by itself when you save: **T** and a sequence (T001, T002 … T999, then T1000). You do not type it. It appears before the name in the list (you can search and sort by it), at the top of the employee's file, on payslips, statements, expense claims, petty cash, attendance, leave and the letters from the portal. A number is never given to anyone else, even after the employee leaves or the record is deleted. Only an administrator can correct it (in the employee's file); the change is kept in the audit log with the old and new number. The WPS salary file does not use it (it uses the Person code).

<!--img-->

**📷 Employee list**

![Employee list](../public/guide/img/en/40-employees.jpg)

1. Add a new employee.
2. Click an employee to open the full record.
3. Estimated end-of-service gratuity to date.
4. Shows “missing” in red when the IBAN is not entered.

<!--/img-->
<!--img-->

**📷 New employee form**

![New employee form](../public/guide/img/en/41-employee-new.jpg)

1. Name as in the passport (required). Next to it the designation.
2. 14-digit labour card number, Emirates ID, passport, nationality: needed for WPS and documents.
3. Join date: leave and gratuity are calculated from it.
4. Cost charged to: the project carrying the salary, or General for head office.
5. Basic wage and allowances (housing, transport, other).
6. Bank or exchange house, 9-digit routing code, IBAN: without them the employee is left out of the SIF.
7. Expiry of Emirates ID, visa, passport and labour card: alerts come before they expire.
8. Line manager: first to approve their leave.
9. End of probation (max 6 months).
10. Save.

<!--/img-->

### 18.2 After saving — open the employee again
- **Attached documents**: upload passport, visa, Emirates ID, contract… with expiry dates. Choose the **Document type**: it decides the employee's sub-folder in SharePoint. The types: identity (Passport, Residence Visa, Emirates ID, Labour Card, Entry Permit, Driving Licence, Photo) → 01 Identity; contracts and hiring (Offer Letter, MOHRE Contract, Internal Contract, Contract Addendum, CV, Education Certificate, Good Conduct Certificate) → 02 Contracts; Medical, Insurance, ILOE → 03; Leave → 04; Payslip → 05; Salary Certificate, NOC, Employment Certificate, Experience Certificate, Letter → 06; Warning, Disciplinary → 07; Training, HSE → 08; Resignation, Termination, Visa Cancellation, Clearance, Final Settlement → 09; Other → 99.
- **Microsoft 365 · Employee file** (when the administrator has switched on the HR library): shows whether the employee's papers are *Saved*, *Queued* or *Not saved* with the reason. Members of the TRIGON HR group also see **Open folder**.
- **Employee portal account**: type **Username** and **Password (6+ chars)** → **Create account**. (Or **Reset password** if it exists.)
- **Onboarding & offboarding** → **Start onboarding**: tick the 12 steps as they are done (work permit and MOHRE contract, medical, Emirates ID, health insurance, ILOE, WPS salary account, safety induction…).
- **Notes & follow-up** with `@mentions`.

<!--img-->

**📷 Bottom of the employee record**

![Bottom of the employee record](../public/guide/img/en/42-employee-extras.jpg)

1. Attached documents: upload passport, visa, contract with expiry.
2. Employee portal account: username and password for their phone.
3. Onboarding & offboarding: the onboarding checklist, and the settlement when leaving.

<!--/img-->
<!--img-->

**📷 Onboarding checklist**

![Onboarding checklist](../public/guide/img/en/43-onboarding.jpg)

1. Tick each step when done; who did it and when is saved.
2. The leaving & final settlement part (section 25).

<!--/img-->

---

## 19. Attendance and overtime

Menu: **Attendance & overtime**.

<!--img-->

**📷 Daily attendance page**

![Daily attendance page](../public/guide/img/en/44-attendance.jpg)

1. Choose the date.
2. Clock in my crew, for workers without a phone.
3. Day status per employee: present, absent, leave, sick, holiday, off.
4. Overtime hours +25% (day) and +50% (night or rest day). They feed payroll.
5. The project worked on (for salary cost allocation).

<!--/img-->

### 19.1 Clock-in by phone (employee)
1. The employee opens **My portal** on the phone and presses **Clock in** (and **Clock out** at the end of the day).
2. The time comes from the server and the phone's location is attached.
3. Outside the site radius the record is flagged and the line manager alerted (or blocked — see 26.2).

### 19.2 Crew without phones (foreman / supervisor)
1. **Clock in my crew**.
2. Choose **In** or **Out**, tick the names, **Record**. The current time is saved with your phone's location.
3. HR only can enter a **Past time (HR correction)** (e.g. a forgotten clock-out).

<!--img-->

**📷 Clock in my crew**

![Clock in my crew](../public/guide/img/en/45-crew.jpg)

1. Choose In or Out.
2. Tick the workers present.
3. Record: the server time is saved with your phone location.

<!--/img-->

### 19.3 Daily attendance sheet
1. Choose the date. For each employee set **Status**, **OT +25%**, **OT +50%**, **Project**, **Note** — each row saves automatically.
2. For work on the rest day, choose the compensation: **Pay +50%** or **Substitute day off**.
3. Overtime and absences feed the payroll when the month is generated.

---

## 20. Leave

Menu: **Leave**.
1. **Record leave** (or the employee requests it from the portal).
2. **Employee**, **Type** (Annual, Sick, Unpaid, Maternity, Paternity, Bereavement, Other), **From**, **To**, **Reason** → **Save**.
3. **Decide** — approve or reject with an optional note (it then follows the approval chain).
4. **Leave balances** shows per employee: months, accrued, opening, used, balance and sick days in the last 12 months. (2 days/month after 6 months, 30 days/year after a year.)
5. Sick-leave pay is calculated automatically in payroll: 15 days full pay, 30 half pay, 45 unpaid per year of service; unpaid during probation.

<!--img-->

**📷 Leave page**

![Leave page](../public/guide/img/en/46-leave.jpg)

1. Record leave for an employee.
2. Decide: approve or reject pending leave.
3. Leave balances per employee.

<!--/img-->
<!--img-->

**📷 Leave form**

![Leave form](../public/guide/img/en/47-leave-new.jpg)

1. Employee.
2. Leave type: annual, sick, unpaid…
3. From and to dates; the days are calculated.
4. Reason.
5. Save.

<!--/img-->

---

## 21. Employee requests and salary advances

Menu: **Employee requests**.

<!--img-->

**📷 Employee requests and advances**

![Employee requests and advances](../public/guide/img/en/48-requests.jpg)

1. File a request on behalf of an employee.
2. Letter request (salary certificate, NOC…): Issue letter directly.
3. Other requests (advance, renewal…): Decide.
4. New advance with instalments deducted from salary automatically.

<!--/img-->

### 21.1 Requests
1. Employees request from the portal, or HR presses **Request on behalf**.
2. **Employee**, **Request type** (Salary certificate, Employment certificate, No-objection certificate, Salary transfer letter, Experience certificate, Salary advance, Visa / ID / passport renewal, Complaint / feedback, Other), **Amount** and **Instalments** for advances, **Details**.
3. For letter requests press **Issue letter** (the request is approved and the letter is created); for others press **Decide**. **Reject** asks for a reason.

### 21.2 Salary advances
1. **Salary advances & repayment** → **+ New advance**.
2. **Employee**, **Amount**, **Instalments**, **First deduction month (YYYY-MM)**, **Paid by** (Bank / Cash), **Note** → **Save**.
3. The instalment is deducted automatically when the month's payroll is generated; the remaining balance shows on the payslip and in the final settlement.

---

## 22. Approvals

Menu: **Approvals**. Shows the leave and requests that reached your level of the approval chain.
1. Review the request (and the employee's leave balance).
2. **Approve** or **Reject** (with a note). After you approve it moves to the next level; the employee is told the final decision.

**Nobody approves a request of their own**, of any kind, administrators included: expense claims, petty cash requests, leave, employee requests (e.g. an advance) and spend approvals. Your requests are approved by someone else.
- **The only exception:** one person named in the server settings (`SELF_APPROVER_USERNAME` in the `.env` file), usually the owner. Only that person approves their own requests.
- The name cannot be set from inside the app, so no other administrator can add themselves.
- The exception gives no extra right: the role still needs the right to approve.
- Every approval of one's own request is in the audit log as `self-approve`.

<!--img-->

**📷 Approvals page**

![Approvals page](../public/guide/img/en/49-approvals.jpg)

1. Approve: moves to the next level or is finally approved.
2. Reject with a reason; the employee is told.

<!--/img-->

---

## 23. Official letters

Menu: **Official letters**.
1. **New letter**.
2. **Employee**, **Letter type** (Salary certificate, Employment certificate, No-objection certificate, Salary transfer letter, Experience certificate), **Addressed to (optional)**, **Purpose**.
3. **Issue & print** — the letter gets a sequential reference number and prints on the bilingual official letterhead with stamp and signature. Review the wording before signing.
4. Reprint later with **Print** or **PDF** from the list.

<!--img-->

**📷 New letter form**

![New letter form](../public/guide/img/en/50-letter-new.jpg)

1. Employee.
2. Letter type: salary, employment, NOC, salary transfer, experience.
3. Addressed to (e.g. the bank or embassy).
4. Purpose (travel, loan…).
5. Issue & print: gets a reference number and prints on the official letterhead with stamp.

<!--/img-->

---

## 24. Payroll and WPS

Menu: **Payroll & WPS**. Monthly steps:
1. Check that attendance, leave and advances for the month are complete.
2. Choose the month and press **Generate month**.
3. Read **Missing data / warnings** (missing IBAN, routing code, person code…) and fix them in the employee record.
4. Adjust per employee if needed: **Days**, **Leave days**, **OT hrs (+25%)**, **OT hrs (+50%)**, **Bonus**, **Deductions**. **Net** recalculates.
   - Daily wage = gross ÷ 30. OT hour = basic ÷ 30 ÷ 8, +25% by day, +50% at night (10 pm–4 am) or on rest days/public holidays.
   - If attendance, overtime, leave or an advance was entered **after** the sheet was generated, press **Refresh from attendance**: it re-reads them into the draft and keeps bonuses and manual deductions. A full month always counts as 30 days (February included).
5. **Finalize payroll** — after this the month cannot be edited; the cost is split to projects and the end-of-service provision is booked.
6. **Download WPS SIF file** and upload it through your bank or exchange house portal (ask the bank to validate the first file).
7. After the transfer press **Mark salaries paid**. Salaries unpaid 15 days after month-end appear as a compliance alert.
8. Employees see their payslips in the portal; **Excel** exports the sheet.

<!--img-->

**📷 Monthly payroll before finalizing**

![Monthly payroll before finalizing](../public/guide/img/en/51-payroll.jpg)

1. Choose the month.
2. Generate month: pulls salaries, attendance, overtime, leave and advances. If data is missing (IBAN, routing code…), a red “Missing data / warnings” box appears above the table — fix it in the employee record first.
3. Editable cells: days, overtime, bonus, deductions; the net recalculates.
4. Finalize payroll: locks the month and books entries and the gratuity provision.

<!--/img-->
<!--img-->

**📷 Finalized and paid payroll**

![Finalized and paid payroll](../public/guide/img/en/52-payroll-final.jpg)

1. Download the SIF and upload it to the bank or exchange house portal.
2. After the transfer press Mark salaries paid; it shows Paid with the date.
3. Export the sheet to Excel.

<!--/img-->

---

## 25. Employee leaving and final settlement

Open the employee → **Onboarding & offboarding** → **Leaving & final settlement**.
1. **Last working day**, **Reason** (Resignation, Termination by the company, End of contract, Other), **Notice given on**, **Other deductions**.
2. **Start offboarding & calculate**. The system shows: **Salary to the last day**, leave encashment (on basic), end-of-service gratuity (21/30 days), notice-period shortfall (notice must be 30–90 days), **Outstanding advance**, **Deductions** and **Total**.
3. Change the inputs and press **Recalculate** if needed; tick the offboarding checklist.
4. **Complete & disable account** — the employee becomes "Left" and every system account linked to them is signed out and disabled. An administrator account is only unlinked, with a warning to disable it or change its password. If approved expense claims are still owed to the employee, or they still hold petty cash, you are told and asked to confirm.

<!--img-->

**📷 Leaving & final settlement**

![Leaving & final settlement](../public/guide/img/en/53-offboarding.jpg)

1. Enter the last day, reason, notice date and any deductions.
2. Start offboarding & calculate: works out salary to the last day, leave pay, gratuity and advance.

<!--/img-->

---

## 26. HR dashboard: approval chains and attendance rules

Menu: **HR dashboard** — active employees, leave and requests waiting, who is on leave today, documents expiring within 60 days, and a monthly **Labour-law compliance** list (overtime limits, 7 days without rest, midday ban work, probation over 6 months, clock-ins outside the site).

<!--img-->

**📷 HR dashboard**

![HR dashboard](../public/guide/img/en/54-hrdash.jpg)

1. Active staff, pending leave and requests, who is on leave today.
2. Documents expiring within 60 days.
3. Labour-law compliance issues this month.

<!--/img-->

### 26.1 Approval chains
1. Under **Approval chains** set levels for **Leave** and **Employee requests**.
2. Each level: **Approver** (line manager or a role) and threshold (**From days** for leave, **From amount** for requests).
3. **Save**. Default: leave → line manager then HR; requests → HR, then admin from 5,000.

<!--img-->

**📷 Approval chains and attendance rules**

![Approval chains and attendance rules](../public/guide/img/en/55-hr-rules.jpg)

1. Approval chains: each level's approver and threshold (days or amount).
2. Save the chains.
3. Attendance rules: hours, rest day, outside-site clocking, Ramadan, midday ban.

<!--/img-->

### 26.2 Attendance rules
- **Daily working hours (max 8)**, **Break minutes**, **Weekly rest day**.
- **Clocking outside the site area**: *Allowed, flagged, manager alerted* or *Blocked*.
- **Ramadan from / to** (2 hours shorter days).
- **Midday ban from / to (MM-DD)** e.g. `06-15` to `09-15`, **Ban starts at / ends at** (12:30–15:00).
- **"Days in period" in the SIF file**.
- **Save** (administrator).

---

## 27. Employee portal (for staff)

The employee signs in with the account HR created (18.2) and lands on **My portal**, with their name and **Employee No.** at the top:
1. **Clock in / Clock out** (attendance).
2. **Annual leave balance (days)**, accrued to date, sick leave in the last 12 months, document expiry dates.
3. **Request leave**: **Leave type**, **From**, **To**, **Reason** → **Save**.
4. **Other request**: **Request type**, amount/instalments for advances, **Details** → **Save**.
5. **My requests** — status; approved letters open with **Open letter** / **PDF**.
6. **Payslips** → **View / print**.
7. Install it on the phone (section 32.3) to receive notifications.

<!--img-->

**📷 Employee portal on a phone**

![Employee portal on a phone](../public/guide/img/en/56-portal.jpg)

1. Big button to clock in and out with location.
2. Request leave.
3. Other request: salary certificate, NOC, advance…
4. Leave balance. Further down: my requests, letters and payslips.

<!--/img-->

---

## 28. Accounting

Most entries are made automatically from invoices, bills, payments, payroll and assets.

- **Chart of accounts** — **+ Account**: **Code (3–6 digits)**, **Name (English)**, **Name (Arabic)**, **Type** → **Save**. Built-in accounts cannot be deleted.
- **Journal entries** — **+ New entry**: date, **Memo**, lines (account, **Debit**, **Credit**; **+ Line**). It must be balanced → **Save**.
- **General ledger** — choose an account and **From / To**, **Show**. Positive balance = debit, negative = credit.
- **Financial statements** — choose **From / To** → **Show**: **Trial balance**, **Profit & loss**, **Balance sheet**.
- **Bank reconciliation**:
  1. **Add an account** (name, bank, IBAN, ledger) if you have more than one bank.
  2. **Import statement** — upload the bank CSV or paste the lines → **Import**.
  3. **Auto-match**, then **Match** the rest by hand (or **Unmatch**).
  4. Check that **Difference** is zero.

<!--img-->

**📷 Chart of accounts**

![Chart of accounts](../public/guide/img/en/60-coa.jpg)

1. New account.
2. Click an account to edit its name.

<!--/img-->
<!--img-->

**📷 Manual journal entry**

![Manual journal entry](../public/guide/img/en/61-journal.jpg)

1. Date and memo.
2. Lines: pick the account and type debit or credit.
3. Add a line.
4. Saving requires debits to equal credits.

<!--/img-->
<!--img-->

**📷 Financial statements**

![Financial statements](../public/guide/img/en/62-financials.jpg)

1. Period from / to.
2. Show.
3. Revenue, expenses, net profit; then trial balance, P&L and balance sheet.

<!--/img-->
<!--img-->

**📷 Bank reconciliation**

![Bank reconciliation](../public/guide/img/en/63-bank.jpg)

1. Bank accounts.
2. Import the bank statement (CSV or paste).
3. Auto-match the lines.
4. Statement balance, book balance and the difference (should be zero).

<!--/img-->

---

## 29. Zoho Books link

Menu: **Zoho Books link** (administrator / accountant). Full details in [ZOHO.md](../ZOHO.md).
1. **Connection**: Zoho keys come from the server's `.env` file. Create a Self Client in the Zoho API console, generate a code with the shown scope, paste it in **Grant code** → **Connect**, then pick the **Zoho Books organisation**.
2. **Account & project mapping**: bank/cash, **Default expense account**, and a reporting tag or Zoho project per project.
3. Choose **Send transactions dated from**, then press **Dry run (nothing sent)** to preview.
4. **Send to Zoho now**, or tick **Enable the link** and **Send automatically every day**.
5. **Send history** → **Retry failed**. The **Daily transactions report** lists what was invoiced, billed, received and paid each day.
6. Standalone edition: use the **Zoho Books import files** instead.
7. **Zoho Accounting Sync** (card at the top): **Run read-only preflight** → **Preview missing accounts** (exact changes, nothing sent) → **Provision approved accounts** (administrator, after confirming the preview; the preflight then runs again). Nothing is sent to Zoho until the **Gate** is **READY**. Then tick **Continuous sync**: every change is sent within a minute, retried if Zoho is down, and read back. **Run reconciliation** / **View differences** compare every record and the Trial Balance of Trigon and Zoho at the same date. Conflicts are never fixed automatically. Details: ZOHO.md.

<!--img-->

**📷 Zoho Books link**

![Zoho Books link](../public/guide/img/en/64-zoho.jpg)

1. Dry run: shows what would be created or updated in Zoho without writing anything. Once connected, Send to Zoho now appears next to it.
   - Once connected, the dry run is also a **preflight** of the real organisation (read-only: any request other than a read is refused before it is sent, and the send log is not changed). It shows the organisation name and id, the data centre, the saved mappings, what was already sent, and per type how many records would be created, updated, left unchanged (already sent), linked to a document already in Zoho, removed, skipped or in conflict.
   - **Conflicts and possible duplicates** are listed first: a document edited here after it was paid in Zoho, and a document whose number already exists in Zoho without being in the send log.
   - The account table lists every Trigon account the send uses and the Zoho account it goes to (mapped, automatic, or **not mapped** — map those before sending).
2. Daily transactions report: what was invoiced, billed, received and paid each day.
3. **New types sent from** (administrator): from this date the send also covers office petty cash and employees' petty cash, expense claims and their reimbursement, partner movements (each partner on his own Zoho accounts), depreciation and assets, salaries paid by payment date, and payments through the same account as Trigon's ledger. Nothing dated before it is sent, and what was already sent stays as it was. Empty = not sent. Map the accounts the preflight lists as missing first.
   - **Apply the new rules to expenses sent the old way** (administrator, once the date is set): expenses without a supplier sent before were paid in Zoho from the first cash or bank account. The button first shows what would change; after you confirm, an expense paid in full on its own date is updated in Zoho to be paid through Trigon's account (custody, petty cash…), and the others are deleted and sent again as a sundry-supplier bill with its payment. Nothing in a closed period is touched.

<!--/img-->

---

## 30. Tax and compliance

- **VAT report**: choose **From / To** → **Show**. Shows standard-rated, zero-rated and exempt sales, output VAT, purchases, recoverable input VAT, **Net VAT payable to FTA**, box 1 by emirate, and warnings (e.g. input VAT without supplier TRN). File within 28 days of period end via EmaraTax.
- **Corporate tax**: choose the year. Shows revenue, expenses, payroll, profit, taxable income and 9% above AED 375,000, and Small Business Relief if revenue is under AED 3m.
- **Compliance & audit**: all alerts (missing TRN/MOHRE ID, licence and visa expiries, unpaid salaries, bounced cheques…), key deadlines, e-invoicing readiness and the **Audit log** of every change.
- **Documents**: all attachments in one place, plus **Company documents (licence, MOA, insurance…)** — upload with an expiry date to get alerts.

> The system is not officially certified by the FTA, MOHRE or the Central Bank. Review returns and the SIF file with your accountant and bank.

<!--img-->

**📷 VAT report**

![VAT report](../public/guide/img/en/65-vat.jpg)

1. Tax period.
2. Sales, output and input VAT, net VAT.
3. Sales by emirate for box 1 of the return.

<!--/img-->
<!--img-->

**📷 Compliance & audit**

![Compliance & audit](../public/guide/img/en/66-compliance.jpg)

1. All alerts in one place: licence, ID and visa expiries, clients without TRN, late salaries, bounced cheques.
2. Key deadlines: VAT return, corporate tax, salaries and record retention.
3. E-invoicing readiness: invoices with missing data.

<!--/img-->
<!--img-->

**📷 Documents**

![Documents](../public/guide/img/en/67-documents.jpg)

1. Company documents with expiry.
2. Every attachment in the system.

<!--/img-->

---

## 31. Tasks, notes and notifications

- **Tasks**: **+ Task** → **Task**, **Assignee**, **Due date**, **Status**, **Tag**, **Project**, **Details**, **Sub-tasks** → **Save**. Switch between **My tasks** and **All open tasks**.
- **Notes**: on projects and employees, mention `@username` to notify a colleague.
- **Notifications**: approvals, decisions, mentions and alerts. **Turn on notifications on this device** to receive them on the phone (on iPhone, add the app to the Home Screen first — iOS 16.4+). **Send a test**, **Mark all read**.

<!--img-->

**📷 New task**

![New task](../public/guide/img/en/68-task-new.jpg)

1. Task title.
2. The assignee, who is notified.
3. Due date.
4. Related project.
5. Save.

<!--/img-->
<!--img-->

**📷 Notifications**

![Notifications](../public/guide/img/en/69-notifications.jpg)

1. Turn on notifications on this device (phone) to get approvals and alerts even when the app is closed. Below it is the list, with Mark all read when there are notifications.

<!--/img-->

---

## 32. Printing, PDF, Excel and mobile

1. **Documents** (quotation, invoice, PO, IPC, letter, payslip): **Print** or **PDF** inside the document.
2. **Any page**: **🖨 Print on letterhead**. **Excel** exports the list.
3. **Install on phone**:
   - iPhone: Safari → Share → **Add to Home Screen**.
   - Android: browser menu → **Install app / Add to Home screen**.
   - When a new version is available, tap the banner to update.

<!--img-->

**📷 The system on a phone**

![The system on a phone](../public/guide/img/en/70-mobile.jpg)

1. The ☰ button opens the menu.

<!--/img-->
<!--img-->

**📷 The menu on a phone**

![The menu on a phone](../public/guide/img/en/71-mobile-menu.jpg)

1. Pick a page from the menu.

<!--/img-->

---

**Letterhead on every page:** printed documents repeat the letterhead at the top of every page and keep room for the footer, so text never runs under them, and every page is numbered at the bottom (`Page 1 of 2`). Tax invoices, credit notes and subcontractor certificates show the TRN at the top and the **legal name** in the footer of every page; proformas and quotations show no TRN.

---

## 33. Backup and good practice

1. **Automatic backups:** the system writes a backup of the database every day and keeps the last 30 days in the `data\backups` folder on the server PC. Under **Settings** → **Automatic backups** you see the last backup and the stored ones, and **Back up now** writes one immediately.
   - **Second copy folder:** a copy on the same PC does not protect you from a failed disk or theft. Enter a folder off the machine (external disk, OneDrive folder, network share) and press **Save folder**; every backup is copied there automatically.
   - The dashboard warns you if two days pass without a backup, or if the copy to the second folder fails.
   - **Restoring:** on the server PC run `Trigon-Restore.bat` from the system folder, choose the backup and type YES. It stops the system, checks the backup, keeps the current database as `erp-before-restore-…`, and starts the system again. Everything entered after that backup is replaced.
   - The **Download backup** button remains for a manual download. It contains attachments and the email password; keep it safe.
2. Use a long, unique administrator password; do not share the admin account — give each person their own user and role.
3. Keep financial records 5–7 years.
4. After each code update restart the server.

---

## 34. Common questions

| Question | Answer |
|---|---|
| I can't delete an invoice | Tax invoices cannot be deleted. Issue a **credit note**, or the administrator can **Void** it with a reason. |
| I can't delete a project | It has invoices or expenses — set its status to **Cancelled**. |
| Payroll is locked | It was finalized. Corrections go into next month (bonus / deductions). |
| An employee doesn't see their portal | Their user must be linked to the employee record (Settings → Users, or create the account from the employee record). |
| A site engineer sees no projects | Settings → Users → **Projects** → tick their projects. |
| Phone clock-in says outside the site | Set the project's latitude/longitude/radius (7.1, step 9). |
| "This page could not be loaded… old version" | Restart the server and refresh the page (Ctrl+F5). |

---

## 35. Post-dated cheques

Menu: **Post-dated cheques**. Every cheque recorded under **Payments** (received from clients and issued to suppliers), ordered by its date.

1. Record the cheque as a normal payment with method **Cheque**, enter the **Cheque date** and choose status **Pending**.
2. The screen shows the pending cheques to collect, the pending cheques to pay, and what falls due within 7 days each way.
3. When a cheque clears, change its status in the **Status** column to **Cleared**; if it bounces choose **Bounced** (the amount becomes due on the invoice again).
4. A pending cheque is not part of the bank balance until it clears.
5. The dashboard warns about cheques due within 7 days and cheques past their date whose status was not updated.

<!--img-->

**📷 Post-dated cheques**

![Post-dated cheques](../public/guide/img/en/n1-cheques.jpg)

1. Totals: to collect, to pay, and due within 7 days.
2. Each cheque with its date and the days left.
3. Change the status here when it clears or bounces (administrator and accountant).

<!--/img-->

---

## 36. Cash-flow forecast

Menu: **Cash-flow forecast**. It answers: is there enough cash for the coming months?

1. Choose the horizon (1, 2, 3 or 6 months).
2. **Cash now**: money actually received less money actually paid (pending cheques are not counted).
3. Expected in: open customer invoices at their due date, retention at handover and at the end of the liability period, and pending cheques received.
4. Expected out: supplier bills 30 days after their date, pending cheques issued, salaries (finalized unpaid months, plus an estimate for the coming months from the last finalized month), and the **VAT payment**: last quarter if its payment date has not passed, and the current quarter so far as an estimate, on day 28 after the quarter ends. The administrator sets at the top of the screen which month your VAT quarters start in.
5. Anything already late counts as due **now**. Click a month to see its details.
6. If the expected balance drops below zero a warning appears here and on the dashboard.

**Not included in the forecast:** work not invoiced yet, and purchase orders not billed yet. Keep them in mind when reading it.

<!--img-->

**📷 Cash-flow forecast**

![Cash-flow forecast](../public/guide/img/en/n2-cashflow.jpg)

1. Cash now, expected in and out, and the lowest expected balance.
2. The balance at the end of each month.
3. Details of the selected month; late items show their original date.

<!--/img-->

---

## 37. Bank guarantees

Menu: **Bank guarantees**. A register of the performance, advance-payment, tender and retention bonds your bank issued in favour of clients.

1. **+ Add**: type, project, beneficiary, bank, guarantee number, amount, **cash margin blocked**, issue date and expiry date.
2. The screen shows the number of active guarantees, their total value and the margin blocked.
3. 30 days before a guarantee expires the dashboard warns you: extend it or ask for its release.
4. When the obligation ends, get the **release letter** from the client and set the status to **Released**; an active guarantee keeps the margin blocked and the bank commission running.

<!--img-->

**📷 Bank guarantees**

![Bank guarantees](../public/guide/img/en/n3-guarantees.jpg)

1. Summary of active guarantees and the margin blocked.
2. Expiry date, with a warning when it is near.

<!--/img-->

---

## 38. Spend approvals

To control spending: any purchase order or supplier payment above a limit needs the **administrator's** approval.

**Switching it on (administrator):** **Settings** → **Spend approval limits** → enter the purchase order limit (including VAT) and the payment limit → **Save limits**. Leave a field empty to switch the approval off (this is the default).

**A purchase order above the limit:**
1. It is saved as a draft and cannot be issued, printed, e-mailed or received before approval.
2. Under **Spend approvals** press **Ask for approval**; the administrator is notified.
3. The administrator presses **Approve** or **Reject** on the same screen, and the requester is notified of the decision.
4. If the order's total changes after approval, approval is asked again.

**A supplier payment above the limit:**
1. On the same screen press **Ask to pay** on the supplier bill and enter the amount.
2. Once approved, the accountant records the payment as usual, up to the approved amount.
3. Payments below the limit, and changing a cheque's status, need no approval.

The administrator acts directly, and that action is recorded as the approval in the audit log.

<!--img-->

**📷 Spend approvals**

![Spend approvals](../public/guide/img/en/n4-spend-approvals.jpg)

1. The current limits.
2. Documents above the limit that need a request.
3. Requests: the administrator approves or rejects here.

<!--/img-->

---

## 39. Closing the accounting period

**Settings** → **Close the accounting period** (administrator).

1. After filing the VAT return or approving a month's accounts, choose the last day of the period and press **Save**.
2. After that, no invoice, expense, payment, journal entry, payroll, payment certificate or stock movement dated inside the closed period can be added, changed, voided or deleted.
3. Corrections go into the open period: a **credit note** for an invoice, or a journal entry with a new date.
4. Still possible: recording a new payment with an open date against an old invoice, and changing a pending cheque from a closed period to cleared or bounced.
5. To reopen: clear the date and save. Every closing and reopening is written to the audit log.
6. **Ledger rules aligned with Zoho** (same card): from the date you set, site and head-office salaries (5200 / 6200) follow the attendance allocation (the same as the project costs and the Zoho journal), and a post-dated cheque stays in 1050 (received) / 2050 (issued) until its cheque date, moving to the bank only then and only once cleared. Earlier periods do not change. The date must come after the closing date, and cannot be moved while it is inside a closed period. The daily check confirms that project allocations + head office = payroll expense exactly.

<!--img-->

**📷 Closing the period and backups**

![Closing the period and backups](../public/guide/img/en/n5-period-backup.jpg)

1. The current closing date and the field to change it.
2. Status of the last backup and the second folder (see section 33).

<!--/img-->

---

## 40. Two-step sign-in

Extra protection for an account: even with the password, nobody signs in without your phone. Recommended for the administrator and the accountant.

**Switching it on (each user, own account):**
1. Install a free authenticator app on your phone: Google Authenticator or Microsoft Authenticator.
2. **Settings** → **Two-step sign-in** → **Switch on**.
3. In the app choose **Add account** → **Enter a setup key**, and type the account name and key shown on the screen (type: time-based). Or open the page on the phone and tap **Add directly from this phone**.
4. Type the 6-digit code the app shows and press **Confirm and switch on**.

**Signing in afterwards:** username and password, then a **code** field appears — type the current code from the app.

**Switching it off:** on the same card, with your current password.

**Lost the phone?** The administrator switches it off for your account: **Settings** → **Users** → 🔐 **Reset two-step**. If the administrator is the one locked out, on the server PC inside the system folder: `node --no-warnings scripts/reset-2fa.js admin`.

<!--img-->

**📷 Two-step sign-in**

![Two-step sign-in](../public/guide/img/en/n6-two-step.jpg)

1. The account name and key to enter in the authenticator app.
2. Type the code from the app to confirm.

<!--/img-->

### Sign in with Microsoft (testing phase)

When the administrator has switched on the Microsoft 365 link, the sign-in page also shows **Sign in with Microsoft**.

- It works only for an ERP account that has already been **linked** to that Microsoft account. Every user links their own account: sign in with the password, then **Settings → Microsoft 365 account → Connect Microsoft account**. Nobody gets a new ERP account this way, and nobody can link another user's account.
- **Disconnect** on the same card removes the link at once (the password sign-in keeps working). The administrator sees in **Settings → Users** who is linked ("· Microsoft").
- Microsoft checks who you are, including its own two-step check (MFA) if your organisation requires it; the ERP then opens **your existing account with its usual role and permissions**.
- The ERP's own two-step code is not asked when you sign in with Microsoft. Your organisation's Microsoft sign-in rules apply instead.
- A disabled ERP account, a removed link or a different Microsoft account cannot sign in.
- The username and password sign-in stays available, unless the administrator switches the server to **Microsoft first**: then the sign-in page shows only **Sign in with Microsoft**, and a small **Emergency administrator sign-in** link that only the designated emergency administrator can use (password + two-step code).

---

## 41. Equipment log

Menu: **Equipment log**. The machines themselves are added under **Assets & equipment** (section 16), where each one gets its **internal hourly rate**.

1. **+ Usage**: machine, date, project, hours worked, operator. (Foremen and site engineers log for their own projects.)
2. **+ Fuel**: litres and cost.
3. **+ Maintenance**: what was done, the cost, and the **next service** by date or at a number of hours.
4. The table shows for each machine: hours, fuel, **litres/hour**, fuel + repair cost and **cost/hour**, and the next service.
5. The dashboard warns when a service is near (14 days or 25 hours) and when it is overdue.
6. **Equipment use by project**: each project's hours × the internal hourly rate.

This is an operating record: nothing in it is posted to the accounts. Fuel and repair costs reach the accounts through supplier bills, and depreciation through the asset register. Site roles do not see costs.

<!--img-->

**📷 Equipment log**

![Equipment log](../public/guide/img/en/n7-equipment.jpg)

1. Buttons to log usage, fuel and maintenance.
2. Summary of each machine with its next service.
3. The log; click a machine to see only its entries.

<!--/img-->

---

## 42. Project programme (Gantt)

Menu: **Programme (Gantt)**. Choose the project at the top of the screen.

1. For a project with no programme: **Create a first programme from the BOQ** makes one activity per item spread over the project dates; then adjust the dates. Or add activities by hand with **+ Activity**.
2. Each activity has a name, start, finish and progress. If you link it to a BOQ item, its progress is read from the BOQ automatically.
3. The chart: the light bar is the planned duration, the dark part is what is done, and the red line is today.
4. **Planned to date** against **Actual progress** shows whether the project is ahead or behind.
5. Flags: ⚠ behind plan (actual more than 10 points below planned), ⛔ past its finish date and not complete.
6. If the programme finishes after the project end date, a warning shows by how many days.
7. The site engineer updates progress only; dates are edited by the administrator, accountant, project manager or QS.

<!--img-->

**📷 Project programme**

![Project programme](../public/guide/img/en/n8-programme.jpg)

1. Actual against planned progress, and late activities.
2. The Gantt chart with the today line.
3. The activity table and each status; click an activity to edit it.

<!--/img-->

---

## 43. Hired labour and rented equipment

Menu: **Hired labour & rentals**. For workers who are not on the payroll (from a labour-supply company, or daily workers paid in cash) and for rented equipment. Choose **Labour** or **Rented equipment** at the top of the screen.

**The rule: everything is worked out by the hour.** Each source or agreement has a rate (per month, day or hour) and the hours that rate covers, so the hourly rate = rate ÷ hours. Example: an excavator at 13,000 a month on a 260-hour basis = 50 an hour; a 12-hour day costs 600, a 6-hour day costs 300.

**1. Add the agreement or source** (administrator, accountant, project manager, procurement):
1. **+ Rental agreement** for a machine: equipment, rental company, project, rate per (month / day / hour), the rate, the **hours the rate covers** (a month is usually 260 = 26 days × 10 hours, a day 10), start date and expected return date.
2. **+ Labour source**: choose **Labour-supply company** (and pick the company) or **Daily worker** (no company), then the trade or worker name and the rate in the same way.

**2. Log the hours every day** (including foremen and site engineers, for their own projects): **+ Log hours** → the machine or trade, date, project, number of workers, hours. Site roles see hours only, never rates.

**3. Accrued, not invoiced:** logged hours that are not invoiced yet appear in the **Accrued, not invoiced** table per supplier and project, and on the project budget as **committed** cost.

**4. When the supplier's invoice arrives** (administrator and accountant): **Match supplier invoice** → enter the invoice number, amount and VAT. The system shows the difference between the invoice and the logged hours; if there is one, check with the supplier before saving. An ordinary supplier bill is recorded on the project (labour or equipment) and those hours are closed; then pay it under **Payments**.

**5. Daily workers:** **Pay daily workers** → choose cash or petty cash. A labour expense is booked on the project, paid in cash, and the hours are closed.

**6. When the machine is returned or the source ends:** open the agreement and enter the **actual return date**; it is closed and no longer offered for new hours.

**Dashboard alerts:** a hired item past its end date and still open, and a rented machine with no hours for 5 days (you pay its rent while it stands).

**Notes:** rates are before VAT; VAT is entered when the invoice is matched. If your agreement guarantees the rental company a minimum number of hours per month, the system does not work that out: enter the real invoice amount when matching. Employing daily workers in cash outside the payroll has legal requirements (work permits and the Wage Protection System); confirm their status with whoever handles HR.

<!--img-->

**📷 Rented equipment**

![Rented equipment](../public/guide/img/en/n9-hired-equipment.jpg)

1. Summary: machines on hire, hours this month, accrued not invoiced.
2. Each agreement with its rate and how it works out per hour, and a flag when past its return date.
3. Accrued amounts and the button to match the supplier invoice.

<!--/img-->

<!--img-->

**📷 Hired and daily labour**

![Hired and daily labour](../public/guide/img/en/n10-hired-labour.jpg)

1. Labour sources: a supply company or a daily worker.
2. Pay daily workers for the daily ones; match the invoice for the supply company.

<!--/img-->

---

## 44. Microsoft 365: SharePoint, Outlook and Teams

These appear only when the administrator has switched them on. Trigon ERP stays the record of numbers, totals, VAT and approvals; Microsoft 365 receives copies and messages.

**SharePoint: automatic.** You do not need to press anything. As soon as a document is issued or approved, the ERP saves its PDF in the company's SharePoint library, in the project's folder by type (for example `Trigon Civil Projects / P-101 - Villa / Purchase Orders / PO-0007.pdf`), and saves it again when it changes (SharePoint keeps the earlier versions).
- Saved automatically: purchase orders once issued (and approved, if above the approval limit), quotations once sent, tax invoices and credit notes, subcontract agreements, approved subcontractor payment certificates, interim payment certificates and submitted payment applications. Drafts and cancelled orders are not saved. A void invoice is not printed, so its copy stays as it was issued.
- **Attachments you add** are copied to the folder of their **Document type**: choose it from the list when you upload — Drawing, Delivery Note, Supplier Invoice, Contract, RFI, Submittal, HSE, Site Photo or Other (Other goes to *Documents*). The type you choose always decides the folder. If no type is chosen (older attachments), the folder is guessed from the description (e.g. *drawing*, *invoice*, *مخطط*); a picture goes to *Site Photos*. Company papers are never copied. Employee papers go to their own HR library (below), never to the projects library.
- **A library for each division** (when the administrator has set it up): everything of a buildings project or quotation is saved in the buildings library, everything of roads in the roads library, with the same folders in both. Company overheads and records with no division go to the management library.
  - **Suppliers are inside the project:** purchase orders, subcontracts, certificates, delivery notes and invoices of a supplier go to *project / Suppliers / supplier name*. An RFQ goes to several suppliers, so it stays in the project's *RFQs*.
  - **A supplier's own papers** (licence, TRN certificate) go to *General / Suppliers / supplier name* in the division it works for; if it works for several, each division gets a copy.
  - **Changing the division** of a project or quotation moves its copies: the new copy is saved first, then the old one goes to the SharePoint recycle bin. A copy with no division stays where it is until you choose one, so always choose the **Division** of a quotation.
- **Pricing folder** (when the administrator has switched it on): each new quotation with a division gets a folder in the pricing library of that division, for example `TC26-12-ABC - Villa Maintenance`, with 01 Drawings, 02 Authority and NOC, 03 Pricing and Quotation, 04 Supplier Quotes, 05 Correspondence and 06 Site Visit Photos. Its link is in the **Microsoft 365** box of the quotation, and on the project page after the award. Revisions (-R) use the same folder. For an older quotation the existing folder is linked; if there is none, press **Create the folder**. The system never renames, moves or deletes these folders. If you change the division of a quotation, a new folder is made in the other library and you move the files yourself.
- The **Microsoft 365** box on the record shows *Saved in SharePoint* (with **Open**), *Queued* (it will be saved within minutes) or *SharePoint upload failed* with the reason and the time of the next automatic try. If Microsoft is unavailable the ERP keeps trying by itself; nothing is lost and the record in the ERP never changes.
- **Save now** / **Retry now** / **Update the copy** are still there if you want the copy at once.

**Employee documents (HR library).** When the administrator has switched it on, each employee has a folder in a separate SharePoint library that only the TRIGON HR group can open: `T001 - <name>` with the sub-folders 01 Identity, 02 Contracts, 03 Medical & Insurance, 04 Leave, 05 Payroll, 06 Letters, 07 Disciplinary, 08 Training & HSE, 09 Offboarding and 99 Other.
- Saved automatically: the employee's attachments (into the sub-folder of their **Document type**; no type → 99 Other), final payslips, issued HR letters (salary certificate, NOC…), approved leave and the final settlement.
- File names look like `T002 - Passport - 2026-12-11.pdf`. When an employee has several attachments of the same type on the same day, the first keeps that name and each other one adds its document number, e.g. `T002 - Other - 2026-12-11 (45).pdf`, so each is its own file. A paper the ERP saves again (an edited letter, a re-issued payslip) becomes a new version of its file.
- The folder belongs to the employee number: changing the name renames the folder. Folders of employees who left are kept.
- Expiry dates and their alerts stay in the ERP. Nothing about employee documents is ever sent to Teams, Outlook or To Do.
- Same queue and retries as project files: if Microsoft is down, the file is saved when it is back.

**Send via Outlook.** Sends the record's PDF from **your own** mailbox (it appears in your Sent Items).
- The first time: Settings → **Microsoft 365 account** → Disconnect, then Connect again, to allow sending.
- Enter one or more addresses (comma-separated) and an optional message. Sending the same record to the same people again asks you to confirm.

**Microsoft To Do.** Your tasks and your To Do list stay in step by themselves (when the administrator has switched it on).
- The first time: Settings → **Microsoft 365 account** → Disconnect, then Connect again to allow tasks. In the **Microsoft To Do** card choose a list (or create *Trigon ERP*) and press **Start syncing**.
- Your tasks in the ERP (assigned to you, or created by you with nobody assigned) appear in that list. A task you add there (on your phone, in Outlook or Teams) comes into the ERP as your task within about two minutes. Write `#` and the project code in the title (for example `Pour slab #P-101`) to link the project.
- Title, notes, due date and done / not done sync both ways. If the same thing was changed on both sides, the later change wins. If you may only change the status of a task, only the status comes from To Do.
- Deleting a task in To Do never deletes it from the ERP. A task deleted, cancelled or given to someone else in the ERP disappears from your To Do. **Sync now** and **Stop syncing** are in the same card.

**Teams.** The administrator can connect one Teams channel. It receives a card when a purchase order needs approval, when it is approved, and for overdue deliveries, with **Open in Trigon ERP**. Approvals are still made in the ERP.

**Administrator:** Settings → **Microsoft 365 integration** shows SharePoint (with the automatic saving queue: waiting, retrying, stopped, saved, the latest errors, **Run now** and **Retry all failed**; documents that failed three times also appear as a dashboard alert), Outlook and Teams, with **Test connection**, **Send a test notification**, **Send overdue purchase orders** and the **attachment migration plan** (a dry run that uploads nothing). Under *Employee documents (SharePoint)*: **Test HR library**, the **Employee documents migration plan** (a dry run that lists every existing file and its target, uploading nothing) and **Run the migration** (puts them in the saving queue). Setup steps: `docs/hr-sharepoint-setup.md`.

---

## 45. Partners: capital, loans and current accounts

Menu: **Accounting → Partners** (administrator and accountant only).

Each partner has three separate accounts:
- **Capital** (account 3000): what the partner paid in as capital.
- **Partner loan** (account 2500): money the partner lent the company, to be paid back. It is a liability of the company, not capital.
- **Current account** (account 3110): deposits and withdrawals, expenses the partner paid for the company from own money, and the share of profit when allocated.

Positive amounts are **in the partner's favour**; amounts in brackets are **owed by the partner** to the company (for example withdrawals above the balance).

**Getting started:**
1. **+ Partner**: name (and Arabic name if you like) → **Save**.
2. Open the partner → **+ Share**: percentage and the date it applies from. Record all partners' shares from the same date (total 100%). When shares change, add a new share for every partner from the date of the change; a 0% share means the partner left.
3. Old balances: **+ Partner movement** → paid by **Opening balance** (a balance that existed before the system was used).
4. If capital was recorded earlier with a journal entry on account 3000, the page shows "capital not assigned". Record it per partner: **Capital paid in** → paid by **Already in the books**. The amount is only assigned to the partner, not posted again.

**Movements** (**+ Partner movement**): capital paid in, capital returned, loan to the company, loan repaid to the partner, deposit, withdrawal, and transfer between the partner's accounts (for example the current account balance into capital). Choose bank or cash, the bank account, and a reference.
- Capital and loans cannot go below zero. A current account can (withdrawals above the balance are owed by the partner).

**Expense paid by a partner from own money:** **+ Expense paid by a partner**:
- **A new expense**: description, amount, VAT, category, project → booked on the project like any expense (with input VAT), and the amount is credited to the partner's current account.
- **A recorded supplier bill**: choose the bill → it is paid from the partner's account.
- No company bank or cash money moves and it is not in the cash flow. Change or delete it from the Partners page (the Payments page does not allow it).

**Allocate a year's profit (optional):** **Allocate a year's profit** → year → **Preview** → **Allocate**.
- The year's net profit (or loss) moves from retained earnings to each partner's current account by share. If shares changed during the year, they are weighted by days.
- Nothing is paid out: a payout is a **withdrawal** from the current account.
- If the year's figures change after the allocation (a late expense, for example), the system checks show a warning: delete the allocation and allocate again.

**Partner statement:** click a partner → a statement in three parts (capital, loan, current account) with opening and closing balance for any period → **Print** or **PDF**.

**Notes:**
- Accounts 3000, 2500 and 3110 are kept from the Partners page only: manual journal entries on them are refused (3000 once the first partner is added).
- The daily check confirms the partner accounts add up to the general ledger.
- A closed period blocks adding or deleting any movement dated inside it.
- A partner who works and draws a salary stays a normal employee in payroll; the partner account is separate.

---

## 46. Expense claims and employee statements

An **expense claim** = an employee paid a company expense from own money (fuel, small items, fees…) and asks for it back.

**The employee submits the claim:** menu **My account & claims** → **+ Expense claim**: date, what was paid for, amount, VAT (if on the invoice), category, project, receipt number, and the receipt → **Send for approval**.
- **Scan with the camera** (on a phone) works like a scanner app:
  - The camera opens straight away. Put the receipt on a dark surface and point the phone at it.
  - The paper's edges are outlined, and once you hold the phone still for a moment the picture is **taken by itself**, with no button.
  - The paper is cut out and straightened, so the page comes out upright even if photographed at an angle.
  - Put the next page and it is taken by itself too. The same page is not taken twice.
- The round shutter button is still there if you prefer, and **Automatic capture** can be switched off. **×** removes a page.
- Each page is cleaned up like a scanner would: white paper, black text, and shadows evened out. Untick **Clean up as a document** to keep the photo as it is.
- If the device does not allow the live camera, the phone's own camera opens instead, and each photo is cut out and straightened the same way.
- **Attach the PDF** joins all pages into one PDF attached to the claim. You can also pick photos from the phone (**From photos**, also cut out and straightened) or attach an existing file (photo or PDF).
- A claim sent without a receipt shows **Scan** and **Attach** in **My expense claims** while it waits for approval.
- The menu shows for every user linked to an employee record. An employee account is always linked; other staff accounts (engineer, manager…) are linked by the administrator: Settings → Users → **Employee**.
- A receipt can be attached later, and the claim withdrawn, while it is pending.

**Approval:** menu **Expense claims**.
- The **manager and the administrator** approve any amount. The **accountant** approves up to a limit the administrator sets (button **Accountant's limit**; 0 = cannot approve). **Nobody approves their own claim**, except the person named in the server settings (section 22).
- Approvers are notified when a claim comes in, and the employee when it is approved or rejected. A rejection needs a reason.
- **The manager and the accountant** cannot approve until their account is linked to their own employee record (Settings → Users → Employee), so nobody can approve their own claim.
- The accountant's limit counts **all of the employee's claims of the same day**, so a large amount cannot be split into small claims.
- An engineer or foreman can book a claim only on a project assigned to them (or leave the project empty).
- On approval the expense is booked on the project with its input VAT, and the amount becomes **owed to the employee** (account 2260). No company bank money moves yet.

**Paying the employee:** the accountant or the administrator: **Reimburse an employee** → employee (the amount owed is shown) → amount, bank or cash → **Save**. More than the approved claims cannot be paid, nor with a date before them. An amount above the **payment approval limit** (Spend approvals) is recorded by the administrator only.
- **Take back** (administrator only): the expense is removed and the claim is pending again, unless it was already paid.

**Employee statements** (administrator, accountant, HR): for each employee what the company owes and what the employee owes:
- **Salaries** (2200): each final net salary, what was paid, and the end-of-service gratuity when it falls due.
- **Advances** (1300): the advance paid out in brackets (owed by the employee), and the instalments deducted from salary.
- **Expense claims** (2260): approved claims and what was paid.
- The **net**, with the end-of-service gratuity accrued for information. **Print** or **PDF** for any period.
- Employees see their own statement in **My account & claims**.

**Notes:** the payments of claims are kept from these pages only, and the bill of an approved claim keeps its amount and project on the Expenses page. An employee with claims cannot be deleted (mark them as left). When offboarding is completed, every linked account is closed except an administrator's, which is unlinked with a warning. A reimbursement, or taking back an approval, cannot leave the employee paid more than the approved claims on any earlier day. A manual journal on 2260 is refused. A closed period blocks approving or paying with a date inside it. The daily check confirms the statements equal the general ledger (a manual journal on 2200 or 1300 shows as a warning). Claims with no supplier are not sent to Zoho (record them there by hand).

---

## 47. Petty cash held by employees

Every employee who carries petty cash has a balance in their own name, separate from the office float.

1. **Request:** the employee → **My account & claims** → **+ Request petty cash**: amount and purpose.
2. **Approval:** **Expense claims** → "Petty cash requests waiting for approval". Same rule: manager and administrator any amount, accountant up to the limit, nobody their own request.
3. **Hand-over:** the accountant → **Petty cash** → "Approved requests to hand over" → **Hand over**: date, cash or bank → **Save** → print the **acknowledgement** for the employee to sign (English and Arabic). Only the administrator can hand over directly without a request.
4. **Spending:** the employee records each expense as an **Expense claim** → **Paid from: the petty cash I hold**, with the receipt photo. Once approved it is booked on the project and taken off the employee's petty cash. More than what is available cannot be recorded.
   - **A receipt dated before the petty cash was handed over** (for example, paid the day before the hand-over) is flagged to the approver: "Receipt dated before the petty cash was handed over". **Approve** asks for a confirmation and shows the payment date.
   - Once confirmed, the expense keeps the receipt's date, so it stays in its period with its input VAT in the right quarter. It is paid from the petty cash on the first day the petty cash covers it (usually the hand-over day).
   - The petty cash never goes below zero on any day, and the approval rules are unchanged.
5. **Return:** **Receive what is left**: employee, amount, cash or bank. Amounts in expenses waiting for approval cannot be received back: approve or reject them first.

**The employee statement** shows "Petty cash held" in brackets (owed by the employee until spent with receipts or returned). It must be zero when the employee leaves.

**Notes:** the office float at the top of the page is not affected by employees' petty cash. A hand-over that was already spent, or that expenses waiting for approval rely on, cannot be deleted. An expense or a return cannot be dated before the employee held that cash. A hand-over above the payment approval limit (Spend approvals) is recorded by the administrator only. For the accountant's limit, all of an employee's petty cash requests of the same day count together. An employee with petty cash records cannot be deleted (mark them as left). A closed period blocks hand-overs and returns dated inside it. Petty cash held by employees is booked on its own account, 1030 (Employee cash custody), with a statement per employee; the office petty cash stays on 1010. Only the Petty cash pages post to 1030 (a manual journal on it is refused), and the daily check confirms that 1030 equals the petty cash all employees hold.

## 48. Trigon Copilot (read-only assistant)

The floating **Trigon Assistant** button appears only when the administrator has enabled Copilot and allowlisted your ERP user ID or role. Open it to continue your own server-stored conversations across pages and sessions, start a new conversation, or ask a short follow-up such as “and which are overdue?” Ask in Arabic or English about project status and financial summaries, outstanding/current-month invoices and totals by project, POs waiting for approval or overdue/above a value, monthly supplier PO counts, open quotations, contracts expiring within a period, approved subcontract certificates, project drawings/RFIs/submittals, or SharePoint sync status and failures.

Copilot is read-only. The server selects the tool and checks your current ERP permissions before returning any result; the AI provider only phrases the authorized result. Follow-ups are checked again against your current role and project access. ERP links open existing pages that check permissions again. Validated SharePoint links may be shown for documents already mapped to an ERP record; document contents and links are not sent to the AI provider. Attachments, filenames, supplier contact information, employee/HR and payroll data, tax returns, and general-ledger details are not supplied. The UI labels generated explanation separately from authorized ERP references. You can rate an answer with **👍/👎**, open **My memory**, delete one conversation or clear your own history.

In **My memory**, you can say “remember that …” or “تذكّر أن …” to save up to 50 notes of 300 characters each, view/delete individual notes, or ask “What do you remember about me?”. Copilot also learns private aggregate preferences such as language and frequently used topics/projects. You can switch usage-based personalization off or reset those preferences. A learned project or filter is disclosed when applied and never grants ERP access; inaccessible project preferences are ignored and removed. Sensitive payroll, identity, bank, credential, and secret details and instructions to bypass policy cannot be saved. Raw memory text is never sent to the AI provider. Your history is retained for 90 days by default and can be exported or deleted at any time. A first-use notice explains these controls.

**Assistant on Claude (when the administrator sets it up):** the assistant becomes a real conversation. Ask in Arabic or English, in your own words, and follow up as in a chat:
- **Questions and analysis** on what your role can see: "which invoices are overdue and how much?", "why is Bravo Tower's margin low?", "compare this month's purchase orders by supplier". It reads the data through the same permissions as your screens; a site engineer sees only the assigned projects.
- **How do I… in the system**: it answers step by step from this guide.
- **Writing**: emails to clients or suppliers, letters, payment-reminder text, quotation terms.
- **Drafts**: "prepare a quotation for client X with these items" or "a purchase order for 12 t of rebar for project Y". A **Open to review and save** button opens the normal quotation or purchase-order form filled in; nothing is saved until you check it and press **Save** (purchase orders then go through spend approval as usual).
- It reads everything **your** role can open in the system (ledger, VAT, payroll, HR, petty cash, statements, reports…) and nothing more; another user's assistant sees only what that user can see. IBAN, Emirates ID, passport and bank numbers are hidden from it.
- It cannot save, send, approve, post, pay or delete anything.
- Answers are AI-generated: check important figures in the ERP before you rely on them. Tax, labour and contract answers are general guidance; confirm with the accountant when it matters.
- Messages can be up to 4,000 characters. Questions and the data the assistant reads to answer them are sent to Anthropic (the company that makes Claude).

**Claude connector:** when the administrator turns it on (`MCP_ENABLED`, the public address `MCP_PUBLIC_URL` and the allowed users), a **Claude connector** card in Settings shows an address like `https://…/mcp`.
1. In Claude: **Settings → Connectors → Add custom connector**, paste the address.
2. The ERP's approval page opens: be signed in to the ERP in the same browser, then press **Allow**.
3. Start a new chat in Claude. Claude works with your own permissions: it reads everything your account can open (IBAN, Emirates ID and passport numbers hidden), and creates and changes directly: clients & suppliers, projects, quotations, tasks, site reports, variations, BOQ lines, RFQs, purchase orders as drafts, notes, tenders, stock items.
- **Money entries, deletions and actions** (expenses, payments, petty cash, expense claims, partner movements, journals, assets, payroll, invoices, approve / send / void): Claude does not run them. It prepares a **proposal** with a summary and sends you a notification. Open **Claude proposals** in the menu, check every step, then **Approve and run** or **Reject**. On approval the steps run in order **with your own permissions and every check of the system**. If the system refuses a step, it stops there and shows the message; fix the cause and press **Retry from the failed step**. In the audit log they show as "[Claude proposal #n, approved]".
- Never, not even as a proposal: users, sign-in, settings, backups and integrations. A proposal is approved only in the system, never from the chat.
- **Uploading files:** Claude attaches a file (PDF, photo, Word or Excel, up to 8 MB) to any record your permissions let you attach files to: a project, a client or supplier, a supplier bill, a sales invoice, a purchase order, a subcontract, a payment certificate, an employee, an expense claim, or the company's own papers. A small file is sent directly; a larger one through a **one-time upload link** valid for 15 minutes, for that record only. The file appears under **Documents** on the record as if you had uploaded it yourself.
- Every change is in the **audit log** under your name, marked "[via Claude]": review it there.
- **Disconnect** from the Claude connector card in Settings (an administrator sees every connection). Disabling a user or removing them from the list stops it at once.

If Copilot is missing from the menu, it is disabled or your user/role is not on the administrator's allowlist. Do not send sensitive information in a question. The feature must not be enabled with a production provider until Trigon approves the Azure region, residency, provider data-handling terms, and rollout allowlists. See [COPILOT.md](COPILOT.md).

## 49. Divisions (Buildings and Roads)
Menu: **Division performance** (administrator, accountant, viewer).

One company: the same licence, TRN, bank and books. The **division** separates operations and figures only; it changes no accounting entry.

1. **Project:** choose the **Division** in the project form. Everything of the project follows its division: invoices, expenses, purchase orders, the salaries charged to it and end of service.
2. **Employee:** the **Division** field is for staff not on a project (office, workshop). A project worker counts in their project's division.
3. **Expense with no project:** choose the **Division** when it belongs to one division (the roads yard, a buildings pickup). No project and no division = a **company overhead**.

**Division performance** shows for each division: projects, contract value, invoiced, project cost (the same figures as the Projects page), its expenses with no project, salaries of its staff not charged to a project, **profit and margin to date**, receivable and payable. The **No division** line holds company overheads and projects with no division set, then the **Company total**.

The administrator adds, renames or deactivates a division on the same page. A division in use is not deleted.

A **quotation** has a **Division** field too: choose it when you make the offer, and the quote shows under its division in the division choice at the top of the page even before it becomes a project. A new quote takes the division chosen at the top of the page, and the project made from it keeps the quote's division.

After the update: set the division of each existing project (project page → **Edit**), of the office staff and of the open quotations.


### 49.1 Choosing a division at the top of the page
Every page has a **Division** choice at the top: **All** or one division. It is shown to the admin, the accountant, the viewer and the other roles that see every division, and it stays saved on the same device until you change it.

| | |
|---|---|
| **Lists that follow it** | Projects, quotations, sales invoices, site diary, programme, RFQs, purchase orders, subcontracts, expenses & purchases, payments, spend approvals, hired labour, equipment log, employees, expense claims, attendance, leave, employee requests, payroll, tasks. A green **Showing: division … only** appears next to the choice |
| **Pages that stay company-wide** | Dashboard, division performance, financial statements, general ledger, VAT, cash flow, ageing, banks, clients & suppliers. An orange **This page is company-wide** appears next to the choice |

A row with no division (a company overhead, or a project whose division is not set) appears under **All** only. The **Excel** button is hidden while a division is chosen, because the export covers the whole company. In **Payroll**, with a division chosen, that division's lines are shown read only; generating, finalizing and paying the payroll and the bank file are done from **All**.

### 49.2 Filters on lists
Every table with three rows or more has a filter bar above it:
- **Filter…**: searches the text in every column of the row.
- A choice for each column with few values, such as project, status and category.
- **From / To** on the first date column.

Next to the filters you see how many rows are shown out of the total, and the **total** under the table is recalculated for the rows shown. **Clear filters** brings back the whole table. Filters are kept while you move between pages, until you close the window.
