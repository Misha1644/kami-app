-- 12 дек: профиль друга из лиги. Открыть можно только свой профиль или профиль друга (дружба принята,
-- у обоих друзья включены). Показываем только: ник, аватар (с цветом Ками и шапкой), уровень,
-- очки лиги за эту неделю и вещи, которые у него есть (купленные или из сундуков). Никаких других данных.
create or replace function public.friend_profile(p_student uuid, p_other uuid)
 returns jsonb language plpgsql stable security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
declare v_week date := date_trunc('week', current_date)::date; v_s public.students;
begin
  perform public.assert_own_student(p_student);
  if p_other <> p_student then
    if not public.friends_allowed(p_student) then raise exception 'friends off'; end if;
    if not exists (select 1 from public.friendships f
                    where f.status = 'accepted'
                      and ((f.a = p_student and f.b = p_other) or (f.b = p_student and f.a = p_other))) then
      raise exception 'not friends';
    end if;
    if not exists (select 1 from public.students where id = p_other and friends_enabled) then raise exception 'not friends'; end if;
  end if;
  select * into v_s from public.students where id = p_other;
  return jsonb_build_object(
    'id', v_s.id,
    'nickname', v_s.nickname,
    'me', p_other = p_student,
    'avatar', (select value from public.shop_items where id = v_s.avatar),
    'kami_color', (select value from public.shop_items where id = v_s.kami_color),
    'hat', (select value from public.shop_items where id = v_s.hat),
    'level', public.level_of(public.correct_total(v_s.id)),
    'week_score', coalesce((select t.score from public.league_table(p_student, v_week) t where t.id = p_other), 0),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'value', i.value, 'price', i.price,
                         'title_ru', i.title_ru, 'title_en', i.title_en, 'title_ar', i.title_ar, 'exclusive', i.exclusive)
                         order by i.kind, i.price desc)
                       from public.student_items si join public.shop_items i on i.id = si.item_id
                      where si.student_id = p_other and i.kind in ('color', 'avatar', 'hat', 'world') and not coalesce(i.retired, false)), '[]'::jsonb)
  );
end $$;
grant execute on function public.friend_profile(uuid, uuid) to authenticated;
