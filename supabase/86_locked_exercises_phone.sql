-- Two changes (Giorgi, 2026-11-13):
--   1. A LOCKED coach (85) can still EDIT and DELETE their own exercises and their exercise videos (their own
--      material). Adding new exercises stays closed, and programs stay look-only.
--   2. A coach's PHONE NUMBER is required when signing up (and on the waiting screen). It is kept with the
--      sign-up answers (coach_applications.phone) and the admin sees it in New coaches / Coaches.
-- Needs 41, 43 and 85. Run in a new query. Safe to run again.

-- 1a. exercises: the locked-coach rules for changing and deleting are removed (adding stays blocked);
--     the normal rules still allow only the coach's own exercises
drop policy if exists "locked coach: no changing" on exercises;
drop policy if exists "locked coach: no deleting" on exercises;

-- 1b. exercise videos: a locked coach can upload (to replace a video), change and delete files in the
--     videos folder too; the normal rules still allow only their own folder
drop policy if exists "locked coach: files add" on storage.objects;
drop policy if exists "locked coach: files change" on storage.objects;
drop policy if exists "locked coach: files delete" on storage.objects;
create policy "locked coach: files add" on storage.objects as restrictive for insert to authenticated
  with check ((select not public.i_am_locked()) or bucket_id in ('avatars', 'exercise-videos'));
create policy "locked coach: files change" on storage.objects as restrictive for update to authenticated
  using ((select not public.i_am_locked()) or bucket_id in ('avatars', 'exercise-videos'))
  with check ((select not public.i_am_locked()) or bucket_id in ('avatars', 'exercise-videos'));
create policy "locked coach: files delete" on storage.objects as restrictive for delete to authenticated
  using ((select not public.i_am_locked()) or bucket_id in ('avatars', 'exercise-videos'));

-- 1c. the video upload rule (41) asked is_approved_coach(), which is false for a locked coach (85);
--     now it asks only "approved and not blocked", so a locked coach can replace a video
drop policy if exists "coach upload own videos" on storage.objects;
create policy "coach upload own videos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'exercise-videos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'coach' and p.coach_status = 'approved' and not p.blocked)
);

-- 2a. the phone number
alter table coach_applications add column if not exists phone text check (phone is null or char_length(phone) <= 30);

-- 2b. sign-up (41): also keeps the phone number (cleaned; a strange value never makes the sign-up fail)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(m->>'role', 'client');
begin
  insert into profiles (id, role, full_name, coach_status)
  values (new.id, r, coalesce(m->>'full_name', ''), case when r = 'coach' then 'pending' else 'approved' end);
  if r = 'coach' then
    insert into coach_applications (user_id, experience, has_certificate, certificate, social_link, phone)
    values (
      new.id,
      case when m->>'experience' in ('lt1', '1-3', '3-5', '5+') then m->>'experience' end,
      case when m->>'has_certificate' in ('true', 'false') then (m->>'has_certificate')::boolean end,
      nullif(left(trim(coalesce(m->>'certificate', '')), 200), ''),
      nullif(left(trim(coalesce(m->>'social_link', '')), 300), ''),
      nullif(left(regexp_replace(coalesce(m->>'phone', ''), '[^0-9+ ]', '', 'g'), 30), '')
    );
  end if;
  return new;
end $$;

-- 2c. the waiting screen's questions (85) now need the phone number too
drop function if exists submit_coach_application(text, boolean, text, text);
create or replace function submit_coach_application(experience text, has_certificate boolean, certificate text, social_link text, phone text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  ph text := left(regexp_replace(coalesce(phone, ''), '[^0-9+ ]', '', 'g'), 30);
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'coach') then raise exception 'Coaches only.'; end if;
  if experience is null or experience not in ('lt1', '1-3', '3-5', '5+') then raise exception 'Choose your experience.'; end if;
  if has_certificate is null then raise exception 'Answer the certificate question.'; end if;
  if char_length(trim(coalesce(social_link, ''))) < 4 then raise exception 'Add your Instagram, Facebook or website link.'; end if;
  if char_length(regexp_replace(ph, '[^0-9]', '', 'g')) < 9 then raise exception 'Add your phone number.'; end if;
  insert into coach_applications as a (user_id, experience, has_certificate, certificate, social_link, phone, updated_at)
  values (auth.uid(), experience, has_certificate, nullif(left(trim(coalesce(certificate, '')), 200), ''),
          nullif(left(trim(coalesce(social_link, '')), 300), ''), ph, now())
  on conflict (user_id) do update set experience = excluded.experience, has_certificate = excluded.has_certificate,
    certificate = excluded.certificate, social_link = excluded.social_link, phone = excluded.phone, updated_at = now();
end $$;
revoke all on function submit_coach_application(text, boolean, text, text, text) from public, anon;
grant execute on function submit_coach_application(text, boolean, text, text, text) to authenticated;

-- 2d. admin: the coaches list (43) also shows the phone number
drop function if exists admin_coaches(text);
create function admin_coaches(status_filter text default null)
returns table (id uuid, full_name text, email text, coach_status text, created_at timestamptz, clients int,
  experience text, has_certificate boolean, certificate text, social_link text,
  last_sign_in_at timestamptz, invited int, programs int, workouts_7d int, blocked boolean, phone text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.full_name, u.email::text, p.coach_status, p.created_at,
      (select count(*) from clients c where c.coach_id = p.id and c.status in ('active', 'paused'))::int,
      a.experience, a.has_certificate, a.certificate, a.social_link,
      u.last_sign_in_at,
      (select count(*) from clients c where c.coach_id = p.id and c.status = 'invited')::int,
      (select count(*) from programs g where g.coach_id = p.id and not g.archived)::int,
      (select count(*) from workout_logs wl
         join assignments s on s.id = wl.assignment_id
         join clients c on c.id = s.client_row_id
       where c.coach_id = p.id and wl.completed
         and wl.performed_on >= (now() at time zone 'Asia/Tbilisi')::date - 6)::int,
      p.blocked,
      a.phone
    from profiles p join auth.users u on u.id = p.id
    left join coach_applications a on a.user_id = p.id
    where p.role = 'coach' and (status_filter is null or p.coach_status = status_filter)
    order by p.created_at desc;
end $$;
revoke all on function admin_coaches(text) from public, anon;
grant execute on function admin_coaches(text) to authenticated;

notify pgrst, 'reload schema';
