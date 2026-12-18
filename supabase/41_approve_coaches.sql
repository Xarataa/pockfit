-- Admin panel, step 2: approve new coaches (Giorgi, 2026-11-01).
-- Fixes old bug 1 "anyone can sign up as a coach". New coach sign-ups start as 'pending' and answer a
-- few questions (experience, certificate, social link) that the admin reads before approving. Existing
-- coaches stay 'approved'. A pending or rejected coach can't add clients, programs, exercises or
-- videos: the database refuses, not only the app. Only the admin (40_admin_access.sql) changes it.
-- Needs 40. Run in a new query. Safe to run again.

alter table profiles add column if not exists coach_status text not null default 'approved';
alter table profiles drop constraint if exists profiles_coach_status_check;
alter table profiles add constraint profiles_coach_status_check check (coach_status in ('pending', 'approved', 'rejected'));

-- a new coach's answers, for the admin. The coach reads their own; writes go through the functions below.
create table if not exists coach_applications (
  user_id uuid primary key references auth.users on delete cascade,
  experience text check (experience is null or experience in ('lt1', '1-3', '3-5', '5+')),
  has_certificate boolean,
  certificate text check (certificate is null or char_length(certificate) <= 200),
  social_link text check (social_link is null or char_length(social_link) <= 300),
  updated_at timestamptz not null default now()
);
alter table coach_applications enable row level security;
drop policy if exists "coach reads own application" on coach_applications;
create policy "coach reads own application" on coach_applications for select using (user_id = auth.uid());

-- new sign-ups: coaches wait for approval (their answers come with the sign-up), clients don't need it.
-- Answers are cleaned here, so a strange value can never make the sign-up itself fail.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(m->>'role', 'client');
begin
  insert into profiles (id, role, full_name, coach_status)
  values (new.id, r, coalesce(m->>'full_name', ''), case when r = 'coach' then 'pending' else 'approved' end);
  if r = 'coach' then
    insert into coach_applications (user_id, experience, has_certificate, certificate, social_link)
    values (
      new.id,
      case when m->>'experience' in ('lt1', '1-3', '3-5', '5+') then m->>'experience' end,
      case when m->>'has_certificate' in ('true', 'false') then (m->>'has_certificate')::boolean end,
      nullif(left(trim(coalesce(m->>'certificate', '')), 200), ''),
      nullif(left(trim(coalesce(m->>'social_link', '')), 300), '')
    );
  end if;
  return new;
end $$;

-- a waiting coach answers (or changes) the questions from the waiting screen
create or replace function submit_coach_application(experience text, has_certificate boolean, certificate text, social_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'coach') then raise exception 'Coaches only.'; end if;
  if experience is null or experience not in ('lt1', '1-3', '3-5', '5+') then raise exception 'Choose your experience.'; end if;
  if has_certificate is null then raise exception 'Answer the certificate question.'; end if;
  insert into coach_applications as a (user_id, experience, has_certificate, certificate, social_link, updated_at)
  values (auth.uid(), experience, has_certificate, nullif(left(trim(coalesce(certificate, '')), 200), ''), nullif(left(trim(coalesce(social_link, '')), 300), ''), now())
  on conflict (user_id) do update set experience = excluded.experience, has_certificate = excluded.has_certificate,
    certificate = excluded.certificate, social_link = excluded.social_link, updated_at = now();
end $$;
revoke all on function submit_coach_application(text, boolean, text, text) from public, anon;
grant execute on function submit_coach_application(text, boolean, text, text) to authenticated;

-- role and approval can't be changed from the app; only the admin can approve
create or replace function keep_role() returns trigger
language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'Role cannot be changed from the app.';
  end if;
  if new.coach_status is distinct from old.coach_status and auth.uid() is not null and not is_admin() then
    raise exception 'Only the admin can approve coaches.';
  end if;
  return new;
end $$;

create or replace function is_approved_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'coach' and coach_status = 'approved');
$$;
revoke all on function is_approved_coach() from public, anon;
grant execute on function is_approved_coach() to authenticated;

-- a coach who is not approved can't create clients, programs or exercises
create or replace function require_approved_coach() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not is_approved_coach() then
    raise exception 'Your coach account is waiting for approval.';
  end if;
  return new;
end $$;

drop trigger if exists clients_need_approved_coach on clients;
create trigger clients_need_approved_coach before insert on clients
for each row execute function require_approved_coach();
drop trigger if exists programs_need_approved_coach on programs;
create trigger programs_need_approved_coach before insert on programs
for each row execute function require_approved_coach();
drop trigger if exists exercises_need_approved_coach on exercises;
create trigger exercises_need_approved_coach before insert on exercises
for each row execute function require_approved_coach();

-- videos: only approved coaches upload
drop policy if exists "coach upload own videos" on storage.objects;
create policy "coach upload own videos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'exercise-videos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and is_approved_coach()
);

-- admin: coaches with their email and answers (newest first); status_filter: 'pending', 'approved', 'rejected' or null for all
create or replace function admin_coaches(status_filter text default null)
returns table (id uuid, full_name text, email text, coach_status text, created_at timestamptz, clients int,
  experience text, has_certificate boolean, certificate text, social_link text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.full_name, u.email::text, p.coach_status, p.created_at,
      (select count(*) from clients c where c.coach_id = p.id and c.status <> 'ended')::int,
      a.experience, a.has_certificate, a.certificate, a.social_link
    from profiles p join auth.users u on u.id = p.id
    left join coach_applications a on a.user_id = p.id
    where p.role = 'coach' and (status_filter is null or p.coach_status = status_filter)
    order by p.created_at desc;
end $$;
revoke all on function admin_coaches(text) from public, anon;
grant execute on function admin_coaches(text) to authenticated;

-- admin: approve or reject a coach
create or replace function admin_set_coach_status(coach uuid, status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if status not in ('pending', 'approved', 'rejected') then raise exception 'Unknown status.'; end if;
  update profiles set coach_status = status where id = coach and role = 'coach';
end $$;
revoke all on function admin_set_coach_status(uuid, text) from public, anon;
grant execute on function admin_set_coach_status(uuid, text) to authenticated;

notify pgrst, 'reload schema';
