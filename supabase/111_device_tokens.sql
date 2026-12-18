-- 111: phone notifications for the App Store / Google Play app (store app step 2, 2026-11-21).
-- The website keeps using push_subscriptions (33). The store app saves its phone's token here: an
-- APNs token on iPhone, an FCM token on Android. api/_push.js sends to both tables.
-- People see and remove only their own rows. Run in a new query. Safe to run again.

create table if not exists device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  token text not null unique check (char_length(token) between 20 and 4096),
  created_at timestamptz not null default now()
);
create index if not exists device_tokens_user on device_tokens (user_id);
alter table device_tokens enable row level security;

drop policy if exists "own device tokens read" on device_tokens;
create policy "own device tokens read" on device_tokens for select using (user_id = auth.uid());
drop policy if exists "own device tokens delete" on device_tokens;
create policy "own device tokens delete" on device_tokens for delete using (user_id = auth.uid());

-- one phone shared by two accounts (log out, log in as someone else) moves to the new account
create or replace function save_device_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if p_platform not in ('ios', 'android') then raise exception 'Bad device.'; end if;
  if p_token is null or char_length(p_token) not between 20 and 4096 or p_token !~ '^[A-Za-z0-9:_\-]+$' then
    raise exception 'Bad device token.';
  end if;
  delete from device_tokens where token = p_token;
  insert into device_tokens (user_id, platform, token) values (auth.uid(), p_platform, p_token);
end $$;
revoke all on function save_device_token(text, text) from public, anon;
grant execute on function save_device_token(text, text) to authenticated;

notify pgrst, 'reload schema';
