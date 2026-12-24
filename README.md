# المذكرة اليومية

Daily notebook (cahier journal) for an Arabic teacher, 5th year of primary school, 2026/2027.
Arabic by default, with a button to switch to French. Works on phone and computer, and offline after the first visit.

## Pages

| Page | What it does |
| --- | --- |
| اليوم | Sessions of the day with the lesson filled in from the annual plan; objectives, steps, homework, "done", notes, printing |
| الأسبوع | The whole week, printing of the week, and the plan week number if lessons run early or late |
| التوزيع | Annual plan of 34 weeks, plus a table to enter lessons of the other subjects |
| المواعيد | The four exam periods and the holidays, all editable |
| التلاميذ | Pupil list, absences, marks out of 10 |
| الإعدادات | Name, school, timetable, backup and restore |

## Data

Everything typed in the app stays in the browser of that device. Nothing is sent anywhere, and nothing personal is in this repository. Use "تحميل نسخة احتياطية" to back up or to move to another device.

## Choices made from the source documents

- **Timetable**: only the sessions written in red (5AE E).
- **Week numbers**: week 1 starts on Monday 7 September 2026; full holiday weeks are not counted.
- **Exam 1**: the note said "29, 30 November, 2 to 5 October". Set to 29, 30 October and 2 to 5 November 2026, which are all school days.
- **Exam 2**: the note said "31 December, 4 to 8 December". Set to 31 December 2026 and 4 to 8 January 2027.
- **Lunar holidays**: Aïd al-Fitr, Aïd al-Adha and 1 Moharram are estimates. Correct them in المواعيد once announced.
- **Unit 4**: its theme is written "عالم البحار والفضاء", the same as unit 5, exactly as in the source document.

## Files

- `js/data.js`: timetable, annual plan, exams, holidays
- `js/i18n.js`: Arabic and French texts
- `js/core.js`: storage and calendar rules
- `js/app.js`: screens
- `sw.js`: offline mode (raise the cache number when the file list changes)

No build step: open `index.html`, or publish with GitHub Pages (Settings, Pages, Deploy from a branch, `main`, `/root`).

Fonts: Aref Ruqaa and Readex Pro, SIL Open Font License (see `fonts/`).
