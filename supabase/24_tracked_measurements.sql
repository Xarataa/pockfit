-- Feature 9: each client tracks only the measurements they want (e.g. hips + thighs, or chest + arms).
-- clients.tracked_measurements: the list (coach sets it, client can change it).
-- measurements.parts: the values, e.g. {"hips": 98, "thighs": 56, "Left biceps": 34}, so new body
-- parts need no new columns. Old waist/chest/hips values are copied in. Weight stays in weight_kg.
-- Run in a new query. Safe to run again.

alter table clients add column if not exists tracked_measurements text[] not null default array['waist', 'chest', 'hips'];
alter table clients drop constraint if exists clients_tracked_len;
alter table clients add constraint clients_tracked_len check (cardinality(tracked_measurements) <= 15);

alter table measurements add column if not exists parts jsonb not null default '{}'::jsonb;
alter table measurements drop constraint if exists measurements_parts_object;
alter table measurements add constraint measurements_parts_object check (jsonb_typeof(parts) = 'object');

-- copy old values once (rows that have old values and no parts yet)
update measurements
set parts = jsonb_strip_nulls(jsonb_build_object('waist', waist_cm, 'chest', chest_cm, 'hips', hips_cm))
where parts = '{}'::jsonb
  and (waist_cm is not null or chest_cm is not null or hips_cm is not null);

-- a client can't update their clients row directly, so they change their list through this
create or replace function set_my_tracked_measurements(list text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if cardinality(list) > 15 then raise exception 'Pick 15 or fewer.'; end if;
  if exists (select 1 from unnest(list) x where char_length(trim(x)) not between 1 and 40) then
    raise exception 'Names must be 1 to 40 letters.';
  end if;
  update clients set tracked_measurements = list
  where client_id = auth.uid() and status <> 'ended';
end $$;

revoke all on function set_my_tracked_measurements(text[]) from public, anon;
grant execute on function set_my_tracked_measurements(text[]) to authenticated;

notify pgrst, 'reload schema';
