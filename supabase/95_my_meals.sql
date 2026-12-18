-- "My meals" (Giorgi OK'd the mock-up 2026-11-13, https://claude.ai/artifact/FFtw5ePdPhShiymUfLesRC):
-- a trainee saves the foods of a meal under a name ("Chicken & eggs") and logs them all again with one tap.
-- Each saved meal belongs to the PERSON (owner_id), like habits (80), so it stays when coaching starts or ends.
--   items = a list of foods: [{ "name": "Egg yolk", "grams": 100, "kcal": 322, "protein_g": 16, "carbs_g": 4, "fat_g": 27 }]
--   1-20 foods per meal, at most 30 saved meals per person. Only the owner reads, saves, renames or deletes them.
-- (Logging several foods at once needs nothing new: the app saves them in one go into food_logs.)
-- Run in a new query. Safe to run again.

create table if not exists my_meals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  created_at timestamptz not null default now()
);
create index if not exists my_meals_owner on my_meals (owner_id, created_at desc);
alter table my_meals enable row level security;

drop policy if exists "own meals" on my_meals;
create policy "own meals" on my_meals for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- at most 30 saved meals per person
create or replace function my_meals_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from my_meals where owner_id = new.owner_id) >= 30 then
    raise exception 'You can save up to 30 meals. Delete one first.';
  end if;
  return new;
end $$;
drop trigger if exists my_meals_limit on my_meals;
create trigger my_meals_limit before insert on my_meals for each row execute function my_meals_limit();

notify pgrst, 'reload schema';
