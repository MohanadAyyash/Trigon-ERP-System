# Trigon ERP Copilot

The Copilot feature is an opt-in, read-only assistant. It is disabled by default and does not change ERP accounting, payroll, VAT, invoice, approval, or Microsoft 365 business flows. Do not enable it against production data or connect a production AI service until Trigon has approved the open decisions below.

See the [Copilot threat model](COPILOT-THREAT-MODEL.md) for assets, trust boundaries, mitigations, privacy controls, and residual risks.

## What is implemented

- The English/Arabic UI is available only to an authenticated user who is allowed by the server.
- Intent routing and tool selection are deterministic server-side. The model cannot select tools, issue SQL, or call ERP endpoints.
- Read-only tools: project status/financial summaries; invoices (outstanding, current-month, per-project totals and status); PO/RFQ status (approval, overdue, value threshold, monthly supplier counts); quotations; subcontract status/expiry; approved subcontract certificates; project document metadata by type; and SharePoint sync status/failures.
- Every tool has explicit field projections. A central sensitive-field denylist is an additional filter, not a substitute for those projections. Attachments, document contents and filenames, SharePoint URLs, supplier contact details, employee/HR data, payroll, tax returns, and ledger data are not supplied to the model.
- Existing ERP role ACLs are checked for every tool and record. Site roles are limited to assigned projects wherever the ERP permits them to use a tool. SharePoint rows are security-trimmed by the ACL for the underlying ERP record; raw provider errors and audit details are never sent.
- ERP deep links are references only. The destination's own ERP API still enforces role and record/project scope; a Copilot result does not grant access. Authorized SharePoint links are returned only to the ERP UI after HTTPS/host validation, with query strings removed; links and ERP references are withheld from the AI provider.
- Procurement access stays within the procurement ACL; accountant access uses the existing invoice/project-summary ACL. General-ledger, payroll, HR, WPS, personal identity and bank details are not tools.
- The provider only phrases the authorized structured result. The question and result are treated as untrusted input. There is no cross-user cache.

## Trigon Assistant on Claude (`COPILOT_PROVIDER=anthropic`)

With `COPILOT_PROVIDER=anthropic` the assistant becomes a conversation instead of a fixed list of topics. Everything else above still
applies: off unless `COPILOT_ENABLED=1` and the user ID / role is allowlisted, rate limits, server-side conversations and memory,
history retention, audit, and the permission re-check after every answer.

- **Model:** Claude through the Anthropic Messages API (`https://api.anthropic.com/v1/messages`, API version `2026-10-21`), default
  `claude-opus-5-5` at effort `high` (`COPILOT_ANTHROPIC_MODEL`, `COPILOT_ANTHROPIC_EFFORT`). Requests the model declines for safety
  are re-run on Anthropic's fallback model (server-side fallback, `fallbacks: "default"`). Plain HTTPS from the Node standard library;
  no runtime dependency (`lib/claude-agent.js`).
- **Tools:** Claude chooses among the same read tools listed above (each checks the user's ERP role and project assignment exactly as
  before; links and SharePoint URLs stay on the screen and are not sent), plus `erp_parties` (client / supplier names only),
  `user_guide` (searches `docs/USER-GUIDE-AR.md` / `-EN.md` for how-to questions) and two draft tools. At most 15 tool rounds per question.
- **Full reading (`erp_read`, on by default; `COPILOT_AGENT_FULL_READ=0` turns it off):** Claude can read any ERP page the user can
  open (ledger, accounts, VAT, payroll, HR, petty cash, statements, reports…). The server asks itself for the page with the user's own
  session, so every route applies its own role, project and record checks; nothing is widened beyond what that user sees on screen.
  GET only, JSON only, from a fixed list of areas (settings, users, 2FA, backups, Microsoft 365 / Zoho configuration, files, PDFs and
  exports are never readable). Secret fields (passwords, hashes, tokens, keys, webhooks, signatures) are always removed and files
  replaced by "[file]"; personal identifiers (IBAN, Emirates ID, passport, bank account / routing numbers, WPS person code, labour
  card) are masked unless `COPILOT_AGENT_PERSONAL_DATA=1`. Long lists are cut to the first rows with the total.
- **Drafts, not actions:** `draft_quotation` and `draft_purchase_order` write nothing. The server checks that the user's role may create
  that record, validates the lines, matches the client / supplier and an accessible project, and returns a draft. The screen shows a
  button that opens the normal quotation / purchase-order form filled in; the user checks it and presses Save, which goes through the
  usual validation, numbering, audit and spend approval. The assistant cannot save, send, approve, post, pay or delete anything.
