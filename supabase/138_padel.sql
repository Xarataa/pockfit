-- 138: Padel added (otherwise same as 137).
-- 137: more activities in "Add activity" (boxing, martial arts, wrestling, hiking, jump rope, volleyball,
-- table tennis, handball, rugby, pilates, climbing, skiing, skating, rowing, horse riding, golf).
-- Same MET table as src/lib/activities.ts (Compendium of Physical Activities, rounded): light / medium / hard.
-- Safe to run again.

create or replace function activity_met(activity text, level int) returns numeric
language sql immutable set search_path = public as $$
  select (case activity
    when 'walking' then array[2.8, 3.5, 5]
    when 'running' then array[6, 9.8, 11.5]
    when 'cycling' then array[4, 6.8, 10]
    when 'swimming' then array[5.8, 7, 9.8]
    when 'hiking' then array[5.3, 6, 7.8]
    when 'jump_rope' then array[8.3, 11.8, 12.3]
    when 'football' then array[5, 7, 10]
    when 'basketball' then array[4.5, 6.5, 8]
    when 'volleyball' then array[3, 4, 8]
    when 'tennis' then array[5, 7.3, 8]
    when 'padel' then array[4.5, 6, 8]
    when 'table_tennis' then array[4, 5, 7]
    when 'handball' then array[4, 8, 12]
    when 'rugby' then array[6.3, 8.3, 10]
    when 'boxing' then array[5.5, 7.8, 12.8]
    when 'martial_arts' then array[5.3, 7.5, 10.3]
    when 'wrestling' then array[4, 6, 8]
    when 'yoga' then array[2, 2.5, 4]
    when 'pilates' then array[2.8, 3.8, 5]
    when 'dancing' then array[3.5, 5, 7.3]
    when 'climbing' then array[5.8, 7.5, 8]
    when 'skiing' then array[4.3, 5.3, 8]
    when 'skating' then array[5, 7, 9]
    when 'rowing' then array[4.8, 7, 8.5]
    when 'horse_riding' then array[3.8, 5.5, 7.3]
    when 'golf' then array[3.5, 4.3, 4.8]
    else array[3, 5, 8]
  end)[level + 1];
$$;

alter table activity_logs drop constraint if exists activity_logs_activity_check;
alter table activity_logs add constraint activity_logs_activity_check check (activity in (
  'walking', 'running', 'cycling', 'swimming', 'hiking', 'jump_rope',
  'football', 'basketball', 'volleyball', 'tennis', 'padel', 'table_tennis', 'handball', 'rugby',
  'boxing', 'martial_arts', 'wrestling',
  'yoga', 'pilates', 'dancing', 'climbing', 'skiing', 'skating', 'rowing', 'horse_riding', 'golf',
  'other'
));
