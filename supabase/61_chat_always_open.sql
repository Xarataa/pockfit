-- Chat stays open (Giorgi, 2026-11-05). A client can always write to every coach they had, also
-- after coaching ended; with a new coach, the old coaches' chats stay too. (22 stopped ended
-- clients from writing.) Needs 52. Run in a new query. Safe to run again.

-- 1. send: my own chats that have a coach (not the private "no coach" row)
drop policy if exists "send messages" on messages;
create policy "send messages" on messages for insert
  with check (
    can_access_client(client_row_id)
    and sender_id = auth.uid()
    and exists (select 1 from clients c where c.id = client_row_id and c.coach_id is not null)
  );

-- 2. a client's chats: one per coach link, the current coach first, then the newest message.
--    Only the coach's public name and photo, like get_my_coach().
create or replace function my_chats()
returns table (row_id uuid, status text, coach_name text, avatar_path text, last_at timestamptz, unread int)
language sql stable security definer set search_path = public as $$
  select c.id, c.status, p.full_name, p.avatar_path,
    (select max(m.created_at) from messages m where m.client_row_id = c.id),
    (select count(*)::int from messages m where m.client_row_id = c.id and m.sender_id <> auth.uid() and m.read_at is null)
  from clients c
  join profiles p on p.id = c.coach_id
  where c.client_id = auth.uid() and c.coach_id is not null
  order by (c.status in ('active', 'paused')) desc,
    (select max(m.created_at) from messages m where m.client_row_id = c.id) desc nulls last,
    c.created_at desc;
$$;
revoke all on function my_chats() from public, anon;
grant execute on function my_chats() to authenticated;

notify pgrst, 'reload schema';
