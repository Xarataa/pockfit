-- Waitlist (billing step 6, Giorgi OK'd the landing page mock-up 2026-11-13).
-- The public landing page (www.pockfit.ge, visitors who are not logged in) has a form: name, email, phone,
-- how many clients, Instagram / Facebook / website. The admin reads the list in Admin → Waitlist.
--   waitlist        = one row per email. No policies: nobody reads or writes the table directly.
--   join_waitlist() = the form (works without logging in). Checks every field here in the database, keeps one
--                     row per email (joining again changes nothing, see 91), and stops after 300 new rows in
--                     one day so nobody can flood the list.
--   admin_waitlist() = the list for the admin, newest first, with "signed up" = a coach account with that
--                      email already exists.
--   admin_delete_waitlist(id) = remove a junk row.
-- No founding-coach offer is tied to the waitlist (Giorgi, 2026-11-13).
-- Needs 40 (is_admin) and 46 (admin log). Run in a new query. Safe to run again.

create table if not exists waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (char_length(email) between 5 and 200),
  full_name text not null check (char_length(full_name) between 2 and 100),
  phone text not null check (char_length(phone) between 9 and 30),
  clients text not null check (clients in ('0', '1-10', '11-30', '31-50', '51+')),
  link text check (link is null or char_length(link) <= 300),
  lang text not null default 'ka' check (lang in ('en', 'ka')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table waitlist enable row level security;
-- no policies on purpose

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

create or replace function admin_waitlist()
returns table (id bigint, full_name text, email text, phone text, clients text, link text, lang text, created_at timestamptz, signed_up boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select w.id, w.full_name, w.email, w.phone, w.clients, w.link, w.lang, w.created_at,
      exists (select 1 from auth.users u join profiles p on p.id = u.id where lower(u.email) = w.email and p.role = 'coach')
    from waitlist w
    order by w.created_at desc;
end;
$$;
revoke all on function admin_waitlist() from public, anon;
grant execute on function admin_waitlist() to authenticated;

create or replace function admin_delete_waitlist(row_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  delete from waitlist where id = row_id;
  perform log_admin_action('waitlist: row removed', null);
end;
$$;
revoke all on function admin_delete_waitlist(bigint) from public, anon;
grant execute on function admin_delete_waitlist(bigint) to authenticated;

notify pgrst, 'reload schema';
