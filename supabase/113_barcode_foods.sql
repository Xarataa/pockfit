-- Barcode scanner (Giorgi, 2026-11-22; mock-up https://claude.ai/artifact/WP9gimPdRT1Ak7Y27xQEPd).
-- A trainee scans a product nobody knows yet (not in our foods, not in Open Food Facts) and types
-- its name + per-100 g numbers from the label. It goes into the shared foods table WITH the barcode,
-- so the next person who scans it finds it at once. Same rules as hand-typed foods (62):
--   * only trainees (role client); numbers must make sense (4 / 4 / 9 kcal per gram, within 25 %)
--   * marked "added by a user" until the admin taps OK in Admin -> Foods -> Added by trainees
--   * at most 20 a day per person; nobody sees who added it (food_submissions has no policies)
-- If the barcode is already known (someone added it a second earlier), that food's id is returned.
-- Returns the food id, or null when not added. Never an error: the trainee can log the food anyway.
-- Needs 48 + 62. Run in a new query. Safe to run again.

create or replace function add_barcode_food(code text, food_name text, kcal numeric, protein numeric, carbs numeric, fat numeric)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  bc text := regexp_replace(coalesce(code, ''), '\D', '', 'g');
  nm text := left(regexp_replace(trim(coalesce(food_name, '')), '\s+', ' ', 'g'), 120);
  k numeric := round(kcal);
  p numeric := round(protein, 1);
  c numeric := round(carbs, 1);
  f numeric := round(fat, 1);
  calc numeric;
  new_id bigint;
begin
  if auth.uid() is null then return null; end if;
  if (select role from profiles where id = auth.uid()) is distinct from 'client' then return null; end if;
  if bc !~ '^[0-9]{6,14}$' then return null; end if;
  -- already known: give that one back
  select x.id into new_id from foods x where x.barcode = bc;
  if new_id is not null then return new_id; end if;
  if char_length(nm) < 2 or nm !~ '[[:alpha:]]' then return null; end if;
  if k is null or k <= 0 or k > 900 or coalesce(p, -1) < 0 or coalesce(c, -1) < 0 or coalesce(f, -1) < 0 then return null; end if;
  if p > 100 or c > 100 or f > 100 or p + c + f > 105 then return null; end if;
  calc := p * 4 + c * 4 + f * 9;
  if abs(k - calc) > greatest(25, calc * 0.25) then return null; end if;
  if (select count(*) from food_submissions s where s.user_id = auth.uid() and s.created_at > now() - interval '1 day') >= 20 then return null; end if;
  insert into foods (name_en, name_ka, kcal, protein, carbs, fat, barcode, user_added)
  values (nm, case when nm ~ '[ა-ჰ]' then nm else '' end, k, p, c, f, bc, true)
  on conflict (barcode) do nothing
  returning id into new_id;
  if new_id is null then
    select x.id into new_id from foods x where x.barcode = bc;
    return new_id;
  end if;
  insert into food_submissions (user_id, food_id) values (auth.uid(), new_id);
  return new_id;
end $$;
revoke all on function add_barcode_food(text, text, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function add_barcode_food(text, text, numeric, numeric, numeric, numeric) to authenticated;

notify pgrst, 'reload schema';
