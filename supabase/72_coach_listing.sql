-- 72: coach marketplace, part 1 (Update 3, switch 'marketplace'): the coach's listing and before & afters.
--  * coach_listings: "Show me in Find a coach" (off by default; needs an approved coach with a photo and a
--    bio), city, how they train (online / in person / both), specialties, languages, price as short text,
--    phone (shown to a client only after the coach accepts their request, part 3), one link.
--  * coach_results: before + after photo of any client (also from before OneCoach), a caption and an
--    optional name (empty = "Client"). The coach confirms once that they have the client's permission
--    (agreed in person). At most 12. Photos in the public bucket coach-results/<coach id>/...
-- Only the coach reads and changes their own rows here; clients see listings through functions in part 2.
-- Needs 16 (avatars, bio), 41 (coach_status) and 63. Run in a new query. Safe to run again.

-- 1. tables
create table if not exists coach_listings (
  coach_id uuid primary key references profiles(id) on delete cascade,
  listed boolean not null default false,
  city text check (city is null or char_length(city) <= 60),
  mode text check (mode is null or mode in ('online', 'in_person', 'both')),
  specialties text[] not null default '{}' check (cardinality(specialties) <= 8),
  languages text[] not null default '{}' check (cardinality(languages) <= 8),
  price text check (price is null or char_length(price) <= 80),
  phone text check (phone is null or char_length(phone) <= 30),
  link text check (link is null or char_length(link) <= 200),
  updated_at timestamptz not null default now()
);
alter table coach_listings enable row level security;

create table if not exists coach_results (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  before_path text not null,
  after_path text not null,
  caption text not null check (char_length(caption) between 1 and 80),
  client_name text check (client_name is null or char_length(client_name) <= 40),
  permission boolean not null check (permission),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists coach_results_coach on coach_results (coach_id, created_at desc);
alter table coach_results enable row level security;

-- 2. who can do what: a coach, only their own rows, only while the switch is on for them
create or replace function i_am_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'coach');
$$;
revoke all on function i_am_coach() from public, anon;
grant execute on function i_am_coach() to authenticated;

drop policy if exists "coach reads own listing" on coach_listings;
create policy "coach reads own listing" on coach_listings for select to authenticated
  using (coach_id = auth.uid());
drop policy if exists "coach adds own listing" on coach_listings;
create policy "coach adds own listing" on coach_listings for insert to authenticated
  with check (coach_id = auth.uid() and i_am_coach() and is_feature_on('marketplace'));
drop policy if exists "coach changes own listing" on coach_listings;
create policy "coach changes own listing" on coach_listings for update to authenticated
  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and i_am_coach() and is_feature_on('marketplace'));

drop policy if exists "coach reads own results" on coach_results;
create policy "coach reads own results" on coach_results for select to authenticated
  using (coach_id = auth.uid());
drop policy if exists "coach adds own results" on coach_results;
create policy "coach adds own results" on coach_results for insert to authenticated
  with check (coach_id = auth.uid() and i_am_coach() and is_feature_on('marketplace')
              and split_part(before_path, '/', 1) = auth.uid()::text and split_part(after_path, '/', 1) = auth.uid()::text);
drop policy if exists "coach changes own results" on coach_results;
create policy "coach changes own results" on coach_results for update to authenticated
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
drop policy if exists "coach removes own results" on coach_results;
create policy "coach removes own results" on coach_results for delete to authenticated
  using (coach_id = auth.uid());

-- 3. rules the policies can't say
-- "Show me" only for an approved coach with a photo and a bio
create or replace function check_listing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.listed and not exists (
    select 1 from profiles p where p.id = new.coach_id and p.role = 'coach'
      and p.avatar_path is not null and coalesce(trim(p.bio), '') <> '' and coalesce(p.coach_status, 'approved') = 'approved'
  ) then
    raise exception 'Add a profile photo and a bio first.';
  end if;
  return new;
end $$;
drop trigger if exists coach_listings_check on coach_listings;
create trigger coach_listings_check before insert or update on coach_listings
for each row execute function check_listing();

-- at most 12 results; photos and "hidden" (admin) can't be changed from the app, only caption and name.
-- (Not security definer: it must see who is asking. The coach's own rows are visible to the count.)
create or replace function check_result() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from coach_results where coach_id = new.coach_id) >= 12 then
      raise exception 'You can show up to 12 before & afters. Remove one first.';
    end if;
    new.hidden := false;
  elsif current_user in ('authenticated', 'anon') then
    new.before_path := old.before_path;
    new.after_path := old.after_path;
    new.hidden := old.hidden;
    new.coach_id := old.coach_id;
    new.permission := old.permission;
  end if;
  return new;
end $$;
drop trigger if exists coach_results_check on coach_results;
create trigger coach_results_check before insert or update on coach_results
for each row execute function check_result();

-- 4. photo storage: public (they are made to be shown), max 1 MB, images; each coach writes only to
--    their own folder. The app shrinks photos before upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coach-results', 'coach-results', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "upload own results" on storage.objects;
create policy "upload own results" on storage.objects for insert to authenticated
  with check (bucket_id = 'coach-results' and (storage.foldername(name))[1] = auth.uid()::text and public.i_am_coach());
drop policy if exists "see own results files" on storage.objects;
create policy "see own results files" on storage.objects for select to authenticated
  using (bucket_id = 'coach-results' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "delete own results" on storage.objects;
create policy "delete own results" on storage.objects for delete to authenticated
  using (bucket_id = 'coach-results' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
