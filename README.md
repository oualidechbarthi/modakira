# المذكرة اليومية

Daily notebook (cahier journal) for an Arabic teacher, 5th year of primary school, 2026/2027.
Arabic by default, with a button to switch to French. Works on phone and computer, and offline after the first visit.

## Pages

| Page | What it does |
| --- | --- |
| اليوم | Sessions of the day with the lesson filled in from the annual plan; objectives, attached documents, homework, "done", notes, printing |
| الأسبوع | The whole week, printing of the week, and the plan week number if lessons run early or late |
| التوزيع | Annual plan of 35 weeks, plus a table to enter lessons of the other subjects |
| المواعيد | The four exam periods and the holidays, all editable |
| التلاميذ | Pupil list, absences, marks out of 10 |
| التقارير | Choose any dates and click generate: a report built from the notebook, with the school logo, to print or save as PDF |
| الإعدادات | Name, school, timetable, backup and restore |

## Data

The app writes to the device first, so it works offline. When she is signed in, it also syncs with a PostgreSQL database on Supabase, so her phone and laptop show the same notebook.

- Structure: `database/schema.sql` (12 tables: profile, timetable, plan position, exam dates, holidays, other lessons, day notes, lesson entries, attached documents, pupils, absences, marks).
- Security: row level security on every table. An account can only read and write its own rows; visitors without an account get nothing.
- Conflicts: changes to different rows are merged. If the same row changed on two devices, the last device to sync wins.
- No personal data is in this repository.

### Connect the database

1. Create a project on supabase.com.
2. SQL Editor: paste `database/schema.sql` and click Run, then do the same with `database/003_lesson_files.sql` (attached documents).
3. Authentication: turn off new sign-ups, then Users > Add user > Create new user, with "Auto Confirm User" ticked.
4. Put the project URL and the **publishable** key in `js/config.js`. Never put a secret or service_role key there: the file is public.

Until step 4 is done, the app works on one device only.

## Choices made from the source documents

- **Timetable**: only the sessions written in red (5AE E).
- **Week numbers**: week 1 starts on Monday 7 September 2026; full holiday weeks are not counted.
- **Diagnostic assessment**: weeks 1 and 2, for all subjects. The source plan of Arabic has only week 1, so its lessons come one week later than in that document.
- **Exam 1**: the note said "29, 30 November, 2 to 5 October". Set to 29, 30 October and 2 to 5 November 2026, which are all school days.
- **Exam 2**: the note said "31 December, 4 to 8 December". Set to 31 December 2026 and 4 to 8 January 2027.
- **Lunar holidays**: Aïd al-Fitr, Aïd al-Adha and 1 Moharram are estimates. Correct them in المواعيد once announced.
- **Unit 4**: its theme is written "عالم البحار والفضاء", the same as unit 5, exactly as in the source document.

## Files

- `js/data.js`: timetable, annual plan, exams, holidays
- `js/i18n.js`: Arabic and French texts
- `js/core.js`: storage and calendar rules
- `js/sync.js`: login and synchronisation
- `js/config.js`: address of the database
- `js/files.js`: attached documents
- `js/reports.js`: reports
- `js/app.js`: screens
- `img/logo.png`: school logo (replace this file with a larger one of the same name to sharpen it everywhere)
- `js/vendor/`: supabase-js (MIT)
- `sw.js`: offline mode (raise the cache number when the file list changes)

No build step: open `index.html`, or publish with GitHub Pages (Settings, Pages, Deploy from a branch, `main`, `/root`).

Fonts: Aref Ruqaa and Readex Pro, SIL Open Font License (see `fonts/`).
