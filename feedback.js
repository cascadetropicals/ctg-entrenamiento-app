// Feedback popup: anonymous, about once a month. Two 1-5 questions and an optional comment, up to 3 photos (very easy to add).
// Rules (CTG app playbook section 7): after 3 days of use, once per 30 days, snooze 7 days, two closes skip the month,
// never in the first 20 s, never while answering a question, saving, typing or while a toast shows, once per visit.
import * as api from './api.js';
import { CONFIG } from './config.js';
import { S } from './store.js';
import { t, getLang } from './i18n.js';
import { esc, fmtNum, pacificDay } from './format.js';

const $ = s => document.querySelector(s);
const FB = { MIN_DAYS: 3, COOLDOWN_DAYS: 30, SNOOZE_DAYS: 7, MAX_DISMISS: 2, DELAY_MS: 20000, QUIET_MS: 7000, CHECK_MS: 5000 };
const K = { last: 'en_fbLast', snooze: 'en_fbSnooze', dismiss: 'en_fbDismiss', month: 'en_fbMonth', days: 'en_daysUsed' };
const MAX_PHOTOS = 3, EDGE = 1400, QUALITY = 0.78;
const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
const month = () => pacificDay().slice(0, 7);
const started = Date.now(); let shownThisVisit = false, lastAct = Date.now(), open = false;
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, true));

const ICON_CAM = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export function noteDay() { const d = pacificDay(), a = get(K.days, []); if (!a.includes(d)) { a.push(d); set(K.days, a.slice(-10)); } }
function dismissed() {
  if (get(K.month, '') !== month()) { set(K.month, month()); set(K.dismiss, 0); }
  const n = get(K.dismiss, 0) + 1; set(K.dismiss, n);
  const d = new Date(); set(K.snooze, n >= FB.MAX_DISMISS ? new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() : Date.now() + FB.SNOOZE_DAYS * 864e5);
}
export function isDue() {
  const ae = document.activeElement;
  return !shownThisVisit && !open && S.user && S.me && S.status === 'saved' && (S.view === 'home' || S.view === 'result') && !document.hidden && navigator.onLine !== false
    && Date.now() - started > FB.DELAY_MS && Date.now() - lastAct > FB.QUIET_MS && !(ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))
    && get(K.days, []).length >= FB.MIN_DAYS && Date.now() - get(K.last, 0) > FB.COOLDOWN_DAYS * 864e5 && Date.now() > get(K.snooze, 0)
    && (get(K.month, '') !== month() || get(K.dismiss, 0) < FB.MAX_DISMISS)
    && $('#menu').hidden && !document.querySelector('#toast.on');
}
export function start() { noteDay(); setInterval(() => { if (isDue()) show(true); }, FB.CHECK_MS); }
window.__fbTest = { FB, isDue, K };

// shrink a picture to a JPEG (longest side 1,400 px, white background); returns a data URL
function compress(file) {
  return new Promise((resolve, reject) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      try {
        const k = Math.min(1, EDGE / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), hh = Math.max(1, Math.round(im.naturalHeight * k));
        const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh); x.drawImage(im, 0, 0, w, hh);
        URL.revokeObjectURL(u); resolve(c.toDataURL('image/jpeg', QUALITY));
      } catch (e) { URL.revokeObjectURL(u); reject(e); }
    };
    im.onerror = () => { URL.revokeObjectURL(u); reject(new Error('img')); };
    im.src = u;
  });
}

