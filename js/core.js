/* ============================================================
   core.js — storage, dates, and the rules that link
   a calendar date to a week and a lesson of the annual plan.
   ============================================================ */

/* ---------- storage ---------- */
const KEY = 'modakira.v1';
const clone = o => JSON.parse(JSON.stringify(o));
function freshState() {
  return {
    app: 'modakira', version: 1, lang: 'ar',
    info: { teacher: '', school: 'مدارس ابن مشيش', level: 'المستوى الخامس ابتدائي (5AE E)', year: '2026/2027' },
    timetable: clone(DEFAULT_TIMETABLE),
    anchors: [{ monday: YEAR_START, week: 1 }], // "on this Monday we are at plan week N"
    exams: clone(DEFAULT_EXAMS),
    holidays: clone(DEFAULT_HOLIDAYS),
    other: {},   // other[week]['islam'] = title of the 1st session, ['islam.2'] = 2nd session...
    days: {},    // days[date] = { note, e: { "mon1.0": {title, goal, steps, hw, done} } }
    files: [],   // [{id, day, key: 'mon1.0', name, type, size}] — the files themselves are online
    pupils: [],  // [{id, name}]
    abs: {},     // abs[date] = [pupilId]
    marks: {},   // marks[examNumber][pupilId] = {ar, is, so}
  };
}
let S = freshState();
let syncBase = null; // what the online database held at the last sync (see sync.js)
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const { _base, ...d } = JSON.parse(raw); S = Object.assign(freshState(), d); syncBase = _base || null; }
  } catch (e) { console.warn('load failed', e); }
}
function save() {
  /* notes and sync base are written together, so two open tabs can never mix them */
  try { localStorage.setItem(KEY, JSON.stringify(syncBase ? { ...S, _base: syncBase } : S)); return true; }
  catch (e) { return false; }
}
/* A backup is accepted only if it has the exact shape the app writes. */
function validBackup(d) {
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  const iso = x => /^\d{4}-\d\d-\d\d$/.test(x), id = x => /^[\w-]+$/.test(x), hm = x => /^\d\d:\d\d$/.test(x);
  return obj(d) && d.app === 'modakira' && obj(d.info) && obj(d.days) && obj(d.other) && obj(d.abs) && obj(d.marks)
    && Array.isArray(d.timetable) && d.timetable.every(s => id(s.id) && s.day >= 1 && s.day <= 5 && hm(s.start) && hm(s.end) && Array.isArray(s.subs) && s.subs.every(x => SUBJECTS[x]))
    && Array.isArray(d.anchors) && d.anchors.length > 0 && d.anchors.every(a => iso(a.monday) && a.week >= 1)
    && Array.isArray(d.exams) && d.exams.length === 4 && d.exams.every((e, i) => e.n === i + 1 && Array.isArray(e.dates) && e.dates.every(iso))
    && Array.isArray(d.holidays) && d.holidays.every(h => id(h.id) && iso(h.from) && iso(h.to))
    && (d.files === undefined || Array.isArray(d.files) && d.files.every(f => id(f.id) && iso(f.day) && /^[\w-]+\.[01]$/.test(f.key) && typeof f.name === 'string' && f.size >= 0))
    && Array.isArray(d.pupils) && d.pupils.every(p => id(p.id) && typeof p.name === 'string');
}

