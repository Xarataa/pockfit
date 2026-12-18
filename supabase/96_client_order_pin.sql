-- Clients list: the coach's own order and pinned clients (Giorgi, 2026-11-14).
--   * pinned     = the star next to a client: pinned clients stay at the top of the list
--   * sort_order = the coach's own order from "Arrange" (empty = newest first, like before)
-- The coach already changes their own client rows ("coach manages own clients", 02), so no new rule is needed.
-- set_client_order() saves the whole order in one request; it runs as the coach, so it only touches their own clients.
-- Run in a new query. Safe to run again.

alter table clients add column if not exists pinned boolean not null default false;
alter table clients add column if not exists sort_order int;

create or replace function set_client_order(ids uuid[])
returns void
language sql security invoker set search_path = public as $$
  update clients c set sort_order = o.pos::int
  from unnest(ids) with ordinality as o(id, pos)
  where c.id = o.id and c.coach_id = auth.uid()
    and c.sort_order is distinct from o.pos::int;
$$;
revoke all on function set_client_order(uuid[]) from public, anon;
grant execute on function set_client_order(uuid[]) to authenticated;

notify pgrst, 'reload schema';
