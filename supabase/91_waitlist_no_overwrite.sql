-- Waitlist fix (security review, 2026-11-13): the form works without logging in, so anyone can type anyone's
-- email. Until now, joining again with the same email UPDATED that person's name, phone and link, so a
-- stranger could overwrite them. Now an email that is already on the list is left exactly as it is (the form
-- still says "You are on the list!", so it also doesn't tell a stranger who has joined). To correct details,
-- the admin removes the row in Admin → Waitlist and the person joins again.
-- Needs 90. Run in a new query. Safe to run again.

create or replace function join_waitlist(full_name text, email text, phone text, clients text, link text default null, lang text default 'ka')
returns void
language plpgsql security definer set search_path = public as $$
declare
  em text := lower(trim(coalesce(email, '')));
  nm text := left(trim(regexp_replace(coalesce(full_name, ''), '\s+', ' ', 'g')), 100);
  ph text := left(trim(regexp_replace(coalesce(phone, ''), '[^0-9+ ]', '', 'g')), 30);
  ln text := nullif(left(trim(coalesce(link, '')), 300), '');
begin
  if char_length(nm) < 2 then raise exception 'Please type your full name.'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(em) > 200 then raise exception 'Please type a valid email.'; end if;
  if char_length(regexp_replace(ph, '[^0-9]', '', 'g')) < 9 then raise exception 'Add your phone number.'; end if;
  if clients is null or clients not in ('0', '1-10', '11-30', '31-50', '51+') then raise exception 'Choose how many clients you have.'; end if;
  -- already on the list: nothing changes and the answer is the same "thank you". Anyone can type any email
  -- here, so the form must never overwrite the details of somebody who already joined (security review).
  if exists (select 1 from waitlist w where w.email = em) then return; end if;
  if (select count(*) from waitlist w where w.created_at > now() - interval '1 day') >= 300 then
    raise exception 'The list is very busy right now. Please try again tomorrow.';
  end if;
  insert into waitlist (email, full_name, phone, clients, link, lang)
  values (em, nm, ph, join_waitlist.clients, ln, case when join_waitlist.lang = 'en' then 'en' else 'ka' end);
end;
$$;
revoke all on function join_waitlist(text, text, text, text, text, text) from public;
grant execute on function join_waitlist(text, text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
