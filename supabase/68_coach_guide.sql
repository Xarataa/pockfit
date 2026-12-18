-- Update 1, module "First-time guide for coaches" (Giorgi, 2026-11-07; docs section 11). Behind the switch
-- 'coach_guide' (63). The 4 steps tick themselves from the coach's own data (no table needed); this only
-- remembers when the coach closed the guide (× or after "You're all set"), on any phone.
-- Coaches who signed up before this update never see it (they already know the app).
-- Needs 01. Run in a new query. Safe to run again (the date below is fixed).

alter table profiles add column if not exists guide_closed_at timestamptz;

update profiles p set guide_closed_at = now()
from auth.users u
where u.id = p.id and p.role = 'coach' and p.guide_closed_at is null
  and u.created_at < '2026-11-08 00:00:00+04';

notify pgrst, 'reload schema';