- **What is sent to Anthropic:** the question, the earlier turns of the same conversation (last 10), the user's saved notes, today's
  date, company name, the user's role, and what the tools read: with full reading, anything that user can see on screen, including
  salaries and the ledger for roles that see them (identifiers masked as above; no attachments or document contents). The keyword
  block of the deterministic path is not used in this mode.
- **Limits:** 4,000 characters per message; `COPILOT_AGENT_TIMEOUT_MS` (default 180 s, 10–300 s) per question.
- **Provider errors** become short messages (key refused, busy, unreachable); the provider's own text is never shown, stored or audited.
- **Before enabling:** the owner approves sending this data to Anthropic (commercial API terms; API data is not used to train models
  by default), creates an API key with a spending limit in the Anthropic Console, puts it in `.env` as `COPILOT_ANTHROPIC_API_KEY` on
  the server only, and enables one user first.

## API and UI

`public/copilot-openapi.yaml` is the OpenAPI 3.1 description for Copilot Studio and other clients. The UI is at **Trigon Copilot** for allowlisted users. Feature routes require `COPILOT_ENABLED=1`, an active ERP identity, and `COPILOT_ALLOWED_USERS` containing the ERP user ID **or** `COPILOT_ALLOWED_ROLES` containing the role. Empty lists grant nobody feature access. Feature access never overrides a tool's normal ERP ACL. The admin-only status route is the exception: an authenticated ERP administrator may read safe configuration and operational metadata while the feature is disabled.

| Route | Behavior |
|---|---|
| `GET /api/copilot/status` | Safe limits and provider metadata; admin-only operational aggregate details, including anonymous rate-limit counts |
| `POST /api/copilot/ask` | Deterministically select one authorized read-only tool and phrase its projected results |
| `GET/POST /api/copilot/conversations` | List or create the current user's server-side conversations |
| `DELETE /api/copilot/conversations/{id}` | Delete one conversation owned by the current user |
| `GET /api/copilot/history?conversation_id={id}` | Load one owned conversation; without an ID, list the user's recent history |
| `DELETE /api/copilot/history` | Clear only the current user's conversations and history |
| `GET/POST/DELETE /api/copilot/memory` | Read, add, or clear the current user's explicit memory; DELETE may target one item |
| `POST /api/copilot/personalization` | Enable or disable only the current user's learned preferences |
| `DELETE /api/copilot/preferences` | Reset only the current user's learned counters |
| `GET /api/copilot/export` | Export only the current user's history, feedback, memory, and preferences |
| `POST /api/copilot/feedback` | Store a helpful/not-helpful rating and optional fixed reason code for the user's own history item; no free-text feedback |
| `GET /api/copilot/audit` | Admin-only structured events; no prompts, answers, document content, or provider errors |

History and conversations are pruned after the configured retention period. History, feedback, audit, memory, and learned preferences are removed from sanitized backup copies, never from the live database.

## Conversation continuity, memory, and personalization

Conversations persist server-side per ERP user across sessions/devices for `COPILOT_HISTORY_RETENTION_DAYS` (default 90). Users can delete one conversation or clear all history and export their own Copilot data. Every message and follow-up checks the current active user, feature allowlist, ERP role ACL, and project assignment again. Context is limited to the last intent, bounded filters, and referenced entity/project IDs; prior answers and data are not an authorization source. A role/project access change invalidates prior thread contents before further handling.

Users may explicitly save up to 50 memory items, each no longer than 300 characters, by saying “remember that …” / “تذكّر أن …”. **My memory / ذاكرتي** lists and deletes notes and transparent learned preferences. “What do you remember about me?” lists only the signed-in user's notes. Sensitive payroll/salary, identity, bank, credential, token, or secret content and policy-override instructions are rejected. Raw memory text is never sent to the provider.

With `COPILOT_PERSONALIZATION_ENABLED=1` (default), deterministic per-user aggregates may rank suggested prompts, select and disclose an accessible default project/filter, and choose the answer language. Users may disable personalization or reset the aggregates. It never grants access; inaccessible project references are ignored and purged. There are no activity timelines, productivity/performance scores, personal-trait or mood inferences, or HR/payroll uses. A bilingual first-use notice explains what is remembered and how to view/delete it. Memory/preferences/conversations are part of the owner's export, excluded from sanitized backups, and deleted when the ERP account is disabled. Admins cannot inspect another user's conversations, memory, or preferences.

## Identity and authorization