export async function show(auto) {
  if (open) return; open = true;
  if (auto) shownThisVisit = true;
  const lang = getLang();
  let cfg;
  try { cfg = await api.call('feedbackCfg', { lang }); if (!cfg || !cfg.q) throw new Error('cfg'); }
  catch (e) { open = false; if (!auto) document.dispatchEvent(new CustomEvent('en:toast', { detail: t('Could not load. Try again.') })); return; }
  let step = 0, busy = false, done = false, err = '';
  const ans = {}; cfg.q.forEach(q => { ans[q.id] = q.type === 'text' ? '' : { s: null, n: '' }; });
  const photos = []; // { data: base64 JPEG without prefix, url: data URL for the thumbnail }
  const has = () => photos.length > 0 || cfg.q.some(q => (q.type === 'text' ? String(ans[q.id]).trim() : ans[q.id].s));
  const root = document.createElement('div'); root.className = 'fbov'; root.id = 'fbroot'; document.body.append(root);
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.hidden = true; inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true'); document.body.append(inp);
  const addFiles = async files => {
    for (const f of Array.from(files || [])) {
      if (!/^image\//.test(f.type || 'image/')) continue;
      if (photos.length >= MAX_PHOTOS) { err = t('Maximum 3 photos.'); break; }
      try { const url = await compress(f); photos.push({ url, data: url.slice(url.indexOf(',') + 1) }); err = ''; } catch (e) { err = t('Could not read this image.'); }
    }
    step = cfg.q.length - 1; draw();
  };
  inp.onchange = () => { addFiles(inp.files); inp.value = ''; };
  const onPaste = e => { const fs = Array.from((e.clipboardData && e.clipboardData.files) || []).filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); addFiles(fs); } };
  document.addEventListener('paste', onPaste);
  root.ondragover = e => e.preventDefault(); root.ondrop = e => { e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); };
  const close = byUser => {
    document.removeEventListener('keydown', key, true); document.removeEventListener('paste', onPaste); inp.remove(); root.remove(); open = false;
    document.body.style.overflow = ''; if (byUser && auto && !done) dismissed();
  };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(true); } };
  const send = async skipText => {
    if (busy) return; if (skipText) { const q3 = cfg.q.find(q => q.type === 'text'); if (q3) ans[q3.id] = ''; }
    if (!has()) { close(true); return; }
    busy = true; err = ''; draw();
    try {
      const r = await api.call('feedback', { lang, ver: CONFIG.VERSION, a: ans, photos: photos.map(x => x.data) }, '');
      if (!r || !r.ok) throw new Error('fail');
      done = true; busy = false; set(K.last, Date.now()); set(K.dismiss, 0); set(K.snooze, 0); draw();
      setTimeout(() => { if (root.querySelector('.fbthanks')) close(false); }, 3000);
    } catch (e) { busy = false; err = t('Could not send. Try again.'); draw(); }
  };
  const draw = () => {
    const q = cfg.q[step], last = step === cfg.q.length - 1;
    let body = '';
    if (done) body = `<p class="fbq fbthanks" role="status">${esc(t('Thank you. This helps us improve the app.'))}</p>`;
    else if (busy) body = `<p class="fbq" role="status">${esc(t('Sending…'))}</p>`;
    else {
      body += `<p class="fbq" id="fbq">${esc(q.text)}</p>`;
      if (q.type === 'scale') {
        const a = ans[q.id];
        body += `<div class="fbs" role="group" aria-labelledby="fbq">${cfg.scale.map((lab, i) => `<button type="button" data-s="${i + 1}" class="${a.s === i + 1 ? 'on' : ''}" aria-pressed="${a.s === i + 1}" aria-label="${i + 1} – ${esc(lab)}">${i + 1}</button>`).join('')}</div>
          <div class="fbl"><span>${esc(cfg.scale[0])}</span><span>${esc(cfg.scale[cfg.scale.length - 1])}</span></div><div class="fbsel" aria-live="polite">${a.s ? esc(cfg.scale[a.s - 1]) : ''}</div>`;
      } else {
        const max = q.max || 500;
        body += `<textarea class="fbta" id="fbta" rows="5" maxlength="${max}" aria-labelledby="fbq"></textarea><div class="fbcnt" id="fbcnt">${String(ans[q.id].length)} / ${fmtNum(max)}</div>`;
      }
      if (photos.length) body += `<div class="fbthumbs">${photos.map((x, i) => `<div class="fbthumb"><img src="${x.url}" alt="${esc(t('Photo'))} ${i + 1}"><button type="button" class="fbrm" data-rm="${i}" aria-label="${esc(t('Remove photo'))}">${ICON_X}</button></div>`).join('')}</div>`;
      if (photos.length < MAX_PHOTOS) body += `<button type="button" class="fbadd${last ? ' big' : ''}" data-add="1">${ICON_CAM}<span>${esc(t('Add photo or screenshot'))}</span></button>`
        + (last && matchMedia('(pointer:fine)').matches ? `<div class="fbhint">${esc(t('You can also paste or drop a screenshot here.'))}</div>` : '');
      body += `<div class="fbstep">${esc(t('Question'))} ${step + 1} ${esc(t('of'))} ${cfg.q.length}</div>`;
      if (err) body += `<div class="fberr" role="alert">${esc(err)}</div>`;
    }
    const foot = done || busy ? '' : `<footer>${last && photos.length ? '' : `<button class="btn" type="button" data-act="${last ? 'skip' : 'later'}">${esc(t(last ? 'Skip' : 'Not now'))}</button>`}<button class="btn primary fbsend" type="button" data-act="${last ? 'send' : 'next'}"${last && !has() ? ' disabled' : ''}>${esc(t(last ? 'Send' : 'Next'))}</button></footer>`;
    root.innerHTML = `<div class="fbsheet" role="dialog" aria-modal="true" aria-labelledby="fbt"><header><h2 id="fbt">${esc(t('Quick question'))}</h2><button class="fbx" type="button" data-act="close" aria-label="${esc(t('Close'))}">${ICON_X}</button></header><div class="fbbody">${body}</div>${foot}</div>`;
    const ta = root.querySelector('#fbta');
    if (ta) { ta.value = ans[q.id]; ta.oninput = e => { ans[q.id] = e.target.value; root.querySelector('#fbcnt').textContent = e.target.value.length + ' / ' + fmtNum(q.max || 500); const b = root.querySelector('.fbsend'); if (b) b.disabled = !has(); }; }
  };
  root.onclick = e => {
    if (e.target === root) return close(true);
    const el = e.target.closest('button'); if (!el) return;
    if (el.dataset.s) { const a = ans[cfg.q[step].id]; const n = Number(el.dataset.s); a.s = a.s === n ? null : n; return draw(); }
    if (el.dataset.add) return inp.click();
    if (el.dataset.rm != null) { photos.splice(Number(el.dataset.rm), 1); err = ''; return draw(); }
    const act = el.dataset.act;
    if (act === 'close' || act === 'later') close(true);
    else if (act === 'next') { step++; draw(); }
    else if (act === 'skip') send(true);
    else if (act === 'send') send(false);
  };
  document.addEventListener('keydown', key, true); document.body.style.overflow = 'hidden'; draw();
  const f = root.querySelector('.fbsend'); if (f && matchMedia('(pointer:fine)').matches) f.focus({ preventScroll: true });
}
