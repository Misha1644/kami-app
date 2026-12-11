-- Меньше вещей, ниже цены, больше вещей из сундуков.
--  * В магазине ≈100 вещей: остальные однотипные — «сняты с продажи» (retired). У кого есть — остаются.
--  * Цены сжаты: самая дорогая ≈15 000 (≈ год занятий), формула 100·(цена/100)^0.64, круглые суммы.
--  * Редкость по новым ценам: <150 обычное, 150–399 необычное, 400–1 499 редкое,
--    1 500–3 999 эпическое, 4 000–9 999 мифическое, от 10 000 легендарное.
--  * Расписание витрины по новым порогам: легендарные — раз в 2–3 месяца, мифические — раз в месяц.
--  * Сундук за урок: вещь 10% (25% новичкам и вернувшимся), дорогие (от 400) — по-прежнему 1,5%.
--  * Агент: не чаще 1 вещи в 2 дня, цены 100–15 000.

alter table public.shop_items add column if not exists retired boolean not null default false;

update public.shop_items set retired = true
 where kind in ('color', 'avatar', 'bg', 'music') and id not in ('avatar-a-bunny','avatar-a-cat-grey','avatar-a-dalmatian','avatar-a-frog','avatar-a-panda','avatar-a-penguin','avatar-a-tiger','avatar-astronaut','avatar-cat','avatar-corgi','avatar-dragon','avatar-fox','avatar-kami','avatar-kami-king','avatar-myth-fox','avatar-myth-lion','avatar-myth-panda','avatar-myth-penguin','avatar-octopus','avatar-owl','avatar-person','avatar-raccoon','avatar-robot','avatar-streak','avatar-unicorn','bg-checks-lilac','bg-clouds-sky','bg-confetti','bg-cream','bg-default','bg-dots-pink','bg-galaxy','bg-hearts-rose','bg-ice','bg-leaves','bg-mint','bg-myth-aurora','bg-myth-galaxy','bg-myth-rainbow','bg-myth-sunset','bg-notes','bg-numbers','bg-ocean','bg-oranges','bg-plus','bg-rose','bg-space','bg-stars','bg-streak','bg-stripes-sun','bg-zigzag-mint','color-black','color-blue','color-coral','color-diamond','color-gold','color-green','color-lemon','color-orange','color-pink','color-platinum','color-plus','color-purple','color-ruby','color-streak','color-teal','hat-beanie','hat-cap','hat-chef','hat-crown','hat-grad','hat-myth-crown','hat-myth-viking','hat-myth-wizard','hat-party','new-hat-20261122-1','new-hat-20261125-1','new-hat-20261129-1','new-hat-20261203-1','new-hat-20261207-1','new-world-20261208-1','skin-aurora','skin-candy','skin-confetti','skin-cosmic','skin-dots-green','skin-dots-pink','skin-dragon','skin-galaxy','skin-giraffe','skin-neon-tiger','skin-night-confetti','skin-rainbow','skin-stars','skin-sunset','skin-tiger','world-alien','world-beach','world-crystal','world-desert','world-sea','world-space');

update public.shop_items
   set price = greatest(100, case when 100 * power(greatest(price, 100) / 100.0, ln(150) / ln(2500)) < 1000
                                   then round(100 * power(greatest(price, 100) / 100.0, ln(150) / ln(2500)) / 50) * 50
                                   else round(100 * power(greatest(price, 100) / 100.0, ln(150) / ln(2500)) / 500) * 500 end)::int
 where price > 0 and kind in ('color', 'avatar', 'bg', 'hat', 'world');

create or replace function public.shop_eligible(i public.shop_items)
returns boolean language sql stable set search_path = '' as $$
  select i.kind in ('avatar', 'color', 'bg') and i.price > 0 and not i.plus_only and not i.exclusive
     and not i.retired and not public.is_default_item(i.id);
$$;

create or replace function public.shop_gap(p_price int)
returns int language sql volatile set search_path = '' as $$
  select case when p_price >= 10000 then 60 + floor(random() * 31)::int
              when p_price >= 4000 then 20 + floor(random() * 11)::int
              else 9 + floor(random() * 6)::int end;
$$;

-- график снятых вещей больше не нужен
delete from public.shop_plan p using public.shop_items i where i.id = p.item_id and i.retired;

create or replace function public.random_unowned_item(p_student uuid, p_legendary boolean)
 returns public.shop_items language sql security definer set search_path to '' as $function$
  select i.* from public.shop_items i
  where i.kind in ('color', 'avatar', 'bg', 'hat', 'world') and not i.plus_only and not i.exclusive and not i.retired
    and i.price > 0 and not public.is_default_item(i.id)
    and (case when p_legendary then i.price >= 400 else i.price < 400 end)
    and not exists (select 1 from public.student_items s where s.student_id = p_student and s.item_id = i.id)
  order by random() limit 1
$function$;

