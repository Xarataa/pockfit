-- Fix Progress order: same-day entries need time order
alter table measurements add column if not exists created_at timestamptz not null default now();
alter table progress_photos add column if not exists created_at timestamptz not null default now();
