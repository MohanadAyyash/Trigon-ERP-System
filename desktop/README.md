# Trigon ERP لويندوز — Trigon ERP for Windows

برنامج سطح مكتب يُثبَّت على ويندوز ويعرض النظام في نافذته الخاصة: أيقونة في قائمة ابدأ وسطح المكتب، أيقونة بجانب الساعة،
تشغيل مع ويندوز، قوائم ويندوز، وطباعة وملفات PDF داخل التطبيق. لا يوجد شريط عناوين ولا تبويبات متصفح.

A desktop program installed on Windows that shows the ERP in its own window: Start-menu and desktop icons, a tray icon,
start with Windows, Windows menus, printing and PDFs inside the app. No address bar, no browser tabs.

## كيف يتصل بالبيانات — How it connects

عند أول تشغيل يسألك التطبيق عن طريقة الاتصال (ويمكن تغييرها لاحقاً من قائمة Trigon ERP ← إعدادات الاتصال):

| الطريقة — Mode | ماذا يحدث — What happens |
|---|---|
| **النظام مثبت على هذا الجهاز** — The ERP is installed on this PC | تختار مجلد النظام (الذي فيه `server.js` و `Trigon-Start.bat`). التطبيق يأخذ نسخة احتياطية يومية ثم يشغّل الخادم على هذا الجهاز فقط (127.0.0.1) ويعيد تشغيله إذا توقف، كما يفعل Trigon-Start.bat. إذا كان الخادم يعمل أصلاً يستخدمه كما هو. عند الخروج يوقف الخادم الذي شغّله هو فقط. البيانات تبقى في مجلد `data` نفسه، والتحديث عبر Trigon-Update.bat كما هو. <br>You pick the ERP folder. The app takes the daily backup, starts the server on this PC only and restarts it if it stops, like Trigon-Start.bat. A server that is already running is used as it is. On quit it stops only a server it started itself. Data stays in the same `data` folder; updates still go through Trigon-Update.bat. |
| **خادم المكتب أو الإنترنت** — Office or online server | تكتب العنوان، مثل `http://office-pc:3000` أو `https://erp.example.com`. العنوان على الإنترنت يجب أن يكون https؛ http مقبول داخل شبكة المكتب فقط. <br>You type the address. An internet address must be https; plain http is accepted only inside the office network. |

التطبيق **لا يفتح ملف قاعدة البيانات بنفسه أبداً**: كل قراءة وكتابة تمر عبر خادم النظام وصلاحياته وسجل التدقيق وقفل الرواتب، مثل المتصفح تماماً.
لا تضع ملف قاعدة البيانات على مجلد مشترك في الشبكة: أجهزة المكتب تتصل بخادم المكتب، لا بالملف.

The app **never opens the database file itself**: every read and write goes through the ERP server, its role checks, audit log
and payroll locks, exactly as in the browser. Never put the database file on a network share: office PCs connect to the office server, not to the file.

## الأمان — Security
- صفحات النظام داخل التطبيق لا تصل إلى ويندوز أو الملفات (contextIsolation، sandbox، بدون Node).
  ERP pages inside the app get no access to Windows or files (contextIsolation, sandbox, no Node).
- النافذة لا تفتح إلا النظام نفسه وتسجيل دخول Microsoft 365؛ أي رابط آخر يفتح في متصفحك. روابط file:// وغيرها ممنوعة.
  The window opens only the ERP and the Microsoft 365 sign-in; any other link opens in your browser. file:// and other schemes are blocked.
- لا كاميرا ولا موقع ولا إشعارات؛ الحافظة وملء الشاشة فقط.
  No camera, location or notifications; only the clipboard and full screen.

## البناء — Building the installer
- **GitHub Actions:** Actions ← «Desktop app (Windows installer)» ← Run workflow، ثم نزّل `Trigon-ERP-Setup` من Artifacts.
  Actions → "Desktop app (Windows installer)" → Run workflow, then download `Trigon-ERP-Setup` from the run's Artifacts.
- **على جهاز ويندوز — On a Windows PC:** `cd desktop && npm ci && npm run dist` → `desktop/dist/Trigon-ERP-Setup-<version>.exe`.
  ابنِ في نسخة منفصلة من المستودع، **لا في مجلد النظام الفعلي**: وإلا يُنسخ `desktop/node_modules` (مئات الميجابايت) مع كل تحديث ونسخة احتياطية للبرنامج.
  Build in a separate copy of the repository, **not in the live ERP folder**: otherwise `desktop/node_modules` (hundreds of MB) is copied with every update and program backup.
- **للتجربة — To try it:** `cd desktop && npm ci && npm start`.

### ملاحظات — Notes
- المثبّت **غير موقّع** حالياً، فسيظهر تحذير SmartScreen («Windows protected your PC» ← More info ← Run anyway). للتوزيع على الموظفين
  اشترِ شهادة توقيع كود (Code Signing) وأضفها إلى بناء electron-builder.
  The installer is **not code-signed** yet, so SmartScreen warns. For rollout to staff, buy a code-signing certificate and add it to the electron-builder build.
- وضع «هذا الجهاز» يحتاج Node.js مثبتاً (Trigon-Start.bat يثبته في أول تشغيل).
  "This PC" mode needs Node.js installed (Trigon-Start.bat installs it on its first run).
- الموقع الجغرافي في الحضور غير متاح داخل التطبيق (يُسجَّل الحضور بدونه، كما في متصفح يرفض الموقع). استخدم الجوال لتسجيل الحضور بالموقع.
  Location for attendance is not available inside the app (attendance is saved without it, as when a browser refuses location). Use the phone for location check-in.
- تسجيل دخول Microsoft عبر خوادم تحقق خاصة بالشركة (ADFS) يفتح في المتصفح؛ تسجيل Entra العادي يعمل داخل التطبيق.
  Microsoft sign-in through a company's own federation server (ADFS) opens in the browser; normal Entra sign-in works inside the app.
- أدوات البناء (electron، electron-builder) أدوات تطوير فقط بإصدارات مثبتة في `desktop/package-lock.json`؛ لا تضيف أي مكتبة يعتمد عليها خادم النظام.
  The build tools are dev-only with exact versions in `desktop/package-lock.json`; nothing is added to the ERP server's runtime dependencies.

الكود: `main.js` (النوافذ والقوائم والأيقونة)، `lib/config.js` (الإعدادات وقواعد الروابط)، `lib/localserver.js` (تشغيل الخادم المحلي)، `ui/` (شاشات الإعداد والأخطاء).
الاختبار: `node --no-warnings test-desktop.js` من جذر المستودع (ضمن `npm test`).
