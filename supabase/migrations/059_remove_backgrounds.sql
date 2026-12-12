-- Фоны убраны из игры (решение пользователя 12 дек).
--  * все фоны, кроме стандартного, сняты с продажи и не выпадают из сундуков;
--  * купившим — возврат монет по текущей цене, у всех стандартный фон;
--  * агент больше не добавляет фоны.
update public.students s
   set coins = s.coins + coalesce((select sum(i.price) from public.student_items si join public.shop_items i on i.id = si.item_id
                                    where si.student_id = s.id and i.kind = 'bg' and i.price > 0), 0),
       bg = 'bg-default';
delete from public.student_items si using public.shop_items i where i.id = si.item_id and i.kind = 'bg';
update public.shop_items set retired = true where kind = 'bg' and id <> 'bg-default';
delete from public.shop_plan p using public.shop_items i where i.id = p.item_id and i.kind = 'bg';
delete from public.shop_rotation r using public.shop_items i
 where i.id = r.item_id and i.kind = 'bg' and r.day >= (now() at time zone 'Europe/Madrid')::date;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.add_new_item(text,text,text,text,text,integer)'::regprocedure);
  d := replace(d,
    $q$if p_kind not in ('color', 'bg', 'avatar', 'hat', 'world') then raise exception 'kind: color, bg, avatar, hat или world'; end if;$q$,
    $q$if p_kind not in ('color', 'avatar', 'hat', 'world') then raise exception 'kind: color, avatar, hat или world (фонов в игре больше нет)'; end if;$q$);
  execute d;
end $$;
