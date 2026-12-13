// The app's own screens: setup, "starting…" and errors. Talks to the main process only through window.trigon (preload.js).
'use strict';
const $ = id => document.getElementById(id);
let cfg = {};

function show(s) {
  cfg = s.config || {};
  for (const v of ['loading', 'error', 'setup']) $(v).hidden = v !== s.view;
  const m = s.message || {};
  if (s.view === 'error') {
    $('err-ar').textContent = m.ar || ''; $('err-en').textContent = m.en || '';
    $('err-detail').hidden = !m.detail; $('err-detail').textContent = m.detail || '';
  }
  if (s.view === 'setup') {
    for (const r of document.querySelectorAll('input[name=mode]')) r.checked = r.value === cfg.mode;
    $('folder').value = cfg.erpFolder || ''; $('url').value = cfg.serverUrl || ''; $('login').checked = !!cfg.openAtLogin;
    setErr(s.message && (s.message.ar || s.message.en) && cfg.mode ? s.message : null);
    boxes();
  }
}
function setErr(m) { $('setup-err').hidden = !m; $('setup-err').textContent = m ? `${m.ar}  ·  ${m.en}` : ''; }
function mode() { const r = document.querySelector('input[name=mode]:checked'); return r ? r.value : ''; }
function boxes() { $('local-box').hidden = mode() !== 'local'; $('remote-box').hidden = mode() !== 'remote'; }

for (const r of document.querySelectorAll('input[name=mode]')) r.addEventListener('change', () => { setErr(null); boxes(); });
$('browse').onclick = async () => { const r = await window.trigon.chooseFolder(); if (!r) return; if (r.error) return setErr(r.error); setErr(null); $('folder').value = r.folder; };
$('save').onclick = async () => {
  const r = await window.trigon.save({ mode: mode(), erpFolder: $('folder').value, serverUrl: $('url').value, openAtLogin: $('login').checked });
  if (r && r.error) setErr(r.error);
};
$('retry').onclick = () => window.trigon.retry();
$('to-setup').onclick = () => window.trigon.settings();
$('log').onclick = () => window.trigon.openLog();

window.trigon.onState(show);
window.trigon.state().then(show);
