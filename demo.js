// Demo backend: the same actions as apps-script/EntrenamientoApi.gs, running in the browser with synthetic data.
// Used when config.js has no API_URL (tests, screenshots). A demo build must never be uploaded as the live app.
const NAMES = ['Adenium obesum', 'Adromischus maculatus', 'Aeonium assorted', 'Aeschynanthus Bolero Bicolore', 'Aeschynanthus Mona Lisa', 'Aglaonema Lady Valentine',
  'Aglaonema pictum tricolor', 'Alocasia amazonica variegata', 'Alocasia Frydek', 'Alocasia zebrina', 'Aloe vera', 'Anthurium assorted - 20 per flat', 'Asparagus setaceus',
  'Begonia Escargot', 'Begonia ferox', 'Begonia Cracklin Rosie', 'Calathea assorted - 20 per flat', 'Calathea orbifolia', 'Ceropegia woodii', 'Columnea Parrot',
  'Coniogramme emeiensis Golden Zebra', 'Epipremnum aur. Marble Queen - 2in', 'Fittonia albivenis Forest Flame', 'Hoya carnosa Krimson Queen', 'Maranta leuconeura Red',
  'Nematanthus greg Aurora Gold', 'Peperomia Hope', 'Philodendron Burle Marx Variegata', 'Philodendron Brasil', 'Pilea peperomioides', 'Sansevieria Moonshine',
  'Succulent assorted - 10 per flat', 'Syngonium pod. Albo-Variegata', 'Tradescantia Nanouk', 'Zamioculcas zamiifolia'];
