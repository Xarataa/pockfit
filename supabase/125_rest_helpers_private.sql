-- 125: security tidy-up for 124. day_followed_by_rest and held are only used inside other database functions
-- (which run as the owner), so the app does not need to call them directly. Run once in Supabase (Coach-app-EU).
revoke execute on function day_followed_by_rest(uuid) from authenticated;
revoke execute on function held(uuid, timestamptz) from authenticated;
