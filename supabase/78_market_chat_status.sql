-- 78: Find-a-coach chats say whether the coaching is still on (Giorgi's phone test, 2026-11-10: a chat said
-- "Working together" after the coach had deleted that client). my_market_chats() gets `together`: true only
-- while the client row made by "Start working together" is active or paused; the app shows "Ended" otherwise.
-- (The parked gym marketplace had a 78 too, on the local branch gyms-catalog only; it gets a new number later.)
-- Needs 75. Run in a new query. Safe to run again.

drop function if exists my_market_chats();
create function my_market_chats()
returns table (id uuid, other_id uuid, other_name text, other_avatar text, i_am_coach boolean, status text,
               last_body text, last_from_me boolean, last_at timestamptz, unread int, phone text,
               start_by_me boolean, client_row_id uuid, together boolean)
language sql stable security definer set search_path = public as $$
  select r.id,
    case when r.coach_id = auth.uid() then r.client_id else r.coach_id end,
    p.full_name, p.avatar_path, r.coach_id = auth.uid(), r.status,
    m.body, m.sender_id = auth.uid(), r.last_at,
    (select count(*)::int from market_messages x where x.request_id = r.id and x.sender_id <> auth.uid() and x.read_at is null),
    case when r.client_id = auth.uid() and r.status in ('accepted', 'started') then (select l.phone from coach_listings l where l.coach_id = r.coach_id) end,
    case when r.start_by is null then null else r.start_by = auth.uid() end,
    case when r.coach_id = auth.uid() then r.client_row_id end,
    r.status = 'started' and exists (select 1 from clients c where c.id = r.client_row_id and c.status in ('active', 'paused'))
  from market_requests r
  join profiles p on p.id = case when r.coach_id = auth.uid() then r.client_id else r.coach_id end
  left join lateral (select body, sender_id from market_messages where request_id = r.id order by created_at desc limit 1) m on true
  where auth.uid() in (r.client_id, r.coach_id) and is_feature_on('marketplace')
  order by (r.status in ('pending', 'accepted')) desc, r.last_at desc;
$$;
revoke all on function my_market_chats() from public, anon;
grant execute on function my_market_chats() to authenticated;

notify pgrst, 'reload schema';
