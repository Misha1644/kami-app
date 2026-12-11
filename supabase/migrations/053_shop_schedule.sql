-- Новое расписание витрины: у каждой вещи свой график.
--   Обычные вещи (до 5 000)        — возвращаются каждые 9–14 дней (не реже раза в 2 недели).
--   Легендарные (5 000–74 999)      — каждые 20–30 дней (раз в месяц).
--   Мифические (от 75 000)          — каждые 60–90 дней (раз в 3 месяца).
--   На витрине вещь стоит обычно 2–3 дня (70%), иногда 1 день (15%) или 4–5 дней (15%).
--   Новинки (добавлены за последние 3 дня и ещё не были на витрине) появляются сразу.
-- В среднем на витрине ≈ 35 вещей в день (≈ 12 каждого вида).

create table if not exists public.shop_plan (
  item_id text primary key references public.shop_items(id) on delete cascade,
  next_start date not null,
  stay int not null
);
alter table public.shop_plan enable row level security;

-- Через сколько дней (от начала до начала) вещь вернётся.
create or replace function public.shop_gap(p_price int)
returns int language sql volatile set search_path = '' as $$
  select case when p_price >= 75000 then 60 + floor(random() * 31)::int
              when p_price >= 5000 then 20 + floor(random() * 11)::int
              else 9 + floor(random() * 6)::int end;
$$;
-- Сколько дней вещь стоит на витрине.
create or replace function public.shop_stay()
returns int language plpgsql volatile set search_path = '' as $$
declare r double precision := random();
begin
  if r < 0.15 then return 1; end if;
  if r < 0.85 then return 2 + floor(random() * 2)::int; end if;
  return 4 + floor(random() * 2)::int;
end; $$;
revoke all on function public.shop_gap(int), public.shop_stay() from public, anon, authenticated;

create or replace function public.shop_eligible(i public.shop_items)
returns boolean language sql stable set search_path = '' as $$
  select i.kind in ('avatar', 'color', 'bg') and i.price > 0 and not i.plus_only and not i.exclusive
     and not public.is_default_item(i.id);
$$;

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
      where p.next_start + p.stay - 1 = p_day and i.price >= 1000
      order by i.price desc, random() limit 1);

  -- 4) сколько дней вещи не было (для «вернулось спустя …»)
  update public.shop_rotation r
     set away_days = p_day - (select max(s.day) from public.shop_rotation s where s.item_id = r.item_id and s.day < p_day)
   where r.day = p_day and r.tag = 'back';
end;
$$;
revoke all on function public.ensure_shop_rotation(date) from public, anon, authenticated;

-- Витрина на сегодня: + сколько дней вещь ещё будет (left: 1 — последний день).
create or replace function public.shop_today()
returns jsonb language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
begin
  perform public.ensure_shop_rotation(current_date);
  return jsonb_build_object(
    'day', current_date,
    'next_at', (current_date + 1)::timestamp at time zone 'Europe/Madrid',
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', r.item_id, 'tag', r.tag, 'featured', r.featured, 'away', r.away_days,
                                                           'left', greatest(1, p.next_start + p.stay - current_date)))
                       from public.shop_rotation r left join public.shop_plan p on p.item_id = r.item_id
                       where r.day = current_date), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.shop_today() from public, anon;
grant execute on function public.shop_today() to authenticated;

-- Начальный график. Кто сегодня на витрине — остаётся ещё 1–3 дня; остальные — случайно в пределах периода.
insert into public.shop_plan (item_id, next_start, stay)
select i.id,
       case when exists (select 1 from public.shop_rotation r where r.item_id = i.id and r.day = (now() at time zone 'Europe/Madrid')::date)
            then (now() at time zone 'Europe/Madrid')::date
            else (now() at time zone 'Europe/Madrid')::date + 1 + floor(random() * (public.shop_gap(i.price) - 1))::int end,
       case when exists (select 1 from public.shop_rotation r where r.item_id = i.id and r.day = (now() at time zone 'Europe/Madrid')::date)
            then 1 + floor(random() * 3)::int
            else public.shop_stay() end
  from public.shop_items i
 where public.shop_eligible(i)
on conflict (item_id) do nothing;
