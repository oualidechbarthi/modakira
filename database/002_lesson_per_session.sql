-- Several lessons of the same subject in one week: slot = 1st, 2nd, 3rd... session of that subject.
-- Existing titles become slot 1. Nothing is deleted. Only for databases created before this file.
alter table public.other_lessons add column if not exists slot smallint not null default 1 check (slot between 1 and 20);
alter table public.other_lessons drop constraint other_lessons_pkey;
alter table public.other_lessons add primary key (user_id, plan_week, subject, slot);
