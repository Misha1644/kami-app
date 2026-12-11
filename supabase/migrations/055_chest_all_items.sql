-- Из сундуков — любые вещи приложения: Ками, аватары, фоны, головные уборы и миры
-- (кроме «с Плюсом», эксклюзивов, бесплатных и базовых). Шансы те же: дороже 500 — редкие 1,5%.
create or replace function public.random_unowned_item(p_student uuid, p_legendary boolean)
 returns public.shop_items language sql security definer set search_path to '' as $function$
  select i.* from public.shop_items i
  where i.kind in ('color', 'avatar', 'bg', 'hat', 'world') and not i.plus_only and not i.exclusive and i.price > 0
    and not public.is_default_item(i.id)
    and (case when p_legendary then i.price > 500 else i.price <= 500 end)
    and not exists (select 1 from public.student_items s where s.student_id = p_student and s.item_id = i.id)
  order by random() limit 1
$function$;
