-- The plan now has 35 weeks (two diagnostic weeks). Only for databases created before this file.
alter table public.plan_anchors drop constraint plan_anchors_plan_week_check, add constraint plan_anchors_plan_week_check check (plan_week between 1 and 35);
alter table public.other_lessons drop constraint other_lessons_plan_week_check, add constraint other_lessons_plan_week_check check (plan_week between 1 and 35);
