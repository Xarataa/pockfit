-- 76: admin can delete a coach's before & after for good (security review of 75: a hidden photo's files
-- stayed online, so someone with an old link could still open them). The admin page first removes the two
-- photo files from the coach-results bucket (this policy), then admin_delete_result() removes the row and
-- writes it in the admin log. Needs 46, 72 and 75. Run in a new query. Safe to run again.

-- (removing a file also needs the right to see it)
drop policy if exists "admin sees results files" on storage.objects;
create policy "admin sees results files" on storage.objects for select to authenticated
  using (bucket_id = 'coach-results' and public.is_admin());
drop policy if exists "admin deletes results files" on storage.objects;
create policy "admin deletes results files" on storage.objects for delete to authenticated
  using (bucket_id = 'coach-results' and public.is_admin());

create or replace function admin_delete_result(result uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  coach uuid;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  delete from coach_results where id = result returning coach_id into coach;
  if coach is null then raise exception 'Not found.'; end if;
  insert into admin_log (admin_id, action, target, target_email, target_name, detail)
  select auth.uid(), 'delete_result', coach, u.email::text, p.full_name, null
  from (select coach as id) t left join auth.users u on u.id = t.id left join profiles p on p.id = t.id;
end $$;
revoke all on function admin_delete_result(uuid) from public, anon;
grant execute on function admin_delete_result(uuid) to authenticated;

notify pgrst, 'reload schema';