CREATE OR REPLACE FUNCTION public.open_chest(p_student uuid, p_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_st public.students;
  v_roll double precision := random();
  v_item public.shop_items;
  v_rare boolean := false;
  v_amount int;
  v_boost text := public.chest_boost(p_student);
  v_item_chance double precision := case when v_boost is not null then 0.25 else 0.10 end;
begin
  perform public.assert_own_student(p_student);
  select * into v_st from public.students where id = p_student for update;

  if p_type = 'lesson' then
    if v_st.chests_lesson < 1 then raise exception 'no chest'; end if;
    update public.students set chests_lesson = chests_lesson - 1 where id = p_student;
    if v_roll < 0.015 then
      v_item := public.random_unowned_item(p_student, true);
      v_rare := v_item.id is not null;
    elsif v_roll < 0.015 + v_item_chance then
      v_item := public.random_unowned_item(p_student, false);
    end if;
    if v_item.id is null then
      v_amount := 1 + floor(random() * 15)::int;
    end if;
  elsif p_type = 'skin' then
    if v_st.chests_skin < 1 then raise exception 'no chest'; end if;
    update public.students set chests_skin = chests_skin - 1 where id = p_student;
    if v_roll < 0.015 then
      v_item := public.random_unowned_item(p_student, true);
      v_rare := v_item.id is not null;
    end if;
    if v_item.id is null then
      v_item := public.random_unowned_item(p_student, false);
    end if;
    if v_item.id is null then
      v_amount := 600;
    end if;
  else
    raise exception 'bad chest';
  end if;

  if v_item.id is not null then
    insert into public.student_items (student_id, item_id) values (p_student, v_item.id);
  else
    update public.students set coins = coins + v_amount where id = p_student;
  end if;

  select * into v_st from public.students where id = p_student;
  return jsonb_build_object(
    'type', case when v_item.id is not null then 'item' else 'coins' end,
    'amount', v_amount,
    'item', case when v_item.id is not null then jsonb_build_object('id', v_item.id, 'kind', v_item.kind,
      'title', v_item.title_ru, 'value', v_item.value, 'price', v_item.price) end,
    'legendary', v_rare,
    'boost', v_boost,
    'coins', v_st.coins, 'chests_lesson', v_st.chests_lesson, 'chests_skin', v_st.chests_skin);
end;
$function$;

-- вещь дня — от 400 монет (цены стали ниже)
create or replace function public.ensure_shop_rotation(p_day date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_day_start timestamptz := p_day::timestamp at time zone 'Europe/Madrid';
begin
  if exists (select 1 from public.shop_rotation where day = p_day) then return; end if;
  perform pg_advisory_xact_lock(hashtext('kami-shop-rotation'));
  if exists (select 1 from public.shop_rotation where day = p_day) then return; end if;

  -- 0) график для вещей, у которых его ещё нет: свежие новинки — сразу, остальные — случайно в пределах периода
  insert into public.shop_plan (item_id, next_start, stay)
    select i.id,
           case when i.added_at >= v_day_start - interval '3 days'
                     and not exists (select 1 from public.shop_rotation s where s.item_id = i.id)
                then p_day
                else p_day + floor(random() * public.shop_gap(i.price))::int end,
           public.shop_stay()
      from public.shop_items i
     where public.shop_eligible(i) and not exists (select 1 from public.shop_plan p where p.item_id = i.id);

  -- 1) у кого окно на витрине закончилось — следующее (если приложение долго не открывали, сдвигаем несколько раз)
  loop
    update public.shop_plan p
       set next_start = p.next_start + public.shop_gap(i.price), stay = public.shop_stay()
      from public.shop_items i
     where i.id = p.item_id and p.next_start + p.stay <= p_day;
    exit when not found;
  end loop;

  -- 2) на витрину — все, у кого сегодня окно
  insert into public.shop_rotation (day, item_id, tag)
    select p_day, p.item_id,
           case when not exists (select 1 from public.shop_rotation s where s.item_id = p.item_id and s.day < p_day) then 'new'
                when p.next_start = p_day then 'back' end
      from public.shop_plan p join public.shop_items i on i.id = p.item_id
     where public.shop_eligible(i) and p.next_start <= p_day and p_day < p.next_start + p.stay;

  -- 3) вещь дня: самая дорогая из тех, у кого сегодня последний день (от 1 000 монет)
  update public.shop_rotation r set featured = true
   where r.day = p_day and r.item_id = (
     select p.item_id from public.shop_plan p join public.shop_items i on i.id = p.item_id
      join public.shop_rotation x on x.item_id = p.item_id and x.day = p_day
      where p.next_start + p.stay - 1 = p_day and i.price >= 400
      order by i.price desc, random() limit 1);

  -- 4) сколько дней вещи не было (для «вернулось спустя …»)
  update public.shop_rotation r
     set away_days = p_day - (select max(s.day) from public.shop_rotation s where s.item_id = r.item_id and s.day < p_day)
   where r.day = p_day and r.tag = 'back';
end;
$$;

