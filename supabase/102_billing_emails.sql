-- 102: billing emails (Flitt payments part 3, 2026-11-19). Flitt's rule: before every automatic payment the
-- coach gets an email (or SMS) with the date and the amount; showing it in the app is not enough.
-- * charge_soon: 7 days before a monthly payment, 30 days before a yearly one (once per payment date),
--   11:00-20:00 Georgian time, only while automatic payment is on (card saved, not cancelled).
-- * receipt: after every paid first / automatic payment.  * failed: when an automatic payment failed.
-- Sent by the every-minute timer (api/nudges.js → claim_billing_emails, emails through Resend).
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table billing_reminders drop constraint if exists billing_reminders_kind_check;
alter table billing_reminders add constraint billing_reminders_kind_check check (kind in ('trial_3', 'trial_1', 'ended', 'charge_soon'));
alter table payments add column if not exists email_sent_at timestamptz;

create or replace function claim_billing_emails()
returns table (kind text, coach_id uuid, amount_tetri int, plan text, on_date timestamptz, last4 text)
language plpgsql security definer set search_path = public as $$
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  -- receipts and failed payments: right away, any time of day
  return query
  with done as (
    update payments p set email_sent_at = now()
    where p.email_sent_at is null and p.created_at > now() - interval '2 days'
      and ((p.status = 'approved' and p.kind in ('first', 'renewal'))
        or (p.status in ('declined', 'failed', 'expired') and p.kind = 'renewal'))
    returning p.coach_id as cid, p.status as st, p.amount_tetri as amt, p.plan as pl, p.card_last4 as l4
  )
  select case when d.st = 'approved' then 'receipt' else 'failed' end, d.cid, d.amt, d.pl, s.paid_until, coalesce(d.l4, c.last4)
  from done d
  left join subscriptions s on s.coach_id = d.cid
  left join payment_cards c on c.coach_id = d.cid;

  -- the notice before an automatic payment: only in the daytime
  if tnow < '11:00' or tnow >= '20:00' then return; end if;
  return query
  with due as (
    select s.coach_id as cid, s.plan as pl, s.paid_until as pu, c.last4 as l4
    from subscriptions s
    join payment_cards c on c.coach_id = s.coach_id
    join profiles pr on pr.id = s.coach_id and pr.role = 'coach' and pr.coach_status = 'approved' and not pr.blocked
    where s.provider = 'flitt' and s.pay_status = 'active' and not s.free_forever
      and feature_on_for('billing', s.coach_id)
      and (s.paid_until at time zone 'Asia/Tbilisi')::date - today
          between 0 and case when s.plan = 'yearly' then 30 else 7 end
  ), ins as (
    insert into billing_reminders as br (coach_id, kind, for_date)
    select d.cid, 'charge_soon', (d.pu at time zone 'Asia/Tbilisi')::date from due d
    on conflict do nothing
    returning br.coach_id
  )
  select 'charge_soon'::text, d.cid, q.amount_tetri, d.pl, d.pu, d.l4
  from ins join due d on d.cid = ins.coach_id
  cross join lateral billing_quote(d.cid, d.pl) q;
end;
$$;
revoke all on function claim_billing_emails() from public, anon, authenticated;
grant execute on function claim_billing_emails() to service_role;

notify pgrst, 'reload schema';
