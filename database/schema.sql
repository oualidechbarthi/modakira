-- ============================================================
-- المذكرة اليومية — database structure (PostgreSQL / Supabase)
-- Run once: Supabase > SQL Editor > paste everything > Run.
-- Safe to run again: it does not delete data.
--
-- auth.users ─┬─ profiles            who she is, school, class
--             ├─ timetable_sessions  weekly timetable
--             ├─ plan_anchors        "on this Monday we are at plan week N"
--             ├─ exam_dates          days of the 4 exam periods
--             ├─ holidays            school holidays
--             ├─ other_lessons       lessons typed for the other subjects
--             ├─ day_notes           one note per day
--             ├─ lesson_entries      title, objectives, steps, homework, done
--             └─ pupils ─┬─ absences
--                        └─ marks
-- ============================================================
begin;

create table if not exists public.profiles (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  teacher     text not null default '',
  school      text not null default '',
  level       text not null default '',
  school_year text not null default '',
  updated_at  timestamptz not null default now()
);

create table if not exists public.timetable_sessions (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id  text not null check (session_id ~ '^[A-Za-z0-9_-]+$'),
  weekday     smallint not null check (weekday between 1 and 5),   -- 1 = Monday
  starts_at   time not null,
  ends_at     time not null,
  subject_1   text not null check (subject_1 ~ '^[a-z]+$'),
  subject_2   text check (subject_2 ~ '^[a-z]+$'),
  updated_at  timestamptz not null default now(),
  primary key (user_id, session_id)
);

create table if not exists public.plan_anchors (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  monday      date not null,
  plan_week   smallint not null check (plan_week between 1 and 35),
  updated_at  timestamptz not null default now(),
  primary key (user_id, monday)
);

create table if not exists public.exam_dates (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_no     smallint not null check (exam_no between 1 and 4),
  exam_date   date not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, exam_no, exam_date)
);

create table if not exists public.holidays (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  holiday_id  text not null check (holiday_id ~ '^[A-Za-z0-9_-]+$'),
  name_ar     text not null,
  name_fr     text not null,
  starts_on   date not null,
  ends_on     date not null,
  estimated   boolean not null default false,                       -- lunar date not announced yet
  hijri       text,
  updated_at  timestamptz not null default now(),
  primary key (user_id, holiday_id),
  check (ends_on >= starts_on)
);

create table if not exists public.other_lessons (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_week   smallint not null check (plan_week between 1 and 35),
  subject     text not null check (subject ~ '^[a-z]+$'),
  title       text not null,
  updated_at  timestamptz not null default now(),
  slot        smallint not null default 1 check (slot between 1 and 20), -- 1st, 2nd... session of the subject that week
  primary key (user_id, plan_week, subject, slot)
);

create table if not exists public.day_notes (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null,
  note        text not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);

-- session_id is not a foreign key on purpose: past lessons stay when a session leaves the timetable.
create table if not exists public.lesson_entries (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null,
  session_id  text not null check (session_id ~ '^[A-Za-z0-9_-]+$'),
  activity    smallint not null check (activity in (0, 1)),         -- first or second activity
  title       text,                                                 -- null = title of the annual plan
  objectives  text,
  steps       text,
  homework    text,
  done        boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, day, session_id, activity)
);

create table if not exists public.pupils (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pupil_id    text not null check (pupil_id ~ '^[A-Za-z0-9_-]+$'),
  full_name   text not null,
  position    integer not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, pupil_id)
);

create table if not exists public.absences (
  user_id     uuid not null default auth.uid(),
  day         date not null,
  pupil_id    text not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, day, pupil_id),
  foreign key (user_id, pupil_id) references public.pupils (user_id, pupil_id) on delete cascade
);

create table if not exists public.marks (
  user_id     uuid not null default auth.uid(),
  exam_no     smallint not null check (exam_no between 1 and 4),
  pupil_id    text not null,
  subject     text not null check (subject in ('ar', 'is', 'so')),  -- Arabic, Islamic ed., social sciences
  mark        double precision not null check (mark between 0 and 10),
  updated_at  timestamptz not null default now(),
  primary key (user_id, exam_no, pupil_id, subject),
  foreign key (user_id, pupil_id) references public.pupils (user_id, pupil_id) on delete cascade
);

-- keep updated_at correct
create or replace function public.modakira_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- security: each signed-in account reads and writes only its own rows; visitors get nothing
do $$
declare t text;
begin
  foreach t in array array['profiles','timetable_sessions','plan_anchors','exam_dates','holidays',
    'other_lessons','day_notes','lesson_entries','pupils','absences','marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I
                    for each row execute function public.modakira_touch()', t);
  end loop;
end $$;

commit;
