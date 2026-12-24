/* ============================================================
   sync.js — login, and keeping this device and the database identical.

   The app always writes to the device first, so it works offline.
   Then, for every row, three versions are compared:
     base   = what the database held at the last sync
     local  = what this device holds now
     remote = what the database holds now
   A row changed on this device is sent; any other row is taken from the
   database. If both changed the same row, this device wins.
   ============================================================ */
const nul = v => v === undefined || v === '' ? null : v;

/* One entry per table: its key, how to read rows out of S. Parents come before children. */
const TABLES = {
  timetable_sessions: { key: ['session_id'], rows: s => s.timetable.map(x => ({ session_id: x.id, weekday: x.day, starts_at: x.start, ends_at: x.end, subject_1: x.subs[0], subject_2: nul(x.subs[1]) })) },
  plan_anchors: { key: ['monday'], rows: s => s.anchors.map(a => ({ monday: a.monday, plan_week: a.week })) },
  exam_dates: { key: ['exam_no', 'exam_date'], rows: s => s.exams.flatMap(e => e.dates.map(d => ({ exam_no: e.n, exam_date: d }))) },
  holidays: { key: ['holiday_id'], rows: s => s.holidays.map(h => ({ holiday_id: h.id, name_ar: h.ar, name_fr: h.fr, starts_on: h.from, ends_on: h.to, estimated: !!h.est, hijri: nul(h.hijri) })) },
  other_lessons: { key: ['plan_week', 'subject', 'slot'], rows: s => Object.entries(s.other).flatMap(([w, o]) => Object.entries(o).filter(([, t]) => t).map(([k, t]) => ({ plan_week: +w, subject: k.split('.')[0], slot: +(k.split('.')[1] || 1), title: t }))) },
  day_notes: { key: ['day'], rows: s => Object.entries(s.days).filter(([, d]) => d.note).map(([day, d]) => ({ day, note: d.note })) },
  lesson_entries: { key: ['day', 'session_id', 'activity'], rows: s => Object.entries(s.days).flatMap(([day, d]) => Object.entries(d.e || {}).map(([k, x]) => {
    const [sid, i] = k.split('.');
    return { day, session_id: sid, activity: +i, title: nul(x.title), objectives: nul(x.goal), steps: nul(x.steps), homework: nul(x.hw), done: !!x.done };
  }).filter(r => r.title || r.objectives || r.steps || r.homework || r.done)) },
  lesson_files: { key: ['file_id'], rows: s => s.files.map(f => { const [sid, i] = f.key.split('.'); return { file_id: f.id, day: f.day, session_id: sid, activity: +i, file_name: f.name, mime_type: nul(f.type), size_bytes: f.size }; }) },
  pupils: { key: ['pupil_id'], rows: s => s.pupils.map((p, i) => ({ pupil_id: p.id, full_name: p.name, position: i })) },
  absences: { key: ['day', 'pupil_id'], rows: s => Object.entries(s.abs).flatMap(([day, a]) => a.map(id => ({ day, pupil_id: id }))) },
  marks: { key: ['exam_no', 'pupil_id', 'subject'], rows: s => Object.entries(s.marks).flatMap(([n, ps]) => Object.entries(ps).flatMap(([id, m]) => Object.entries(m).map(([k, v]) => ({ exam_no: +n, pupil_id: id, subject: k, mark: v })))) },
  /* last: its presence in the database means "the first upload was completed" */
  profiles: { key: [], rows: s => [{ teacher: s.info.teacher, school: s.info.school, level: s.info.level, school_year: s.info.year }] },
};
const NAMES = Object.keys(TABLES);
const rowKey = (t, r) => TABLES[t].key.map(k => r[k]).join('|');
function flatten(s) { // S -> { table: { key: row } }
  const out = {};
  for (const t of NAMES) { out[t] = {}; for (const r of TABLES[t].rows(s)) out[t][rowKey(t, r)] = r; }
  return out;
}
function unflatten(m, lang) { // { table: { key: row } } -> S
  const s = freshState(), v = t => Object.values(m[t]), p = v('profiles')[0];
  s.lang = lang;
  if (p) s.info = { teacher: p.teacher, school: p.school, level: p.level, year: p.school_year };
  s.timetable = v('timetable_sessions').filter(r => SUBJECTS[r.subject_1]).map(r => ({ id: r.session_id, day: r.weekday, start: r.starts_at, end: r.ends_at, subs: [r.subject_1, r.subject_2].filter(x => SUBJECTS[x]) }));
  const a = v('plan_anchors').map(r => ({ monday: r.monday, week: r.plan_week })).sort((x, y) => x.monday.localeCompare(y.monday));
  if (a.length) s.anchors = a;
  s.exams = [1, 2, 3, 4].map(n => ({ n, dates: v('exam_dates').filter(r => r.exam_no === n).map(r => r.exam_date).sort() }));
  s.holidays = v('holidays').map(r => ({ id: r.holiday_id, ar: r.name_ar, fr: r.name_fr, from: r.starts_on, to: r.ends_on, ...(r.estimated ? { est: true } : {}), ...(r.hijri ? { hijri: r.hijri } : {}) })).sort((x, y) => x.from.localeCompare(y.from));
  for (const r of v('other_lessons')) (s.other[r.plan_week] || (s.other[r.plan_week] = {}))[slotKey(r.subject, r.slot)] = r.title;
  const day = d => s.days[d] || (s.days[d] = {});
  for (const r of v('day_notes')) day(r.day).note = r.note;
  for (const r of v('lesson_entries')) {
    const e = {}; if (r.title) e.title = r.title; if (r.objectives) e.goal = r.objectives; if (r.steps) e.steps = r.steps; if (r.homework) e.hw = r.homework; if (r.done) e.done = true;
    const d = day(r.day); (d.e || (d.e = {}))[r.session_id + '.' + r.activity] = e;
  }
  s.files = v('lesson_files').sort((x, y) => x.file_id.localeCompare(y.file_id)).map(r => ({ id: r.file_id, day: r.day, key: r.session_id + '.' + r.activity, name: r.file_name, type: r.mime_type || '', size: r.size_bytes }));
  s.pupils = v('pupils').sort((x, y) => x.position - y.position || x.pupil_id.localeCompare(y.pupil_id)).map(r => ({ id: r.pupil_id, name: r.full_name }));
  const known = new Set(s.pupils.map(x => x.id)); // a pupil deleted elsewhere takes absences and marks along
  for (const r of v('absences')) if (known.has(r.pupil_id)) (s.abs[r.day] || (s.abs[r.day] = [])).push(r.pupil_id);
  for (const r of v('marks')) if (known.has(r.pupil_id)) { const e = s.marks[r.exam_no] || (s.marks[r.exam_no] = {}); (e[r.pupil_id] || (e[r.pupil_id] = {}))[r.subject] = r.mark; }
  return s;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function merge(base, local, remote) {
  const out = {};
  for (const t of NAMES) {
    out[t] = {};
    for (const k of new Set([...Object.keys(remote[t]), ...Object.keys(local[t])])) {
      const mine = !same(local[t][k], (base[t] || {})[k]);
      const r = mine ? local[t][k] : remote[t][k];
      if (r) out[t][k] = r;
    }
  }
  return out;
}

/* ---------- connection ---------- */
const OWNER_KEY = 'modakira.owner';
const Cloud = { db: null, user: null, state: 'off', busy: null, again: false, stale: false, error: '' };
function secretKey(k) { // refuse a key that must never be in a public page
  if (/^sb_secret_/.test(k)) return true;
  try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; }
}
const cloudOn = () => !!Cloud.db;
function setCloud(state) { Cloud.state = state; paintCloud(); }

