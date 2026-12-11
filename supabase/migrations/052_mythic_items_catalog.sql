-- Мифические вещи (от 75 000) и данные для каталога «Все предметы».

-- Когда каждая вещь была на витрине в последний раз (до сегодня) и сколько раз всего.
create or replace function public.items_last_seen()
returns jsonb language sql stable security definer
set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
  select coalesce(jsonb_object_agg(item_id, jsonb_build_object('last', last_day, 'times', times)), '{}'::jsonb)
    from (select item_id,
                 max(day) filter (where day < current_date) as last_day,
                 count(*) filter (where day <= current_date) as times
            from public.shop_rotation group by item_id) t;
$$;
grant execute on function public.items_last_seen() to authenticated;

insert into public.shop_items (id, kind, title_ru, title_en, title_ar, price, value, sort) values
  ('skin-aurora', 'color', 'Северное сияние', 'Northern lights', 'الشفق القطبي', 75000, 'k:rainbow~#00C9A7~#2EC4F1~#5B8DEF~#9B6BFF~#E05CC1', 1301),
  ('skin-sunset', 'color', 'Закатный Ками', 'Sunset Kami', 'كامي الغروب', 80000, 'k:rainbow~#FF5E62~#FF8C42~#FFC857~#FF6FB5', 1302),
  ('skin-night-confetti', 'color', 'Ночное конфетти', 'Night confetti', 'كونفيتي الليل', 90000, 'k:confetti~#1E2240~#FF5E9C~#3DDC97~#FFC857', 1303),
  ('skin-neon-tiger', 'color', 'Неоновый тигр', 'Neon tiger', 'النمر النيون', 100000, 'k:stripes~#1E1E2E~#39FF88', 1304),
  ('skin-galaxy', 'color', 'Галактический Ками', 'Galaxy Kami', 'كامي المجرة', 120000, 'k:stars~#1B1240~#F5C443~#7FD6E8', 1305),
  ('skin-dragon', 'color', 'Драконий Ками', 'Dragon Kami', 'كامي التنين', 150000, 'k:spots~#1F8F5A~#F5C443~#E4572E', 1306),
  ('skin-cosmic', 'color', 'Космическая радуга', 'Cosmic rainbow', 'قوس قزح الكوني', 250000, 'k:rainbow~#7F5AF0~#2CB1BC~#3DDC97~#F5C443~#F25C54~#E05CC1', 1307),
  ('avatar-myth-fox', 'avatar', 'Ледяной лис', 'Ice fox', 'الثعلب الجليدي', 75000, 'a:fox-arctic~#7FD6E8~#5B2BB5', 1311),
  ('avatar-myth-penguin', 'avatar', 'Неоновый пингвин', 'Neon penguin', 'البطريق النيون', 85000, 'a:penguin~#2EC4F1~#E05CC1', 1312),
  ('avatar-myth-lion', 'avatar', 'Огненный лев', 'Fire lion', 'الأسد الناري', 90000, 'a:lion~#E4572E~#FFC857', 1313),
  ('avatar-myth-panda', 'avatar', 'Золотая панда', 'Golden panda', 'الباندا الذهبية', 110000, 'a:panda~#F5C443~#7F5AF0', 1314),
  ('bg-myth-rainbow', 'bg', 'Радужное небо', 'Rainbow sky', 'سماء قوس قزح', 75000, 'grad:#FFE3E3~#FFF4D6~#E3F9E5~#E0EDFF~#F0E5FF', 1321),
  ('bg-myth-sunset', 'bg', 'Закатный фон', 'Sunset background', 'خلفية الغروب', 80000, 'grad:#FFE1D6~#FFE9C7~#FFD6E8:clouds', 1322),
  ('bg-myth-aurora', 'bg', 'Полярное сияние', 'Polar lights', 'الأضواء القطبية', 100000, 'grad:#D9FFF5~#DDEBFF~#F2E3FF:stars', 1323),
  ('bg-myth-galaxy', 'bg', 'Звёздная пыль', 'Stardust', 'غبار النجوم', 150000, 'grad:#E6E0FF~#D8F1FF~#FFE0F4:galaxy', 1324),
  ('hat-myth-wizard', 'hat', 'Звёздный колпак', 'Starry wizard hat', 'قبعة الساحر النجمية', 80000, 'h:wizard~#5B2BB5~#7FD6E8', 1331),
  ('hat-myth-viking', 'hat', 'Шлем короля викингов', 'Viking king helmet', 'خوذة ملك الفايكنغ', 90000, 'h:viking~#C0C7D1~#F5C443', 1332),
  ('hat-myth-crown', 'hat', 'Радужная корона', 'Rainbow crown', 'تاج قوس قزح', 100000, 'h:crown~#F5C443~#E05CC1', 1333)
on conflict (id) do nothing;

-- Сегодня — на витрину новинками.
insert into public.shop_rotation (day, item_id, tag)
select (now() at time zone 'Europe/Madrid')::date, id, 'new' from public.shop_items
 where (id like 'skin-%' or id like 'avatar-myth-%' or id like 'bg-myth-%') and price >= 75000
   and not exists (select 1 from public.shop_rotation r where r.item_id = shop_items.id and r.day = (now() at time zone 'Europe/Madrid')::date);
