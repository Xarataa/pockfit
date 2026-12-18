-- Module Automations 2: welcome + nudges
create table if not exists automation_settings (
  coach_id uuid primary key references profiles(id) on delete cascade,
  welcome_on boolean not null default true,
  welcome_text text not null default 'Hi, welcome! Your first week is ready under Today. Tell me about any aches before you start.',
  reminder_on boolean not null default true,
  inactive_days int not null default 5,
  updated_at timestamptz not null default now()
);

alter table automation_settings enable row level security;

drop policy if exists "coach owns settings" on automation_settings;
create policy "coach owns settings" on automation_settings for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
