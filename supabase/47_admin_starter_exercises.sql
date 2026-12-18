-- Admin panel, step 7: starter exercises editor (Giorgi, 2026-11-02).
-- The admin adds and edits starter exercises (coach_id empty: every coach sees them) in English and
-- Georgian, and uploads their videos into the "starter/" folder of the exercise-videos storage.
-- Everyone logged in can watch starter videos (they are not private). Coaches still can't change
-- starter exercises. Starter exercises are not deleted from the app (programs use them).
-- Needs 46. Run in a new query. Safe to run again.

-- the admin is not a coach, so let the admin through the "approved coach" check
create or replace function require_approved_coach() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not is_approved_coach() and not is_admin() then
    raise exception 'Your coach account is not active yet (waiting for approval or blocked).';
  end if;
  return new;
end $$;

-- admin adds and edits starter exercises only (rows with no coach)
drop policy if exists "admin adds starter exercises" on exercises;
create policy "admin adds starter exercises" on exercises for insert to authenticated
  with check (coach_id is null and is_admin());
drop policy if exists "admin edits starter exercises" on exercises;
create policy "admin edits starter exercises" on exercises for update to authenticated
  using (coach_id is null and is_admin()) with check (coach_id is null and is_admin());

-- starter videos: admin uploads, replaces and removes them; everyone logged in can watch them
drop policy if exists "admin uploads starter videos" on storage.objects;
create policy "admin uploads starter videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = 'starter' and is_admin());
drop policy if exists "admin deletes starter videos" on storage.objects;
create policy "admin deletes starter videos" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = 'starter' and is_admin());
drop policy if exists "everyone reads starter videos" on storage.objects;
create policy "everyone reads starter videos" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = 'starter');

notify pgrst, 'reload schema';
