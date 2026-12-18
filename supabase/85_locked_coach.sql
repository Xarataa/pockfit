-- Billing: the database lock for a LOCKED coach (trial or paid time ended; docs/BILLING_PLAN.md section 3).
-- Until now only the app's screen locked (BillingGate); the database still answered a locked coach's
-- requests. Now the database itself refuses them too (security review, 2026-11-13):
--   1. i_am_locked(): true only for a coach whose billing is on and whose state is 'locked'. Trainees,
--      the admin, free-forever coaches (no subscription row) and coaches with billing off: always false.
--   2. Every app table with row security gets extra RESTRICTIVE rules. They do nothing for anyone else and only
--      narrow the rules that already exist. For a locked coach (Giorgi, 2026-11-13):
--        * the LIBRARY (programs, days, exercises) and the coach page (listing, before & afters) can still be
--          opened and read, but nothing can be added, changed or deleted;
--        * their PROFILE (profiles: name, photo, bio) stays open and editable, and so do push_subscriptions
--          (Log out removes the phone); subscriptions and features are read through billing functions;
--        * everything else (clients, chats, calendar, food, progress...) can't be read or changed.
--      Stored files: exercise videos and profile photos can be opened, profile photos changed; nothing else.
--   3. is_approved_coach() (used when adding clients, programs, exercises, videos) is false for a locked coach.
--   4. Custom nudges of a locked coach pause (they are not sent until the coach is back).
-- Trainees are not touched: they keep logging, see their program and can write in chat.
-- Paying, a code or free time from the admin unlocks everything again at once, exactly as it was.
-- A NEW table made later needs the same rule: run the loop at step 2 again (safe to run again).
--   5. Coach sign-up: the social media link (Instagram, Facebook or website) is now required (Giorgi, 2026-11-13)
--      when a waiting coach sends the questions; the sign-up page checks it too.
-- Needs 41, 82 and 84. Run in a new query. Safe to run again.

-- 1. who is locked
create or replace function coach_locked(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from subscriptions s where s.coach_id = uid)
     and coalesce((select a.state from coach_access(uid) a) = 'locked', false);
$$;
revoke all on function coach_locked(uuid) from public, anon, authenticated;

create or replace function i_am_locked() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and coach_locked(auth.uid());
$$;
revoke all on function i_am_locked() from public, anon;
grant execute on function i_am_locked() to authenticated;

-- 2. restrictive rules on every app table (asked once per request, not per row)
do $$
declare
  t record;
  ok text := '(select not i_am_locked())';
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('profiles', 'push_subscriptions', 'subscriptions', 'features')
  loop
    execute format('drop policy if exists "locked coach stops here" on public.%I', t.relname);
    execute format('drop policy if exists "locked coach: no adding" on public.%I', t.relname);
    execute format('drop policy if exists "locked coach: no changing" on public.%I', t.relname);
    execute format('drop policy if exists "locked coach: no deleting" on public.%I', t.relname);
    if t.relname = 'exercises' then
      -- own exercises: no new ones, but editing and deleting stay open (86, Giorgi 2026-11-13)
      execute format('create policy "locked coach: no adding" on public.%I as restrictive for insert to authenticated with check (%s)', t.relname, ok);
    elsif t.relname in ('programs', 'program_days', 'program_exercises', 'coach_listings', 'coach_results') then
      -- library and coach page: read-only
      execute format('create policy "locked coach: no adding" on public.%I as restrictive for insert to authenticated with check (%s)', t.relname, ok);
      execute format('create policy "locked coach: no changing" on public.%I as restrictive for update to authenticated using (%s) with check (%s)', t.relname, ok, ok);
      execute format('create policy "locked coach: no deleting" on public.%I as restrictive for delete to authenticated using (%s)', t.relname, ok);
    else
      execute format('create policy "locked coach stops here" on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t.relname, ok, ok);
    end if;
  end loop;
end $$;

-- stored files: a locked coach can open exercise videos and profile photos and change their own profile photo
drop policy if exists "locked coach stops here" on storage.objects;
drop policy if exists "locked coach: files read" on storage.objects;
drop policy if exists "locked coach: files add" on storage.objects;
drop policy if exists "locked coach: files change" on storage.objects;
drop policy if exists "locked coach: files delete" on storage.objects;
create policy "locked coach: files read" on storage.objects as restrictive for select to authenticated
  using ((select not public.i_am_locked()) or bucket_id in ('exercise-videos', 'avatars'));
create policy "locked coach: files add" on storage.objects as restrictive for insert to authenticated
  with check ((select not public.i_am_locked()) or bucket_id = 'avatars');
create policy "locked coach: files change" on storage.objects as restrictive for update to authenticated
  using ((select not public.i_am_locked()) or bucket_id = 'avatars') with check ((select not public.i_am_locked()) or bucket_id = 'avatars');
create policy "locked coach: files delete" on storage.objects as restrictive for delete to authenticated
  using ((select not public.i_am_locked()) or bucket_id = 'avatars');

-- 3. adding clients, programs, exercises and videos also needs a coach who is not locked
create or replace function is_approved_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'coach' and coach_status = 'approved' and not blocked)
     and not coach_locked(auth.uid());
