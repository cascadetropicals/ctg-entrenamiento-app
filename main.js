import { CONFIG } from './config.js';
import { S, login, loadMe, logout, dayExpired, subscribe, flush, pump } from './store.js';
import { mount, render, translateStatic, applyLang, toast } from './ui.js';
import { t } from './i18n.js';
import { isDemo, call } from './api.js';
import * as feedback from './feedback.js';

const $ = s => document.querySelector(s);
let entering = false, started = false;

function showLogin(msg) {
  $('#app').hidden = true; $('#login').hidden = false; $('#loginErr').textContent = msg || '';
  $('#whoBox').hidden = true; $('#loginMain').hidden = false;
}
// Every reopen asks "Is this you?" (the phone or tablet may be shared); a fresh Google sign-in does not ask again.
function askWho() {
  $('#app').hidden = true; $('#login').hidden = false; $('#loginMain').hidden = true; $('#whoBox').hidden = false;
  $('#whoName').textContent = (S.user && S.user.name) || ''; $('#whoMail').textContent = (S.user && S.user.email) || '';
  $('#whoYes').focus({ preventScroll: true });
}
$('#whoYes').addEventListener('click', () => { $('#whoBox').hidden = true; $('#loginMain').hidden = false; enter(); });
$('#whoNo').addEventListener('click', () => { logout(); showLogin(); });
// Signed in: show the app at once, fresh data replaces the placeholder.
async function enter() {
  if (entering) return; entering = true;
  try {
    if (dayExpired()) { logout(); return showLogin(t('New day: please sign in again.')); }
    $('#login').hidden = true; $('#app').hidden = false;
    mount(); render(); if (!started) { started = true; feedback.start(); }
    try { pump(); await flush(6000); await loadMe(); }
    catch (e) { if (e.auth) return showLogin(t('Please sign in again.')); /* offline: the home screen offers a retry */ }
    render();
  } finally { entering = false; }
}
const failText = e => (e.net ? t('No connection. Try again.') : t(e.message) || t('Could not sign in'));

async function setup() {
  if (isDemo()) {
    $('#gbox').hidden = true; $('#demoBox').hidden = false;
    document.querySelectorAll('[data-demo]').forEach(b => b.addEventListener('click', async () => {
      $('#loginErr').textContent = '';
      try { await login(null, Number(b.dataset.demo)); await enter(); } catch (er) { $('#loginErr').textContent = failText(er); }
    }));
    return;
  }
  let cfg = null;
  try { cfg = await call('cfg'); } catch (e) { $('#loginErr').textContent = t('No connection. Try again.'); }
  if (!cfg || !cfg.clientId) return;
  try {
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = no; document.head.append(s); });
    window.google.accounts.id.initialize({ client_id: cfg.clientId, auto_select: false, cancel_on_tap_outside: false, callback: async r => {
      $('#loginErr').textContent = '';
      try { await login(r.credential); await enter(); } catch (er) { $('#loginErr').textContent = failText(er); }
    } });
    const th = document.documentElement.dataset.theme, dark = th ? th === 'dark' : (matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    const gw = Math.max(220, Math.min(380, ($('#loginCard').clientWidth || 340) - 44));
    window.google.accounts.id.renderButton($('#gbtn'), { theme: dark ? 'filled_black' : 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'left', width: gw });
  } catch (e) { $('#loginErr').textContent = t('Google sign-in failed. Please try again.'); }
}

subscribe(w => { if (w === 'auth') showLogin(t('Please sign in again.')); });
document.addEventListener('en:signout', () => { logout(); showLogin(); });
document.querySelectorAll('#loginCard [data-lang]').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.lang)));
translateStatic();
setup();
document.title = CONFIG.APP_NAME + (isDemo() ? ' (demo)' : '');

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const check = () => { try { reg.update(); } catch (e) { /* ignore */ } };
    check(); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); setInterval(check, 10 * 60 * 1000);
  }).catch(() => {});
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; }
    const go = () => { if (S.view === 'quiz' || S.view === 'feedback') return setTimeout(go, 3000); location.reload(); }; // never reload in the middle of a quiz
    go();
  });
}
// New Pacific day: sign out so the next person signs in with their own account (but never in the middle of a quiz).
const newDay = () => { if (S.user && dayExpired() && S.view === 'home') { logout(); showLogin(t('New day: please sign in again.')); } };
setInterval(newDay, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });
document.addEventListener('en:toast', e => toast(e.detail));
if (S.user && dayExpired()) { logout(); showLogin(t('New day: please sign in again.')); } else if (S.user) askWho(); else showLogin();
