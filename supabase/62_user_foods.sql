-- Foods trainees type by hand go into the shared food database (Giorgi, 2026-11-05).
-- A trainee logs "Yogurt, 35 g, 40 kcal..."; their own log keeps 35 g as typed, and the food is
-- added for everyone per 100 g (40 / 35 x 100 = 114 kcal), marked "added by a user" until the
-- admin taps OK (or fixes / deletes it in Admin -> Foods -> Added by trainees).
--  * only trainees (role client) add; the numbers must make sense; no duplicate names;
--    at most 20 a day per person
--  * nobody sees who added a food (not even the admin; the helper table has no policies)
-- Needs 48. Run in a new query. Safe to run again.

alter table foods add column if not exists user_added boolean not null default false;

-- who added what, only for the daily limit (unreadable from the app: no policies)
create table if not exists food_submissions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id bigint references foods(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table food_submissions enable row level security;
create index if not exists food_submissions_user_day on food_submissions (user_id, created_at);

-- the admin may delete foods that trainees added (old food logs keep their own numbers)
drop policy if exists "admin deletes user foods" on foods;
create policy "admin deletes user foods" on foods for delete to authenticated using (is_admin() and user_added);

-- search now also says if a food was added by a user (for the small tag)
drop function if exists search_foods(text, int);
create or replace function search_foods(q text, max_rows int default 30)
returns table (id bigint, name_en text, name_ka text, kcal numeric, protein numeric, carbs numeric, fat numeric, user_added boolean)
language sql stable set search_path = public as $$
  with s as (select lower(trim(replace(replace(replace(q, '\', ''), '%', ''), '_', ''))) as w)
  select f.id, f.name_en, f.name_ka, f.kcal, f.protein, f.carbs, f.fat, f.user_added
  from foods f, s
  where not f.hidden and char_length(s.w) >= 1
    and (lower(f.name_en) like '%' || s.w || '%' or lower(f.name_ka) like '%' || s.w || '%')
  order by (lower(f.name_en) like s.w || '%' or lower(f.name_ka) like s.w || '%') desc, f.user_added, char_length(f.name_en), f.name_en
  limit least(greatest(max_rows, 1), 50);
$$;
revoke all on function search_foods(text, int) from public, anon;
grant execute on function search_foods(text, int) to authenticated;

-- a trainee's hand-typed food -> the database, per 100 g. Returns the new food id, or null when it
-- was not added (no grams, numbers that don't add up, already there, daily limit). Never an error:
-- the trainee's own log is already saved.
create or replace function add_user_food(food_name text, grams numeric, kcal numeric, protein numeric, carbs numeric, fat numeric)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  nm text := left(regexp_replace(trim(coalesce(food_name, '')), '\s+', ' ', 'g'), 120);
  k numeric; p numeric; c numeric; f numeric; calc numeric;
  georgian boolean;
  new_id bigint;
begin
  if auth.uid() is null then return null; end if;
  if (select role from profiles where id = auth.uid()) is distinct from 'client' then return null; end if;
  if char_length(nm) < 2 or nm !~ '[[:alpha:]]' then return null; end if;
  if grams is null or grams < 5 or grams > 5000 then return null; end if;
  if kcal is null or kcal <= 0 or coalesce(protein, -1) < 0 or coalesce(carbs, -1) < 0 or coalesce(fat, -1) < 0 then return null; end if;
  -- per 100 g
  k := round(kcal * 100 / grams); p := round(protein * 100 / grams, 1); c := round(carbs * 100 / grams, 1); f := round(fat * 100 / grams, 1);
  if k > 900 or p > 100 or c > 100 or f > 100 or p + c + f > 105 then return null; end if;
  -- the calories must roughly match the macros (4 / 4 / 9 kcal per gram)
  calc := p * 4 + c * 4 + f * 9;
  if abs(k - calc) > greatest(25, calc * 0.25) then return null; end if;
  -- already in the database (same name in either language)
  if exists (select 1 from foods x where lower(x.name_en) = lower(nm) or lower(x.name_ka) = lower(nm)) then return null; end if;
  -- at most 20 a day per person
  if (select count(*) from food_submissions s where s.user_id = auth.uid() and s.created_at > now() - interval '1 day') >= 20 then return null; end if;
  georgian := nm ~ '[ა-ჰ]';
  insert into foods (name_en, name_ka, kcal, protein, carbs, fat, user_added)
  values (nm, case when georgian then nm else '' end, k, p, c, f, true)
  returning id into new_id;
  insert into food_submissions (user_id, food_id) values (auth.uid(), new_id);
  return new_id;
end $$;
revoke all on function add_user_food(text, numeric, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function add_user_food(text, numeric, numeric, numeric, numeric, numeric) to authenticated;

notify pgrst, 'reload schema';