async function fetchAll(uid) {
  const out = {};
  await Promise.all(NAMES.map(async t => {
    const { key, rows } = TABLES[t], cols = Object.keys(rowShape[t]);
    out[t] = {};
    for (let from = 0; ; from += 1000) { // the API returns at most 1000 rows at a time
      let q = Cloud.db.from(t).select(cols.join(',')).eq('user_id', uid);
      for (const k of key) q = q.order(k);
      const { data, error } = await q.range(from, from + 999);
      if (error) throw error;
      for (const d of data) {
        const r = {}; for (const c of cols) r[c] = d[c];
        if (t === 'timetable_sessions') { r.starts_at = r.starts_at.slice(0, 5); r.ends_at = r.ends_at.slice(0, 5); }
        out[t][rowKey(t, r)] = r;
      }
      if (data.length < 1000) break;
    }
  }));
  return out;
}
/* column names, in the order used by TABLES.rows, taken from a sample */
const rowShape = (() => {
  const s = freshState();
  s.other = { 1: { geo: 'x' } }; s.days = { '2026-09-07': { note: 'x', e: { 'mon1.0': { done: true } } } };
  s.files = [{ id: 'x', day: '2026-09-07', key: 'mon1.0', name: 'x', type: '', size: 1 }]; s.pupils = [{ id: 'x', name: 'x' }]; s.abs = { '2026-09-07': ['x'] }; s.marks = { 1: { x: { ar: 1 } } };
  const f = flatten(s), o = {}; for (const t of NAMES) o[t] = Object.values(f[t])[0]; return o;
})();

