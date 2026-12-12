-- 12 дек: магазин всегда одинаковый и маленький — внимание на учёбе.
-- Оставляем простые цвета Ками (+ радужный), ~10 аватаров, 8 головных уборов, 4 мира, заморозку.
-- Остальное снимаем с продажи (retired): у кого есть — остаётся.
update public.shop_items set retired = true
 where kind in ('color', 'avatar', 'hat', 'world', 'chest')
   and not public.is_default_item(id)
   and id not in (
     'color-streak', 'color-green', 'color-plus', 'color-blue', 'color-lemon', 'color-pink', 'color-teal',
     'color-orange', 'color-ruby', 'color-black', 'color-purple', 'color-coral', 'color-gold', 'skin-rainbow',
     'avatar-streak', 'avatar-person', 'avatar-kami', 'avatar-cat', 'avatar-corgi', 'avatar-fox', 'avatar-owl',
     'avatar-robot', 'avatar-a-panda', 'avatar-a-penguin', 'avatar-dragon', 'avatar-unicorn',
     'hat-cap', 'hat-party', 'hat-beanie', 'hat-chef', 'hat-grad', 'new-hat-20261122-1', 'new-hat-20261125-1', 'hat-crown',
     'world-space', 'world-crystal', 'world-beach', 'world-sea');
update public.shop_items set retired = false
 where id in ('skin-rainbow', 'avatar-a-panda', 'avatar-a-penguin', 'new-hat-20261122-1', 'new-hat-20261125-1');
-- Радужный Ками — главная дорогая цель.
update public.shop_items set price = 2500 where id = 'skin-rainbow';

-- Покупка: без витрины дня. Снятое с продажи и сундуки не продаются.
create or replace function public.buy_item(p_student uuid, p_item text)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $function$
declare
  v_item public.shop_items;
  v_st public.students;
begin
  perform public.assert_own_student(p_student);
  select * into v_st from public.students where id = p_student for update;
  select * into v_item from public.shop_items where id = p_item;
  if not found then raise exception 'item not found'; end if;
  if v_item.exclusive or coalesce(v_item.retired, false) or v_item.kind = 'chest' then raise exception 'not for sale'; end if;
  if v_item.plus_only and not public.student_has_plus(p_student) then raise exception 'plus only'; end if;
  if v_item.kind <> 'freeze' and (public.is_default_item(p_item) or exists (
      select 1 from public.student_items where student_id = p_student and item_id = p_item)) then
    raise exception 'already owned';
  end if;
  if v_item.kind = 'freeze' and v_st.streak_freezes >= 5 then raise exception 'max freezes'; end if;
  if v_st.coins < v_item.price then raise exception 'not enough coins'; end if;

  update public.students set coins = coins - v_item.price where id = p_student;
  if v_item.kind = 'freeze' then
    update public.students set streak_freezes = streak_freezes + 1 where id = p_student;
  else
    insert into public.student_items (student_id, item_id) values (p_student, p_item);
  end if;
  select * into v_st from public.students where id = p_student;
  return jsonb_build_object('coins', v_st.coins, 'freezes', v_st.streak_freezes,
    'kami_color', v_st.kami_color, 'avatar', v_st.avatar, 'bg', v_st.bg, 'music', v_st.music, 'hat', v_st.hat,
    'chests_lesson', v_st.chests_lesson, 'chests_skin', v_st.chests_skin);
end;
$function$;

-- Задания дня: за все три — сундук + заморозка серии (вместо ежедневной награды и награды за серию).
create or replace function public.claim_quest(p_student uuid, p_quest text)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $function$
declare
  v_state jsonb; v_q jsonb; v_left int; v_bonus boolean := false; v_st public.students;
begin
  perform public.assert_own_student(p_student);
  perform 1 from public.students where id = p_student for update;
  v_state := public.daily_quests(p_student);
  select q.value into v_q from jsonb_array_elements(v_state->'quests') q where q.value->>'id' = p_quest;
  if v_q is null then raise exception 'quest not today'; end if;
  if (v_q->>'claimed')::boolean then raise exception 'already claimed'; end if;
  if (v_q->>'progress')::int < (v_q->>'target')::int then raise exception 'quest not done'; end if;
  insert into public.quest_claims (student_id, day, quest_id, points) values (p_student, current_date, p_quest, 20);
  update public.students set coins = coins + (v_q->>'reward')::int where id = p_student;
  select count(*) into v_left from public.quests_today(p_student) q
   where not exists (select 1 from public.quest_claims c where c.student_id = p_student and c.day = current_date and c.quest_id = q.id);
  if v_left = 0 then
    insert into public.quest_claims (student_id, day, quest_id, points) values (p_student, current_date, 'all', 40) on conflict do nothing;
    if found then
      update public.students set chests_lesson = chests_lesson + 1,
                                 streak_freezes = least(5, streak_freezes + 1)
       where id = p_student;
      v_bonus := true;
    end if;
  end if;
  select * into v_st from public.students where id = p_student;
  return jsonb_build_object('coins', v_st.coins, 'reward', (v_q->>'reward')::int, 'bonus_chest', v_bonus,
                            'chests_lesson', v_st.chests_lesson, 'freezes', v_st.streak_freezes,
                            'league_points', case when v_bonus then 60 else 20 end);
end $function$;

-- Новых вещей больше не добавляем: агент выключен, магазин фиксированный.
revoke execute on function public.add_new_item(text, text, text, text, text, integer) from public, anon, authenticated;

-- Тестовые монеты перед релизом — обнуляем.
update public.students set coins = 0;
