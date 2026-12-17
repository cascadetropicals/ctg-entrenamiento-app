// Screens: home, question, feedback, result, user menu. One render() draws the current view from the store.
import { S, startQuiz, submitAnswer, nextQuestion, toHome, loadMe, subscribe, flush, endQuiz, pump } from './store.js';
import { t, tHello, tQuestion, tOutOf, tContinue, tLevel, getLang, setLang } from './i18n.js';
import { esc, fmtNum, norm } from './format.js';
import * as feedback from './feedback.js';

const $ = s => document.querySelector(s);
let busy = false, toastTimer = 0;

// ---------- small helpers ----------
export function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3800);
}
const errText = e => (e && e.net ? t('No connection. Try again.') : t((e && e.message) || 'Could not sign in'));
const SPROUT = '<svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M32 54V32"/><path d="M32 36C22 36 15 29 14 20c11 0 18 6 18 16z"/><path d="M32 30c0-10 7-18 19-19 1 11-7 19-19 19z"/><path d="M20 54h24"/></svg>';

export function translateStatic() {
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-ta]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.ta)); });
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === getLang())));
}
export function applyLang(l) {
  setLang(l); translateStatic();
  if (!$('#app').hidden) { render(); if (!$('#menu').hidden) openMenu(); }
}

