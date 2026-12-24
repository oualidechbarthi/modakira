/* ============================================================
   reports.js — she chooses the dates and clicks "generate"; the
   report is then built from what is in the notebook.
   ============================================================ */
/* from, to = the form. made = the report on screen, null until she clicks the button */
const R = { from: '', to: '', parts: { lessons: true, notes: true, abs: true, marks: true }, made: null };
const KINDS = ['day', 'week', 'month', 'year'];

/* first and last date of the period that contains a date */
function period(kind, date) {
  if (kind === 'day') return [date, date];
  if (kind === 'week') { const m = mondayOf(date); return [m, addDays(m, 4)]; }
  if (kind === 'month') { const a = date.slice(0, 8) + '01', next = addDays(a, 31).slice(0, 8) + '01'; return [a, addDays(next, -1)]; }
  return [YEAR_START, YEAR_END];
}
/* the name of a range: a day, a school week, a month, the year, or simply a range of dates */
const kindOf = (a, b) => KINDS.find(k => { const [x, y] = period(k, a); return x === a && y === b; }) || 'range';
/* how much detail fits: the longer the range, the more it is summed up */
const layoutOf = (a, b) => { const n = diff(a, b); return n === 0 ? 'day' : n <= 13 ? 'week' : n <= 62 ? 'month' : 'year'; };
const monthName = d => MONTHS[S.lang][+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
const shortDate = d => { const [, m, x] = d.split('-'); return `<bdi dir="ltr">${x}/${m}</bdi>`; };
function periodLabel(kind, a, b) {
  if (kind === 'day') return fdate(a, { year: true });
  if (kind === 'month') return monthName(a);
  if (kind === 'year') return esc(S.info.year);
  if (kind === 'range') return `${fdate(a, { day: false, year: true })} ${S.lang === 'fr' ? 'au' : 'إلى'} ${fdate(b, { day: false, year: true })}`;
  return `${fdate(a, { day: false })} ${S.lang === 'fr' ? 'au' : 'إلى'} ${fdate(b, { day: false, year: true })}`;
}

/* ---------- collect ---------- */
function collect(a, b) {
  const today = todayIso(), acts = [], days = [];
  for (let d = a; d <= b; d = addDays(d, 1)) {
    if (!isSchoolDay(d)) continue;
    const list = sessionsOn(d).flatMap(s => s.subs.map((_, i) => ({ ...entry(d, s.id, i), date: d, start: s.start, end: s.end, first: i === 0, span: s.subs.length })));
    if (!list.length || (list.every(x => !SUBJECTS[x.sub].plan || !x.title) && !planWeek(mondayOf(d)))) continue; // outside the weeks of the plan
    for (const x of list) x.state = x.done ? 'ok' : x.date <= today ? 'no' : 'later';
    acts.push(...list); days.push(d);
  }
  const inside = d => d >= a && d <= b;
  const abs = {}; // pupil -> dates
  for (const d of Object.keys(S.abs).filter(inside).sort()) for (const id of S.abs[d]) (abs[id] || (abs[id] = [])).push(d);
  return { acts, days, abs, today,
    notes: Object.keys(S.days).filter(d => inside(d) && (S.days[d].note || '').trim()).sort().map(d => [d, S.days[d].note]),
    exams: S.exams.filter(e => e.dates.some(inside)), holidays: S.holidays.filter(h => h.from <= b && h.to >= a) };
}
const tally = acts => { const due = acts.filter(x => x.state !== 'later').length, done = acts.filter(x => x.done).length; return { all: acts.length, due, done, dueDone: acts.filter(x => x.done && x.date <= todayIso()).length }; };
const pct = c => c.due ? Math.round(100 * c.dueDone / c.due) : null;
const pctText = c => pct(c) === null ? '-' : ltr(pct(c) + '%');
const barCell = c => `<td class="rbar"><i style="inline-size:${pct(c) || 0}%"></i></td>`;

/* ---------- blocks ---------- */
const stateTag = x => `<span class="rs ${x.state}">${t('r_' + x.state)}</span>`;
const titleOf = x => x.title ? esc(x.title) : `<i class="soft">${t('r_untitled')}</i>`;
const more = (label, v) => v ? `<p class="rmore"><b>${label}:</b> ${esc(v).replace(/\n/g, S.lang === 'ar' ? '، ' : ', ')}</p>` : '';
const section = (title, html) => html ? `<section class="rsec"><h3>${title}</h3>${html}</section>` : '';

function lessonRows(acts) { // full detail, used for a day and a week
  return acts.map(x => `<tr>${x.first ? `<td rowspan="${x.span}" class="rt">${ltr(x.start)}<br>${ltr(x.end)}</td>` : ''}<td>${subj(x.sub)}</td>
    <td><strong><bdi>${titleOf(x)}</bdi></strong>${more(t('goal'), x.goal)}${more(t('docs'), fileNames(x.date, x.key))}${more(t('hw'), x.hw)}</td><td>${stateTag(x)}</td></tr>`).join('');
}
function lessonsDetail(kind, data) {
  if (!data.acts.length) return `<p>${t('r_nothing')}</p>`;
  if (kind === 'year') return yearLessons(data);
  if (kind === 'month') { // one line per activity, grouped by week
    const weeks = [...new Set(data.days.map(mondayOf))];
    return weeks.map(m => { const w = planWeek(m), acts = data.acts.filter(x => mondayOf(x.date) === m);
      return `<h4>${w ? `${t('week')} ${w}${S.lang === 'ar' ? '،' : ','} ${unitLine(w)}` : fdate(m)}</h4><table class="rles"><thead><tr><th>${t('r_date')}</th><th>${t('subject')}</th><th>${t('title')}</th><th>${t('r_state')}</th></tr></thead><tbody>
        ${acts.map((x, i) => `<tr>${i && acts[i - 1].date === x.date ? '' : `<td rowspan="${acts.filter(y => y.date === x.date).length}" class="rt">${DAYS[S.lang][dow(x.date)]}<br>${shortDate(x.date)}</td>`}<td>${subj(x.sub)}</td><td><bdi>${titleOf(x)}</bdi>${more(t('goal'), x.goal)}${more(t('docs'), fileNames(x.date, x.key))}${more(t('hw'), x.hw)}</td><td>${stateTag(x)}</td></tr>`).join('')}</tbody></table>`; }).join('');
  }
  return data.days.map(d => `${kind === 'week' ? `<h4>${fdate(d)}</h4>` : ''}<table class="rles"><thead><tr><th>${t('time')}</th><th>${t('subject')}</th><th>${t('title')}</th><th>${t('r_state')}</th></tr></thead><tbody>${lessonRows(data.acts.filter(x => x.date === d))}</tbody></table>`).join('');
}
function yearLessons(data) { // each lesson once, with its dates and sessions
  return Object.keys(SUBJECTS).map(sub => {
    const by = new Map();
    for (const x of data.acts) if (x.sub === sub && x.title) (by.get(x.title) || by.set(x.title, []).get(x.title)).push(x);
    if (!by.size) return '';
    return `<h4>${subj(sub)}</h4><table class="ryear"><thead><tr><th>${t('title')}</th><th>${t('r_from_to')}</th><th>${t('r_sessions')}</th><th>${t('r_done')}</th></tr></thead><tbody>
      ${[...by].map(([title, xs]) => `<tr><td><bdi>${esc(title)}</bdi></td><td class="rt">${shortDate(xs[0].date)}${xs.length > 1 ? ' – ' + shortDate(xs[xs.length - 1].date) : ''}</td><td>${xs.length}</td><td>${xs.filter(x => x.done).length}</td></tr>`).join('')}</tbody></table>`;
  }).join('');
}
function subjectTable(data) {
  const rows = Object.keys(SUBJECTS).map(s => [s, tally(data.acts.filter(x => x.sub === s))]).filter(([, c]) => c.all);
  return rows.length ? `<table class="rnum"><thead><tr><th>${t('subject')}</th><th>${t('r_planned')}</th><th>${t('r_due')}</th><th>${t('r_done')}</th><th>${t('r_rate')}</th><th></th></tr></thead><tbody>${rows.map(([s, c]) => `<tr><td>${subj(s)}</td><td>${c.all}</td><td>${c.due}</td><td>${c.done}</td><td>${pctText(c)}</td>${barCell(c)}</tr>`).join('')}</tbody></table>` : '';
}
function monthTable(data) {
  const months = [...new Set(data.days.map(d => d.slice(0, 7)))], absIn = m => Object.values(data.abs).flat().filter(d => d.startsWith(m)).length;
  return months.length ? `<table class="rnum"><thead><tr><th>${t('r_month')}</th><th>${t('r_days')}</th><th>${t('r_planned')}</th><th>${t('r_due')}</th><th>${t('r_done')}</th><th>${t('r_rate')}</th><th>${t('r_absences')}</th></tr></thead><tbody>${months.map(m => { const c = tally(data.acts.filter(x => x.date.startsWith(m)));
    return `<tr><td>${monthName(m + '-01')}</td><td>${data.days.filter(d => d.startsWith(m)).length}</td><td>${c.all}</td><td>${c.due}</td><td>${c.done}</td><td>${pctText(c)}</td><td>${absIn(m)}</td></tr>`; }).join('')}</tbody></table>` : '';
}
function absTable(kind, data) {
  if (!S.pupils.length) return '';
  const rows = S.pupils.filter(p => data.abs[p.id]);
  if (!rows.length) return `<p>${t('r_no_abs')}</p>`;
  if (kind === 'day') return `<p>${rows.map(p => `<bdi>${esc(p.name)}</bdi>`).join(S.lang === 'ar' ? '، ' : ', ')}</p>`;
  return `<table class="rnum"><thead><tr><th>${t('name')}</th><th>${t('r_abs_days')}</th><th>${t('r_abs_dates')}</th></tr></thead><tbody>${rows.map(p => `<tr><td><bdi>${esc(p.name)}</bdi></td><td>${data.abs[p.id].length}</td><td class="rwrap">${data.abs[p.id].map(shortDate).join(' &nbsp; ')}</td></tr>`).join('')}</tbody></table>`;
}
function marksBlock(kind, data) {
  const f = ['ar', 'is', 'so'];
  return data.exams.map(e => {
    const M = S.marks[e.n] || {}, rows = S.pupils.map(p => ({ p, m: M[p.id] || {}, avg: pupilAvg(e.n, p.id) })).filter(r => r.avg !== null);
    if (!rows.length) return '';
    const col = k => fmt(mean(rows.map(r => r.m[k]).filter(v => v !== undefined))) || '-', avgs = rows.map(r => r.avg);
    return `<h4>${examName(e)}</h4>
      <p>${t('r_graded')}: ${ltr(rows.length + ' / ' + S.pupils.length)}. ${t('class_avg')}: <b>${ltr(fmt(mean(avgs)))}</b>. ${t('r_best')}: ${ltr(fmt(Math.max(...avgs)))}. ${t('r_low')}: ${ltr(fmt(Math.min(...avgs)))}. ${t('r_pass')}: ${ltr(avgs.filter(v => v >= 5).length + ' / ' + rows.length)}.</p>
      <table class="rnum"><thead><tr><th>${t('name')}</th>${f.map(k => `<th>${t('m_' + k)}</th>`).join('')}<th>${t('avg')}</th></tr></thead><tbody>${rows.map(r => `<tr><td><bdi>${esc(r.p.name)}</bdi></td>${f.map(k => `<td>${esc(r.m[k] ?? '-')}</td>`).join('')}<td><b>${fmt(r.avg)}</b></td></tr>`).join('')}
      <tr class="rtotal"><td>${t('class_avg')}</td>${f.map(k => `<td>${col(k)}</td>`).join('')}<td>${fmt(mean(avgs))}</td></tr></tbody></table>`;
  }).join('');
}
function eventsBlock(data, a, b) {
  const items = [...data.holidays.map(h => [h.from, `${esc(L(h))}: ${h.from === h.to ? fdate(h.from) : `${fdate(h.from)} ${S.lang === 'fr' ? 'au' : 'إلى'} ${fdate(h.to)}`}${h.est ? ` (${t('est')})` : ''}`]),
    ...data.exams.map(e => { const ds = e.dates.filter(d => d >= a && d <= b); return [ds[0], `${examName(e)}: ${ds.map(d => fdate(d)).join(S.lang === 'ar' ? '، ' : ', ')}`]; })].sort((x, y) => x[0].localeCompare(y[0]));
  return items.length ? `<ul>${items.map(x => `<li>${x[1]}</li>`).join('')}</ul>` : '';
}

/* ---------- the whole report ---------- */
function reportHtml(a, b, P) {
  const name = kindOf(a, b), kind = layoutOf(a, b), data = collect(a, b), c = tally(data.acts), i = S.info;
  const w = mondayOf(a) === mondayOf(b) ? planWeek(mondayOf(a)) : null;
  const fig = (v, label) => `<div><b>${v}</b><span>${label}</span></div>`;
  const nAbs = Object.values(data.abs).flat().length;
  return `<table class="rp"><thead><tr><td><div class="rhead"><img src="img/logo.png" alt="" width="64" height="67">
      <div><b><bdi>${esc(i.school)}</bdi></b><span><bdi>${esc(i.level)}</bdi></span></div>
      <div class="rhead-end"><b>${t('r_name')[name]}</b><span>${periodLabel(name, a, b)}</span></div></div></td></tr></thead><tbody><tr><td>
    <h2>${t('r_name')[name]}: ${periodLabel(name, a, b)}</h2>
    <dl class="rinfo"><div><dt>${t('teacher')}</dt><dd><bdi>${esc(i.teacher) || '................'}</bdi></dd></div><div><dt>${t('year')}</dt><dd>${ltr(i.year)}</dd></div>
      ${w ? `<div><dt>${t('week')} ${w}</dt><dd>${unitLine(w)}</dd></div>` : ''}<div><dt>${t('r_made')}</dt><dd>${fdate(data.today, { day: false, year: true })}</dd></div></dl>
    ${section(t('r_summary'), `<div class="rfig">${kind === 'day' ? '' : fig(data.days.length, t('r_days'))}${fig(c.all, t('r_planned'))}${fig(c.done, t('r_done'))}${fig(pctText(c), t('r_rate'))}${S.pupils.length && P.abs ? fig(nAbs, t('r_absences')) : ''}</div>${c.all !== c.due ? `<p class="soft">${t('r_rate_note', { n: c.due })}</p>` : ''}`)}
    ${section(t('r_events'), eventsBlock(data, a, b))}
    ${kind === 'day' ? '' : section(t('r_by_subject'), subjectTable(data))}
    ${kind === 'year' ? section(t('r_by_month'), monthTable(data)) : ''}
    ${P.lessons ? section(kind === 'year' ? t('r_taught') : t('r_lessons'), lessonsDetail(kind, data)) : ''}
    ${P.notes ? section(t('r_notes'), data.notes.length ? `<ul class="rnotes">${data.notes.map(([d, n]) => `<li><b>${fdate(d)}:</b> ${esc(n).replace(/\n/g, '<br>')}</li>`).join('')}</ul>` : '') : ''}
    ${P.abs ? section(t('tab_abs'), absTable(kind, data)) : ''}
    ${P.marks ? section(t('r_marks'), marksBlock(kind, data)) : ''}
    <div class="sig"><span>${t('sig_t')}</span></div>
  </td></tr></tbody></table>`;
}

/* ---------- screen ---------- */
function prepareReport(kind, date) { [R.from, R.to] = period(kind, date); R.made = null; }
function pageReports() {
  if (!R.from) prepareReport('week', V.date);
  if (R.made && R.made.lang !== S.lang) makeReport(R.made); // language changed: same report, other language
  const now = kindOf(R.from, R.to);
  return `<header class="head"><h1>${t('r_title')}</h1><p>${t('r_sub')}</p></header>
  <form class="rform" data-form="report" novalidate>
    <div class="quick"><span id="rq">${t('r_quick')}</span><div class="seg" role="group" aria-labelledby="rq">${KINDS.map(k => `<button type="button" data-act="r-kind" data-id="${k}" aria-pressed="${k === now}">${t('r_kinds')[k]}</button>`).join('')}</div></div>
    <div class="dates"><label class="field boxed"><b>${t('r_from')}</b><input type="date" data-rd="from" value="${R.from}"></label>
      <label class="field boxed"><b>${t('r_to')}</b><input type="date" data-rd="to" value="${R.to}"></label></div>
    <fieldset class="parts"><legend>${t('r_include')}</legend>${Object.keys(R.parts).map(k => `<label class="check"><input type="checkbox" data-part="${k}" ${R.parts[k] ? 'checked' : ''}><span>${t('r_parts')[k]}</span></label>`).join('')}</fieldset>
    <button class="btn ink big">${t('r_make')}</button>
  </form>
  <div id="rout">${reportOut()}</div>`;
}
const reportOut = () => R.made ? `<div class="bar"><button class="btn ink" data-act="r-print">${t('r_print')}</button><button class="btn" data-act="r-close">${t('r_close')}</button><span class="soft">${t('r_print_help')}</span></div>
  <div class="paper">${R.made.html}</div>` : '';
function makeReport({ a, b, parts }) { R.made = { a, b, parts: { ...parts }, lang: S.lang, html: reportHtml(a, b, parts) }; }
function submitReport() {
  if (!R.from || !R.to) return toast(t('r_need'), true);
  if (R.from > R.to) return toast(t('r_order'), true);
  flush(); makeReport({ a: R.from, b: R.to, parts: R.parts });
  const o = $('#rout'); o.innerHTML = reportOut(); o.className = ''; void o.offsetWidth; o.className = 'go-page';
  o.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/* any change in the form removes the old report, so it never contradicts the dates above it */
function reportChanged() { R.made = null; $('#rout').innerHTML = ''; $('.seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === kindOf(R.from || '2000-01-01', R.to || '2000-01-02'))); }
function printReport() {
  const { a, b, html } = R.made, k = kindOf(a, b);
  doPrint(`<div class="port">${html}</div>`, `${t('r_name')[k]} ${k === 'year' ? S.info.year.replace(/\D+/g, '-') : k === 'month' ? a.slice(0, 7) : k === 'range' ? a + ' ' + b : a}`);
}
