-- #6 Phone notifications (Giorgi, 2026-10-28): each phone/browser that turns notifications on is saved here.
-- People see and remove only their own rows. Sending is done by the Vercel helper api/push.js with the
-- server key. Run in a new query. Safe to run again.

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

drop policy if exists "own push subscriptions read" on push_subscriptions;
create policy "own push subscriptions read" on push_subscriptions
  for select using (user_id = auth.uid());

drop policy if exists "own push subscriptions delete" on push_subscriptions;
create policy "own push subscriptions delete" on push_subscriptions
  for delete using (user_id = auth.uid());

-- saving goes through this function: one phone shared by two accounts (log out, log in as someone
-- else) moves the phone to the new account instead of failing on the hidden old row
create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Bad subscription.'; end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, left(p_p256dh, 200), left(p_auth, 100));
end;
$$;

revoke all on function save_push_subscription(text, text, text) from public, anon;
grant execute on function save_push_subscription(text, text, text) to authenticated;

notify pgrst, 'reload schema';
