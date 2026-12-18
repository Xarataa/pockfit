-- FIX (Giorgi's bug, 2026-11-13): new trainees WITHOUT a coach saw "No coach yet. Open your invite link first."
-- and "No client link yet." instead of their own exercises and nutrition.
-- Cause: 85 (locked-coach lock) rewrote require_approved_coach() and lost what 52 and 77 had added:
--   * a trainee's own "no coach" row (clients.coach_id empty) must always be allowed (52),
--   * a client row made when a trainee accepts "Start working together" is checked against THAT coach,
--     not against the person clicking (77),
--   * the admin may add starter exercises (47 / 77).
-- This puts all of that back AND keeps the lock from 85: a coach whose plan has ended can't get new clients,
-- programs or exercises.
-- Needs 77 and 85. Run in a new query. Safe to run again.

create or replace function require_approved_coach() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'clients' then
    -- a trainee's own "no coach" row (52)
    if new.coach_id is null then return new; end if;
    -- the coach of the new client row must be approved, not blocked and not locked
    if not coach_is_approved(new.coach_id) or coach_locked(new.coach_id) then
      raise exception 'This coach account is not active (waiting for approval, blocked, or the plan has ended).';
    end if;
    return new;
  end if;
  -- programs and exercises: the coach making them (the admin makes starter exercises)
  if auth.uid() is not null and not is_admin() and (not is_approved_coach()) then
    raise exception 'Your coach account is not active (waiting for approval, blocked, or your plan has ended).';
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
