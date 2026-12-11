-- Очки лиги — отдельным счётом (раньше = числу верных ответов):
--   верный ответ в уроке и «Фразах для школы» — 5, в повторении — 3,
--   задание дня — 20, все три — ещё 40, новый уровень — 50,
--   первый урок дня — 15, урок без ошибок — 20 (не больше 5 раз в день).
alter table public.activity_days add column if not exists league_points int not null default 0;
alter table public.activity_days add column if not exists perfect_bonus int not null default 0;

-- Прошлые дни: как будто каждый верный ответ был в уроке (5 очков); задания — вдвое.
update public.activity_days set league_points = (words_done + extra_words) * 5;
update public.quest_claims set points = points * 2;

drop function if exists public.record_answer(uuid, text, boolean);
create or replace function public.record_answer(p_student uuid, p_word text, p_correct boolean, p_review boolean default false)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $function$
declare
  v_done int;
  v_goal int;
  v_bonus int := 0;
  v_coins int;
  v_next int := public.next_interval(0);
  v_pts int := case when p_correct then case when p_review then 3 else 5 end else 0 end;
begin
  perform public.assert_own_student(p_student);

  insert into public.progress (student_id, word_id, correct_count, wrong_count, learned_at, last_seen,
                               interval_days, due_at)
  values (p_student, p_word,
          case when p_correct then 1 else 0 end,
          case when p_correct then 0 else 1 end,
          case when p_correct then now() else null end,
          now(),
          case when p_correct then v_next else 0 end,
          case when p_correct then now() + make_interval(days => v_next) else now() end)
  on conflict (student_id, word_id) do update set
    correct_count = public.progress.correct_count + case when p_correct then 1 else 0 end,
    wrong_count   = public.progress.wrong_count + case when p_correct then 0 else 1 end,
    learned_at    = coalesce(public.progress.learned_at, excluded.learned_at),
    last_seen     = now(),
    interval_days = public.srs_interval(p_correct, public.progress.interval_days, public.progress.due_at),
    due_at        = public.srs_due(p_correct, public.progress.interval_days, public.progress.due_at);

  insert into public.activity_days (student_id, day, words_done, league_points)
  values (p_student, current_date, case when p_correct then 1 else 0 end, v_pts)
  on conflict (student_id, day) do update set
    words_done = public.activity_days.words_done + case when p_correct then 1 else 0 end,
    league_points = public.activity_days.league_points + v_pts,
    frozen = false
  returning words_done into v_done;

  select daily_goal into v_goal from public.students where id = p_student;
  if p_correct and v_done = v_goal then
    v_bonus := 10;
  end if;

  update public.students
     set coins = coins + (case when p_correct then 1 else 0 end) + v_bonus
   where id = p_student
  returning coins into v_coins;

  return jsonb_build_object('coins', v_coins, 'words_today', v_done, 'daily_goal', v_goal,
                            'goal_bonus', v_bonus, 'league_points', v_pts);
end; $function$;
grant execute on function public.record_answer(uuid, text, boolean, boolean) to authenticated;

drop function if exists public.fix_answer(uuid, text);
create or replace function public.fix_answer(p_student uuid, p_word text, p_review boolean default false)
returns jsonb language plpgsql security definer
set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
declare v jsonb;
begin
  v := public.record_answer(p_student, p_word, true, p_review);
  update public.progress set wrong_count = greatest(0, wrong_count - 1)
   where student_id = p_student and word_id = p_word;
  return v;
end; $$;
grant execute on function public.fix_answer(uuid, text, boolean) to authenticated;

create or replace function public.record_extra_answer(p_student uuid, p_correct boolean)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $function$
declare v_coins int; v_pts int := case when p_correct then 5 else 0 end;
begin
  perform public.assert_own_student(p_student);
  insert into public.activity_days (student_id, day, words_done, extra_words, league_points)
  values (p_student, current_date, 0, case when p_correct then 1 else 0 end, v_pts)
  on conflict (student_id, day) do update set
    extra_words = public.activity_days.extra_words + case when p_correct then 1 else 0 end,
    league_points = public.activity_days.league_points + v_pts;
  update public.students set coins = coins + case when p_correct then 1 else 0 end
   where id = p_student returning coins into v_coins;
  return jsonb_build_object('coins', v_coins);
