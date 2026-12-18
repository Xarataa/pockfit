-- Feature 3: pause, end, rename, delete a client. Plus: clients only see TODAY's videos.
-- 1. client_today_day(): which program day is "today" for a client (same rule the app uses).
-- 2. Exercise videos: a client can only open videos of today's workout; ended clients none.
-- 3. Ended clients can join a new coach; an ended client's invite link no longer works.
-- 4. get_my_coach(): prefers the current (not ended) coach.
-- Needs 14 and 17. Run in a new query. Safe to run again.

-- 1. today's program day for a client row
-- latest assignment; if a workout was logged today (Georgia time), that day stays "today"
-- until midnight; otherwise the first day (in order) with the fewest finished workouts.
create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id from assignments
    where client_row_id = row_id and can_access_client(row_id)
    order by start_date desc, id desc
    limit 1
  ),
  today_log as (
    select wl.day_id from workout_logs wl join a on wl.assignment_id = a.id
    where wl.performed_on = (now() at time zone 'Asia/Tbilisi')::date
    order by wl.completed desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number, count(wl.id) filter (where wl.completed) as done
    from a
    join program_days pd on pd.program_id = a.program_id
    left join workout_logs wl on wl.day_id = pd.id and wl.assignment_id = a.id
    group by pd.id, pd.day_number
  )
  select coalesce(
    (select day_id from today_log),
    (select id from counts order by done, day_number, id limit 1)
  );
$$;

revoke all on function client_today_day(uuid) from public, anon;
grant execute on function client_today_day(uuid) to authenticated;

-- 2. videos: coach reads own folder; client reads only today's workout videos (not if ended)
drop policy if exists "coach reads own videos" on storage.objects;
create policy "coach reads own videos"
on storage.objects for select to authenticated
using (
  bucket_id = 'exercise-videos'
  and (
    (storage.foldername(objects.name))[1] = auth.uid()::text
    or exists (
      select 1 from clients c
      join program_exercises pe on pe.day_id = client_today_day(c.id)
      join exercises e on e.id = pe.exercise_id
      where c.client_id = auth.uid()
        and c.status <> 'ended'
        and e.video_path = objects.name
    )
  )
);

-- 3. invite links: ended rows don't block joining a new coach, and an ended row's link is dead
create or replace function accept_invite(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  target_id uuid;
  target_coach uuid;
  target_status text;
  linked_before uuid;
  my_role text;
  w_on boolean;
  w_text text;
begin
  if auth.uid() is null then raise exception 'Please log in first, then open the link again.'; end if;

  select role into my_role from profiles where id = auth.uid();
  if my_role is distinct from 'client' then
    raise exception 'This link is for clients. Log out of your coach account and open it again.';
  end if;

  select id, coach_id, client_id, status into target_id, target_coach, linked_before, target_status
  from clients where invite_token = token;
  if target_id is null then raise exception 'Bad link. Ask your coach for a new link.'; end if;
  if target_status = 'ended' then raise exception 'This link is no longer active. Ask your coach for a new link.'; end if;

  -- opening your own link again is fine (and does not un-pause you); someone else's used link is not
  if linked_before = auth.uid() then return target_id; end if;
  if linked_before is not null then
    raise exception 'This link was already used. Ask your coach for a new link.';
  end if;

  if exists (
    select 1 from clients where client_id = auth.uid() and id <> target_id and status <> 'ended'
  ) then
    raise exception 'Your account is already linked to a coach. Use a different email for this coach.';
  end if;

  update clients set client_id = auth.uid(), status = 'active'
  where id = target_id and client_id is null;
  -- someone else joined with this link at the same moment
  if not found then raise exception 'This link was already used. Ask your coach for a new link.'; end if;

  -- welcome (only reached on first join)
  select welcome_on, welcome_text into w_on, w_text
  from automation_settings where coach_id = target_coach;
  if coalesce(w_on, true) then
    insert into messages (client_row_id, sender_id, body)
    values (target_id, target_coach, left(coalesce(w_text,
      'Hi, welcome! Your first week is ready under Today. Tell me about any aches before you start.'), 2000));
  end if;

  return target_id;
end $$;

-- 4. the current coach first; an ended coach only if there is no other
create or replace function get_my_coach()
returns table (coach_name text, headline text, bio text, certificates text[], avatar_path text)
language sql stable security definer set search_path = public as $$
  select p.full_name, p.headline, p.bio, p.certificates, p.avatar_path
  from clients c
  join profiles p on p.id = c.coach_id
  where c.client_id = auth.uid()
  order by (c.status = 'ended'), c.created_at desc
  limit 1;
$$;

revoke all on function get_my_coach() from public, anon;
grant execute on function get_my_coach() to authenticated;

notify pgrst, 'reload schema';
