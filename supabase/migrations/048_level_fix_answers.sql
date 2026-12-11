-- Уровень знаний (как счёт в Duolingo): 1 в самом начале, ≈15 через полгода ежедневных занятий.
-- Считается по верным ответам: уровень = 1 + floor(sqrt(верных / 17)).
create or replace function public.level_of(p_correct int)
returns int language sql immutable set search_path to '' as $$
  select least(99, 1 + floor(sqrt(greatest(p_correct, 0) / 17.0))::int);
$$;

create or replace function public.correct_total(p_student uuid)
returns int language sql stable security definer set search_path to '' as $$
  select coalesce(sum(correct_count), 0)::int from public.progress where student_id = p_student;
$$;

-- За каждый новый уровень — 50 очков в лигу (один раз).
create table if not exists public.level_ups (
  student_id uuid not null references public.students(id) on delete cascade,
  level int not null,
  day date not null default (now() at time zone 'Europe/Madrid')::date,
  points int not null default 50,
  primary key (student_id, level)
);
alter table public.level_ups enable row level security;

alter table public.students add column if not exists level_seen int not null default 1;

-- Уровень + прогресс до следующего. Новые уровни записывает и начисляет очки; возвращает их в new_levels.
create or replace function public.my_level(p_student uuid)
returns jsonb language plpgsql security definer
set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
declare
  v_correct int; v_level int; v_seen int; v_new int[] := '{}'; l int;
begin
  perform public.assert_own_student(p_student);
  v_correct := public.correct_total(p_student);
  v_level := public.level_of(v_correct);
  select level_seen into v_seen from public.students where id = p_student;
  if v_level > v_seen then
    for l in v_seen + 1 .. v_level loop
      insert into public.level_ups (student_id, level, day) values (p_student, l, current_date)
      on conflict do nothing;
      v_new := v_new || l;
    end loop;
    update public.students set level_seen = v_level where id = p_student;
  end if;
  return jsonb_build_object(
    'level', v_level, 'correct', v_correct,
    'from', 17 * (v_level - 1) * (v_level - 1), 'to', 17 * v_level * v_level,
    'new_levels', to_jsonb(v_new), 'points_per_level', 50);
end; $$;

-- Исправленная в конце урока ошибка считается как верный ответ с первого раза:
-- верный ответ (монета, слово дня, интервал повторения) и минус одна ошибка по этому слову.
create or replace function public.fix_answer(p_student uuid, p_word text)
returns jsonb language plpgsql security definer
set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
declare v jsonb;
begin
  v := public.record_answer(p_student, p_word, true);
  update public.progress set wrong_count = greatest(0, wrong_count - 1)
   where student_id = p_student and word_id = p_word;
  return v;
end; $$;

-- Лига: очки за ответы чуть меньше у того, чей уровень ниже самого высокого в лиге
-- (−2% за каждый уровень разницы, не больше −15%). Задания и новые уровни — без изменений.
drop function if exists public.league_table(uuid, date);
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
         round(coalesce((select sum(d.words_done + d.extra_words) from public.activity_days d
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

grant execute on function public.my_level(uuid), public.fix_answer(uuid, text) to authenticated;
-- Уже набранные уровни не дают очков задним числом: отмечаем их как увиденные.
update public.students s set level_seen = public.level_of(public.correct_total(s.id));

-- В таблицу лиги — уровень каждого игрока.
create or replace function public.league_status(p_student uuid)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $function$
declare
  v_week date := date_trunc('week', current_date)::date;
  v_last date := v_week - 7;
  v_prev jsonb;
  v_claimed boolean;
begin
  perform public.assert_own_student(p_student);
  if not public.friends_allowed(p_student) then
    return jsonb_build_object('enabled', false);
  end if;
  v_prev := public.league_place(p_student, v_last);
  v_claimed := exists (select 1 from public.league_rewards where student_id = p_student and week_start = v_last);
  return jsonb_build_object(
    'enabled', true,
    'week_start', v_week,
    'ends_at', (v_week + 7)::timestamp at time zone 'Europe/Madrid',
    'table', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nickname', t.nickname, 'avatar', t.avatar,
                         'kami_color', t.kami_color, 'score', t.score, 'me', t.is_me, 'level', t.level,
                         'hat_value', (select i.value from public.students s join public.shop_items i on i.id = s.hat where s.id = t.id))
                         order by t.score desc, t.nickname)
                       from public.league_table(p_student, v_week) t), '[]'::jsonb),
    'last_week', jsonb_build_object(
      'place', v_prev->'place', 'players', v_prev->'players',
      'reward', case when (v_prev->>'players')::int >= 2 and (v_prev->>'place')::int <= 3 and not v_claimed
                     then case when (v_prev->>'place')::int = 1 then 'skin' else 'lesson' end end)
  );
end;
$function$;
