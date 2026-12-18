-- 130: Program shop fix (Giorgi 2026-11-27). A "different each week" shop program with fewer built weeks than its
-- page says (e.g. only week 1 built, page says 9 weeks) ended after the built weeks. Now the built weeks repeat
-- until the page's weeks are covered: 1 built week + 9 weeks = 9 rounds; 4 built weeks + 8 weeks = 2 rounds.
-- "Same every week" stays: workout days × weeks. Needs 129. Run once in Supabase (Coach-app-EU) → SQL Editor.
-- Safe to run again.

create or replace function shop_workouts_needed(prog uuid, weeks int) returns int
language sql stable security definer set search_path = public as $$
  select (
    count(*) filter (where not d.rest and exists (select 1 from program_exercises e where e.day_id = d.id and not e.hidden))
    * case when p.weekly
        then ceil(greatest(1, weeks)::numeric / greatest(1, coalesce(max(d.week), 1)))::int
        else greatest(1, weeks) end
  )::int
  from programs p
  join program_days d on d.program_id = p.id
  where p.id = prog
  group by p.weekly;
$$;
revoke all on function shop_workouts_needed(uuid, int) from public, anon, authenticated;

notify pgrst, 'reload schema';