The regular path uses the existing ERP session. The optional Entra bearer-token path is separately disabled unless `COPILOT_ENTRA_ENABLED=1`. Its expected acquisition flow is delegated OAuth 2.0 authorization code with PKCE where supported, requesting `Copilot.Read` for the dedicated ERP API app ID URI. It verifies an RS256 signature/JWKS, issuer, expiry, tenant (`tid`), the dedicated API audience, and the scope; it maps `(tid, oid)` to exactly one active ERP-linked user. The login application's `M365_CLIENT_ID` audience and app-only tokens are rejected. Both paths resolve to an ERP user and pass through the same feature allowlist and per-tool ERP ACL checks.

## Limits and configuration

The shipped `.env.example` keeps the feature and Entra path disabled. Use only a deployment's approved secret/environment mechanism; never commit secrets.

| Variable | Default | Allowed configuration |
|---|---:|---|
| `COPILOT_ENABLED` | `0` | Set to `1` only after review |
| `COPILOT_ALLOWED_USERS` | empty | Comma/space-separated ERP numeric user IDs |
| `COPILOT_ALLOWED_ROLES` | empty | Comma/space-separated existing ERP role names |
| `COPILOT_MAX_RESULTS` | 50 | Integer 1–50 |
| `COPILOT_USER_LIMIT` | 20 | Integer 1–1000 queries per ERP user per minute |
| `COPILOT_GLOBAL_LIMIT` | 200 | Integer 1–10000 queries per server process per minute |
| `COPILOT_TIMEOUT_MS` | 30000 | Integer 1000–30000 |
| `COPILOT_HISTORY_RETENTION_DAYS` | 90 | Integer 1–3650 |
| `COPILOT_PERSONALIZATION_ENABLED` | `1` | `0` disables learned personalization globally; users can also disable it for themselves |
| `COPILOT_PROVIDER` | `azure-openai` | `azure-openai`, `azure-foundry`, `anthropic` (Trigon Assistant on Claude), or test-only `mock` |
| `COPILOT_AZURE_ENDPOINT` | unset | HTTPS `*.openai.azure.com` resource endpoint; local loopback HTTP only in tests |
| `COPILOT_AZURE_DEPLOYMENT` | unset | Deployment name |
| `COPILOT_AZURE_API_VERSION` | unset | Explicit date version (optional `-preview`) |
| `COPILOT_AZURE_API_KEY` | unset | Secret; never returned or logged |
| `COPILOT_FOUNDRY_ENDPOINT` | unset | HTTPS Foundry v1 resource endpoint; root URL only |
| `COPILOT_FOUNDRY_MODEL` | unset | Deployed model name that supports v1 chat completions |
| `COPILOT_FOUNDRY_API_KEY` | unset | Secret for the Foundry resource; never returned or logged |
| `COPILOT_ANTHROPIC_API_KEY` | unset | Anthropic API key (secret; never returned or logged) |
| `COPILOT_ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model ID |
| `COPILOT_ANTHROPIC_EFFORT` | `high` | `low`, `medium`, `high`, `xhigh`, `max` |
| `COPILOT_AGENT_TIMEOUT_MS` | 180000 | Integer 10000–300000, per question (Claude mode) |
| `COPILOT_AGENT_FULL_READ` | `1` | `0` limits Claude to the specific tools (no `erp_read`) |
| `COPILOT_AGENT_PERSONAL_DATA` | `0` | `1` stops masking IBAN / Emirates ID / passport / bank and WPS numbers |
| `COPILOT_ENTRA_ENABLED` | `0` | Optional bearer path; off by default |
| `COPILOT_ENTRA_TENANT_ID` | unset | Single approved tenant GUID |
| `COPILOT_ENTRA_API_AUDIENCE` | unset | Dedicated ERP Copilot API audience, not the login app audience |
| `COPILOT_ENTRA_ISSUER`, `COPILOT_ENTRA_JWKS_URL` | tenant defaults | Optional reviewed overrides; loopback HTTP is test-only |

Hard request limits remain 1,000 characters per question, 16 KiB per body, 50 results per tool, and a 30-second maximum provider timeout. Rate defaults are 20 queries/minute/user plus 200/server process; these values are configurable within the ranges above. Throttles are in-memory and therefore apply per server process, not as a distributed cluster-wide quota. Requests combining a supported topic with URLs, path traversal, SQL/Graph commands, or credential-like terms are rejected before routing.

## Provider and production decisions

The `azure-openai` adapter uses the explicitly configured Azure OpenAI Chat Completions API version. The `azure-foundry` adapter uses the Microsoft Foundry OpenAI v1 Chat Completions route (`/openai/v1/chat/completions`) and requires a deployed model supporting that API; it sends the documented `model` and `messages` fields only. It does not configure tools, JSON mode, file search, content filters, or other unsupported features. The v1 endpoint supports `*.openai.azure.com` and `*.services.ai.azure.com` resource hosts; see [Microsoft's v1 API documentation](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle?view=foundry-classic). The deterministic `mock` provider is test-only and does not use the network.

Before any production use, Trigon must approve the provider/service and deployment, Azure region and data residency, whether questions and projected ERP results may leave the ERP host, provider retention/training/abuse-monitoring/logging terms, outbound network rules, allowlisted users/roles, and provider-failure handling. The implementation and local mocks do not make those decisions or contact production services. Keep both `COPILOT_ENABLED` and `COPILOT_ENTRA_ENABLED` off until approval and deployment review.

The deterministic server router is the only v1 tool-selection interface. If model-based selection is proposed later, its output must be constrained to the same fixed tool registry and re-authorized server-side; the model must never issue an arbitrary tool name, SQL, Graph request, or URL fetch.

## Deliberate first-release exclusions

No mutation/action tools, general HR approvals, supplier contact fields, raw document/attachment contents, free-text feedback, model-based tool selection, or distributed rate limiting are included. SharePoint links are limited to validated links already mapped to an ERP record; Copilot does not fetch files or make Graph calls. These remaining exclusions require a separate security/product decision and must not be inferred as supported by this API. Copilot is supported only in the Node server deployment; the standalone browser edition has no server-side provider or Entra authentication path.

## Deployment and rollout boundary

The updater downloads the configured default-branch head, so merging PR #21 updates the code used by updater-managed installations and is effectively a production deployment. Keep `COPILOT_ENABLED=0` after any update, including a merge, until Trigon separately completes staged validation and explicitly enables a reviewed ERP user ID or role. The staged process is: approve provider/region/data-handling/network decisions; validate with fake data and local mocks; stage the reviewed provider configuration with the feature disabled; verify admin status and the chosen staged ERP identity/role; then obtain explicit Trigon approval before enabling the narrow allowlist. Do not enable Copilot as part of the update itself. This PR does not change updater behavior or pin/record deployed commits. Rollback is `COPILOT_ENABLED=0` plus the normal approved application restart; no ERP or Microsoft 365 data or settings are changed.

---

# مساعد Trigon ERP

ميزة Copilot اختيارية ومخصّصة للقراءة فقط، ومعطّلة افتراضياً. لا تغيّر المحاسبة أو الرواتب أو ضريبة القيمة المضافة أو الفواتير أو الاعتمادات أو تدفّقات Microsoft 365. لا تفعّلها على بيانات الإنتاج ولا تربطها بخدمة ذكاء اصطناعي إنتاجية قبل اعتماد القرارات أدناه.

## ما تم تنفيذه

- واجهة عربية وإنجليزية لا تظهر إلا لمستخدم ERP مسجّل ومصرّح له من الخادم.
- يحدد الخادم النية والأداة بقواعد ثابتة؛ لا يختار النموذج الأدوات ولا ينفّذ SQL ولا يستدعي ERP.
- أدوات قراءة فقط: حالة المشاريع وملخصاتها المالية؛ الفواتير (المستحقة والحالية ومجاميع كل مشروع والحالة)؛ أوامر الشراء وطلبات الأسعار (الاعتماد والتأخير والقيمة وعدد أوامر المورد شهرياً)؛ عروض الأسعار؛ حالة عقود الباطن وانتهائها؛ شهادات الباطن المعتمدة؛ بيانات المستندات حسب النوع؛ وحالة مزامنة SharePoint وإخفاقاتها.
- لكل أداة إسقاط حقول صريح. قائمة الحقول الحساسة المركزية طبقة إضافية وليست بديلاً عن الإسقاطات. لا تُرسل محتويات الملفات أو المرفقات أو أسماءها أو روابط SharePoint أو بيانات اتصال الموردين أو بيانات الموظفين والموارد البشرية أو الرواتب أو الإقرارات الضريبية أو دفتر الأستاذ إلى النموذج.
- تُفحص صلاحيات ERP الحالية لكل أداة وسجل. تقتصر أدوار الموقع على مشاريعها المعيّنة حيث تسمح صلاحية ERP بالأداة. تُصفّى سجلات SharePoint بحسب صلاحية سجل ERP المرتبط؛ ولا تُرسل أخطاء المزوّد أو تفاصيل التدقيق الخام.
- روابط ERP مراجع فقط وتعيد الصفحة المقصودة فحص الصلاحيات. روابط SharePoint المعتمدة تظهر في واجهة ERP بعد التحقق من HTTPS والنطاق وحذف معاملات الرابط؛ ولا تُرسل الروابط أو مراجع ERP إلى مزوّد الذكاء الاصطناعي.
- صلاحيات المشتريات والمحاسب تتبع ACL الحالية. لا توجد أداة لدفتر الأستاذ أو الرواتب أو الموارد البشرية أو WPS أو بيانات الهوية والبنوك.
- يقتصر دور المزوّد على صياغة النتائج المنظمة المصرح بها. يُعامل السؤال والنتائج كمدخلات غير موثوقة، ولا يوجد تخزين مؤقت مشترك بين المستخدمين.

## مساعد Trigon على Claude (`COPILOT_PROVIDER=anthropic`)

بهذا الإعداد يصبح المساعد محادثة حرة بدل قائمة مواضيع ثابتة، مع بقاء كل الضوابط أعلاه: معطّل إلا مع `COPILOT_ENABLED=1` وإدراج المستخدم أو الدور، وحدود الطلبات، والمحادثات والذاكرة على الخادم، ومدة الاحتفاظ، وسجل التدقيق، وإعادة التحقق من الصلاحيات بعد كل إجابة.

- **النموذج:** Claude عبر Anthropic Messages API (الإصدار `2026-10-21`)، الافتراضي `claude-opus-5-5` بمستوى جهد `high`. الطلب الذي يرفضه النموذج لأسباب السلامة يُعاد على نموذج بديل من Anthropic. اتصال HTTPS من مكتبة Node القياسية بدون أي اعتمادية تشغيل (`lib/claude-agent.js`).
- **الأدوات:** نفس أدوات القراءة أعلاه (كل أداة تتحقق من دور المستخدم ومشاريعه كما في الشاشات؛ الروابط لا تُرسل للنموذج)، إضافة إلى البحث عن العملاء والموردين (الاسم فقط)، والبحث في دليل المستخدم لأسئلة «كيف أعمل…»، وأداتي مسودات. 15 جولة أدوات كحد أقصى لكل سؤال.
- **القراءة الكاملة (`erp_read`، مفعّلة افتراضياً؛ `COPILOT_AGENT_FULL_READ=0` توقفها):** يقرأ Claude أي صفحة في النظام يستطيع المستخدم فتحها (دفتر الأستاذ، الحسابات، الضريبة، الرواتب، الموارد البشرية، العهد، الكشوف، التقارير…) عبر جلسة المستخدم نفسه، فكل صفحة تطبّق صلاحيات الدور والمشروع الخاصة بها ولا يرى أكثر مما يراه المستخدم على الشاشة. قراءة فقط وبيانات JSON فقط ومن قائمة محددة (الإعدادات والمستخدمون والتحقق الثنائي والنسخ الاحتياطية وإعدادات Microsoft 365 / Zoho والملفات وPDF والتصدير غير قابلة للقراءة). الحقول السرية (كلمات المرور، الرموز، المفاتيح، Webhooks، التواقيع) تُحذف دائماً، والآيبان والهوية والجواز وأرقام البنك وWPS تُخفى إلا مع `COPILOT_AGENT_PERSONAL_DATA=1`. القوائم الطويلة تُقص مع ذكر العدد الكلي.
- **مسودات لا إجراءات:** مسودة عرض السعر ومسودة أمر الشراء لا تحفظان شيئاً. يتحقق الخادم أن دور المستخدم يسمح بإنشاء السجل، ويتحقق من الأسطر، ويطابق العميل/المورد والمشروع المسموح، ثم يظهر زر يفتح النموذج العادي معبّأً؛ يراجعه المستخدم ويضغط حفظ فيمر بكل التحققات والترقيم والتدقيق واعتماد الصرف. المساعد لا يحفظ ولا يرسل ولا يعتمد ولا يرحّل ولا يدفع ولا يحذف.
- **ما يُرسل إلى Anthropic:** السؤال، وآخر 10 رسائل من نفس المحادثة، وملاحظات المستخدم المحفوظة، وتاريخ اليوم واسم الشركة ودور المستخدم، وما تقرأه الأدوات: مع القراءة الكاملة كل ما يراه المستخدم على الشاشة، بما فيه الرواتب ودفتر الأستاذ للأدوار التي تراها (مع إخفاء المعرّفات كما أعلاه؛ بدون مرفقات أو محتوى مستندات).
- **الحدود:** 4000 حرف للرسالة؛ `COPILOT_AGENT_TIMEOUT_MS` (افتراضياً 180 ثانية) لكل سؤال. أخطاء المزوّد تظهر كرسائل قصيرة ولا يُعرض نصها أو يُخزّن.
- **قبل التفعيل:** يوافق المالك على إرسال هذه البيانات إلى Anthropic، وينشئ مفتاح API بحد إنفاق من Anthropic Console، ويضعه في `.env` على الخادم فقط باسم `COPILOT_ANTHROPIC_API_KEY`، ويفعّل مستخدماً واحداً أولاً.

## الواجهة وواجهة API

يصف `public/copilot-openapi.yaml` واجهة OpenAPI 3.1 المتاحة لـ Copilot Studio والعملاء الآخرين. تظهر واجهة **مساعد Trigon** للمستخدمين المصرّح لهم. تتطلب مسارات الميزة `COPILOT_ENABLED=1` وهوية ERP نشطة وإدراج معرّف المستخدم الرقمي في `COPILOT_ALLOWED_USERS` **أو** دوره في `COPILOT_ALLOWED_ROLES`. القائمتان الفارغتان تمنعان الجميع من استخدام الميزة. استثناء ذلك مسار الحالة للمسؤول الموثق، إذ يعرض معلومات إعداد وتشغيل آمنة حتى أثناء التعطيل. ولا تتجاوز قائمة Copilot صلاحيات أداة ERP.

| المسار | السلوك |
|---|---|
| `GET /api/copilot/status` | حدود ومعلومات مزوّد آمنة؛ حالة تشغيلية مجمعة للمسؤول فقط |
| `POST /api/copilot/ask` | اختيار أداة قراءة فقط بشكل حتمي وصياغة نتيجتها المسموح بها |
| `GET/POST /api/copilot/conversations` | عرض محادثات المستخدم الحالي أو إنشاء محادثة |
| `DELETE /api/copilot/conversations/{id}` | حذف محادثة يملكها المستخدم الحالي |
| `GET /api/copilot/history?conversation_id={id}` | تحميل محادثة المستخدم؛ وبدون المعرّف يعرض سجله الأخير |
| `DELETE /api/copilot/history` | مسح محادثات وسجل المستخدم الحالي فقط |
| `GET/POST/DELETE /api/copilot/memory` | قراءة أو إضافة أو مسح ذاكرة المستخدم فقط؛ ويمكن حذف عنصر واحد |
| `POST /api/copilot/personalization` | تشغيل أو إيقاف تفضيلات المستخدم المتعلّمة |
| `DELETE /api/copilot/preferences` | إعادة ضبط مؤشرات الاستخدام للمستخدم فقط |
| `GET /api/copilot/export` | تصدير سجل المستخدم وتقييماته وذاكرته وتفضيلاته فقط |
| `POST /api/copilot/feedback` | تقييم مفيد/غير مفيد ورمز سبب ثابت لسجل المستخدم نفسه، دون نص حر |
| `GET /api/copilot/audit` | أحداث منظمة للمسؤول فقط، بلا أسئلة أو إجابات أو محتوى مستندات أو أخطاء مزوّد |

تُحذف المحادثات والسجل بعد مدة الاحتفاظ المضبوطة. لا تُحفظ بيانات السجل أو التقييم أو التدقيق أو الذاكرة أو التفضيلات في نسخ قاعدة البيانات المنقّحة؛ ولا تُحذف من قاعدة البيانات الحية بسبب النسخ الاحتياطي.

## استمرارية المحادثة والذاكرة والتخصيص

تُحفظ المحادثات على الخادم لكل مستخدم ERP، وتبقى متاحة عبر الجلسات والأجهزة لمدة `COPILOT_HISTORY_RETENTION_DAYS` (الافتراضي 90 يوماً). يستطيع المستخدم حذف محادثة واحدة أو مسح كل سجله وتصدير بيانات Copilot الخاصة به. يعيد كل سؤال ومتابعة فحص هوية المستخدم النشطة وقائمة السماح وصلاحية ERP وتعيين المشروع الحالي. يقتصر السياق على النية الأخيرة والفلاتر المحدودة ومعرّفات السجلات والمشروع؛ ولا تُعد الإجابات أو البيانات السابقة دليلاً للصلاحية. تغيّر الدور أو الوصول للمشروع يبطل محتوى المحادثة السابق قبل المتابعة.

يمكن للمستخدم حفظ 50 ملاحظة صريحة كحد أقصى، لا تتجاوز كل منها 300 حرف، بعبارة «تذكّر أن …» أو “remember that …”. تعرض **ذاكرتي / My memory** الملاحظات والتفضيلات المتعلّمة بوضوح. ويعرض سؤال «ماذا تتذكر عني؟» ملاحظات صاحب الحساب فقط. تُرفض بيانات الرواتب والهوية والبنوك والاعتمادات والرموز والأسرار الحساسة، كما تُرفض محاولات تغيير سياسة Copilot. لا يُرسل نص الذاكرة الخام إلى مزوّد الذكاء الاصطناعي.

عند `COPILOT_PERSONALIZATION_ENABLED=1` (الافتراضي)، يمكن للمجاميع الحتمية الخاصة بالمستخدم ترتيب الاقتراحات وتحديد مشروع أو فلتر افتراضي مسموح به مع الإفصاح عنه واختيار لغة الإجابة. يستطيع المستخدم إيقاف التخصيص أو إعادة ضبط المجاميع. لا تمنح الذاكرة صلاحية؛ تُهمل وتُحذف تفضيلات المشاريع التي لم يعد المستخدم يصل إليها. لا توجد جداول نشاط أو درجات إنتاجية أو استنتاجات عن السمات أو المزاج أو استخدام للموارد البشرية والرواتب. يظهر إشعار عربي/إنجليزي يشرح ما يُحفظ وكيفية عرضه أو حذفه. تدخل الذاكرة والتفضيلات والمحادثات في تصدير صاحبها، وتُستبعد من النسخ المنقّحة، وتحذف عند تعطيل حساب ERP. لا يستطيع المسؤول الاطلاع على محادثات أو ذاكرة أو تفضيلات مستخدم آخر.

## الهوية والصلاحيات

يستخدم المسار المعتاد جلسة ERP الحالية. ومسار رمز Entra منفصل ومعطّل ما لم يُضبط `COPILOT_ENTRA_ENABLED=1`. يتحقق من توقيع RS256 ومفاتيح JWKS والمُصدر والانتهاء والمستأجر (`tid`) والجمهور المخصّص للـ API ونطاق `Copilot.Read`؛ ثم يربط `(tid, oid)` بمستخدم ERP نشط ومربوط بحساب Microsoft واحد فقط. يُرفض جمهور تطبيق تسجيل الدخول `M365_CLIENT_ID`. يحوّل المساران الهوية إلى مستخدم ERP واحد ويطبّقان قائمة Copilot وصلاحيات ERP نفسها.

## الحدود والإعداد

يُبقي ملف `.env.example` الميزة ومسار Entra معطّلين. استخدم آلية الأسرار المعتمدة للنشر فقط، ولا تحفظ الأسرار في Git.

| المتغير | الافتراضي | الإعداد المسموح |
|---|---:|---|
| `COPILOT_ENABLED` | `0` | `1` بعد المراجعة فقط |
| `COPILOT_ALLOWED_USERS` | فارغ | معرّفات مستخدمي ERP الرقمية |
| `COPILOT_ALLOWED_ROLES` | فارغ | أسماء أدوار ERP المعروفة |
| `COPILOT_MAX_RESULTS` | 50 | عدد صحيح من 1 إلى 50 |
| `COPILOT_USER_LIMIT` | 20 | من 1 إلى 1000 استعلام لكل مستخدم بالدقيقة |
| `COPILOT_GLOBAL_LIMIT` | 200 | من 1 إلى 10000 استعلام لكل عملية خادم بالدقيقة |
| `COPILOT_TIMEOUT_MS` | 30000 | عدد صحيح من 1000 إلى 30000 |
| `COPILOT_HISTORY_RETENTION_DAYS` | 90 | عدد صحيح من 1 إلى 3650 |
| `COPILOT_PERSONALIZATION_ENABLED` | `1` | `0` يوقف التخصيص المتعلّم على الخادم؛ ويمكن للمستخدم إيقافه لحسابه |
| `COPILOT_PROVIDER` | `azure-openai` | `azure-openai` أو `azure-foundry` أو `anthropic` (مساعد Trigon على Claude) أو `mock` للاختبارات فقط |
| `COPILOT_AZURE_ENDPOINT` | غير مضبوط | نقطة Azure OpenAI من نوع `*.openai.azure.com` عبر HTTPS؛ HTTP محلي للاختبارات فقط |
| `COPILOT_AZURE_DEPLOYMENT` | غير مضبوط | اسم النشر |
| `COPILOT_AZURE_API_VERSION` | غير مضبوط | إصدار بتاريخ محدد |
| `COPILOT_AZURE_API_KEY` | غير مضبوط | سر لا يُعرض ولا يُسجّل |
| `COPILOT_FOUNDRY_ENDPOINT` | غير مضبوط | جذر نقطة مورد Foundry عبر HTTPS |
| `COPILOT_FOUNDRY_MODEL` | غير مضبوط | اسم نموذج منشور يدعم Chat Completions v1 |
| `COPILOT_FOUNDRY_API_KEY` | غير مضبوط | سر مورد Foundry لا يُعرض ولا يُسجّل |
| `COPILOT_ANTHROPIC_API_KEY` | غير مضبوط | مفتاح Anthropic API (سر لا يُعرض ولا يُسجّل) |
| `COPILOT_ANTHROPIC_MODEL` | `claude-opus-5-5` | معرّف نموذج Claude |
| `COPILOT_ANTHROPIC_EFFORT` | `high` | `low` أو `medium` أو `high` أو `xhigh` أو `max` |
| `COPILOT_AGENT_TIMEOUT_MS` | 180000 | من 10000 إلى 300000 لكل سؤال (وضع Claude) |
| `COPILOT_AGENT_FULL_READ` | `1` | `0` يقصر Claude على الأدوات المحددة (بدون القراءة الكاملة) |
| `COPILOT_AGENT_PERSONAL_DATA` | `0` | `1` يوقف إخفاء الآيبان والهوية والجواز وأرقام البنك وWPS |
| `COPILOT_ENTRA_ENABLED` | `0` | مسار الرمز الاختياري، معطّل افتراضياً |
| `COPILOT_ENTRA_TENANT_ID` | غير مضبوط | معرّف المستأجر المعتمد |
| `COPILOT_ENTRA_API_AUDIENCE` | غير مضبوط | جمهور API مخصّص، غير جمهور تطبيق تسجيل الدخول |

الحدود: 1000 حرف للسؤال، 16 كيلوبايت للجسم، 50 نتيجة لكل أداة ومهلة مزوّد لا تتجاوز 30 ثانية. الافتراضي 20 طلباً لكل مستخدم و200 لكل عملية خادم في الدقيقة، ويمكن ضبطهما ضمن النطاقات أعلاه. الحدود المخزنة في الذاكرة لكل عملية خادم وليست موزعة على مجموعة خوادم.

## المزوّد وقرارات الإنتاج

يستخدم محوّل `azure-openai` إصدار Chat Completions المضبوط صراحة. ويستخدم محوّل `azure-foundry` مسار Microsoft Foundry OpenAI v1 (`/openai/v1/chat/completions`) ويشترط نموذجاً منشوراً يدعم هذا المسار؛ ولا يرسل إلا الحقول الموثقة `model` و`messages`. لا يفعّل الأدوات أو وضع JSON أو البحث بالملفات أو مرشحات المحتوى أو خيارات غير مدعومة. تدعم واجهة v1 نطاقي `*.openai.azure.com` و`*.services.ai.azure.com` وفق [توثيق Microsoft](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle?view=foundry-classic). مزوّد `mock` للاختبارات فقط ولا يستخدم الشبكة.

قبل الإنتاج، على Trigon اعتماد الخدمة والنشر، ومنطقة Azure ومكان إقامة البيانات، والسماح بإرسال الأسئلة والنتائج المصرّح بها خارج خادم ERP، وسياسات الاحتفاظ والتدريب ومراقبة إساءة الاستخدام والسجلات لدى المزوّد، وسياسة الاتصالات الصادرة، وقوائم المستخدمين والأدوار، والتعامل عند تعذّر المزوّد. لم يتصل التنفيذ والاختبارات المحلية بخدمة إنتاجية ولم يتخذا هذه القرارات. اترك `COPILOT_ENABLED` و`COPILOT_ENTRA_ENABLED` دون تفعيل حتى الاعتماد والمراجعة.

## استثناءات الإصدار الأول

لا توجد أدوات تعديل أو تنفيذ إجراءات أو قائمة اعتمادات الموارد البشرية العامة أو بيانات اتصال الموردين أو محتوى المرفقات أو تقييم حر أو اختيار أدوات بالنموذج أو تحديد معدل موزع. روابط SharePoint تقتصر على الروابط الموثقة المرتبطة بسجل ERP؛ ولا يجلب Copilot الملفات أو يستدعي Graph. تحتاج الاستثناءات إلى قرار منتج ومراجعة أمنية، ولا ينبغي اعتبارها مدعومة. يعمل Copilot في خادم Node فقط؛ ولا تحتوي النسخة المستقلة على مزوّد من جهة الخادم أو مصادقة Entra.

## النشر والتفعيل

يجلب المحدّث رأس الفرع الافتراضي؛ لذلك فإن دمج PR #21 يحدّث الكود الذي تستخدمه التثبيتات ويُعدّ عملياً نشراً للإنتاج. اترك `COPILOT_ENABLED=0` بعد أي تحديث أو دمج حتى تنتهي Trigon من التحقق المرحلي وتفعّل صراحة مستخدم ERP أو دوراً تمت مراجعته. لا يغيّر هذا PR المحدّث ولا يثبّت أو يسجل commit النشر. للتراجع، اضبط `COPILOT_ENABLED=0` ثم أعد تشغيل التطبيق بالطريقة المعتمدة؛ لا تتغير بيانات ERP أو Microsoft 365.