const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
async function pushAll(uid, remote, want) {
  const must = ({ error }) => { if (error) throw error; };
  for (const t of NAMES) {
    const { key } = TABLES[t];
    const up = Object.keys(want[t]).filter(k => !same(want[t][k], remote[t][k])).map(k => ({ user_id: uid, ...want[t][k] }));
    for (const c of chunks(up, 200)) must(await Cloud.db.from(t).upsert(c, { onConflict: ['user_id', ...key].join(',') }));
  }
  for (const t of [...NAMES].reverse()) { // children before parents
    const { key } = TABLES[t]; if (!key.length) continue;
    const del = Object.keys(remote[t]).filter(k => !want[t][k]).map(k => remote[t][k]);
    for (const c of chunks(del, 40)) must(await Cloud.db.from(t).delete().eq('user_id', uid).or(c.map(r => `and(${key.map(k => `${k}.eq.${r[k]}`).join(',')})`).join(',')));
  }
}
const emptyMap = () => Object.fromEntries(NAMES.map(t => [t, {}]));

async function syncOnce() {
  const uid = Cloud.user.id;
  const remote = await fetchAll(uid);
  if (!Cloud.user || Cloud.user.id !== uid) return;
  /* from here to save(): no await, so nothing typed meanwhile can be lost */
  let base = syncBase;
  if (!Object.keys(remote.profiles).length) base = emptyMap();   // new account: send everything
  else if (!base) base = flatten(freshState());                  // new device: only real changes count
  const before = flatten(S), next = unflatten(merge(base, before, remote), S.lang), want = flatten(next);
  const changed = !same(sorted(before), sorted(want));
  if (changed) S = next;
  syncBase = remote; save();           // if sending fails half-way, the unsent rows still show as changed
  if (changed) refreshScreen();
  await pushAll(uid, remote, want);
  if (Cloud.user && Cloud.user.id === uid) { syncBase = want; save(); }
}
const sorted = m => NAMES.map(t => Object.keys(m[t]).sort().map(k => m[t][k]));

/* One sync at a time; a change made during a sync starts another one. */
function syncNow() {
  if (!cloudOn() || !Cloud.user) return Promise.resolve(false);
  if (Cloud.busy) { Cloud.again = true; return Cloud.busy; }
  setCloud('busy');
  Cloud.busy = (async () => {
    let ok = false;
    try { do { Cloud.again = false; await syncOnce(); } while (Cloud.again && Cloud.user); ok = true; Cloud.error = ''; }
    catch (e) { console.warn('sync', e); Cloud.error = e.message || String(e); }
    Cloud.busy = null; setCloud(!Cloud.user ? 'out' : ok ? 'ok' : 'wait');
    return ok;
  })();
  return Cloud.busy;
}
let syncTimer;
function syncSoon() { if (Cloud.user) { clearTimeout(syncTimer); setCloud('busy'); syncTimer = setTimeout(syncNow, 1500); } }

async function signIn(email, password) {
  const { data, error } = await Cloud.db.auth.signInWithPassword({ email, password });
  if (error) return error.status === 400 ? 'login_bad' : 'login_net';
  return adopt(data.user) ? '' : 'login_cancel';
}
/* A device holding another account's notes must not mix them into this one. */
function adopt(user) {
  const owner = localStorage.getItem(OWNER_KEY);
  if (owner && owner !== user.id) {
    if (!confirm(t('other_owner'))) { Cloud.db.auth.signOut({ scope: 'local' }); return false; }
    const lang = S.lang; S = freshState(); S.lang = lang; syncBase = null; save();
  }
  localStorage.setItem(OWNER_KEY, user.id);
  Cloud.user = user; syncNow(); return true;
}
async function signOut() {
  flush(); clearTimeout(syncTimer);
  const ok = await syncNow();
  if (!confirm(t(ok ? 'out_ask' : 'out_unsent'))) return;
  Cloud.user = null; await Cloud.db.auth.signOut({ scope: 'local' });
  const lang = S.lang; S = freshState(); S.lang = lang; syncBase = null; save(); localStorage.removeItem(OWNER_KEY); setCloud('out'); render(true);
}
async function startCloud() {
  if (!SUPABASE_URL || !SUPABASE_KEY) return;
  if (secretKey(SUPABASE_KEY)) { console.error('config.js holds a SECRET key. Remove it and revoke it in Supabase now.'); return; }
  Cloud.db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: 'modakira.auth', detectSessionInUrl: false } });
  setCloud('out');
  const { data } = await Cloud.db.auth.getSession();
  if (data.session) adopt(data.session.user);
  refreshScreen();
  Cloud.db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && Cloud.user) { Cloud.user = null; setCloud('out'); render(); } });
  window.addEventListener('storage', e => { if (e.key === KEY && e.newValue && !saveTimer) { load(); refreshScreen(); } }); // another tab saved
  window.addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 60000);
}
