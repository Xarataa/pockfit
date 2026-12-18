-- Where people came from (Giorgi, 2026-11-15; mock-up https://claude.ai/artifact/7FGnFys4Xw9Hs6SrpvnZXh, "2. Came from").
-- The app notes where a visitor came from when they first open pockfit.ge (a coach's invite link, a Google /
-- Instagram / TikTok ad, Google search, a ?from=tiktok link in a post…) or what they answer on sign-up
-- ("How did you hear about PockFit?"). It is saved once, when the account is made, and with the waitlist form.
-- Only a short word like 'tiktok' is kept: no address, no location, no link. Admin sees counts only.
-- Needs 90-91 and 97. Run in a new query. Safe to run again.

-- a short safe word: lower case letters, digits, _ and -, at most 40 (else nothing)
create or replace function clean_came_from(v text) returns text
language sql immutable as $$
  select nullif(left(regexp_replace(lower(trim(coalesce(v, ''))), '[^a-z0-9_-]', '', 'g'), 40), '');
$$;

alter table profiles add column if not exists came_from text;
alter table waitlist add column if not exists came_from text;

-- 1. new accounts: the app sends came_from with the sign-up; copied onto the profile once.
--    Named zz_ so it runs after on_auth_user_created (01, which makes the profile row).
create or replace function save_came_from() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set came_from = clean_came_from(new.raw_user_meta_data ->> 'came_from')
  where id = new.id and came_from is null;
  return new;
end $$;
drop trigger if exists zz_save_came_from on auth.users;
create trigger zz_save_came_from after insert on auth.users
for each row execute function save_came_from();

-- 2. the waitlist form sends it too (same rules as 91, plus came_from)
drop function if exists join_waitlist(text, text, text, text, text, text);
create or replace function join_waitlist(full_name text, email text, phone text, clients text, link text default null, lang text default 'ka', came_from text default null)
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
  -- already on the list: nothing changes (91)
  if exists (select 1 from waitlist w where w.email = em) then return; end if;
  if (select count(*) from waitlist w where w.created_at > now() - interval '1 day') >= 300 then
    raise exception 'The list is very busy right now. Please try again tomorrow.';
  end if;
  insert into waitlist (email, full_name, phone, clients, link, lang, came_from)
  values (em, nm, ph, join_waitlist.clients, ln, case when join_waitlist.lang = 'en' then 'en' else 'ka' end, clean_came_from(join_waitlist.came_from));
end;
$$;
revoke all on function join_waitlist(text, text, text, text, text, text, text) from public;
grant execute on function join_waitlist(text, text, text, text, text, text, text) to anon, authenticated;

-- 3. admin: how many came from where, in the period (same periods as admin_stats, 97)
--    who = 'everyone' | 'coaches' | 'trainees' | 'waitlist'. Not known = no source (e.g. joined before this).
create or replace function admin_sources(period text default '7d', who text default 'everyone')
returns table (source text, people bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  midnight timestamptz := date_trunc('day', now() at time zone 'Asia/Tbilisi') at time zone 'Asia/Tbilisi';
  t0 timestamptz;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  t0 := case period
    when 'today' then midnight
    when '7d' then midnight - interval '6 days'
    when '30d' then midnight - interval '29 days'
    when 'year' then midnight - interval '364 days'
    when 'all' then '2000-01-01'::timestamptz
  end;
  if t0 is null then raise exception 'Unknown period.'; end if;
  if who = 'waitlist' then
    return query select w.came_from, count(*) from waitlist w where w.created_at >= t0
      group by w.came_from order by count(*) desc, w.came_from nulls last;
  elsif who in ('everyone', 'coaches', 'trainees') then
    return query select p.came_from, count(*) from profiles p
      where p.created_at >= t0
        and (who = 'everyone' or (who = 'coaches' and p.role = 'coach') or (who = 'trainees' and p.role = 'client'))
        and not exists (select 1 from admins a where a.user_id = p.id)
      group by p.came_from order by count(*) desc, p.came_from nulls last;
  else
    raise exception 'Unknown group.';
  end if;
end $$;
revoke all on function admin_sources(text, text) from public, anon;
grant execute on function admin_sources(text, text) to authenticated;

notify pgrst, 'reload schema';
