/* ============================================================
   app.js — screens and interactions
   ============================================================ */
const $ = (q, r = document) => r.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = (k, v = {}) => { let s = T[S.lang][k]; if (typeof s === 'string') for (const p in v) s = s.replace('{' + p + '}', () => v[p]); return s; };
const L = o => o[S.lang] || o.ar;                       // bilingual label
const subj = k => L(SUBJECTS[k]);
const tone = k => 'tone ' + (SUBJECTS[k].plan ? '' : k === 'islam' ? 'tone-i' : 'tone-s'); // colour group of a subject
const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;       // times and numbers stay left-to-right

/* view state (not saved) */
const V = { page: 'day', date: null, tab: 'abs', exam: 1, edit: null, open: new Set() };
const PAGES = ['day', 'week', 'plan', 'dates', 'pupils', 'reports', 'settings'];
/* small line icons; prev and next follow the reading direction (flipped in CSS for Arabic) */
const svg = (d, c = '') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  prev: svg('<path d="M15 5l-7 7 7 7"/>', 'dir'), next: svg('<path d="M9 5l7 7-7 7"/>', 'dir'),
  day: svg('<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/>'), week: svg('<path d="M4 6h16v14H4zM4 10h16M9 10v10M15 10v10M8 3v3M16 3v3"/>'),
  plan: svg('<path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10"/>'), dates: svg('<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8.5"/>'),
  pupils: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.6-6 6-6s6 2.4 6 6M16 5.2a3.2 3.2 0 010 5.6M17.5 14.4c2.2.8 3.5 2.9 3.5 5.6"/>'),
  upload: svg('<path d="M12 15.5V4.5M7.5 8.5L12 4l4.5 4.5M4.5 14.5v3a2 2 0 002 2h11a2 2 0 002-2v-3"/>'),
  gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
  reports: svg('<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>'),
};

/* ---------- formatting ---------- */
function fdate(s, { day = true, year = false } = {}) {
  const d = toD(s), n = d.getUTCDate(), m = MONTHS[S.lang][d.getUTCMonth()];
  const num = S.lang === 'fr' && n === 1 ? '1er' : n;
  return (day ? DAYS[S.lang][d.getUTCDay()] + ' ' : '') + num + ' ' + m + (year ? ' ' + d.getUTCFullYear() : '');
}
function ndays(n) {
  if (S.lang === 'fr') return n + (n > 1 ? ' jours' : ' jour');
  return n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوما';
}
const examName = e => t('exam') + ' ' + t('ord')[e.n - 1];
function unitLine(w) {
  if (!w) return '';
  const u = unitOf(w);
  return u ? `${t('unit')} ${u.n}: <bdi>${esc(u.theme)}</bdi>` : `<bdi>${esc(SPECIAL_WEEKS[w])}</bdi>`;
}

/* ---------- saving ---------- */
let toastTimer, saveTimer;
function toast(msg, bad) {
  const el = $('#toast'); el.textContent = msg; el.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.className = '', bad ? 6000 : 1500);
}
/* signed in, the header already says "saved": no message on top of it */
function commit(quiet) { const ok = save(); syncSoon(); if (!ok) toast(t('save_fail'), true); else if (!quiet && !Cloud.user) toast(t('saved')); }
function commitSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = 0; commit(); }, 500); }
/* after a sync brought changes from another device: redraw, but never under her fingers */
const typing = () => { const a = document.activeElement; return a && $('#main').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox'; };
function refreshScreen() { if (typing()) { Cloud.stale = true; document.querySelectorAll('[data-files]').forEach(ul => ul.innerHTML = filesHtml(V.date, ul.dataset.files)); } else { Cloud.stale = false; render(); } }
document.addEventListener('focusout', () => setTimeout(() => { if (Cloud.stale && !typing()) refreshScreen(); }, 200));
function paintCloud() {
  const b = $('#cloud'); b.hidden = !cloudOn();
  b.textContent = cloudOn() ? t('cloud_' + Cloud.state) : ''; b.dataset.state = Cloud.state;
}
function flush() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; commit(true); } }

