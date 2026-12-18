-- 71: the two skins are built (src/skins/sticker.css, retro.css), so they go on sale in the Plates shop:
-- clients can buy them with Plates, coaches can pick them free (Profile → Skin). Needs 70.
-- Run in a new query. Safe to run again.
update shop_items set active = true where key in ('skin_bold_sticker', 'skin_retro_gym');
notify pgrst, 'reload schema';
