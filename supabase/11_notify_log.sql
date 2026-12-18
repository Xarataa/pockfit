-- Module Notifications: remember when we last emailed someone about a chat
-- so notify-message sends max 1 mail per chat per hour.
-- Run in Supabase SQL Editor, before deploying notify-message.

create table if not exists notify_log (
  client_row_id uuid not null references clients(id) on delete cascade,
  recipient_id uuid not null references profiles(id) on delete cascade,
  last_sent_at timestamptz not null default now(),
  primary key (client_row_id, recipient_id)
);

-- RLS on with no policies: only the edge function (service role) can use it
alter table notify_log enable row level security;
