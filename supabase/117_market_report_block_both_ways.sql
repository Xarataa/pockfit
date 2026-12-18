-- 117: Find a coach chat — report and block work both ways (Apple rule 1.2 for chats between strangers).
-- Before: the client could report the coach, the coach could block the client.
-- Now also: the client can block the coach, and the coach can report the client.
-- Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- who made the block (null = the coach, as before)
alter table market_blocks add column if not exists blocked_by uuid references profiles(id) on delete cascade;

-- client blocks a coach: every open chat with that coach closes, and the client can't be matched with them again
create or replace function block_market_coach(req uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  co uuid;
begin
  select coach_id into co from market_requests where id = req and client_id = auth.uid();
  if co is null then raise exception 'This chat is not available.'; end if;
  insert into market_blocks (coach_id, client_id, blocked_by) values (co, auth.uid(), auth.uid()) on conflict do nothing;
  update market_requests set status = 'closed', closed_at = now(), closed_by = auth.uid()
  where coach_id = co and client_id = auth.uid() and status in ('pending', 'accepted');
end $$;
revoke all on function block_market_coach(uuid) from public, anon;
grant execute on function block_market_coach(uuid) to authenticated;

-- coach reports a client: a private note to the admin (same list as the client's reports), max 5 a day
create or replace function report_market_client(req uuid, reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  txt text := nullif(trim(coalesce(reason, '')), '');
  cl uuid;
  who text;
begin
  select client_id into cl from market_requests where id = req and coach_id = auth.uid();
  if cl is null then raise exception 'This chat is not available.'; end if;
  if txt is null then raise exception 'Tell us what happened.'; end if;
  if (select count(*) from admin_feedback f where f.from_id = auth.uid() and f.created_at > now() - interval '1 day') >= 5 then
    raise exception 'You sent many notes today. Try again tomorrow.';
  end if;
  select coalesce(nullif(trim(full_name), ''), '?') into who from profiles where id = cl;
  insert into admin_feedback (from_id, coach_id, body)
  values (auth.uid(), auth.uid(), left('Report from Find a coach, about the client ' || who || ': ' || txt, 2000));
end $$;
revoke all on function report_market_client(uuid, text) from public, anon;
grant execute on function report_market_client(uuid, text) to authenticated;
