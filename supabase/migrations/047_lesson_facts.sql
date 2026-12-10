-- 047: факты для экрана после урока (как в Duolingo): каждый раз показываем другой.
-- Сравнение с другими — только когда есть хотя бы 10 учеников; иначе — личные цифры.
create or replace function public.lesson_facts(p_student uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
declare
  v_today int; v_others int; v_below int; v_days int; v_dbelow int;
  v_learned int; v_lo int; v_lbelow int;
  v_week date := date_trunc('week', current_date)::date;
  v_wlessons int; v_wdays int; v_total_lessons int; v_streak int;
  v_correct int; v_wrong int;
  v_facts jsonb := '[]'::jsonb;
begin
  perform public.assert_own_student(p_student);
  select coalesce(words_done + extra_words, 0) into v_today from public.activity_days where student_id = p_student and day = current_date;
  v_today := coalesce(v_today, 0);
  select count(*) into v_learned from public.progress where student_id = p_student and learned_at is not null;
  select coalesce(sum(lessons_done), 0), count(*) filter (where words_done > 0 or extra_words > 0)
    into v_wlessons, v_wdays from public.activity_days where student_id = p_student and day >= v_week;
  select coalesce(sum(lessons_done), 0) into v_total_lessons from public.activity_days where student_id = p_student;
  v_streak := coalesce((public.get_streak(p_student)->>'streak')::int, 0);
  select coalesce(sum(correct_count), 0), coalesce(sum(wrong_count), 0) into v_correct, v_wrong
    from public.progress where student_id = p_student and last_seen >= current_date;

  -- Сравнение с другими учениками (честно — только если их хотя бы 10).
  select count(*), count(*) filter (where words_done + extra_words < v_today) into v_others, v_below
    from public.activity_days where day = current_date and student_id <> p_student and (words_done > 0 or extra_words > 0);
  if v_today > 0 and v_others >= 10 and v_below * 100 / v_others >= 50 then
    v_facts := v_facts || jsonb_build_object('kind', 'others_today', 'pct', v_below * 100 / v_others, 'value', v_today);
  end if;
  select count(*), count(*) filter (where n < v_learned) into v_lo, v_lbelow
    from (select s.id, (select count(*) from public.progress p where p.student_id = s.id and p.learned_at is not null) n
            from public.students s where s.id <> p_student) t where n > 0;
  if v_learned > 0 and v_lo >= 10 and v_lbelow * 100 / v_lo >= 50 then
    v_facts := v_facts || jsonb_build_object('kind', 'others_learned', 'pct', v_lbelow * 100 / v_lo, 'value', v_learned);
  end if;
  -- Сравнение с собой.
  select count(*), count(*) filter (where words_done + extra_words < v_today) into v_days, v_dbelow
    from public.activity_days where student_id = p_student and day < current_date and (words_done > 0 or extra_words > 0);
  if v_today > 0 and v_days >= 3 and v_dbelow * 100 / v_days >= 50 then
    v_facts := v_facts || jsonb_build_object('kind', 'self', 'pct', v_dbelow * 100 / v_days, 'value', v_today);
  end if;
  -- Личные цифры.
  if v_today > 0 then v_facts := v_facts || jsonb_build_object('kind', 'today_answers', 'value', v_today); end if;
  if v_learned > 0 then v_facts := v_facts || jsonb_build_object('kind', 'learned_total', 'value', v_learned); end if;
  if v_wlessons > 0 then v_facts := v_facts || jsonb_build_object('kind', 'week_lessons', 'value', v_wlessons); end if;
  if v_wdays > 1 then v_facts := v_facts || jsonb_build_object('kind', 'week_days', 'value', v_wdays); end if;
  if v_total_lessons > 0 then v_facts := v_facts || jsonb_build_object('kind', 'total_lessons', 'value', v_total_lessons); end if;
  if v_streak > 1 then v_facts := v_facts || jsonb_build_object('kind', 'streak', 'value', v_streak); end if;
  if v_correct + v_wrong >= 5 and v_correct * 100 / (v_correct + v_wrong) >= 70 then
    v_facts := v_facts || jsonb_build_object('kind', 'accuracy_today', 'pct', v_correct * 100 / (v_correct + v_wrong), 'value', v_correct);
  end if;
  return v_facts;
end $f$;
grant execute on function public.lesson_facts(uuid) to authenticated;