// ---------- theme ----------
const getTheme = () => { try { const v = localStorage.getItem('en_theme'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } };
function setTheme(v) {
  try { if (v === 'auto') localStorage.removeItem('en_theme'); else localStorage.setItem('en_theme', v); } catch (e) { /* ignore */ }
  if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
}

// ---------- status pill ----------
function renderPill() {
  const p = $('#pill'), s = S.status;
  p.className = 'pill' + (s === 'saved' ? '' : ' ' + s);
  $('#pillText').textContent = t(s === 'saved' ? 'Saved' : s === 'saving' ? 'Saving…' : s === 'offline' ? 'Offline – try again' : 'Problem');
}

// ---------- views ----------
const levelText = l => t(l === 1 ? 'Pick the right name from 4 options.' : l === 2 ? 'Type the plant name and pick it from the list.' : 'Same as level 2, with all the plants.');
function photoHtml(src, big) {
  return `<div class="photo${big ? ' big' : ''}"><img src="${esc(src)}" alt="${esc(t('Plant photo'))}" decoding="async"${big ? ' fetchpriority="high"' : ''}><div class="nophoto">${esc(t('No photo'))}</div></div>`;
}
function homeHtml() {
  const me = S.me;
  if (!me) return `<div class="notice"><p>${esc(t('No connection. Try again.'))}</p><button class="btn primary" data-act="retry" type="button">↻</button></div>`;
  const welcome = getLang() === 'es' && me.welcome ? me.welcome : t('Hi! Thank you for learning the names of our plants.');
  const r = me.resume;
  return `<section class="home">
    <div class="hero"><div class="bubble">${SPROUT}</div></div>
    <h2 class="hello">${esc(tHello(me.name))}</h2>
    <p class="welcome">${esc(welcome)}</p>
    <div class="levelcard"><span class="lvbadge">${esc(tLevel(me.level))}</span><span class="lvtxt">${esc(levelText(me.level))}</span></div>
    <div class="stack">
      ${r ? `<button class="btn primary big" data-act="start" type="button">${esc(tContinue(r.answered, r.total))}</button><button class="btn" data-act="fresh" type="button">${esc(t('Start over'))}</button>`
        : `<button class="btn primary big" data-act="start" type="button">${esc(t('Start quiz'))}</button>`}
    </div>
    <p class="meta">${esc(t('30 questions · about 5 minutes'))}</p>
  </section>`;
}
function quizHtml() {
  const s = S.sess, q = s.questions[s.idx], pct = Math.round(s.idx / s.total * 100);
  const head = `<div class="qhead"><span class="qcount">${esc(tQuestion(s.idx + 1, s.total))}</span><span class="qacts"><button class="lnk" type="button" data-act="pause">${esc(t('Pause'))}</button><button class="lnk" type="button" data-act="end">${esc(t('End quiz'))}</button></span></div>
    <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${s.total}" aria-valuenow="${s.idx}"><i style="width:${pct}%"></i></div>
    ${photoHtml(q.picture, true)}<h2 class="qtitle">${esc(t('Which plant is this?'))}</h2>`;
  if (s.level === 1) return `<section class="quiz">${head}<div class="opts" id="opts">${q.options.map(o => `<button class="opt" type="button" data-name="${esc(o)}">${esc(o)}</button>`).join('')}</div></section>`;
  return `<section class="quiz">${head}<div class="ta">
      <input id="taIn" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" role="combobox" aria-expanded="false" aria-controls="taList" aria-label="${esc(t('Plant name'))}" placeholder="${esc(t('Type the plant name…'))}">
      <div class="list" id="taList" role="listbox" aria-label="${esc(t('Plant names'))}" hidden></div>
      <p class="hint" id="taHint"></p>
      <button class="btn primary big" id="ans" type="button" disabled>${esc(t('Answer'))}</button>
    </div></section>`;
}
const CONFETTI = ['#177048', '#a86a0c', '#2159bd', '#c2372a', '#145c47', '#ac2f78'];
// AppSheet had falling coloured stars + "¡Correcto!" on a right answer: same idea here (22 stars, 8 colours, repeating while the screen shows)
const RAIN = ['mediumpurple', 'limegreen', 'hotpink', 'dodgerblue', 'gold', 'darkorange', 'green', 'crimson'];
const rainHtml = () => `<div class="rain" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => `<i style="left:${Math.round((i * 4.6 + (i * 37) % 9) % 100)}%;--c:${RAIN[i % RAIN.length]};--s:${12 + (i * 7) % 11}px;animation-duration:${(1.6 + ((i * 13) % 11) / 10).toFixed(1)}s;animation-delay:-${((i * 17) % 20) / 10}s"></i>`).join('')}</div>`;
const AUTO_MS = 6000;
let autoT = null;
function armAuto() {
  clearTimeout(autoT); autoT = null;
  if (S.view !== 'feedback') return;
  const tick = () => {
    if (S.view !== 'feedback') return;
    if (document.querySelector('#endroot, .fbov, #menu:not([hidden])')) { autoT = setTimeout(tick, 1000); return; } // a pop-up is open: wait
    nextQuestion(); render();
  };
  autoT = setTimeout(tick, AUTO_MS);
}
function feedbackHtml() {
  const s = S.sess, l = s.last, q = s.questions[s.idx], ok = l.isCorrect, last = s.idx + 1 >= s.total;
  const burst = ok
    ? `<div class="burst"><div class="disc"><svg viewBox="0 0 40 40"><path class="tick" pathLength="1" d="M9 21l8 8 15-17"/></svg></div>${Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, d = 52 + (i % 3) * 10; return `<i style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d)}px;background:${CONFETTI[i % CONFETTI.length]}"></i>`; }).join('')}</div>`
    : `<div class="burst"><div class="disc bad"><svg viewBox="0 0 40 40"><path class="tick" pathLength="1" d="M12 12l16 16M28 12L12 28"/></svg></div></div>`;
  return `<section class="fb ${ok ? 'ok' : 'bad'}" role="status">
    ${ok ? rainHtml() : ''}${burst}<h2>${esc(t(ok ? 'Correct!' : 'Not quite'))}</h2>
    ${photoHtml(q.picture, false)}
    <p class="lbl">${esc(t('Correct answer'))}</p><p class="name" id="fbName">${l.correctName == null ? '<span class="dots" aria-label="…">…</span>' : esc(l.correctName)}</p>
    ${ok ? '' : `<p class="mine">${esc(t('Your answer'))}: ${esc(l.chosen)}</p>`}
    <button class="btn primary big" id="next" type="button">${esc(t(last ? 'See result' : 'Next'))}</button>
    <div class="auto" aria-hidden="true"><i style="animation-duration:${AUTO_MS}ms"></i></div>
  </section>`;
}
function resultHtml() {
  const s = S.sess, r = s.result || { score: s.score, total: s.total, minutes: null }, pct = r.total ? Math.round(r.score / r.total * 100) : 0;
  const msg = pct >= 90 ? 'Excellent!' : pct >= 70 ? 'Very good!' : 'Keep practicing!';
  return `<section class="res">
    <p class="lbl" style="margin:0;color:var(--ink-3);font-weight:700">${esc(t('Your result'))}</p>
    <div class="ring" style="--p:${pct}"><div><b>${esc(fmtNum(r.score))}</b><small>${esc(tOutOf(fmtNum(r.total)))}</small></div></div>
    <h2>${esc(t(msg))}</h2>
    <div class="stats"><div><b>${esc(fmtNum(pct))}%</b><span>${esc(t('Score'))}</span></div><div><b>${r.minutes == null ? '–' : esc(fmtNum(r.minutes))}</b><span>${esc(t('Minutes'))}</span></div></div>
    <button class="btn primary big" data-act="home" type="button">${esc(t('Back to start'))}</button>
  </section>`;
}