CREATE OR REPLACE FUNCTION public.add_new_item(p_kind text, p_title_ru text, p_title_en text, p_title_ar text, p_value text, p_price integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'Europe/Madrid'
AS $function$
declare
  v_id text;
  v_n int;
  v_hex text := '#[0-9A-Fa-f]{6}';
  v_patterns text := '(oranges|stars|confetti|notes|numbers|leaves|ocean|space|galaxy|dots|stripes|checks|hearts|clouds|zigzag)';
  v_animals text := '(cat-grey|cat-black|cat-white|tiger|dog|dalmatian|bunny|bunny-brown|mouse|hamster|panda|koala|lion|monkey|bear-brown|polar-bear|pig|cow|sheep|frog|penguin|chick|duck|hedgehog|fox-arctic)';
  v_hats text := '(cap|beanie|grad|party|chef|crown|tophat|beret|wizard|bow|flower|viking)';
  v_worlds text := '(meadow|orchard|beach|desert|sea|alien|space|crystal)';
begin
  if p_kind not in ('color', 'bg', 'avatar', 'hat', 'world') then raise exception 'kind: color, bg, avatar, hat или world'; end if;
  if p_kind = 'color' and p_value !~ ('^(' || v_hex || '|k:(dots|confetti|stripes|spots|stars|rainbow)(~' || v_hex || '){1,6})$') then
    raise exception 'цвет: #RRGGBB или k:<узор>~#ЦВЕТ~#ЦВЕТ…'; end if;
  if p_kind = 'bg' and p_value !~ ('^(' || v_hex || '|pattern:' || v_patterns || ':' || v_hex
                                   || '|grad:' || v_hex || '(~' || v_hex || '){1,4}(:' || v_patterns || ')?)$') then
    raise exception 'фон: #RRGGBB, pattern:<узор>:#RRGGBB или grad:#ЦВЕТ~#ЦВЕТ[~…][:<узор>]'; end if;
  if p_kind = 'avatar' and p_value !~ ('^a:' || v_animals || '~' || v_hex || '~' || v_hex || '$') then
    raise exception 'аватар: a:<зверёк>~#ОКРАС~#ФОН'; end if;
  if p_kind = 'hat' and p_value !~ ('^h:' || v_hats || '~' || v_hex || '~' || v_hex || '$') then
    raise exception 'головной убор: h:<форма>~#ОСНОВНОЙ~#АКЦЕНТ, формы: cap, beanie, grad, party, chef, crown, tophat, beret, wizard, bow, flower, viking'; end if;
  if p_kind = 'hat' and exists (select 1 from public.shop_items where kind = 'hat' and source = 'agent'
                                 and added_at > now() - interval '3 days') then
    raise exception 'головной убор уже добавлялся за последние 3 дня — выбери цвет, фон или аватар'; end if;
  if p_kind = 'world' and p_value !~ ('^w:' || v_worlds || '~' || v_hex || '~' || v_hex || '~' || v_hex || '$') then
    raise exception 'мир: w:<основа>~#ВЕРХ~#НИЗ~#ТРОПИНКА, основы: meadow, orchard, beach, desert, sea, alien, space, crystal'; end if;
  if p_kind = 'world' and exists (select 1 from public.shop_items where kind = 'world' and source = 'agent'
                                   and added_at > now() - interval '5 days') then
    raise exception 'мир уже добавлялся за последние 5 дней — выбери другой вид'; end if;
  if p_price not between 100 and 15000 then raise exception 'цена: от 100 до 15 000'; end if;
  if char_length(coalesce(p_title_ru, '')) not between 2 and 24
     or char_length(coalesce(p_title_en, '')) not between 2 and 30
     or char_length(coalesce(p_title_ar, '')) not between 2 and 30 then
    raise exception 'название: ru 2–24, en/ar 2–30 символов'; end if;
  if exists (select 1 from public.shop_items where lower(title_ru) = lower(p_title_ru)) then
    raise exception 'такое название уже есть: %', p_title_ru; end if;
  if exists (select 1 from public.shop_items where kind = p_kind and lower(value) = lower(p_value)) then
    raise exception 'такая вещь уже есть: %', p_value; end if;
  if exists (select 1 from public.shop_items where source = 'agent' and added_at > now() - interval '44 hours') then
    raise exception 'новинка уже была вчера или сегодня — следующая не раньше чем через 2 дня'; end if;
  select count(*) into v_n from public.shop_items
   where source = 'agent' and (added_at at time zone 'Europe/Madrid')::date = current_date;

  v_id := 'new-' || p_kind || '-' || to_char(current_date, 'YYYYMMDD') || '-' || (v_n + 1);
  insert into public.shop_items (id, kind, title_ru, title_en, title_ar, price, value, sort, plus_only, source, added_at)
  values (v_id, p_kind, p_title_ru, p_title_en, p_title_ar, p_price, p_value,
          1000 + (select count(*) from public.shop_items where source = 'agent')::int, false, 'agent', now());
  return v_id;
end;
$function$;
