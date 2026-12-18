-- Module 5 + 11: video storage for exercises
-- Run in Supabase SQL Editor.

insert into storage.buckets (id, name, public)
values ('exercise-videos', 'exercise-videos', false)
on conflict (id) do nothing;

-- coaches write only to their own folder: coach_id/xxx.mp4
drop policy if exists "coach upload own videos" on storage.objects;
create policy "coach upload own videos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'exercise-videos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "coach reads own videos" on storage.objects;
create policy "coach reads own videos"
on storage.objects for select to authenticated
using (
  bucket_id = 'exercise-videos'
  and (
    (storage.foldername(objects.name))[1] = auth.uid()::text
    -- client reads videos of exercises assigned to them:
    or exists (
      select 1 from exercises e
      join program_exercises pe on pe.exercise_id = e.id
      join program_days pd on pd.id = pe.day_id
      join assignments a on a.program_id = pd.program_id
      join clients c on c.id = a.client_row_id
      where c.client_id = auth.uid()
        and e.video_path = objects.name
    )
  )
);

drop policy if exists "coach deletes own videos" on storage.objects;
create policy "coach deletes own videos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'exercise-videos'
  and (storage.foldername(name))[1] = auth.uid()::text
);
