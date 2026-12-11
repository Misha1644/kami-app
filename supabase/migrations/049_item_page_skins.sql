-- Страница предмета в профиле: цена и когда вещь последний раз была в магазине.
create or replace function public.item_history(p_item text)
returns jsonb language sql stable security definer
set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
  select jsonb_build_object(
    'in_shop_today', exists (select 1 from public.shop_rotation r where r.item_id = p_item and r.day = current_date),
    'last_day', (select max(r.day) from public.shop_rotation r where r.item_id = p_item and r.day < current_date),
    'times', (select count(*) from public.shop_rotation r where r.item_id = p_item and r.day <= current_date),
    'first_day', (select min(r.day) from public.shop_rotation r where r.item_id = p_item)
  );
$$;
grant execute on function public.item_history(text) to authenticated;

-- Узорчатые Ками: 'k:УЗОР~#ОСНОВНОЙ~#ЦВЕТ…' (рисует src/components/Kami.js).
insert into public.shop_items (id, kind, title_ru, title_en, title_ar, price, value, sort) values
  ('skin-dots-green', 'color', 'Ками в горошек', 'Polka-dot Kami', 'كامي المنقّط', 500, 'k:dots~#3DB37F~#F5E663', 1201),
  ('skin-dots-pink', 'color', 'Розовый в горошек', 'Pink polka dots', 'وردي منقّط', 600, 'k:dots~#F28DB2~#FFFFFF', 1202),
  ('skin-confetti', 'color', 'Конфетти Ками', 'Confetti Kami', 'كامي الكونفيتي', 900, 'k:confetti~#D8F3E8~#F25C54~#3D7BF2~#F5A623', 1203),
  ('skin-giraffe', 'color', 'Жирафий Ками', 'Giraffe Kami', 'كامي الزرافة', 1000, 'k:spots~#F5E6C8~#8B5A2B~#C98A4B', 1204),
  ('skin-tiger', 'color', 'Тигровый Ками', 'Tiger Kami', 'كامي النمر', 1200, 'k:stripes~#F5A623~#5A3A1E', 1205),
  ('skin-candy', 'color', 'Леденцовый Ками', 'Candy cane Kami', 'كامي الحلوى', 1500, 'k:stripes~#FFFFFF~#F25C54', 1206),
  ('skin-stars', 'color', 'Звёздный Ками', 'Starry Kami', 'كامي النجوم', 2000, 'k:stars~#2B2F6B~#F5C443~#FFFFFF', 1207),
  ('skin-rainbow', 'color', 'Радужный Ками', 'Rainbow Kami', 'كامي قوس قزح', 3500, 'k:rainbow~#F25C54~#F5A623~#F5D33A~#3DB37F~#3D7BF2~#9B6BFF', 1208)
on conflict (id) do nothing;

-- Сразу на витрину сегодня — как новинки.
insert into public.shop_rotation (day, item_id, tag)
select (now() at time zone 'Europe/Madrid')::date, id, 'new' from public.shop_items
 where id like 'skin-%'
   and not exists (select 1 from public.shop_rotation r where r.item_id = shop_items.id and r.day = (now() at time zone 'Europe/Madrid')::date);