end; $function$;

drop function if exists public.complete_lesson(uuid);
create or replace function public.complete_lesson(p_student uuid, p_perfect boolean default false)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $function$
declare
  v_lessons int; v_words int; v_given int; v_perf int;
  v_chest boolean := false;
  v_first int := 0; v_perfect int := 0;
begin
  perform public.assert_own_student(p_student);
  update public.activity_days set lessons_done = lessons_done + 1, frozen = false
    where student_id = p_student and day = current_date and words_done > 0
    returning lessons_done, words_done, chests_given, perfect_bonus into v_lessons, v_words, v_given, v_perf;
  if not found then return jsonb_build_object('ok', false); end if;
  if v_given < 10 and v_words >= (v_given + 1) * 5 then
    update public.activity_days set chests_given = chests_given + 1 where student_id = p_student and day = current_date;
    update public.students set chests_lesson = chests_lesson + 1 where id = p_student;
    v_chest := true;
  end if;
  if v_lessons = 1 then v_first := 15; end if;
  if p_perfect and v_perf < 5 then v_perfect := 20; end if;
  if v_first + v_perfect > 0 then
    update public.activity_days
       set league_points = league_points + v_first + v_perfect,
           perfect_bonus = perfect_bonus + case when v_perfect > 0 then 1 else 0 end
     where student_id = p_student and day = current_date;
  end if;
  return jsonb_build_object('ok', true, 'lessons_today', v_lessons, 'chest', v_chest,
                            'first_bonus', v_first, 'perfect_bonus', v_perfect);
end; $function$;
grant execute on function public.complete_lesson(uuid, boolean) to authenticated;

-- Задания дня: 20 очков, за все три — ещё 40.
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
      update public.students set chests_lesson = chests_lesson + 1 where id = p_student;
      v_bonus := true;
    end if;
  end if;
  select * into v_st from public.students where id = p_student;
  return jsonb_build_object('coins', v_st.coins, 'reward', (v_q->>'reward')::int, 'bonus_chest', v_bonus,
                            'chests_lesson', v_st.chests_lesson, 'league_points', case when v_bonus then 60 else 20 end);
end $function$;

-- Лига: очки дня (ответы и бонусы за уроки) с поправкой на уровень + задания + новые уровни.
create or replace function public.league_table(p_student uuid, p_week date)
returns table(id uuid, nickname text, avatar text, kami_color text, score integer, is_me boolean, level integer)
language sql stable security definer set search_path to '' as $$
  with members as (
    select p_student as sid
    union
    select case when f.a = p_student then f.b else f.a end
      from public.friendships f
     where (f.a = p_student or f.b = p_student) and f.status = 'accepted'
  ), base as (
    select s.*, public.level_of(public.correct_total(s.id)) as lvl
      from members m join public.students s on s.id = m.sid
     where s.id = p_student or s.friends_enabled
  ), top as (select max(lvl) as mx from base)
  select b.id, b.nickname,
         (select value from public.shop_items where id = b.avatar),
         (select value from public.shop_items where id = b.kami_color),
         round(coalesce((select sum(d.league_points) from public.activity_days d
                    where d.student_id = b.id and d.day between p_week and p_week + 6), 0)
               * (1 - least(0.15, 0.02 * ((select mx from top) - b.lvl))))::int
         + coalesce((select sum(q.points)::int from public.quest_claims q
                    where q.student_id = b.id and q.day between p_week and p_week + 6), 0)
         + coalesce((select sum(u.points)::int from public.level_ups u
                    where u.student_id = b.id and u.day between p_week and p_week + 6), 0),
         b.id = p_student,
         b.lvl
    from base b
$$;

-- Участвуют те, у кого 50+ очков (≈10 верных ответов, как раньше).
create or replace function public.league_place(p_student uuid, p_week date)
 returns jsonb language sql stable security definer set search_path to '' as $function$
  with t as (select * from public.league_table(p_student, p_week) where score >= 50),
       r as (select *, rank() over (order by score desc) as place from t)
  select jsonb_build_object(
    'players', (select count(*) from t),
    'place', (select place from r where is_me),
    'score', (select score from r where is_me))
$function$;
