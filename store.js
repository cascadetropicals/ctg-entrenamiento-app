// State and server calls. The server is the source of truth: the page only moves to the next question after the server has saved the answer.
import * as api from './api.js';
import { pacificDay } from './format.js';

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
};

export const S = {
  user: LS.get('en_user', null),   // { token, name, email, day }
  me: null,                        // { name, email, role, level, welcome, resume }
  sess: null,                      // { sessionId, level, total, questions[], names, idx, score, result, picked }
  view: 'home',                    // home | quiz | feedback | result
  status: 'saved',                 // saved | saving | offline | err
  lastErr: ''
};
const subs = new Set();
export const subscribe = f => (subs.add(f), () => subs.delete(f));
export const emit = (what, x) => subs.forEach(f => { try { f(what, x); } catch (e) { console.error(e); } });
const setStatus = (s, err) => { if (S.status !== s || err) { S.status = s; S.lastErr = err || ''; emit('status'); } };

export const dayExpired = () => !!(S.user && S.user.day && S.user.day !== pacificDay());

// every server call: status pill, session expiry, network errors
async function call(action, body) {
  setStatus('saving');
  try {
    const res = await api.call(action, body, S.user && S.user.token);
    setStatus('saved');
    return res;
  } catch (e) {
    if (e.auth) { logout(); setStatus('saved'); emit('auth'); throw e; }
    setStatus('offline');
    throw e;
  }
}

export function logout() {
  S.user = null; S.me = null; S.sess = null; S.view = 'home'; LS.del('en_user'); queue = []; LS.del('en_queue');
}

export async function login(idToken, demoLevel) {
  setStatus('saving');
  let res;
  try { res = await api.call('login', { idToken, demoLevel }); }
  catch (e) { setStatus(e.net ? 'offline' : 'saved'); throw e; }
  setStatus('saved');
  if (res.error) throw new Error(res.error);
  S.user = { token: res.token, name: res.name, email: res.email, day: pacificDay() };
  LS.set('en_user', S.user);
  S.me = res; S.sess = null; S.view = 'home';
}

export async function loadMe() {
  const res = await call('me', {});
  if (res.error) throw new Error(res.error);
  S.me = res;
}

export async function startQuiz(fresh) {
  const res = await call('start', { fresh: !!fresh });
  if (res.error) throw new Error(res.error);
  S.sess = { sessionId: res.sessionId, level: res.level, total: res.total, questions: res.questions, names: res.names || null,
    idx: res.answered, score: res.score, result: null, picked: null, last: null, got: {} };
  S.view = 'quiz';
  return S.sess;
}

// ---- answers: graded on the phone at once (hash from the server), saved in the background ----
const nrm = x => String(x == null ? '' : x).toLowerCase().replace(/\s+/g, ' ').trim();
async function sha(str) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function gradeLocal(s, q, chosen) {
  try { if (!q.h || !(window.crypto && crypto.subtle)) return null; return (await sha(s.sessionId + '|' + q.slot + '|' + nrm(chosen))) === q.h; }
  catch (e) { return null; }
}

let queue = LS.get('en_queue', []), pumping = false, waiters = [];
const saveQueue = () => LS.set('en_queue', queue);
export const pendingCount = () => queue.length;
function notifyIdle() { if (!queue.length) { waiters.splice(0).forEach(f => f()); } }
// resolves when everything is saved (or after ms, whichever comes first)
export function flush(ms = 8000) {
  if (!queue.length) return Promise.resolve(true);
  return new Promise(res => { const t = setTimeout(() => res(false), ms); waiters.push(() => { clearTimeout(t); res(true); }); pump(); });
}
export async function pump() {
  if (pumping || !S.user) return; pumping = true;
  let wait = 2000;
  try {
    while (queue.length && S.user) {
      const it = queue[0];
      try {
        setStatus('saving');
        const res = await api.call('answer', { sessionId: it.sid, slot: it.slot, chosen: it.chosen }, S.user.token);
        if (res && res.error === 'auth') { logout(); emit('auth'); return; }
        queue.shift(); saveQueue(); wait = 2000;
        if (res && !res.error) applyServer(it, res);
        else if (res && res.error) emit('dropped', res.error);
        setStatus(queue.length ? 'saving' : 'saved');
      } catch (e) {
        if (e.auth) { logout(); emit('auth'); return; }
        setStatus('offline');
        await new Promise(r => setTimeout(r, wait)); wait = Math.min(wait * 2, 30000);
      }
    }
  } finally { pumping = false; notifyIdle(); }
}
function applyServer(it, res) {
  const s = S.sess; if (!s || s.sessionId !== it.sid) return;
  const g = s.got[it.slot]; if (g) { g.isCorrect = res.isCorrect; g.correctName = res.correctName; }
  s.score = res.score;
  if (res.done) s.result = Object.assign(s.result || {}, { score: res.score, total: res.total, minutes: res.minutes });
  emit('answer', it.slot);
}

// chosen: the plant name. Shows the feedback at once; the server copy arrives later.
export async function submitAnswer(chosen) {
  const s = S.sess, q = s.questions[s.idx];
  const ok = await gradeLocal(s, q, chosen);
  const g = { chosen, isCorrect: ok === true, correctName: ok === true ? chosen : null, local: ok !== null };
  s.got[q.slot] = g; s.last = g;
  if (ok === true) s.score += 1;
  queue.push({ sid: s.sessionId, slot: q.slot, chosen }); saveQueue(); pump();
  if (ok === null) { // no way to check here: wait for the server (old behaviour)
    await flush(45000);
    if (g.correctName == null) throw Object.assign(new Error('No connection. Try again.'), { net: true });
  }
  S.view = 'feedback';
  return g;
}

export function nextQuestion() {
  const s = S.sess;
  s.idx += 1; s.last = null; s.picked = null;
  if (s.idx >= s.total) { S.view = 'result'; s.result = s.result || { score: s.score, total: s.total, minutes: null }; }
  else S.view = 'quiz';
}

// "End quiz": saves what is pending, then closes the quiz on the server (it will not count in the results)
export async function endQuiz() {
  const s = S.sess; if (!s) return;
  await flush(15000);
  try { await call('end', { sessionId: s.sessionId }); } catch (e) { /* the quiz stays resumable; nothing is lost */ }
  S.sess = null; S.view = 'home';
}

export function toHome() { S.sess = null; S.view = 'home'; }
