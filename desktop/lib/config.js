// Trigon ERP desktop app: its settings and the rules that keep the window on the ERP.
// Plain Node, no Electron here, so test-desktop.js can test it directly.
//
// Two ways to connect:
//   local  — the ERP folder on this PC (the one with server.js and Trigon-Start.bat). The app starts the server there,
//            on this PC only (127.0.0.1), exactly as Trigon-Start.bat does, or uses it if it is already running.
//   remote — an ERP server elsewhere: the office server (http://office-pc:3000) or the online one (https://erp.example.com).
// The app never opens the database file itself: every read and write goes through the server's /api, its role checks,
// audit log and payroll locks, like the browser does.
'use strict';
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');

const DEFAULTS = Object.freeze({ mode: '', erpFolder: '', serverUrl: '', openAtLogin: false });

// Plain http is only accepted where the traffic stays inside the office: this PC, private (LAN) addresses and plain
// computer names (OFFICE-PC, server.local). Any other address must be https, or passwords would cross the internet unencrypted.
function isPrivateHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (net.isIPv4(h)) {
    const [a, b] = h.split('.').map(Number);
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (net.isIPv6(h)) return h === '::1' || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h);
  return !h.includes('.') || h.endsWith('.local') || h.endsWith('.lan');
}

// "office-pc:3000", "http://192.168.1.20:3000/", "https://erp.example.com/app" → the origin to open, or an error (ar / en).
function normalizeServerUrl(input) {
  let s = String(input || '').trim();
  if (!s) return { error: { ar: 'اكتب عنوان الخادم.', en: 'Enter the server address.' } };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = (isPrivateHost(s.split(/[:/]/)[0]) ? 'http://' : 'https://') + s;
  let u;
  try { u = new URL(s); } catch { return { error: { ar: 'عنوان الخادم غير صحيح.', en: 'The server address is not valid.' } }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: { ar: 'العنوان يجب أن يبدأ بـ http أو https.', en: 'The address must start with http or https.' } };
  if (u.username || u.password) return { error: { ar: 'لا تضع اسم مستخدم أو كلمة مرور في العنوان.', en: 'Do not put a user name or password in the address.' } };
  if (u.protocol === 'http:' && !isPrivateHost(u.hostname))
    return { error: { ar: 'خادم على الإنترنت يجب أن يكون https (اتصال مشفّر).', en: 'A server on the internet must use https (an encrypted connection).' } };
  return { url: u.origin };
}

// The ERP folder must hold the server: server.js and the modules folder.
function checkErpFolder(dir) {
  if (!dir) return { error: { ar: 'اختر مجلد النظام.', en: 'Choose the ERP folder.' } };
  const ok = ['server.js', 'modules', 'public'].every(n => fs.existsSync(path.join(dir, n)));
  return ok ? { folder: path.resolve(dir) } : { error: { ar: 'هذا ليس مجلد نظام تريجون (لا يوجد فيه server.js).', en: 'This is not the Trigon ERP folder (no server.js in it).' } };
}

// Settings as saved by the setup screen, checked again on every start (the file can be edited by hand).
function validate(raw) {
  const c = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
  c.openAtLogin = c.openAtLogin === true;
  if (c.mode === 'local') { const r = checkErpFolder(c.erpFolder); return r.error ? { error: r.error, config: c } : { config: { ...c, erpFolder: r.folder, serverUrl: '' } }; }
  if (c.mode === 'remote') { const r = normalizeServerUrl(c.serverUrl); return r.error ? { error: r.error, config: c } : { config: { ...c, serverUrl: r.url, erpFolder: '' } }; }
  return { error: { ar: 'اختر طريقة الاتصال.', en: 'Choose how to connect.' }, config: { ...c, mode: '' } };
}

function load(file) {
  try { return validate(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return validate({}); }
}
function save(file, config) {
  const r = validate(config);
  if (r.error) return r;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(r.config, null, 2));
  fs.renameSync(tmp, file);
  return r;
}

// Where a link may go. 'app': inside the ERP window (the ERP itself, and the Microsoft 365 sign-in, which must come back
// to the ERP with the same cookies). 'external': the user's own browser / mail program. 'block': nowhere.
const SIGN_IN_HOSTS = ['login.microsoftonline.com'];
function linkTarget(target, erpOrigin) {
  let u;
  try { u = new URL(target); } catch { return 'block'; }
  if (erpOrigin && u.origin === erpOrigin) return 'app';
  if (u.protocol === 'https:' && SIGN_IN_HOSTS.includes(u.hostname)) return 'app';
  if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:' || u.protocol === 'tel:') return 'external';
  return 'block';
}

module.exports = { DEFAULTS, isPrivateHost, normalizeServerUrl, checkErpFolder, validate, load, save, linkTarget, SIGN_IN_HOSTS };
