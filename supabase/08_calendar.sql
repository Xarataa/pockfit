-- Module Calendar 3: sessions + packs
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  client_row_id uuid references clients(id) on delete cascade,
  title text not null default 'Session',
  starts_at timestamptz not null,
  duration_min int not null default 60,
  status text not null default 'confirmed' check (status in ('open','confirmed','done','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists session_packs (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  client_row_id uuid not null references clients(id) on delete cascade,
  total int not null default 10,
  used int not null default 0,
  created_at timestamptz not null default now(),
  unique(client_row_id)
);

alter table sessions enable row level security;
alter table session_packs enable row level security;

drop policy if exists "access sessions" on sessions;
create policy "access sessions" on sessions for all
  using (coach_id = auth.uid() or exists (select 1 from clients c where c.id = sessions.client_row_id and c.client_id = auth.uid()))
  with check (coach_id = auth.uid());

drop policy if exists "access packs" on session_packs;
create policy "access packs" on session_packs for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id));
