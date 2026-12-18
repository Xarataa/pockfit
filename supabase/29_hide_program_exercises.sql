-- #2 Editing programs (Giorgi, 2026-10-28).
-- An exercise that clients already logged can't be deleted or swapped in place without breaking
-- their history. Instead it is hidden: the history keeps pointing at it, Today and the builder skip it.
-- Swap = hide the old one + add the new one in the same place. Needs 28. Run in a new query. Safe to run again.

alter table program_exercises add column if not exists hidden boolean not null default false;

-- Today skips hidden exercises (a day with only hidden exercises counts as empty)
create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
    order by start_date desc, id desc
    limit 1
  ),
  current_log as (
    select wl.day_id from workout_logs wl join a on wl.assignment_id = a.id
    where wl.started_at > now() - interval '12 hours'
      and (wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
    order by wl.started_at desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number,
      count(wl.id) filter (
        where wl.completed
           or (wl.started_at <= now() - interval '12 hours'
               and exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
      ) as done
    from a
    join program_days pd on pd.program_id = a.program_id
    left join workout_logs wl on wl.day_id = pd.id and wl.assignment_id = a.id
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
    group by pd.id, pd.day_number
  )
  select coalesce(
    (select day_id from current_log),
    (select id from counts order by done, day_number, id limit 1)
  );
$$;

revoke all on function client_today_day(uuid) from public, anon;
grant execute on function client_today_day(uuid) to authenticated;

-- videos: clients open only today's workout videos, not of hidden exercises
drop policy if exists "coach reads own videos" on storage.objects;
create policy "coach reads own videos"
on storage.objects for select to authenticated
using (
  bucket_id = 'exercise-videos'
  and (
    (storage.foldername(objects.name))[1] = auth.uid()::text
    or exists (
      select 1 from clients c
      join program_exercises pe on pe.day_id = client_today_day(c.id) and not pe.hidden
      join exercises e on e.id = pe.exercise_id
      where c.client_id = auth.uid()
        and c.status <> 'ended'
        and e.video_path = objects.name
    )
  )
);

notify pgrst, 'reload schema';