/* ============================================================ day page */
function pageDay() {
  const d = V.date, w = planWeek(mondayOf(d)), hol = holidayOn(d), ses = sessionsOn(d), ex = examOn(d);
  const free = hol || !ses.length;
  let body;
  if (free) {
    const nx = nextSchoolDay(d);
    body = `<div class="free">
      <h2>${hol ? esc(L(hol)) : [0, 6].includes(dow(d)) ? t('weekend') : t('no_sessions')}</h2>
      ${nx ? `<p>${t('holiday_until', { d: fdate(nx) })}</p><button class="btn" data-act="goto" data-date="${nx}">${t('next_school')}</button>` : ''}</div>`;
  } else body = ses.map(s => `
    <section class="ses ${isNow(d, s) ? 'now' : ''}">
      <div class="time">${ltr(s.start)}<span>${ltr(s.end)}</span>${isNow(d, s) ? `<em>${t('now')}</em>` : ''}</div>
      <div class="acts">${s.subs.map((_, i) => activity(d, s, i)).join('')}</div>
    </section>`).join('');
  return `
  <div class="bar">
    <button class="btn ico" data-act="day" data-n="-1" aria-label="${t('prev_day')}" title="${t('prev_day')}">${ICON.prev}</button>
    <label class="datepick"><span class="sr">${t('pick_date')}</span><input type="date" data-ch="date" value="${d}"></label>
    <button class="btn ico" data-act="day" data-n="1" aria-label="${t('next_day')}" title="${t('next_day')}">${ICON.next}</button>
    ${d !== todayIso() ? `<button class="btn" data-act="goto" data-date="${todayIso()}">${t('today')}</button>` : ''}
    <span class="grow"></span>
    ${free ? '' : `<button class="btn" data-act="report" data-id="day">${t('r_open')}</button><button class="btn ink" data-act="print-day">${t('print_day')}</button>`}
  </div>
  ${dayStrip(d)}
  <article class="sheet">
    <header class="sheet-head">
      <h1>${fdate(d, { year: true })}</h1>
      <p>${w ? `${t('week')} ${w}، ${unitLine(w)}`.replace('،', S.lang === 'fr' ? ',' : '،') : hol ? t('holiday_week') : t('out_plan')}</p>
      ${S.info.teacher ? '' : `<button class="link" data-act="page" data-page="settings">${t('add_name')}</button>`}
      ${examNotice(d, ex)}
      ${free ? '' : `<div class="prog" id="prog">${progress(d)}</div>`}
    </header>
    ${body}
    <section class="ses note"><div class="time"></div><div class="acts">
      <label class="field"><b>${t('day_note')}</b><textarea rows="2" data-note placeholder="${t('day_note_ph')}">${esc((S.days[d] || {}).note)}</textarea></label>
    </div></section>
  </article>`;
}
/* the school week at a glance: one tap to change day, a green line fills as activities are done */
const dayCount = d => { const x = sessionsOn(d).flatMap(s => s.subs.map((_, i) => entry(d, s.id, i))); return [x.filter(e => e.done).length, x.length]; };
function dayStrip(d) {
  const m = mondayOf(d);
  return `<nav class="strip">${[0, 1, 2, 3, 4].map(i => { const x = addDays(m, i), [a, b] = dayCount(x), h = holidayOn(x);
    return `<button data-act="goto-day" data-date="${x}" ${x === d ? 'aria-current="date"' : ''} class="${x === todayIso() ? 'today' : ''} ${h ? 'off' : ''}"><span>${DAYS[S.lang][i + 1]}</span><b>${toD(x).getUTCDate()}</b><i style="--p:${!h && b ? a / b : 0}"></i></button>`; }).join('')}</nav>`;
}
/* one leaf per activity; it opens and turns green when the activity is done */
const LEAF = '<path d="M5 20C4 10 9 4 20 4c0 11-6 16-15 16z"/>';
const progressText = (a, b) => a === b ? t('all_done') : t('of_done', { a, b });
function progress(d) {
  const keys = sessionsOn(d).flatMap(s => s.subs.map((_, i) => [s.id, i])), [a, b] = dayCount(d);
  return `<div class="leaves">${keys.map(([sid, i]) => svg(LEAF, 'leaf ' + (entry(d, sid, i).done ? 'on' : '')).replace('<svg', `<svg data-leaf="${sid}.${i}"`)).join('')}</div><span>${progressText(a, b)}</span>`;
}
function isNow(d, s) { const n = new Date(), h = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'); return d === todayIso() && h >= s.start && h < s.end; }
function examNotice(d, ex) {
  if (ex) return `<p class="exam">${examName(ex)}, ${t('exam_today', { a: ex.dates.indexOf(d) + 1, b: ex.dates.length })}</p>`.replace(', ', S.lang === 'ar' ? '، ' : ', ');
  const nx = S.exams.filter(e => e.dates.length && e.dates[0] > d).sort((a, b) => a.dates[0].localeCompare(b.dates[0]))[0];
  if (!nx) return '';
  const n = diff(d, nx.dates[0]);
  if (n > 14) return '';
  return `<p class="exam">${n === 1 ? t('exam_tomorrow', { e: examName(nx) }) : t('exam_in', { e: examName(nx), n: ndays(n) })}</p>`;
}
/* Arabic: the title comes from the annual plan and can be adapted here.
   Other subjects: it is written once, in the table of the plan page, and only shown here. */
function titleBox(d, s, i, x, w) {
  const own = (((S.days[d] || {}).e || {})[x.key] || {}).title;
  if (SUBJECTS[x.sub].plan || own || !w) return `<textarea class="title" rows="1" dir="auto" data-f="title" aria-label="${t('title')}" placeholder="${t('title_ph')}">${esc(x.title)}</textarea>`;
  if (x.title) return `<p class="title shown" dir="auto">${esc(x.title)}</p>`;
  const n = slotsOf(x.sub).findIndex(o => o.s === s && o.i === i) + 1;
  return `<p class="missing">${t('title_none')} <button class="link" data-act="to-table" data-id="${w}|${slotKey(x.sub, n)}">${t('title_go')}</button></p>`;
}
function activity(d, s, i) {
  const k = s.id + '.' + i, x = entry(d, s.id, i), w = planWeek(mondayOf(d)), u = w && unitOf(w);
  const open = V.open.has(d + k), filled = x.goal || x.hw || filesOf(d, k).length;
  return `<div class="act ${tone(x.sub)} ${x.done ? 'done' : ''}" data-k="${k}">
    <div class="act-top">
      <h3>${subj(x.sub)}</h3>
      ${x.b && x.a ? `<small>${t('part', { a: x.a, b: x.b })}</small>` : ''}
      <label class="check"><input type="checkbox" data-done ${x.done ? 'checked' : ''}><span>${t('done')}</span></label>
    </div>
    ${titleBox(d, s, i, x, w)}
    ${x.sub === 'read' && u && w < u.first + 4 ? `<p class="hint">${t('long')}<bdi>${esc(u.long)}</bdi></p>` : ''}
    <details ${open ? 'open' : ''}><summary>${t('details')}${filled ? ' <i class="dot"></i>' : ''}</summary>
      <button class="link" data-act="suggest">${t('suggest')}</button>
      <label class="field"><b>${t('goal')}</b><textarea rows="2" dir="auto" data-f="goal">${esc(x.goal)}</textarea></label>
      <div class="field docs" data-drop><b>${t('docs')}</b><ul class="files" data-files="${k}">${filesHtml(d, k)}</ul>
        <label class="addfile" title="${t('f_add')}">${ICON.upload}<span>${t('f_add')}</span><small>${t('f_hint')}</small><input type="file" class="sr" multiple data-upload></label></div>
      <label class="field"><b>${t('hw')}</b><textarea rows="1" dir="auto" data-f="hw">${esc(x.hw)}</textarea></label>
    </details>
  </div>`;
}

/* ============================================================ week page */
function pageWeek() {
  const m = mondayOf(V.date), w = planWeek(m), teach = isTeachingWeek(m);
  const rows = [0, 1, 2, 3, 4].map(i => {
    const d = addDays(m, i), h = holidayOn(d), ex = examOn(d), ses = sessionsOn(d);
    const all = ses.flatMap(s => s.subs.map((_, j) => entry(d, s.id, j)));
    return `<div class="wday ${d === todayIso() ? 'is-today' : ''}">
      <button class="wname" data-act="goto" data-date="${d}"><b>${DAYS[S.lang][dow(d)]}</b><span>${fdate(d, { day: false })}</span>
        ${h || !all.length ? '' : `<small>${t('of_done', { a: all.filter(x => x.done).length, b: all.length })}</small>`}
        ${ex ? `<em>${examName(ex)}</em>` : ''}</button>
      <div class="wses">${h ? `<p class="wfree">${esc(L(h))}</p>` : ses.length ? ses.map(s => `
        <div class="wcell"><div class="wtime">${ltr(s.start + ' - ' + s.end)}</div>${s.subs.map((_, j) => { const x = entry(d, s.id, j);
          return `<p class="${tone(x.sub)} ${x.done ? 'done' : ''}"><b>${subj(x.sub)}</b><bdi>${esc(x.title)}</bdi></p>`; }).join('')}</div>`).join('') : `<p class="wfree">${t('no_sessions')}</p>`}</div>
    </div>`;
  }).join('');
  const moved = S.anchors.length > 1;
  return `
  <div class="bar">
    <button class="btn ico" data-act="day" data-n="-7" aria-label="${t('prev_week')}" title="${t('prev_week')}">${ICON.prev}</button>
    <button class="btn ico" data-act="day" data-n="7" aria-label="${t('next_week')}" title="${t('next_week')}">${ICON.next}</button>
    ${m !== mondayOf(todayIso()) ? `<button class="btn" data-act="thisweek">${t('this_week')}</button>` : ''}
    <span class="grow"></span>
    ${teach ? `<button class="btn" data-act="report" data-id="week">${t('r_open_week')}</button><button class="btn ink" data-act="print-week">${t('print_week')}</button>` : ''}
  </div>
  <header class="head"><h1>${fdate(m, { day: false })} ${S.lang === 'fr' ? 'au' : 'إلى'} ${fdate(addDays(m, 4), { day: false, year: true })}</h1><p>${w ? unitLine(w) : teach ? t('out_plan') : t('holiday_week')}</p></header>
  ${rows}
  ${teach ? `<div class="anchor"><label>${t('plan_week')} <select data-ch="anchor">${w ? '' : '<option value="">-</option>'}${Array.from({ length: LAST_WEEK }, (_, i) => `<option ${i + 1 === w ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
    <p>${t('plan_week_help')}</p>${moved ? `<button class="link" data-act="anchor-reset">${t('auto_num')}</button>` : ''}</div>` : ''}`;
}

/* ============================================================ annual plan */
/* One line per session of the subject, with its day and time from the timetable.
   A session that falls on a holiday shows the holiday instead of a line to fill.
   An empty line shows, in grey, the lesson that continues. */
function otherCell(w, sub, monday) {
  return slotsOf(sub).map((o, i) => {
    const k = slotKey(sub, i + 1), own = (S.other[w] || {})[k], hol = monday && holidayOn(addDays(monday, o.s.day - 1));
    const label = `<small>${DAYS[S.lang][o.s.day]} ${ltr(o.s.start)}</small>`;
    if (hol && !own) return `<div class="slot off">${label}<span>${esc(L(hol))}</span></div>`;
    return `<label class="slot">${label}<input dir="auto" data-other="${w}|${k}" data-n="${i}" aria-label="${subj(sub)} ${w} ${DAYS[S.lang][o.s.day]} ${o.s.start}" placeholder="${i ? esc(otherTitle(w, sub, i)) : ''}" value="${esc(own)}"></label>`;
  }).join('');
}
function pagePlan() {
  const st = weekStarts(), cur = planWeek(mondayOf(todayIso()));
  const wk = w => `<th scope="row" ${w === cur ? 'class="cur"' : ''}><button class="link" data-act="goto-week" data-date="${st[w] || ''}" ${st[w] ? '' : 'disabled'}>${w}</button><small>${st[w] ? fdate(st[w], { day: false }) : ''}</small></th>`;
  const cols = ['oral', 'read', 'tarakib', 'sarf', 'imla', 'insha'];
  const special = w => `<table class="plan"><tbody><tr class="ev">${wk(w)}<td><bdi>${SPECIAL_WEEKS[w]}</bdi></td></tr></tbody></table>`;
  const unit = u => `<section class="unit"><h2>${t('unit')} ${u.n}: <bdi>${u.theme}</bdi></h2>
    <p>${t('read_l')}: <bdi>${u.long}</bdi></p><p>${subj('project')}: <bdi>${u.project}</bdi></p>
    <div class="scroll"><table class="plan"><thead><tr><th>${t('week')}</th>${cols.map(c => `<th>${c === 'read' ? t('read_f') : subj(c)}</th>`).join('')}</tr></thead><tbody>
    ${[0, 1, 2, 3].map(i => `<tr>${wk(u.first + i)}${cols.map(c => c === 'read' ? `<td><bdi>${u.read[i]}</bdi></td>` : i % 2 ? '' : `<td rowspan="2"><bdi>${esc(u[c][i >> 1])}</bdi></td>`).join('')}</tr>`).join('')}
    <tr class="ev">${wk(u.first + 4)}<td colspan="6"><bdi>${u.evalAr}</bdi></td></tr></tbody></table></div></section>`;
  return `<header class="head"><h1>${t('plan_title')}</h1><p>${t('plan_sub')}</p></header>
  ${special(1)}${special(2)}${UNITS.slice(0, 3).map(unit).join('')}${special(18)}${UNITS.slice(3).map(unit).join('')}${special(34)}${special(35)}
  <section class="unit"><h2>${t('other_title')}</h2><p>${t('other_sub')}</p>
    <div class="scroll"><table class="plan edit"><thead><tr><th>${t('week')}</th>${OTHER_SUBJECTS.map(s => `<th>${subj(s)}</th>`).join('')}</tr></thead><tbody>
    ${Array.from({ length: LAST_WEEK }, (_, i) => i + 1).map(w => OTHER_DIAGNOSTIC.weeks.includes(w) && !Object.values(S.other[w] || {}).some(Boolean) ? `<tr class="ev">${wk(w)}<td colspan="${OTHER_SUBJECTS.length}"><bdi>${OTHER_DIAGNOSTIC.title}</bdi></td></tr>` : `<tr>${wk(w)}${OTHER_SUBJECTS.map(s => `<td>${otherCell(w, s, st[w])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div></section>`;
}

/* ============================================================ exams & holidays */
function pageDates() {
  const now = todayIso(), sep = S.lang === 'ar' ? '، ' : ', ';
  const status = (a, b) => b < now ? `<span class="st past">${t('past')}</span>` : a <= now ? `<span class="st run">${t('running')}</span>` : `<span class="st">${t('in_days', { n: ndays(diff(now, a)) })}</span>`;
  const exams = S.exams.map(e => {
    const ed = V.edit === 'e' + e.n, ds = e.dates;
    return `<section class="exam-box"><div class="row"><h2>${examName(e)}</h2>${ds.length ? status(ds[0], ds[ds.length - 1]) : ''}<span class="grow"></span>
      <button class="link" data-act="edit" data-id="e${e.n}">${ed ? t('close') : t('edit')}</button></div>
      ${ed ? `<div class="chips">${ds.map((d, i) => `<span class="chip"><input type="date" aria-label="${examName(e)}" data-exd="${e.n}.${i}" value="${d}"><button class="link red" data-act="ex-del" data-id="${e.n}.${i}">${t('remove')}</button></span>`).join('')}
        <button class="btn" data-act="ex-add" data-id="${e.n}">${t('add_date')}</button></div>`
      : `<p class="days">${ds.map(d => `<button class="day" data-act="goto" data-date="${d}">${fdate(d)}</button>`).join('')}</p>`}
      ${ds.filter(holidayOn).map(d => `<p class="warn">${t('clash', { d: fdate(d), h: esc(L(holidayOn(d))) })}</p>`).join('')}</section>`;
  }).join('');
  const hol = S.holidays.map(h => {
    const ed = V.edit === h.id;
    return `<tr class="${h.to < now ? 'past' : ''}"><th scope="row">${esc(L(h))}${h.est ? `<small>${t('est')} <bdi>(${esc(h.hijri)})</bdi></small>` : ''}</th>
      <td>${ed ? `<input type="date" aria-label="${t('from')}" data-hol="${h.id}.from" value="${h.from}"> <input type="date" aria-label="${t('to')}" data-hol="${h.id}.to" value="${h.to}">`
        : h.from === h.to ? fdate(h.from, { year: true }) : `${fdate(h.from)} ${S.lang === 'fr' ? 'au' : 'إلى'} ${fdate(h.to, { year: true })}`}</td>
      <td>${ndays(diff(h.from, h.to) + 1)}</td><td><button class="link" data-act="edit" data-id="${h.id}">${ed ? t('close') : t('edit')}</button></td></tr>`;
  }).join('');
  return `<header class="head"><h1>${t('dates_title')}</h1></header>${exams}
    <section class="unit"><h2>${t('holidays')}</h2><div class="scroll"><table class="plan hol"><tbody>${hol}</tbody></table></div></section>`;
}

/* ============================================================ pupils */
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const pupilAvg = (ex, id) => mean(Object.values((S.marks[ex] || {})[id] || {}));
const fmt = n => n === null ? '' : (Math.round(n * 100) / 100).toLocaleString(S.lang === 'fr' ? 'fr' : 'en', { useGrouping: false });
function classAvg() { return mean(S.pupils.map(p => pupilAvg(V.exam, p.id)).filter(x => x !== null)); }
function pagePupils() {
  const tab = S.pupils.length ? V.tab : 'list';
  const tabs = S.pupils.length ? `<div class="tabs">${['abs', 'marks', 'list'].map(k => `<button data-act="tab" data-id="${k}" aria-pressed="${k === tab}">${t('tab_' + k)}</button>`).join('')}</div>` : '';
  let body;
  if (tab === 'abs') {
    const A = S.abs[V.date] || [], h = holidayOn(V.date);
    body = `<div class="bar"><button class="btn ico" data-act="day" data-n="-1" aria-label="${t('prev_day')}">${ICON.prev}</button>
      <label class="datepick"><span class="sr">${t('pick_date')}</span><input type="date" data-ch="date" value="${V.date}"></label><button class="btn ico" data-act="day" data-n="1" aria-label="${t('next_day')}">${ICON.next}</button></div>
      <h2>${fdate(V.date, { year: true })}</h2>${h ? `<p class="warn">${esc(L(h))}</p>` : ''}<p id="absn">${t('abs_count', { n: A.length })}</p>
      <ul class="pupils">${S.pupils.map((p, i) => `<li><span class="ava" aria-hidden="true">${esc([...p.name][0])}</span><bdi>${esc(p.name)}</bdi><label class="check red"><input type="checkbox" data-abs="${p.id}" ${A.includes(p.id) ? 'checked' : ''}><span>${t('absent')}</span></label></li>`).join('')}</ul>`;
  } else if (tab === 'marks') {
    const M = S.marks[V.exam] || {}, f = ['ar', 'is', 'so'], ca = classAvg();
    body = `<div class="bar"><select data-ch="exam" aria-label="${t('exam')}">${S.exams.map(e => `<option value="${e.n}" ${e.n === V.exam ? 'selected' : ''}>${examName(e)}</option>`).join('')}</select>
      <span class="grow"></span><button class="btn ink" data-act="print-marks">${t('print')}</button></div><p>${t('marks_help')}</p>
      <div class="scroll"><table class="plan marks"><thead><tr><th>${t('name')}</th>${f.map(k => `<th>${t('m_' + k)}</th>`).join('')}<th>${t('avg')}</th></tr></thead><tbody>
      ${S.pupils.map(p => `<tr><th scope="row"><bdi>${esc(p.name)}</bdi></th>${f.map(k => `<td><input inputmode="decimal" dir="ltr" data-mark="${p.id}.${k}" aria-label="${esc(p.name)} ${t('m_' + k)}" value="${esc((M[p.id] || {})[k])}"></td>`).join('')}<td data-avg="${p.id}">${fmt(pupilAvg(V.exam, p.id))}</td></tr>`).join('')}
      </tbody><tfoot><tr class="ev"><th colspan="4">${t('class_avg')}</th><td id="cavg">${fmt(ca)}</td></tr></tfoot></table></div>`;
  } else {
    const count = id => Object.values(S.abs).filter(a => a.includes(id)).length;
    body = `${S.pupils.length ? `<div class="scroll"><table class="plan"><thead><tr><th>${t('name')}</th><th>${t('abs_total')}</th><th></th></tr></thead><tbody>
      ${S.pupils.map(p => `<tr><td><input dir="auto" data-pname="${p.id}" aria-label="${t('name')}" value="${esc(p.name)}"></td><td>${count(p.id)}</td><td><button class="link red" data-act="p-del" data-id="${p.id}">${t('remove')}</button></td></tr>`).join('')}</tbody></table></div>` : `<p>${t('no_pupils')}</p>`}
      <label class="field boxed"><b>${t('add_pupils')}</b><textarea id="newp" rows="5" dir="auto" placeholder="${t('add_ph')}"></textarea></label><button class="btn ink" data-act="p-add">${t('add_btn')}</button>`;
  }
  return `<header class="head"><h1>${t('pupils_title')}</h1></header>${tabs}${body}`;
}

/* ============================================================ settings */
function accountBox() {
  if (!cloudOn()) return '';
  if (Cloud.user) return `<section class="unit" id="account"><h2>${t('account')}</h2><p>${t('signed_as')} <bdi>${esc(Cloud.user.email)}</bdi></p>
    <div class="bar"><button class="btn" data-act="sync">${t('sync_now')}</button><button class="btn" data-act="signout">${t('signout')}</button></div>
    <details><summary>${t('new_pw')}</summary><form class="login" data-form="pw"><input type="text" autocomplete="username" value="${esc(Cloud.user.email)}" hidden>
      <label class="field boxed"><b>${t('new_pw_label')}</b><input type="password" name="pw" autocomplete="new-password" minlength="8" required dir="ltr"></label><button class="btn ink">${t('new_pw')}</button></form></details></section>`;
  return `<section class="unit" id="account"><h2>${t('signin')}</h2><p>${t('signin_sub')}</p><form class="login" data-form="in">
    <label class="field boxed"><b>${t('email')}</b><input type="email" name="email" autocomplete="username" required dir="ltr"></label>
    <label class="field boxed"><b>${t('password')}</b><input type="password" name="pw" autocomplete="current-password" required dir="ltr"></label>
    <button class="btn ink">${t('signin')}</button></form></section>`;
}
document.addEventListener('submit', async ev => {
  const f = ev.target.closest('[data-form]'); if (!f) return; ev.preventDefault();
  if (f.dataset.form === 'report') return submitReport();
  const b = $('button', f); b.disabled = true;
  if (f.dataset.form === 'in') {
    const err = await signIn(f.email.value.trim(), f.pw.value);
    if (err) toast(t(err), true); else { const ok = await Cloud.busy; render(true); toast(t(ok ? 'synced' : 'sync_fail'), !ok); }
  } else {
    const { error } = await Cloud.db.auth.updateUser({ password: f.pw.value });
    if (error) toast(t('pw_bad'), true); else { f.reset(); toast(t('pw_ok')); }
  }
  b.disabled = false;
});
function pageSettings() {
  const opt = (v, none) => (none ? `<option value="">${t('none')}</option>` : '') + Object.keys(SUBJECTS).map(k => `<option value="${k}" ${k === v ? 'selected' : ''}>${subj(k)}</option>`).join('');
  const tt = [...S.timetable].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  return `<header class="head"><h1>${t('settings')}</h1></header>
  ${accountBox()}
  <section class="unit"><h2>${t('info')}</h2><div class="form">${['teacher', 'school', 'level', 'year'].map(k => `<label class="field boxed"><b>${t(k)}</b><input dir="auto" data-info="${k}" value="${esc(S.info[k])}"></label>`).join('')}</div></section>
  <section class="unit"><h2>${t('backup')}</h2><p>${t(cloudOn() ? 'backup_cloud' : 'backup_sub')}</p><div class="bar"><button class="btn ink" data-act="export">${t('export')}</button>
    <button class="btn" data-act="import">${t('import')}</button><input type="file" id="file" accept=".json,application/json" hidden></div></section>
  <section class="unit"><h2>${t('tt')}</h2><p>${t('tt_sub')}</p><div class="scroll"><table class="plan tt"><thead><tr><th>${t('day')}</th><th>${t('from')}</th><th>${t('to')}</th><th>${t('first')}</th><th>${t('second')}</th><th></th></tr></thead><tbody>
    ${tt.map(s => `<tr data-s="${s.id}"><td><select data-tt="day" aria-label="${t('day')}">${[1, 2, 3, 4, 5].map(d => `<option value="${d}" ${d === s.day ? 'selected' : ''}>${DAYS[S.lang][d]}</option>`).join('')}</select></td>
      <td><input type="time" data-tt="start" aria-label="${t('from')}" value="${s.start}"></td><td><input type="time" data-tt="end" aria-label="${t('to')}" value="${s.end}"></td>
      <td><select data-tt="0" aria-label="${t('first')}">${opt(s.subs[0])}</select></td><td><select data-tt="1" aria-label="${t('second')}">${opt(s.subs[1], true)}</select></td>
      <td><button class="link red" data-act="s-del" data-id="${s.id}">${t('remove')}</button></td></tr>`).join('')}</tbody></table></div>
    <button class="btn" data-act="s-add">${t('add_session')}</button></section>
  <section class="unit"><button class="link red" data-act="reset">${t('reset')}</button></section>`;
}

/* ============================================================ printing */
function printHead(extra) {
  const i = S.info;
  return `<div class="ph"><div class="ph-logo"><img src="img/logo.png" alt="" width="60" height="63"><div>${t('school')}: <bdi>${esc(i.school)}</bdi><br>${t('level')}: <bdi>${esc(i.level)}</bdi></div></div><h1>${extra.title}</h1><div>${t('teacher')}: <bdi>${esc(i.teacher) || '................'}</bdi><br>${t('year')}: ${ltr(i.year)}</div></div>`;
}
function printDayHtml(d) {
  const w = planWeek(mondayOf(d)), ex = examOn(d);
  return `<section class="pp">${printHead({ title: t('app') })}
    <p class="pl"><b>${fdate(d, { year: true })}</b>${w ? `<span>${t('week')} ${w}</span><span>${unitLine(w)}</span>` : ''}${ex ? `<span>${examName(ex)}</span>` : ''}</p>
    <table><thead><tr><th>${t('time')}</th><th>${t('subject')}</th><th>${t('title')}</th><th>${t('goal')}</th><th>${t('docs')}</th><th>${t('hw')}</th></tr></thead><tbody>
    ${sessionsOn(d).map(s => s.subs.map((_, i) => { const x = entry(d, s.id, i); return `<tr>${i ? '' : `<td rowspan="${s.subs.length}">${ltr(s.start)}<br>${ltr(s.end)}</td>`}<td>${subj(x.sub)}</td>${[x.title, x.goal, fileNames(d, x.key), x.hw].map(v => `<td dir="auto">${esc(v).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`; }).join('')).join('')}
    </tbody></table><p class="pn"><b>${t('notes')}:</b> ${esc((S.days[d] || {}).note)}</p>
    <div class="sig"><span>${t('sig_t')}</span><span>${t('sig_d')}</span><span>${t('sig_i')}</span></div></section>`;
}
/* the page title becomes the suggested PDF file name */
async function doPrint(html, name) {
  flush(); $('#print').innerHTML = html;
  await Promise.all([...$('#print').querySelectorAll('img')].map(i => i.decode().catch(() => {}))); // no missing logo
  if (name) document.title = name;
  window.print(); document.title = t('app');
}

/* ============================================================ shell */
const VIEWS = { day: pageDay, week: pageWeek, plan: pagePlan, dates: pageDates, pupils: pagePupils, reports: pageReports, settings: pageSettings };
const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
/* slide the marker of the menu under the current page */
function moveMarker() {
  const b = $('#nav [aria-current]'), i = $('#nav .ind');
  i.style.opacity = b ? 1 : 0; if (!b) return;
  if (!i.dataset.placed) { i.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { i.style.transition = ''; })); i.dataset.placed = 1; } // first time: simply be there
  i.style.setProperty('--w', b.offsetWidth + 'px'); i.style.setProperty('--x', b.offsetLeft + 'px');
}
/* move = 'next' | 'prev' | 'page': the content slides the way she is going */
function render(top, move) {
  const ar = S.lang === 'ar';
  document.documentElement.lang = S.lang; document.documentElement.dir = ar ? 'rtl' : 'ltr';
  document.title = t('app');
  $('#brand').textContent = t('app');
  paintCloud();
  $('#lang').textContent = t('lang_other'); $('#lang').lang = ar ? 'fr' : 'ar';
  $('#gear').innerHTML = `${ICON.gear}<span>${t('settings')}</span>`; $('#gear').title = t('settings'); $('#gear').toggleAttribute('aria-current', V.page === 'settings');
  const nav = $('#nav');
  if (nav.dataset.lang !== S.lang) { nav.dataset.lang = S.lang; nav.innerHTML = '<span class="ind"></span>' + PAGES.slice(0, 6).map(p => `<button data-act="page" data-page="${p}" >${ICON[p]}<span>${t('nav_' + p)}</span></button>`).join(''); }
  nav.querySelectorAll('button').forEach(b => b.dataset.page === V.page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  moveMarker();
  const main = $('#main'); main.innerHTML = VIEWS[V.page]();
  main.className = ''; // a silent redraw (after a sync) must not replay the last movement
  if (move) { void main.offsetWidth; main.className = 'go-' + move; }
  $('#main').querySelectorAll('textarea').forEach(grow);
  if (top) window.scrollTo(0, 0);
}
function go(page) { V.page = page; V.edit = null; if (location.hash !== '#' + page) history.pushState(null, '', '#' + page); render(true, 'page'); }

/* ---------- clicks ---------- */
const ACT = {
  page: b => go(b.dataset.page),
  goto: b => { V.date = b.dataset.date; go('day'); },
  'goto-week': b => { V.date = b.dataset.date; go('week'); },
  'goto-day': b => { const back = b.dataset.date < V.date; V.date = b.dataset.date; render(false, back ? 'prev' : 'next'); },
  report: b => { prepareReport(b.dataset.id, V.date); go('reports'); }, // fills the dates; she still clicks generate
  'r-kind': b => { [R.from, R.to] = period(b.dataset.id, todayIso()); for (const k of ['from', 'to']) $(`[data-rd=${k}]`).value = R[k]; reportChanged(); },
  'r-close': () => { R.made = null; $('#rout').innerHTML = ''; window.scrollTo({ top: 0, behavior: 'smooth' }); },
  'r-print': () => printReport(),
  day: b => { V.date = addDays(V.date, +b.dataset.n); render(false, +b.dataset.n < 0 ? 'prev' : 'next'); },
  thisweek: () => { V.date = todayIso(); render(false, 'page'); },
  lang: () => { S.lang = S.lang === 'ar' ? 'fr' : 'ar'; commit(true); render(); },
  tab: b => { V.tab = b.dataset.id; render(false, 'page'); },
  edit: b => { V.edit = V.edit === b.dataset.id ? null : b.dataset.id; render(); },
  'print-day': () => doPrint(printDayHtml(V.date)),
  'print-week': () => { const m = mondayOf(V.date); doPrint([0, 1, 2, 3, 4].map(i => addDays(m, i)).filter(d => isSchoolDay(d) && sessionsOn(d).length).map(printDayHtml).join('')); },
  'print-marks': () => {
    const M = S.marks[V.exam] || {}, f = ['ar', 'is', 'so'];
    doPrint(`<section class="pp">${printHead({ title: examName(S.exams[V.exam - 1]) })}<table><thead><tr><th>${t('name')}</th>${f.map(k => `<th>${t('m_' + k)}</th>`).join('')}<th>${t('avg')}</th></tr></thead><tbody>
      ${S.pupils.map(p => `<tr><td>${esc(p.name)}</td>${f.map(k => `<td>${esc((M[p.id] || {})[k])}</td>`).join('')}<td>${fmt(pupilAvg(V.exam, p.id))}</td></tr>`).join('')}
      <tr><td colspan="4"><b>${t('class_avg')}</b></td><td>${fmt(classAvg())}</td></tr></tbody></table><div class="sig"><span>${t('sig_t')}</span><span>${t('sig_d')}</span></div></section>`);
  },
  suggest: b => {
    const k = b.closest('.act').dataset.k, [sid, i] = k.split('.'), x = entry(V.date, sid, +i), g = SUGGEST[x.sub];
    if (!x.title.trim()) return toast(t('need_title'), true);
    if (x.goal) return toast(t('suggest_none'));
    setEntry(V.date, k, 'goal', g.g.replace('{t}', () => x.title));
    V.open.add(V.date + k); commit(); render();
  },
  'to-table': b => { // opens the table on the right line, ready to type
    go('plan'); const el = $(`[data-other="${b.dataset.id}"]`); if (!el) return;
    el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true });
  },
  'file-open': b => openFile(b.dataset.id),
  'file-del': b => deleteFile(b.dataset.id),
  'anchor-reset': () => { S.anchors = [{ monday: YEAR_START, week: 1 }]; commit(); render(); },
  'ex-add': b => { const e = S.exams[b.dataset.id - 1]; const last = e.dates[e.dates.length - 1] || todayIso(); e.dates.push(nextSchoolDay(last) || addDays(last, 1)); commit(); render(); },
  'ex-del': b => { const [n, i] = b.dataset.id.split('.'); S.exams[n - 1].dates.splice(+i, 1); commit(); render(); },
  'p-add': () => {
    const names = $('#newp').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!names.length) return $('#newp').focus();
    names.forEach((name, i) => S.pupils.push({ id: 'p' + Date.now().toString(36) + i, name }));
    V.tab = 'list'; commit(); render();
  },
  'p-del': b => {
    const p = S.pupils.find(x => x.id === b.dataset.id);
    if (!confirm(t('del_pupil', { x: p.name }))) return;
    S.pupils = S.pupils.filter(x => x !== p);
    for (const d in S.abs) S.abs[d] = S.abs[d].filter(id => id !== p.id);
    for (const e in S.marks) delete S.marks[e][p.id];
    commit(); render();
  },
  's-add': () => { S.timetable.push({ id: 's' + Date.now().toString(36), day: 1, start: '08:30', end: '09:30', subs: ['read'] }); commit(); render(); },
  's-del': b => { if (confirm(t('del_session'))) { S.timetable = S.timetable.filter(s => s.id !== b.dataset.id); commit(); render(); } },
  export: () => {
    flush();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
    a.download = 'modakira-' + todayIso() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import: () => $('#file').click(),
  sync: async () => { if (await syncNow()) toast(t('synced')); else toast(t('sync_fail'), true); },
  signout: () => signOut(),
  reset: async () => { if (confirm(t(Cloud.user ? 'reset_cloud' : 'reset_ask'))) { if (!await deleteAllFiles()) return toast(t('f_nodel'), true); const lang = S.lang; S = freshState(); S.lang = lang; commit(); render(true); } },
};
document.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b && !b.disabled) { flush(); ACT[b.dataset.act](b); } });

/* ---------- typing (saved as she types) ---------- */
document.addEventListener('input', ev => {
  const el = ev.target, d = el.dataset;
  if (el.tagName === 'TEXTAREA') grow(el);
  if (d.f) setEntry(V.date, el.closest('.act').dataset.k, d.f, el.value);
  else if ('note' in d) (S.days[V.date] || (S.days[V.date] = {})).note = el.value;
  else if (d.other) {
    const [w, k] = d.other.split('|'), sub = k.split('.')[0]; (S.other[w] || (S.other[w] = {}))[k] = el.value;
    el.closest('td').querySelectorAll('input').forEach(x => { if (+x.dataset.n) x.placeholder = otherTitle(w, sub, +x.dataset.n); });
  }
  else if (d.info) S.info[d.info] = el.value;
  else if (d.pname) { const p = S.pupils.find(x => x.id === d.pname); if (!p) return; p.name = el.value; }
  else return;
  commitSoon();
});
/* ---------- files dropped on the documents box ---------- */
for (const type of ['dragover', 'dragleave', 'drop']) document.addEventListener(type, ev => {
  if (!ev.dataTransfer || ![...ev.dataTransfer.types].includes('Files')) return;
  ev.preventDefault(); // a file dropped beside the box must not replace the app
  const box = ev.target.closest && ev.target.closest('[data-drop]');
  document.querySelectorAll('.dropping').forEach(x => x !== box && x.classList.remove('dropping'));
  if (box) { box.classList.toggle('dropping', type === 'dragover'); if (type === 'drop') addFiles(V.date, box.closest('.act').dataset.k, [...ev.dataTransfer.files]); }
});
/* ---------- choices ---------- */
document.addEventListener('change', ev => {
  const el = ev.target, d = el.dataset;
  if (el.id === 'file') return importFile(el);
  if ('upload' in d) { const list = [...el.files]; el.value = ''; return void addFiles(V.date, el.closest('.act').dataset.k, list); }
  if ('done' in d) { const a = el.closest('.act'); setEntry(V.date, a.dataset.k, 'done', el.checked); a.classList.toggle('done', el.checked);
    const [n, all] = dayCount(V.date), p = $('#prog'); p.lastElementChild.textContent = progressText(n, all); // change only what moved
    $(`[data-leaf="${a.dataset.k}"]`).classList.toggle('on', el.checked); p.classList.toggle('all', n === all);
    $('.strip [aria-current] i').style.setProperty('--p', all ? n / all : 0);
    return commit(); }
  if (d.part) { R.parts[d.part] = el.checked; return reportChanged(); }
  if (d.rd) { R[d.rd] = el.value; return reportChanged(); }
  if (d.f === 'title' && !el.value.trim()) { // an emptied title falls back to the annual plan
    const k = el.closest('.act').dataset.k, [sid, i] = k.split('.'); setEntry(V.date, k, 'title', ''); el.value = entry(V.date, sid, +i).title; grow(el); return commitSoon();
  }
  if (d.abs) { const a = new Set(S.abs[V.date] || []); el.checked ? a.add(d.abs) : a.delete(d.abs); S.abs[V.date] = [...a]; $('#absn').textContent = t('abs_count', { n: a.size }); return commit(); }
  if (d.mark) {
    const [id, k] = d.mark.split('.'), raw = el.value.trim().replace(',', '.'), n = Number(raw);
    const ex = S.marks[V.exam] || (S.marks[V.exam] = {}), m = ex[id] || (ex[id] = {});
    if (raw === '') delete m[k];
    else if (!(n >= 0 && n <= 10)) { el.value = m[k] ?? ''; return toast(t('bad_mark'), true); }
    else { m[k] = n; el.value = n; }
    $(`[data-avg="${id}"]`).textContent = fmt(pupilAvg(V.exam, id)); $('#cavg').textContent = fmt(classAvg()); return commit();
  }
  if (d.exd && el.value) { const [n, i] = d.exd.split('.'); S.exams[n - 1].dates[i] = el.value; S.exams[n - 1].dates = [...new Set(S.exams[n - 1].dates)].sort(); commit(); return render(); }
  if (d.hol && el.value) { const [id, k] = d.hol.split('.'), h = S.holidays.find(x => x.id === id); h[k] = el.value; if (h.to < h.from) h[k === 'from' ? 'to' : 'from'] = el.value; h.est = false; commit(); return render(); }
  if (d.tt && el.value !== undefined) {
    const s = S.timetable.find(x => x.id === el.closest('tr').dataset.s);
    if (d.tt === 'day') s.day = +el.value; else if (d.tt === '0') s.subs[0] = el.value;
    else if (d.tt === '1') s.subs = el.value ? [s.subs[0], el.value] : [s.subs[0]];
    else if (el.value) s[d.tt] = el.value;
    commit(); return render();
  }
  if (d.ch === 'date' && el.value) { V.date = el.value; render(); }
  if (d.ch === 'exam') { V.exam = +el.value; render(); }
  if (d.ch === 'anchor' && el.value) { const m = mondayOf(V.date); S.anchors = S.anchors.filter(a => a.monday < m).concat({ monday: m, week: +el.value }); commit(); render(); }
});
document.addEventListener('toggle', ev => { // remember which activities are unfolded
  const a = ev.target.closest && ev.target.closest('.act'); if (!a) return;
  const k = V.date + a.dataset.k; ev.target.open ? V.open.add(k) : V.open.delete(k);
  if (ev.target.open) a.querySelectorAll('textarea').forEach(grow);
}, true);
async function importFile(el) {
  const f = el.files[0]; el.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
  if (!validBackup(d)) return toast(t('import_bad'), true);
  if (!confirm(t('import_ask'))) return;
  S = Object.assign(freshState(), d); if (!T[S.lang]) S.lang = 'ar'; commit(true); render(true); toast(t('import_ok'));
}

/* ---------- opening: the logo glides from the middle of the screen to the header ---------- */
async function opening() {
  const root = document.documentElement, sp = $('#splash'), img = $('#splash img'), home = $('#home img');
  if (root.classList.contains('again')) return void setTimeout(() => sp.remove(), 700);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('opening');
  await Promise.race([Promise.all([img.decode().catch(() => {}), document.fonts.ready]), new Promise(r => setTimeout(r, 1500))]);
  const wait = calm ? 500 : Math.max(0, 2350 - performance.now()); // the branch has finished growing
  await Promise.race([new Promise(r => setTimeout(r, wait)), new Promise(r => sp.addEventListener('pointerdown', r, { once: true }))]); // a tap skips it
  const a = img.getBoundingClientRect(), b = home.getBoundingClientRect(), k = b.height / a.height;
  root.classList.replace('opening', 'arrive'); home.style.visibility = 'hidden';
  sp.classList.add('fly'); img.style.animation = 'none';
  const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2;
  try { await img.animate([{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${k})` }], { duration: calm ? 1 : 900, easing: 'cubic-bezier(.6, .02, .15, 1)', fill: 'forwards' }).finished; } catch (e) {}
  home.style.visibility = ''; sp.remove(); setTimeout(() => root.classList.remove('arrive'), 400);
}

/* ---------- start ---------- */
const fromHash = () => { const p = location.hash.slice(1); V.page = PAGES.includes(p) ? p : 'day'; };
window.addEventListener('popstate', () => { fromHash(); render(true, 'page'); });
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
load(); V.date = todayIso(); fromHash(); render(false, document.documentElement.classList.contains('again') ? 'page' : ''); opening();
V.exam = (S.exams.filter(e => e.dates[0] <= V.date).pop() || S.exams[0]).n;
document.fonts && document.fonts.ready.then(() => { $('#main').querySelectorAll('textarea').forEach(grow); moveMarker(); });
window.addEventListener('resize', () => moveMarker());
window.addEventListener('resize', () => $('#main').querySelectorAll('textarea').forEach(grow));
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
startCloud();
