-- 045: «лучше, чем N% учеников» после урока и «Итоги года».
-- Сравнение с другими — только когда есть хотя бы 10 учеников для сравнения; иначе честно
-- сравниваем с собственными прошлыми днями.

-- Самая длинная серия дней с занятиями за период: выходные (сб, вс) серию не рвут.
create or replace function public.longest_run(p_student uuid, p_from date, p_to date)
 returns int language plpgsql stable security definer set search_path to '' as $f$
declare
  r record;
  v_prev date;
  v_run int := 0;
  v_best int := 0;
  v_gap_ok boolean;
begin
  for r in select day from public.activity_days
            where student_id = p_student and day >= p_from and day < p_to and (words_done > 0 or extra_words > 0)
            order by day loop
    if v_prev is null then
      v_run := 1;
    else
      -- все дни между прошлым и этим — суббота/воскресенье?
      select coalesce(bool_and(extract(isodow from g)::int in (6, 7)), true) into v_gap_ok
        from generate_series(v_prev + 1, r.day - 1, interval '1 day') g;
      if v_gap_ok then v_run := v_run + 1; else v_run := 1; end if;
    end if;
    v_best := greatest(v_best, v_run);
    v_prev := r.day;
  end loop;
  return v_best;
end $f$;

-- После урока: сегодняшние верные ответы против других учеников (или своих прошлых дней).
create or replace function public.compare_today(p_student uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
declare
  v_mine int;
  v_others int;
  v_below int;
  v_days int;
  v_learned int;
  v_learned_others int;
  v_learned_below int;
begin
  perform public.assert_own_student(p_student);
  select coalesce(words_done + extra_words, 0) into v_mine from public.activity_days where student_id = p_student and day = current_date;
  v_mine := coalesce(v_mine, 0);
  if v_mine = 0 then return null; end if;

  -- Другие ученики, которые занимались сегодня.
  select count(*), count(*) filter (where words_done + extra_words < v_mine) into v_others, v_below
    from public.activity_days where day = current_date and student_id <> p_student and (words_done > 0 or extra_words > 0);
  -- Выученные слова за всё время против всех учеников.
  select count(*) into v_learned from public.progress where student_id = p_student and learned_at is not null;
  select count(*), count(*) filter (where n < v_learned) into v_learned_others, v_learned_below
    from (select s.id, (select count(*) from public.progress p where p.student_id = s.id and p.learned_at is not null) n
            from public.students s where s.id <> p_student) t where n > 0;

  if v_others >= 10 and v_below * 100 / v_others >= 50 then
    return jsonb_build_object('kind', 'others_today', 'pct', v_below * 100 / v_others, 'value', v_mine);
  end if;
  if v_learned_others >= 10 and v_learned_below * 100 / v_learned_others >= 50 then
    return jsonb_build_object('kind', 'others_learned', 'pct', v_learned_below * 100 / v_learned_others, 'value', v_learned);
  end if;
  -- Мало учеников для честного сравнения — сравниваем с собой: сегодня лучше, чем N% твоих прошлых дней.
  select count(*), count(*) filter (where words_done + extra_words < v_mine) into v_days, v_below
    from public.activity_days where student_id = p_student and day < current_date and (words_done > 0 or extra_words > 0);
  if v_days >= 3 and v_below * 100 / v_days >= 50 then
    return jsonb_build_object('kind', 'self', 'pct', v_below * 100 / v_days, 'value', v_mine, 'days', v_days);
  end if;
  return null;
end $f$;

-- Итоги года: с 1 декабря по 31 января; статистика с 1 января по 30 ноября года итогов.
create or replace function public.year_review(p_student uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
declare
  v_year int := case when extract(month from current_date) = 1 then extract(year from current_date)::int - 1
                     else extract(year from current_date)::int end;
  v_from date := make_date(v_year, 1, 1);
  v_to date := make_date(v_year, 12, 1);
  v_lessons int; v_answers int; v_days int; v_learned int; v_correct int; v_wrong int; v_best int;
  v_top_dow int; v_others int; v_below int; v_words int[];
begin
  perform public.assert_own_student(p_student);
  select coalesce(sum(lessons_done), 0), coalesce(sum(words_done + extra_words), 0),
         count(*) filter (where words_done > 0 or extra_words > 0)
    into v_lessons, v_answers, v_days
    from public.activity_days where student_id = p_student and day >= v_from and day < v_to;
  select count(*) filter (where learned_at >= v_from and learned_at < v_to),
         coalesce(sum(correct_count) filter (where last_seen >= v_from and last_seen < v_to), 0),
         coalesce(sum(wrong_count) filter (where last_seen >= v_from and last_seen < v_to), 0)
    into v_learned, v_correct, v_wrong
    from public.progress where student_id = p_student;
  select array_agg(word_id) into v_words from public.progress
   where student_id = p_student and learned_at >= v_from and learned_at < v_to;
  v_best := public.longest_run(p_student, v_from, v_to);
  select extract(isodow from day)::int into v_top_dow from public.activity_days
   where student_id = p_student and day >= v_from and day < v_to and (words_done > 0 or extra_words > 0)
   group by 1 order by sum(words_done + extra_words) desc limit 1;
  -- Сколько учеников ответили за год меньше (только если есть с кем честно сравнить).
  select count(*), count(*) filter (where n < v_answers) into v_others, v_below
    from (select student_id, sum(words_done + extra_words) n from public.activity_days
           where day >= v_from and day < v_to and student_id <> p_student group by student_id) t where n > 0;
  return jsonb_build_object(
    'year', v_year,
    'available', extract(month from current_date) in (12, 1),
    'lessons', v_lessons,
    'answers', v_answers,
    'days', v_days,
    -- Время в приложении не записывается — оцениваем: ~12 секунд на ответ и ~30 секунд на урок.
    'minutes', round(v_answers * 12 / 60.0 + v_lessons * 0.5)::int,
    'learned', v_learned,
    'accuracy', case when v_correct + v_wrong > 0 then round(v_correct * 100.0 / (v_correct + v_wrong))::int end,
    'best_streak', v_best,
    'top_weekday', v_top_dow,
    'better_than', case when v_others >= 10 then v_below * 100 / v_others end,
    'word_ids', coalesce(to_jsonb(v_words), '[]'::jsonb));
end $f$;

revoke all on function public.longest_run(uuid, date, date) from public, anon, authenticated;
grant execute on function public.compare_today(uuid), public.year_review(uuid) to authenticated;
