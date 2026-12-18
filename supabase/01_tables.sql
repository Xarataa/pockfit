-- Module 1: tables (from tech plan Step 2)
-- Run in Supabase SQL Editor, New query, Run.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('coach','client')),
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  client_id uuid references profiles(id) on delete set null,
  display_name text not null,
  invite_token text unique default encode(gen_random_bytes(16),'hex'),
  status text not null default 'invited' check (status in ('invited','active','paused','ended')),
  created_at timestamptz not null default now()
);

create table exercises (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid references profiles(id) on delete cascade,
  name text not null,
  muscle_group text,
  instructions text,
  video_path text,
  created_at timestamptz not null default now()
);

create table programs (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  is_template boolean not null default true,
  created_at timestamptz not null default now()
);

create table program_days (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs(id) on delete cascade,
  day_number int not null,
  name text not null
);

create table program_exercises (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references program_days(id) on delete cascade,
  exercise_id uuid not null references exercises(id),
  position int not null,
  sets int not null default 3,
  reps text not null default '10',
  notes text
);

create table assignments (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  program_id uuid not null references programs(id),
  start_date date not null default current_date
);

create table workout_logs (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references assignments(id) on delete cascade,
  day_id uuid not null references program_days(id),
  performed_on date not null default current_date,
  completed boolean not null default false
);

create table set_logs (
  id uuid primary key default gen_random_uuid(),
  workout_log_id uuid not null references workout_logs(id) on delete cascade,
  program_exercise_id uuid not null references program_exercises(id),
  set_number int not null,
  weight_kg numeric,
  reps int,
  done boolean not null default false
);

create table measurements (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg numeric,
  waist_cm numeric,
  chest_cm numeric,
  hips_cm numeric
);

create table progress_photos (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  storage_path text not null,
  taken_on date not null default current_date
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  sender_id uuid not null references profiles(id),
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

-- create the profile automatically when someone signs up
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, role, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'role','client'), coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();