$$;

-- (fixed by 92: a trainee's own row, Start working together and the admin's starter exercises stay allowed)
create or replace function require_approved_coach() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'clients' then
    -- a trainee's own "no coach" row (52)
    if new.coach_id is null then return new; end if;
    -- the coach of the new client row must be approved, not blocked and not locked
    if not coach_is_approved(new.coach_id) or coach_locked(new.coach_id) then
      raise exception 'This coach account is not active (waiting for approval, blocked, or the plan has ended).';
    end if;
    return new;
  end if;
  -- programs and exercises: the coach making them (the admin makes starter exercises)
  if auth.uid() is not null and not is_admin() and (not is_approved_coach()) then
    raise exception 'Your coach account is not active (waiting for approval, blocked, or your plan has ended).';
  end if;
  return new;
end $$;

-- 4. custom nudges (34): a locked coach's nudges are skipped until the coach is back
create or replace function claim_due_nudges()
returns table (msg_id uuid, chat_id uuid, from_coach uuid, to_client uuid, msg_body text)
language plpgsql security definer set search_path = public as $$
declare
  now_local timestamp := now() at time zone 'Asia/Tbilisi';
  today date := now_local::date;
  tnow time := now_local::time;
  dow int := extract(isodow from now_local);
  n record;
begin
  -- one-time nudges whose day passed: switch off
  update nudges set active = false where active and once_on is not null and once_on < today;

  for n in
    update nudges set last_sent_on = today, active = (once_on is null)
    where active
      and last_sent_on is distinct from today
      and tnow >= send_time and tnow - send_time < interval '30 minutes'
      and (once_on = today or (once_on is null and dow = any(days)))
      and not coach_locked(nudges.coach_id)
    returning nudges.coach_id, nudges.client_row_id, nudges.body
  loop
    return query
    with ins as (
      insert into messages (client_row_id, sender_id, body)
      select c.id, n.coach_id, n.body
      from clients c
      where c.coach_id = n.coach_id and c.status = 'active' and c.client_id is not null
        and (n.client_row_id is null or c.id = n.client_row_id)
      returning messages.id, messages.client_row_id
    )
    select ins.id, ins.client_row_id, n.coach_id, c.client_id, n.body
    from ins join clients c on c.id = ins.client_row_id;
  end loop;
end;
$$;
revoke all on function claim_due_nudges() from public, anon, authenticated;
grant execute on function claim_due_nudges() to service_role;

-- 5. the social media link is required (the sign-up page and the waiting screen check it; here for the waiting screen)
create or replace function submit_coach_application(experience text, has_certificate boolean, certificate text, social_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'coach') then raise exception 'Coaches only.'; end if;
  if experience is null or experience not in ('lt1', '1-3', '3-5', '5+') then raise exception 'Choose your experience.'; end if;
  if has_certificate is null then raise exception 'Answer the certificate question.'; end if;
  if char_length(trim(coalesce(social_link, ''))) < 4 then raise exception 'Add your Instagram, Facebook or website link.'; end if;
  insert into coach_applications as a (user_id, experience, has_certificate, certificate, social_link, updated_at)
  values (auth.uid(), experience, has_certificate, nullif(left(trim(coalesce(certificate, '')), 200), ''), nullif(left(trim(coalesce(social_link, '')), 300), ''), now())
  on conflict (user_id) do update set experience = excluded.experience, has_certificate = excluded.has_certificate,
    certificate = excluded.certificate, social_link = excluded.social_link, updated_at = now();
end $$;
revoke all on function submit_coach_application(text, boolean, text, text) from public, anon;
grant execute on function submit_coach_application(text, boolean, text, text) to authenticated;

notify pgrst, 'reload schema';