export function render() {
  const me = S.me;
  $('#whoami').textContent = me ? me.name : '';
  $('#userInit').textContent = ((me && me.name) || (S.user && S.user.name) || '?').trim().charAt(0).toUpperCase() || '?';
  renderPill();
  const page = $('#page'), v = S.view;
  page.innerHTML = v === 'home' ? homeHtml() : v === 'quiz' ? quizHtml() : v === 'feedback' ? feedbackHtml() : resultHtml();
  $('#main').scrollTop = 0;
  page.querySelectorAll('.photo img').forEach(img => img.addEventListener('error', () => img.parentElement.classList.add('broken'), { once: true }));
  if (v === 'quiz' && S.sess.level >= 2) wireTypeahead();
  if (v === 'quiz' || v === 'feedback') preloadAhead();
  armAuto();
  const f = page.querySelector('#next') || page.querySelector('[data-act=start]') || page.querySelector('[data-act=home]');
  if (f && v !== 'quiz') f.focus({ preventScroll: true });
}
const warm = new Map();
function preload(i) { const q = S.sess && S.sess.questions[i]; if (q && q.picture && !warm.has(q.picture)) { const im = new Image(); im.decoding = 'async'; im.src = q.picture; warm.set(q.picture, im); } }
function preloadAhead() { const i = S.sess.idx; for (let k = 1; k <= 4; k++) preload(i + k); }

// ---------- actions ----------
async function doStart(fresh) {
  if (busy) return; busy = true;
  document.querySelectorAll('#page .btn').forEach(b => { b.disabled = true; });
  try { await startQuiz(fresh); for (let k = 1; k <= 4; k++) preload(S.sess.idx + k); render(); if (S.sess.level >= 2 && matchMedia('(pointer:fine)').matches) { const i = $('#taIn'); if (i) i.focus(); } }
  catch (e) { toast(errText(e)); render(); }
  busy = false;
}
async function doAnswer(name, btn) {
  if (busy) return; busy = true;
  const box = $('#opts'); if (box) { box.classList.add('busy'); if (btn) btn.classList.add('mine'); }
  const a = $('#ans'); if (a) a.disabled = true;
  try { await submitAnswer(name); render(); }
  catch (e) {
    if (e.auth) { busy = false; return; }
    if (box) { box.classList.remove('busy'); if (btn) btn.classList.remove('mine'); }
    if (a) a.disabled = !S.sess.picked;
    toast(errText(e));
  }
  busy = false;
}
async function doHome() {
  toHome(); render();
  try { await flush(8000); await loadMe(); } catch (e) { /* keep what we have */ }
  render();
}

// ---------- End quiz (own small sheet: no browser dialogs) ----------
function confirmEnd() {
  if (document.getElementById('endroot')) return;
  const root = document.createElement('div'); root.className = 'fbov'; root.id = 'endroot';
  root.innerHTML = `<div class="fbsheet" role="dialog" aria-modal="true" aria-labelledby="endt"><header><h2 id="endt">${esc(t('End this quiz?'))}</h2></header>
    <div class="fbbody"><p class="fbq" style="font-weight:600;font-size:17px">${esc(t('The questions you answered are saved, but this quiz will not count in your results.'))}</p></div>
    <footer><button class="btn" type="button" data-x="keep">${esc(t('Keep going'))}</button><button class="btn primary" type="button" data-x="end">${esc(t('End quiz'))}</button></footer></div>`;
  document.body.append(root);
  const close = () => root.remove();
  root.addEventListener('click', async e => {
    if (e.target === root) return close();
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'keep') return close();
    root.querySelectorAll('button').forEach(x => { x.disabled = true; });
    await endQuiz(); close(); render();
    try { await loadMe(); } catch (er) { /* keep what we have */ } render();
  });
  root.querySelector('[data-x=keep]').focus();
}

// the server copy of an answer arrived: fill in the correct name / result minutes without redrawing the screen
subscribe((w, x) => {
  if (w === 'dropped') return toast(t(x));
  if (w !== 'answer' || !S.sess) return;
  if (S.view === 'feedback') { const g = S.sess.got[S.sess.questions[S.sess.idx].slot], el = $('#fbName'); if (g && el && g.correctName != null) el.textContent = g.correctName; }
  else if (S.view === 'result') render();
});

