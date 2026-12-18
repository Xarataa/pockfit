-- 77: fix for marketplace part 4 (Giorgi's phone test, 2026-11-08): the client could not accept "Start
-- working together" ("Your coach account is waiting for approval."). The approved-coach check (41, 43, 52)
-- looked at whoever pressed the button; when the client accepts, that is the client. For a new client row
-- it now checks the row's coach instead (same protection for coaches adding clients: that coach is them).
-- Also puts back the admin pass-through for starter exercises (47), which 52 had dropped.
-- Needs 41, 43, 47 and 52. Run in a new query. Safe to run again.

create or replace function coach_is_approved(coach uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = coach and role = 'coach' and coach_status = 'approved' and not blocked);
$$;
revoke all on function coach_is_approved(uuid) from public, anon;
grant execute on function coach_is_approved(uuid) to authenticated;

create or replace function require_approved_coach() returns trigger
language plpgsql as $$
begin
  if tg_table_name = 'clients' then
    -- a client's own "no coach" row (52)
    if new.coach_id is null then return new; end if;
    -- the coach of the new client row must be approved and not blocked
    if not coach_is_approved(new.coach_id) then
      raise exception 'This coach account is not active yet (waiting for approval or blocked).';
    end if;
    return new;
  end if;
  -- programs and exercises: the coach making them (the admin makes starter exercises)
  if auth.uid() is not null and not is_approved_coach() and not is_admin() then
    raise exception 'Your coach account is not active yet (waiting for approval or blocked).';
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
