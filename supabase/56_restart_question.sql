-- "Restart coaching" asks the client on their Today screen (Giorgi, 2026-11-03).
-- The coach can ask a client who had joined at most once every 30 days (no spamming).
-- The client answers Yes (back with the coach) or No (stays on their own) with respond_restart().
-- No answer in 7 days: the question closes by itself (close_old_restarts) and the client stays on their own.
-- The invite link still works as a yes too (55). Needs 52, 54 and 55. Run in a new query. Safe to run again.

alter table clients add column if not exists restart_asked_at timestamptz;
alter table clients add column if not exists restart_declined_at timestamptz;

-- 1. the guard from 55, plus: the restart dates are set only here and by the functions below,
--    and a joined client can be asked again only 30 days after the last time
create or replace function guard_client_link() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.client_id is not null then
        raise exception 'A client is linked only through their invite link.';
      end if;
      if new.status in ('active', 'paused', 'solo') then
        raise exception 'A new client starts as invited.';
      end if;
      if new.restart_asked_at is not null or new.restart_declined_at is not null then
        raise exception 'This can''t be set here.';
      end if;
    else
      if new.client_id is distinct from old.client_id then
        raise exception 'A client is linked only through their invite link.';
      end if;
      if new.restart_asked_at is distinct from old.restart_asked_at
         or new.restart_declined_at is distinct from old.restart_declined_at then
        raise exception 'This can''t be set here.';
      end if;
      if new.status is distinct from old.status then
        if new.status = 'solo' or old.status = 'solo' then
          raise exception 'This status can''t be changed here.';
        end if;
        if old.client_id is not null and not (
             (old.status = 'active' and new.status in ('paused', 'ended'))
          or (old.status = 'paused' and new.status in ('active', 'ended'))
          or (old.status = 'invited' and new.status = 'ended')
          or (old.status = 'ended' and new.status = 'invited')
        ) then
          raise exception 'The client restarts by saying yes on their Today screen or opening your invite link.';
        end if;
        if old.client_id is not null and old.status = 'ended' and new.status = 'invited' then
          if old.restart_asked_at is not null and old.restart_asked_at > now() - interval '30 days' then
            raise exception 'You already asked. You can ask again from %.',
              to_char((old.restart_asked_at + interval '30 days') at time zone 'Asia/Tbilisi', 'DD Mon YYYY');
          end if;
          new.restart_asked_at := now();
          new.restart_declined_at := null;
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists clients_guard_link on clients;
create trigger clients_guard_link
before insert or update on clients
for each row execute function guard_client_link();

-- 2. the client's open restart questions: which coach asks
create or replace function my_restart_requests()
returns table (id uuid, coach_name text)
language sql stable security definer set search_path = public as $$
  select c.id, coalesce(p.full_name, 'Your coach')
  from clients c join profiles p on p.id = c.coach_id
  where c.client_id = auth.uid() and c.status = 'invited'
    and (c.restart_asked_at is null or c.restart_asked_at > now() - interval '7 days')
  order by c.restart_asked_at desc nulls last;
$$;
revoke all on function my_restart_requests() from public, anon;
grant execute on function my_restart_requests() to authenticated;

-- 3. the client answers: yes = back with that coach (the "no coach" row closes), no = stays ended
create or replace function respond_restart(row_id uuid, yes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from clients where id = row_id and client_id = auth.uid() and status = 'invited' and coach_id is not null
      and (restart_asked_at is null or restart_asked_at > now() - interval '7 days')
  ) then
    raise exception 'This question is no longer open.';
  end if;
  if not yes then
    update clients set status = 'ended', restart_declined_at = now() where id = row_id;
    return;
  end if;
  if exists (
    select 1 from clients where client_id = auth.uid() and id <> row_id and status in ('active', 'paused')
  ) then
    raise exception 'You already train with a coach. End that first.';
  end if;
  update clients set status = 'active' where id = row_id;
  update clients set status = 'ended' where client_id = auth.uid() and coach_id is null and status = 'solo';
end $$;
revoke all on function respond_restart(uuid, boolean) from public, anon;
grant execute on function respond_restart(uuid, boolean) to authenticated;

-- 4. questions with no answer for 7 days close (the coach's Clients list and client page run this)
create or replace function close_old_restarts() returns void
language sql security definer set search_path = public as $$
  update clients set status = 'ended'
  where coach_id = auth.uid() and client_id is not null and status = 'invited'
    and restart_asked_at is not null and restart_asked_at <= now() - interval '7 days';
$$;
revoke all on function close_old_restarts() from public, anon;
grant execute on function close_old_restarts() to authenticated;

notify pgrst, 'reload schema';