// ---------- typeahead (levels 2 and 3): type, then pick the plant from the list ----------
function wireTypeahead() {
  const s = S.sess, input = $('#taIn'), list = $('#taList'), hint = $('#taHint'), ans = $('#ans'), quiz = document.querySelector('.quiz');
  let items = [], on = -1;
  const byNorm = new Map(s.names.map(n => [norm(n), n]));
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); on = -1; };
  const pick = name => { s.picked = name; input.value = name; input.classList.add('picked'); ans.disabled = false; hint.textContent = ''; hint.className = 'hint'; close(); };
  const show = () => {
    const q = norm(input.value);
    s.picked = null; input.classList.remove('picked'); ans.disabled = true; hint.className = 'hint';
    if (!q) { hint.textContent = ''; return close(); }
    const exact = byNorm.get(q);
    const words = q.split(' ');
    items = s.names.filter(n => { const m = norm(n); return words.every(w => m.includes(w)); })
      .sort((a, b) => (norm(b).startsWith(q) - norm(a).startsWith(q)) || a.localeCompare(b)).slice(0, 8);
    if (exact && items.length <= 1) return pick(exact);
    if (!items.length) { hint.textContent = t('No plant matches. Check the spelling.'); hint.className = 'hint warn'; return close(); }
    hint.textContent = t('Pick a plant from the list.');
    list.innerHTML = items.map((n, i) => `<button class="item" type="button" role="option" id="opt${i}" data-name="${esc(n)}">${esc(n)}</button>`).join('');
    list.hidden = false; input.setAttribute('aria-expanded', 'true'); on = -1;
  };
  const move = d => {
    if (list.hidden || !items.length) return;
    on = (on + d + items.length) % items.length;
    list.querySelectorAll('.item').forEach((el, i) => { el.classList.toggle('on', i === on); if (i === on) { el.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', el.id); } });
  };
  input.addEventListener('input', show);
  input.addEventListener('focus', () => { quiz.classList.add('typing'); input.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  input.addEventListener('blur', () => setTimeout(() => quiz.classList.remove('typing'), 150));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Escape') close();
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (!list.hidden && items.length && on >= 0) pick(items[on]);
      else if (!list.hidden && items.length === 1) pick(items[0]);
      else if (s.picked) doAnswer(s.picked);
    }
  });
  list.addEventListener('click', e => { const b = e.target.closest('.item'); if (b) { pick(b.dataset.name); ans.focus({ preventScroll: true }); } });
  ans.addEventListener('click', () => { if (s.picked) doAnswer(s.picked); });
}

// ---------- user menu ----------
export function openMenu() {
  const me = S.me || {}, m = $('#menu'), th = getTheme(), lg = getLang();
  m.innerHTML = `<div class="who"><b>${esc(me.name || (S.user && S.user.name) || '')}</b><span>${esc(me.email || (S.user && S.user.email) || '')}</span></div>
    <div class="grp"><span>${esc(t('Language'))}</span><div class="seg"><button type="button" data-lang="es" aria-pressed="${lg === 'es'}">Español</button><button type="button" data-lang="en" aria-pressed="${lg === 'en'}">English</button></div></div>
    <div class="grp"><span>${esc(t('Theme'))}</span><div class="seg"><button type="button" data-theme="auto" aria-pressed="${th === 'auto'}">${esc(t('Automatic'))}</button><button type="button" data-theme="light" aria-pressed="${th === 'light'}">${esc(t('Light'))}</button><button type="button" data-theme="dark" aria-pressed="${th === 'dark'}">${esc(t('Dark'))}</button></div></div>
    <button class="act" type="button" data-act="feedback">${esc(t('Give feedback'))}</button>
    <button class="out" type="button" data-act="signout">${esc(t('Switch user'))}</button>`;
  m.hidden = false; $('#overlay').hidden = false;
  m.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.lang)));
  m.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => { setTheme(b.dataset.theme); openMenu(); }));
  m.querySelector('[data-act=feedback]').addEventListener('click', () => { closeMenu(); feedback.show(false); });
  m.querySelector('[data-act=signout]').addEventListener('click', () => { closeMenu(); document.dispatchEvent(new CustomEvent('en:signout')); });
}
export function closeMenu() { $('#menu').hidden = true; $('#overlay').hidden = true; }

// ---------- mount ----------
let mounted = false;
export function mount() {
  if (mounted) return; mounted = true;
  $('#page').addEventListener('click', e => {
    const opt = e.target.closest('.opt');
    if (opt) return doAnswer(opt.dataset.name, opt);
    if (e.target.closest('#next')) { nextQuestion(); return render(); }
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'start') doStart(false);
    else if (a.dataset.act === 'fresh') doStart(true);
    else if (a.dataset.act === 'home') doHome();
    else if (a.dataset.act === 'retry') doHome();
    else if (a.dataset.act === 'pause') doHome();
    else if (a.dataset.act === 'end') confirmEnd();
  });
  $('#userBtn').addEventListener('click', () => ($('#menu').hidden ? openMenu() : closeMenu()));
  $('#overlay').addEventListener('click', closeMenu);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  subscribe(w => { if (w === 'status') renderPill(); });
}
export const isBusy = () => busy;
