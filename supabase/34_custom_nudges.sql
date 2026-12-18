-- #7 Custom nudges (Giorgi, 2026-10-28): a coach schedules a message for one client or all active clients,
-- on chosen weekdays at a time, or once on a date (Georgia time). A timer (pg_cron, every 5 minutes)
-- calls the Vercel helper api/nudges.js, which runs claim_due_nudges() with the server key: the nudge is
-- posted in the client's chat from the coach, then their phones get a notification.
-- Paused and ended clients get nothing. Run in a new query. Safe to run again.

create table if not exists nudges (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  client_row_id uuid references clients(id) on delete cascade, -- empty = all active clients
  body text not null check (length(body) between 1 and 500),
  days smallint[], -- weekdays 1 = Monday … 7 = Sunday; empty for a one-time nudge
  once_on date,
  send_time time not null,
  active boolean not null default true,
  last_sent_on date,
  created_at timestamptz not null default now(),
  check (
    (once_on is null and days is not null and cardinality(days) > 0 and days <@ array[1,2,3,4,5,6,7]::smallint[])
    or (once_on is not null and days is null)
  )
);

alter table nudges enable row level security;

drop policy if exists "coach manages own nudges" on nudges;
create policy "coach manages own nudges" on nudges for all
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and (client_row_id is null or is_coach_of(client_row_id)));

-- posts every nudge that is due now (within 30 min after its time, once per day) and returns the new
-- messages so the helper can notify phones. Only the server key may run it.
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

-- the timer: every 5 minutes Supabase calls the Vercel helper
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
select cron.schedule(
  'send-nudges',
  '*/5 * * * *',
  $job$ select net.http_get('https://coach-app-seven-theta.vercel.app/api/nudges') $job$
);

notify pgrst, 'reload schema';
