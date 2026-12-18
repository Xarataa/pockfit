-- Home screen with widgets (2026-11-23, mock-up marketing/home-widgets-mockup.png).
-- * profiles.home_widgets: the widgets this person picked for Home, in order (at most 4). Empty (null) =
--   the default widgets for their role. Saved by the person themselves ("update own profile" rule).
-- * a new switch in Admin → Updates → Launch: "Home screen with widgets" (starts Off). Chosen = only the
--   chosen accounts see the Home tab (to test). On = everyone, and the app opens on Home.
-- Needs 63. Run in a new query in Coach-app-EU BEFORE pushing the code. Safe to run again.

alter table profiles add column if not exists home_widgets text[];

alter table profiles drop constraint if exists profiles_home_widgets_max;
alter table profiles add constraint profiles_home_widgets_max
  check (home_widgets is null or cardinality(home_widgets) <= 4);

insert into features (key, update_no, sort) values ('home', 0, 5)
on conflict (key) do nothing;
