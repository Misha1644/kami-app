-- 043: шанс редкой вещи (дороже 500) в сундуках — 1,5% вместо 0,005% (просьба автора).
-- Сундук за урок: 1,5% редкая, 1% обычная вещь (12% новичкам и вернувшимся), остальное монеты.
-- Сундук со скинами: 1,5% редкая, остальное — вещь до 500.
create or replace function public.open_chest(p_student uuid, p_type text)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_st public.students;
  v_roll double precision := random();
  v_item public.shop_items;
  v_rare boolean := false;
  v_amount int;
  v_boost text := public.chest_boost(p_student);
  v_item_chance double precision := case when v_boost is not null then 0.12 else 0.01 end;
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
