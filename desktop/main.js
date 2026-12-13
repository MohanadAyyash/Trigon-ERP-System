// Trigon ERP for Windows: a desktop window for the ERP (own icon, installer, tray icon, start with Windows).
// The ERP itself does not change: this window shows the ERP served by its own server, on this PC or on the office /
// online server, and every read and write goes through the server's /api with its role checks and audit log.
// Electron's main process. The settings and the link rules are in lib/config.js, the local server in lib/localserver.js.
'use strict';
const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, shell, session, nativeImage } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const config = require('./lib/config'), localServer = require('./lib/localserver');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const UI_DIR = path.join(__dirname, 'ui'), UI_URL = pathToFileURL(UI_DIR + path.sep).href;
const ICON = app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : path.join(__dirname, '..', 'public', 'icon-512.png');
const SETTINGS = () => path.join(app.getPath('userData'), 'settings.json');
const LOG = () => path.join(app.getPath('userData'), 'server.log');

let uiWin = null, erpWin = null, tray = null, server = null, erpOrigin = '', quitting = false;
let state = { view: 'loading', message: null, config: { ...config.DEFAULTS } };

// ---- log of the local server (kept under 5 MB) ----
function log(s) {
  try {
    const f = LOG();
    if (fs.existsSync(f) && fs.statSync(f).size > 5 * 1024 * 1024) fs.renameSync(f, f + '.old');
    fs.appendFileSync(f, s);
  } catch { /* logging must never stop the app */ }
}

const securePrefs = extra => ({ contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false, ...extra });

// ---- the local screens: setup, "starting…", errors ----
function showUi(view, message) {
  state = { ...state, view, message: message || null };
  if (!uiWin || uiWin.isDestroyed()) {
    uiWin = new BrowserWindow({ width: 760, height: 640, minWidth: 560, minHeight: 480, title: 'Trigon ERP', icon: ICON, autoHideMenuBar: true, show: false,
      webPreferences: securePrefs({ preload: path.join(__dirname, 'ui', 'preload.js') }) });
    uiWin.once('ready-to-show', () => uiWin.show());
    uiWin.on('closed', () => { uiWin = null; if (!erpWin && !quitting) app.quit(); });
    uiWin.loadFile(path.join(UI_DIR, 'index.html'));
  } else {
    uiWin.webContents.send('state', state);
    uiWin.show(); uiWin.focus();
  }
}
const fromUi = e => !!(e.senderFrame && e.senderFrame.url.startsWith(UI_URL));

// ---- connecting ----
async function stopServer() { const s = server; server = null; if (s) await s.stop(); }

async function connect() {
  const r = config.load(SETTINGS());
  state.config = r.config;
  if (r.error) return showUi('setup', r.error);
  if (erpWin && !erpWin.isDestroyed()) { erpWin.destroy(); erpWin = null; }
  await stopServer();
  showUi('loading');
  let url;
  if (r.config.mode === 'local') {
    try {
      server = await localServer.start({ folder: r.config.erpFolder, log, onStatus: (s, detail) => {
        if (s === 'failed') showUi('error', { ar: 'توقف خادم النظام على هذا الجهاز ولم يعد للعمل. افتح سجل الخادم لمعرفة السبب.', en: 'The ERP server on this PC stopped and could not restart. Open the server log to see why.', detail });
      } });
      url = server.url;
    } catch (e) {
      return showUi('error', e.code === 'NO_NODE'
        ? { ar: 'برنامج Node.js غير مثبت على هذا الجهاز. شغّل Trigon-Start.bat مرة واحدة من مجلد النظام ليثبته، ثم اضغط «إعادة المحاولة».', en: 'Node.js is not installed on this PC. Run Trigon-Start.bat once from the ERP folder to install it, then press Retry.' }
        : { ar: 'لم يبدأ خادم النظام على هذا الجهاز.', en: 'The ERP server on this PC did not start.', detail: e.message });
    }
  } else url = r.config.serverUrl;
  erpOrigin = new URL(url).origin;
  openErp(url);
}

function openErp(url) {
  erpWin = new BrowserWindow({ width: 1366, height: 860, minWidth: 900, minHeight: 600, title: 'Trigon ERP', icon: ICON, show: false,
    webPreferences: securePrefs({ plugins: true }) });                     // plugins: the built-in PDF viewer for documents
  let shown = false;
  erpWin.webContents.on('did-finish-load', () => {
    if (shown) return; shown = true;
    erpWin.maximize(); erpWin.show();
    if (uiWin && !uiWin.isDestroyed()) uiWin.destroy();
  });
  erpWin.webContents.on('did-fail-load', (e, code, desc, failedUrl, isMain) => {
    if (!isMain || code === -3) return;                                    // -3: navigation replaced by another one, not an error
    showUi('error', { ar: 'تعذّر الوصول إلى خادم النظام. تأكد أنه يعمل وأن الجهاز متصل بالشبكة.', en: 'Could not reach the ERP server. Check that it is running and that this PC is on the network.', detail: `${desc} (${failedUrl})` });
    if (erpWin && !erpWin.isDestroyed()) { erpWin.destroy(); erpWin = null; }
  });
  erpWin.on('close', e => { if (!quitting) { e.preventDefault(); erpWin.hide(); trayHint(); } });   // closing keeps it in the tray
  erpWin.on('closed', () => { erpWin = null; });
  erpWin.loadURL(url);
}

