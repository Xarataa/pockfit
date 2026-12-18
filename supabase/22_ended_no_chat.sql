-- Ended clients can still read their old chat but can't send new messages (Giorgi, 2026-10-26).
-- The coach can still write to them. Needs 15. Run in a new query. Safe to run again.

drop policy if exists "send messages" on messages;
create policy "send messages" on messages for insert
  with check (
    can_access_client(client_row_id)
    and sender_id = auth.uid()
    and not exists (
      select 1 from clients c
      where c.id = client_row_id and c.client_id = auth.uid() and c.status = 'ended'
    )
  );

notify pgrst, 'reload schema';
