-- Тест уровня: отметить слова, которые ребёнок уже знает, выученными — без монет, очков лиги и счётчика ответов.
-- Они придут в повторение через неделю (проверить, что правда знает).
create or replace function public.mark_known(p_student uuid, p_words text[])
returns int language plpgsql security definer
set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
declare v_n int;
begin
  perform public.assert_own_student(p_student);
  if coalesce(array_length(p_words, 1), 0) > 400 then raise exception 'too many words'; end if;
  insert into public.progress (student_id, word_id, correct_count, wrong_count, learned_at, last_seen, interval_days, due_at)
  select p_student, w, 0, 0, now(), now(), 7, now() + interval '7 days' from unnest(p_words) w
  on conflict (student_id, word_id) do update set learned_at = coalesce(public.progress.learned_at, now());
  get diagnostics v_n = row_count;
  return v_n;
end; $$;
grant execute on function public.mark_known(uuid, text[]) to authenticated;
