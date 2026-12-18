-- Module 8 + 11: photo storage for progress
-- Run in Supabase SQL Editor.

insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do nothing;

drop policy if exists "access progress photos upload" on storage.objects;
create policy "access progress photos upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'progress-photos'
  and exists (
    select 1 from clients c
    where c.id::text = (storage.foldername(objects.name))[1]
      and (c.coach_id = auth.uid() or c.client_id = auth.uid())
  )
);

drop policy if exists "access progress photos read" on storage.objects;
create policy "access progress photos read"
on storage.objects for select to authenticated
using (
  bucket_id = 'progress-photos'
  and exists (
    select 1 from clients c
    where c.id::text = (storage.foldername(objects.name))[1]
      and (c.coach_id = auth.uid() or c.client_id = auth.uid())
  )
);

drop policy if exists "access progress photos delete" on storage.objects;
create policy "access progress photos delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'progress-photos'
  and exists (
    select 1 from clients c
    where c.id::text = (storage.foldername(objects.name))[1]
      and (c.coach_id = auth.uid() or c.client_id = auth.uid())
  )
);
