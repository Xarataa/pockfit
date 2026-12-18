-- Module 1: access rules (from tech plan Step 3 + completed policies)
-- Run AFTER 01_tables.sql, in a new query.

alter table profiles enable row level security;
alter table clients enable row level security;
alter table exercises enable row level security;
alter table programs enable row level security;
alter table program_days enable row level security;
alter table program_exercises enable row level security;
alter table assignments enable row level security;
alter table workout_logs enable row level security;
alter table set_logs enable row level security;
alter table measurements enable row level security;
alter table progress_photos enable row level security;
alter table messages enable row level security;

-- helper: can the current user see this client row?
create function can_access_client(row_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clients c
    where c.id = row_id and (c.coach_id = auth.uid() or c.client_id = auth.uid())
  );
$$;

-- helper: is this program assigned to the current client?
create function client_can_read_program(prog_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from assignments a
    join clients c on c.id = a.client_row_id
    where a.program_id = prog_id and c.client_id = auth.uid()
  );
$$;

-- helper: can the current user see this assignment?
create function can_access_assignment(a_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from assignments a
    join clients c on c.id = a.client_row_id
    where a.id = a_id and (c.coach_id = auth.uid() or c.client_id = auth.uid())
  );
$$;

create policy "read own profile" on profiles for select using (id = auth.uid());
create policy "update own profile" on profiles for update using (id = auth.uid());

create policy "coach manages own clients" on clients for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
create policy "client reads own row" on clients for select using (client_id = auth.uid());

create policy "coach manages own exercises" on exercises for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
-- client needs to see videos for assigned program:
create policy "client reads assigned exercises" on exercises for select using (
  exists (
    select 1 from program_exercises pe
    join program_days pd on pd.id = pe.day_id
    join assignments a on a.program_id = pd.program_id
    join clients c on c.id = a.client_row_id
    where pe.exercise_id = exercises.id and c.client_id = auth.uid()
  )
);

create policy "coach manages own programs" on programs for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
create policy "client reads assigned program" on programs for select
  using (client_can_read_program(id));

-- program_days: coach full access to own programs, client read-only on assigned
create policy "coach manages own days" on program_days for all
  using (exists (select 1 from programs p where p.id = program_days.program_id and p.coach_id = auth.uid()))
  with check (exists (select 1 from programs p where p.id = program_days.program_id and p.coach_id = auth.uid()));
create policy "client reads assigned days" on program_days for select
  using (client_can_read_program(program_id));

-- program_exercises: coach full access, client read-only
create policy "coach manages own day exercises" on program_exercises for all
  using (exists (
    select 1 from program_days pd
    join programs p on p.id = pd.program_id
    where pd.id = program_exercises.day_id and p.coach_id = auth.uid()
  ))
  with check (exists (
    select 1 from program_days pd
    join programs p on p.id = pd.program_id
    where pd.id = program_exercises.day_id and p.coach_id = auth.uid()
  ));
create policy "client reads assigned day exercises" on program_exercises for select
  using (exists (
    select 1 from program_days pd
    where pd.id = program_exercises.day_id and client_can_read_program(pd.program_id)
  ));

create policy "access measurements" on measurements for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id));
create policy "access photos" on progress_photos for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id));
create policy "access messages" on messages for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id) and sender_id = auth.uid());
create policy "access assignments" on assignments for all
  using (can_access_client(client_row_id)) with check (exists (select 1 from clients c where c.id = client_row_id and c.coach_id = auth.uid()));

-- workout_logs: coach + own client can read/write; nobody else
create policy "access workout logs" on workout_logs for all
  using (can_access_assignment(assignment_id))
  with check (can_access_assignment(assignment_id));

-- set_logs: access follows the parent workout_log
create policy "access set logs" on set_logs for all
  using (exists (
    select 1 from workout_logs w where w.id = set_logs.workout_log_id and can_access_assignment(w.assignment_id)
  ))
  with check (exists (
    select 1 from workout_logs w where w.id = set_logs.workout_log_id and can_access_assignment(w.assignment_id)
  ));

-- invite join without opening the clients table (used in Module 4):
-- shows coach name on /join/:token page (public, token-only)
create function get_invite_info(token text) returns table (coach_name text)
language sql stable security definer set search_path = public as $$
  select p.full_name from clients c
  join profiles p on p.id = c.coach_id
  where c.invite_token = token limit 1;
$$;

-- client accepts invite: links their account, sets active
create function accept_invite(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare target_id uuid;
begin
  select id into target_id from clients where invite_token = token;
  if target_id is null then raise exception 'Invalid invite'; end if;
  update clients set client_id = auth.uid(), status = 'active'
  where id = target_id and (client_id is null or client_id = auth.uid());
  return target_id;
end $$;
