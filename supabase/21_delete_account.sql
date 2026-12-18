-- Feature 6: delete your own account from inside the app (the privacy page promises it).
-- The app first deletes your files (photos, videos), then calls this.
-- Client: removes their records with every coach (workouts, weights, photos, food, messages), then the account.
-- Coach: removes the account; everything the coach owns goes with it (clients' records with this
-- coach, programs, exercises, calendar). Client accounts stay, with no coach.
-- Run in a new query. Safe to run again.

create or replace function delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Please log in first.'; end if;
  delete from clients where client_id = me;
  delete from messages where sender_id = me;
  delete from auth.users where id = me;
end $$;

revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;

notify pgrst, 'reload schema';