const USERS = { 1: 'Ruth', 2: 'Omar', 3: 'Diana' };
const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
const sha = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, '0')).join('');
const wait = ms => new Promise(r => setTimeout(r, ms));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// a simple leaf picture per plant (data URI), so the quiz has something to show without the real photo host
function pic(i) {
  const h = (i * 47) % 360, s = i % 3;
  const leaf = s === 0 ? 'M300 40C190 70 130 160 150 250c10 50 60 70 150 20 90 50 140 30 150-20 20-90-40-180-150-210z'
    : s === 1 ? 'M110 200C120 110 200 50 300 50s180 60 190 150c-60 70-130 100-190 100S170 270 110 200z' : 'M300 30l60 90 100-10-40 90 70 80-100 10-30 90-60-70-60 70-30-90-100-10 70-80-40-90 100 10z';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360"><rect width="600" height="360" fill="#fff"/><g transform="translate(60 30) scale(.8)"><path d="${leaf}" fill="hsl(${h},48%,38%)"/><path d="M300 60v250" stroke="hsl(${h},48%,70%)" stroke-width="6" fill="none"/></g></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
const PLANTS = NAMES.map((n, i) => ({ r: i + 2, n, p: pic(i + 1) }));

let db;
try { db = JSON.parse(sessionStorage.getItem('en_demo_db') || 'null'); } catch (e) { db = null; }
db = db || { sessions: {} };
const save = () => { try { sessionStorage.setItem('en_demo_db', JSON.stringify(db)); } catch (e) { /* ignore */ } };

const who = token => { const m = /^demo-(\d)-(.+)$/.exec(token || ''); return m ? { level: Number(m[1]), name: m[2], email: m[2].toLowerCase() + '@example.com' } : null; };
const payload = s => ({ sessionId: s.id, level: s.level, total: s.total, answered: s.rows.filter(r => r.chosen !== '').length, score: s.rows.filter(r => r.ok).length,
  questions: s.rows.map(r => ({ slot: r.slot, picture: r.picture, options: r.options, h: r.h })), names: s.level >= 2 ? NAMES.slice().sort((a, b) => a.localeCompare(b)) : null });
const resumable = u => Object.values(db.sessions).reverse().find(s => s.emp === u.name && !s.done);

// test hook (demo only): what the right answer of a slot is
if (typeof window !== 'undefined') window.__demo = { answerDelay: 0, failAnswers: 0, correct: (sid, slot) => (db.sessions[sid] || { rows: [] }).rows[slot - 1].correct, sessions: () => db.sessions };

export async function handle(action, body, token) {
  await wait(40);
  if (action === 'cfg') return { clientId: '', version: 'demo' };
  if (action === 'login') {
    const lvl = Number(body.demoLevel) || 1;
    return Object.assign(meOf({ level: lvl, name: USERS[lvl] || 'Ruth', email: (USERS[lvl] || 'Ruth').toLowerCase() + '@example.com' }), { token: 'demo-' + lvl + '-' + (USERS[lvl] || 'Ruth') });
  }
  if (action === 'feedbackCfg') return { scale: body.lang === 'es' ? ['Muy en desacuerdo', 'En desacuerdo', 'Neutral', 'De acuerdo', 'Muy de acuerdo'] : ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'],
    q: [{ id: 'ease', type: 'scale', text: body.lang === 'es' ? 'La app es fácil de usar.' : 'The app is easy to use.' },
      { id: 'learn', type: 'scale', text: body.lang === 'es' ? 'La app me ayuda a aprender los nombres de las plantas.' : 'The app helps me learn the plant names.' },
      { id: 'text', type: 'text', max: 500, text: body.lang === 'es' ? '¿Algo que debamos mejorar? (opcional) Por favor, no escribas nombres.' : 'Anything we should improve? (optional) Please do not write names.' }] };
  if (action === 'feedback') { (window.__demo.feedback = window.__demo.feedback || []).push(body); if (window.__demo.failFeedback) { window.__demo.failFeedback--; return { error: 'Server error. Please try again.' }; } return { ok: true }; }
  const u = who(token);
  if (!u) return { error: 'auth' };
  if (action === 'me') return meOf(u);
  if (action === 'start') {
    const old = body.fresh ? null : resumable(u);
    if (old) return payload(old);
    const chosen = shuffle(PLANTS.slice()).slice(0, 30), id = Math.random().toString(16).slice(2, 10).padEnd(8, '0');
    const rows = chosen.map((p, i) => ({ slot: i + 1, correct: p.n, picture: p.p, chosen: '', ok: false, h: '',
      options: u.level === 1 ? shuffle([p].concat(shuffle(PLANTS.filter(x => x.n !== p.n)).slice(0, 3))).map(x => x.n) : null }));
    for (const r of rows) r.h = await sha(id + '|' + r.slot + '|' + norm(r.correct));
    db.sessions[id] = { id, emp: u.name, level: u.level, total: 30, rows, done: false, t0: Date.now() };
    save(); return payload(db.sessions[id]);
  }
  if (action === 'end') {
    const s = db.sessions[body.sessionId]; if (!s || s.emp !== u.name) return { error: 'Quiz not found. Please start again.' };
    s.done = true; s.ended = true; save(); return { ok: true };
  }
  if (action === 'answer') {
    if (window.__demo.answerDelay) await wait(window.__demo.answerDelay);
    if (window.__demo.failAnswers) { window.__demo.failAnswers--; throw Object.assign(new Error('offline'), { net: true }); }
    const s = db.sessions[body.sessionId]; if (!s || s.emp !== u.name) return { error: 'Quiz not found. Please start again.' };
    const r = s.rows[body.slot - 1]; if (!r) return { error: 'Quiz not found. Please start again.' };
    const finish = () => { const answered = s.rows.filter(x => x.chosen !== '').length, score = s.rows.filter(x => x.ok).length, done = answered >= s.total;
      if (done) s.done = true; save();
      return { isCorrect: r.ok, correctName: r.correct, answered, score, total: s.total, done, minutes: done ? Math.max(1, Math.round((Date.now() - s.t0) / 60000)) : null }; };
    if (r.chosen !== '') return finish();
    const pool = u.level === 1 ? r.options : NAMES, canon = pool.find(n => norm(n) === norm(body.chosen));
    if (!canon) return { error: 'Please pick a plant from the list.' };
    r.chosen = canon; r.ok = norm(canon) === norm(r.correct);
    return finish();
  }
  return { error: 'Unknown action' };
}
function meOf(u) {
  const s = resumable(u);
  return { name: u.name, email: u.email, role: 'user', level: u.level, welcome: '', resume: s ? { sessionId: s.id, answered: s.rows.filter(r => r.chosen !== '').length, total: s.total, level: s.level } : null };
}