// ---- every window: links stay on the ERP; anything else opens in the user's browser ----
app.on('web-contents-created', (e, wc) => {
  const route = (event, url) => {
    if (wc.getURL().startsWith(UI_URL) || url.startsWith(UI_URL)) { if (!url.startsWith(UI_URL)) event.preventDefault(); return; }
    const t = config.linkTarget(url, erpOrigin);
    if (t === 'app') return;
    event.preventDefault();
    if (t === 'external') shell.openExternal(url);
  };
  wc.on('will-navigate', route);
  wc.on('will-redirect', route);
  wc.setWindowOpenHandler(({ url }) => {
    const t = wc.getURL().startsWith(UI_URL) ? 'block' : config.linkTarget(url, erpOrigin);
    if (t === 'app') return { action: 'allow', overrideBrowserWindowOptions: { icon: ICON, autoHideMenuBar: true, webPreferences: securePrefs({ plugins: true }) } };  // print / PDF
    if (t === 'external') shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-attach-webview', ev => ev.preventDefault());
});

// ---- the setup screen ----
ipcMain.handle('state', e => (fromUi(e) ? state : null));
ipcMain.handle('choose-folder', async e => {
  if (!fromUi(e)) return null;
  const r = await dialog.showOpenDialog(uiWin, { title: 'مجلد النظام — ERP folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const c = config.checkErpFolder(r.filePaths[0]);
  return c.error ? { error: c.error } : { folder: c.folder };
});
ipcMain.handle('save', (e, c) => {
  if (!fromUi(e)) return null;
  const r = config.save(SETTINGS(), c);
  if (r.error) return { error: r.error };
  try { app.setLoginItemSettings({ openAtLogin: r.config.openAtLogin }); } catch { /* not on every system */ }
  setImmediate(connect);
  return { ok: true };
});
ipcMain.handle('retry', e => { if (fromUi(e)) setImmediate(connect); });
ipcMain.handle('settings', e => { if (fromUi(e)) showUi('setup'); });
ipcMain.handle('open-log', e => { if (fromUi(e) && fs.existsSync(LOG())) shell.openPath(LOG()); });

// ---- menu and tray ----
function openSettings() { state.config = config.load(SETTINGS()).config; showUi('setup'); }
function showErp() { if (erpWin && !erpWin.isDestroyed()) { erpWin.show(); erpWin.focus(); } else if (uiWin) { uiWin.show(); uiWin.focus(); } else connect(); }
let hinted = false;
function trayHint() {
  if (hinted || !tray || process.platform !== 'win32') return; hinted = true;
  tray.displayBalloon({ iconType: 'info', title: 'Trigon ERP', content: 'النظام ما زال يعمل هنا. للخروج: زر الفأرة الأيمن ثم «خروج».\nStill running here. To quit: right-click, then Quit.' });
}
function buildMenus() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Trigon ERP', submenu: [
      { label: 'إعدادات الاتصال — Connection settings', click: openSettings },
      { label: 'إعادة تحميل — Reload', accelerator: 'CmdOrCtrl+R', click: () => { const w = BrowserWindow.getFocusedWindow(); if (w) w.webContents.reload(); } },
      { type: 'separator' },
      { label: 'خروج — Quit', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
    ] },
    { label: 'تحرير — Edit', role: 'editMenu' },
    { label: 'عرض — View', submenu: [
      { role: 'zoomIn', label: 'تكبير — Zoom in' }, { role: 'zoomOut', label: 'تصغير — Zoom out' }, { role: 'resetZoom', label: 'الحجم الأصلي — Actual size' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'ملء الشاشة — Full screen' },
      ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
    ] },
  ]));
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Trigon ERP');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'فتح — Open', click: showErp },
    { label: 'إعدادات الاتصال — Connection settings', click: openSettings },
    { type: 'separator' },
    { label: 'خروج — Quit', click: () => app.quit() },
  ]));
  tray.on('click', showErp);
}

// ---- start and quit ----
app.on('second-instance', showErp);
app.whenReady().then(() => {
  // the ERP asks for nothing but the clipboard and full screen; everything else (camera, location, notifications…) is refused
  const allowed = (wc, perm) => ['clipboard-sanitized-write', 'fullscreen'].includes(perm) && !!erpOrigin && (wc ? config.linkTarget(wc.getURL(), erpOrigin) === 'app' : false);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allowed(wc, perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allowed(wc, perm));
  buildMenus();
  connect();
});
app.on('window-all-closed', () => { /* stays in the tray until Quit */ });
app.on('before-quit', e => {
  if (quitting && !server) return;
  quitting = true;
  if (server) { e.preventDefault(); stopServer().finally(() => app.quit()); }   // stop the server this app started (not one it found running)
});