/* ---------- dates (ISO strings, computed in UTC so no time-zone surprises) ---------- */
const toD = s => new Date(s + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = s => toD(s).getUTCDay();
const mondayOf = s => addDays(s, -((dow(s) + 6) % 7));
const diff = (a, b) => Math.round((toD(b) - toD(a)) / 864e5);
const todayIso = () => { const d = new Date(); return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };

/* ---------- calendar rules ---------- */
const holidayOn = date => S.holidays.find(h => date >= h.from && date <= h.to);
const isSchoolDay = date => { const w = dow(date); return w >= 1 && w <= 5 && !holidayOn(date); };
const isTeachingWeek = monday => [0, 1, 2, 3, 4].some(i => isSchoolDay(addDays(monday, i)));
const examOn = date => S.exams.find(e => e.dates.includes(date));
function nextSchoolDay(date) {
  let d = date;
  for (let i = 0; i < 120; i++) { d = addDays(d, 1); if (isSchoolDay(d) && sessionsOn(d).length) return d; }
  return null;
}
const sessionsOn = date => S.timetable.filter(s => s.day === dow(date)).sort((a, b) => a.start.localeCompare(b.start));

/* Plan week for a Monday: start from the latest anchor, count teaching weeks, skip holiday weeks. */
function planWeek(monday) {
  const a = S.anchors.filter(x => x.monday <= monday).sort((x, y) => x.monday.localeCompare(y.monday)).pop();
  if (!a || !isTeachingWeek(monday)) return null;
  let n = a.week - 1;
  for (let m = a.monday; m <= monday; m = addDays(m, 7)) if (isTeachingWeek(m)) n++;
  return n >= 1 && n <= LAST_WEEK ? n : null;
}
function weekStarts() { // plan week -> first Monday it falls on
  const out = {};
  for (let m = YEAR_START; m <= YEAR_END; m = addDays(m, 7)) { const w = planWeek(m); if (w && !out[w]) out[w] = m; }
  return out;
}

/* ---------- annual plan lookup ---------- */
const unitOf = week => UNITS.find(u => week >= u.first && week <= u.first + 4);
/* All weekly sessions of a subject, in order: [{s: session, i: activity}] */
const slotsOf = sub => [...S.timetable].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
  .flatMap(s => s.subs.map((x, i) => ({ s, i, x }))).filter(o => o.x === sub);
const slotKey = (sub, n) => n > 1 ? sub + '.' + n : sub;
/* Title of the nth session of a subject. Left empty, the lesson of the session before continues. */
function otherTitle(week, sub, n) {
  const o = S.other[week] || {};
  for (let k = n; k >= 1; k--) if (o[slotKey(sub, k)]) return o[slotKey(sub, k)];
  return OTHER_DIAGNOSTIC.weeks.includes(week) ? OTHER_DIAGNOSTIC.title : '';
}
/* Returns {title, a, b}: lesson title, and "week a of b" when it lasts several weeks. */
function planned(week, sub, slot = 1) {
  if (!week) return { title: '' };
  const col = SUBJECTS[sub].plan;
  if (!col) return { title: otherTitle(week, sub, slot) };
  if (SPECIAL_WEEKS[week]) return { title: SPECIAL_WEEKS[week] };
  const u = unitOf(week), i = week - u.first;
  if (i === 4) return { title: u.evalAr };
  if (col === 'read') return { title: u.read[i] };
  if (col === 'apps') return { title: APPS };
  if (col === 'project') return { title: u.project, a: i + 1, b: 4 };
  return { title: u[col][i >> 1], a: (i % 2) + 1, b: 2 };
}
/* What to show for one activity on one date: her own text wins over the plan. */
function entry(date, sid, i) {
  const own = ((S.days[date] || {}).e || {})[sid + '.' + i] || {};
  const session = S.timetable.find(s => s.id === sid);
  const slot = slotsOf(session.subs[i]).findIndex(o => o.s === session && o.i === i) + 1;
  const p = planned(planWeek(mondayOf(date)), session.subs[i], slot);
  const edited = own.title !== undefined && own.title !== p.title;
  return { sub: session.subs[i], title: own.title !== undefined ? own.title : p.title, a: edited ? 0 : p.a, b: p.b,
    key: sid + '.' + i, goal: own.goal || '', steps: own.steps || '', hw: own.hw || '', done: !!own.done };
}
function setEntry(date, key, field, value) {
  const d = S.days[date] || (S.days[date] = {});
  const e = d.e || (d.e = {});
  const x = e[key] || (e[key] = {});
  if (value === '' || value === false || value === undefined) delete x[field]; else x[field] = value;
}
