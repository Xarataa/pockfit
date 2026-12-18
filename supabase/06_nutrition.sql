-- Module Nutrition 1: targets + diary
-- Run in Supabase SQL Editor.

create table if not exists nutrition_targets (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  kcal int not null default 2100,
  protein_g int not null default 150,
  carbs_g int not null default 210,
  fat_g int not null default 65,
  coach_note text,
  updated_at timestamptz not null default now(),
  unique(client_row_id)
);

create table if not exists food_logs (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  logged_on date not null default current_date,
  meal text not null default 'snack' check (meal in ('breakfast','lunch','snack','dinner')),
  name text not null,
  kcal int not null default 0,
  protein_g int not null default 0,
  carbs_g int not null default 0,
  fat_g int not null default 0,
  created_at timestamptz not null default now()
);

alter table nutrition_targets enable row level security;
alter table food_logs enable row level security;

drop policy if exists "access targets" on nutrition_targets;
create policy "access targets" on nutrition_targets for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id));

drop policy if exists "access food logs" on food_logs;
create policy "access food logs" on food_logs for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id));
