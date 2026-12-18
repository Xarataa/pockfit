-- 132: Program shop fix (security review of 131): a bought program could get two starts if Start was tapped twice
-- at the very same moment. Now the purchase row is locked while it is checked, and the database allows only one
-- assignment per purchase. Needs 131. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

create unique index if not exists assignments_one_per_purchase on assignments (shop_purchase_id) where shop_purchase_id is not null;

create or replace function start_bought_program(p_purchase uuid, p_start date, p_replace boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare
  b program_purchases%rowtype;
begin
  -- lock my purchase, then check it: a second tap waits here and then sees it already started
  select * into b from program_purchases where id = p_purchase and buyer_id = auth.uid() for update;
  if b.id is null or b.status <> 'paid' or b.assignment_id is not null then
    raise exception 'This program is not bought or already started.';
  end if;
  perform shop_make_assignment(p_purchase, p_start, p_replace);
  return my_shop_program();
end $$;
revoke all on function start_bought_program(uuid, date, boolean) from public, anon;
grant execute on function start_bought_program(uuid, date, boolean) to authenticated;

notify pgrst, 'reload schema';
