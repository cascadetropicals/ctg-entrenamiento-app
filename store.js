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
  S.user = null; S.me = null; S.sess = null; S.view = 'home'; LS.del('en_user');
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
    idx: res.answered, score: res.score, result: null, picked: null, last: null };
  S.view = 'quiz';
  return S.sess;
}

// chosen: the plant name. Resolves to the server's answer; the page shows it before moving on.
export async function submitAnswer(chosen) {
  const s = S.sess, q = s.questions[s.idx];
  const res = await call('answer', { sessionId: s.sessionId, slot: q.slot, chosen });
  if (res.error) throw new Error(res.error);
  s.last = { chosen, isCorrect: res.isCorrect, correctName: res.correctName };
  s.score = res.score;
  if (res.done) s.result = { score: res.score, total: res.total, minutes: res.minutes };
  S.view = 'feedback';
  return res;
}

export function nextQuestion() {
  const s = S.sess;
  s.idx += 1; s.last = null; s.picked = null;
  if (s.idx >= s.total) { S.view = 'result'; }
  else S.view = 'quiz';
}

export function toHome() { S.sess = null; S.view = 'home'; }
