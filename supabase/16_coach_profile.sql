-- Feature 1: coach profile. Adds headline, bio, certificates and a photo to profiles,
-- plus a storage bucket for profile photos. Run in a new query. Safe to run again.

alter table profiles add column if not exists headline text not null default '';
alter table profiles add column if not exists bio text not null default '';
alter table profiles add column if not exists certificates text[] not null default '{}';
alter table profiles add column if not exists avatar_path text;

-- keep texts a sensible size
alter table profiles drop constraint if exists profiles_headline_len;
alter table profiles add constraint profiles_headline_len check (char_length(headline) <= 80);
alter table profiles drop constraint if exists profiles_bio_len;
alter table profiles add constraint profiles_bio_len check (char_length(bio) <= 1000);
alter table profiles drop constraint if exists profiles_certificates_len;
alter table profiles add constraint profiles_certificates_len check (cardinality(certificates) <= 20);

-- profile photos: public to view (like a photo on a website), so the app shows them without
-- expiring links. Max 1 MB, images only. The app shrinks photos to about 100 KB before upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- everyone writes only to their own folder: user_id/xxx.jpg
drop policy if exists "upload own avatar" on storage.objects;
create policy "upload own avatar"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "see own avatar files" on storage.objects;
create policy "see own avatar files"
on storage.objects for select to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "delete own avatar" on storage.objects;
create policy "delete own avatar"
on storage.objects for delete to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

notify pgrst, 'reload schema';
