-- 040: повышенный шанс вещи в сундуке за урок для новичков и вернувшихся; задания дня.

-- Повышенный шанс: 'new' — первые 7 дней после регистрации; 'back' — 3 дня после возвращения
-- (между двумя днями занятий прошло 7 дней и больше).
create or replace function public.chest_boost(p_student uuid)
 returns text language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
declare v_created timestamptz;
begin
  perform public.assert_own_student(p_student);
  select created_at into v_created from public.students where id = p_student;
  if v_created > now() - interval '7 days' then return 'new'; end if;
  if exists (
    select 1 from public.activity_days d
     where d.student_id = p_student and d.day between current_date - 2 and current_date
       and (d.words_done > 0 or d.extra_words > 0)
       and exists (select 1 from public.activity_days e
                    where e.student_id = p_student and e.day < d.day and (e.words_done > 0 or e.extra_words > 0))
       and not exists (select 1 from public.activity_days e
                    where e.student_id = p_student and e.day < d.day and e.day > d.day - 7
                      and (e.words_done > 0 or e.extra_words > 0))
  ) then return 'back'; end if;
  return null;
end $f$;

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
    if v_roll < 0.00005 then
      v_item := public.random_unowned_item(p_student, true);
      v_rare := v_item.id is not null;
    elsif v_roll < 0.00005 + v_item_chance then
      v_item := public.random_unowned_item(p_student, false);
    end if;
    if v_item.id is null then
      v_amount := 1 + floor(random() * 15)::int;
    end if;
  elsif p_type = 'skin' then
    if v_st.chests_skin < 1 then raise exception 'no chest'; end if;
    update public.students set chests_skin = chests_skin - 1 where id = p_student;
    if v_roll < 0.00005 then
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

-- Задания дня: 3 задания, у каждого своя награда; за все три — сундук за урок.
create table if not exists public.quest_claims (
  student_id uuid not null references public.students(id) on delete cascade,
  day date not null,
  quest_id text not null,
  claimed_at timestamptz not null default now(),
  primary key (student_id, day, quest_id)
);
alter table public.quest_claims enable row level security;

-- Пул заданий: id, что считаем, цель, награда, группа (1 — лёгкое, 2 — ответы, 3 — посложнее).
create or replace function public.quest_pool()
 returns table(id text, metric text, target int, reward int, grp int) language sql immutable set search_path to '' as $f$
  values ('lesson1', 'lessons', 1, 10, 1),
         ('answers15', 'answers', 15, 10, 2), ('answers30', 'answers', 30, 20, 2), ('learn3', 'learned', 3, 15, 2),
         ('lesson2', 'lessons', 2, 20, 3), ('lesson3', 'lessons', 3, 30, 3), ('answers50', 'answers', 50, 35, 3),
         ('learn6', 'learned', 6, 25, 3), ('classroom5', 'classroom', 5, 15, 3)
$f$;

create or replace function public.quests_today(p_student uuid)
 returns table(id text, metric text, target int, reward int) language sql stable set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
  select q.id, q.metric, q.target, q.reward from (
    select p.*, row_number() over (partition by p.grp order by md5(p_student::text || current_date::text || p.id)) as rn
      from public.quest_pool() p
  ) q where q.rn = 1 order by q.grp
$f$;

create or replace function public.daily_quests(p_student uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
declare
  v_lessons int; v_answers int; v_classroom int; v_learned int;
begin
  perform public.assert_own_student(p_student);
  select coalesce(sum(lessons_done), 0), coalesce(sum(words_done + extra_words), 0), coalesce(sum(extra_words), 0)
    into v_lessons, v_answers, v_classroom
    from public.activity_days where student_id = p_student and day = current_date;
  select count(*) into v_learned from public.progress
   where student_id = p_student and learned_at is not null and (learned_at at time zone 'Europe/Madrid')::date = current_date;
  return jsonb_build_object(
    'day', current_date,
    'resets_at', (current_date + 1)::timestamp at time zone 'Europe/Madrid',
    'all_bonus_claimed', exists (select 1 from public.quest_claims c where c.student_id = p_student and c.day = current_date and c.quest_id = 'all'),
    'quests', (select jsonb_agg(jsonb_build_object(
      'id', q.id, 'target', q.target, 'reward', q.reward,
      'progress', least(q.target, case q.metric when 'lessons' then v_lessons when 'answers' then v_answers
                                                when 'learned' then v_learned else v_classroom end),
      'claimed', exists (select 1 from public.quest_claims c where c.student_id = p_student and c.day = current_date and c.quest_id = q.id)))
      from public.quests_today(p_student) q));
end $f$;

create or replace function public.claim_quest(p_student uuid, p_quest text)
 returns jsonb language plpgsql security definer set search_path to '' set "TimeZone" to 'Europe/Madrid' as $f$
declare
  v_state jsonb;
  v_q jsonb;
  v_left int;
  v_bonus boolean := false;
  v_st public.students;
begin
  perform public.assert_own_student(p_student);
  perform 1 from public.students where id = p_student for update;
  v_state := public.daily_quests(p_student);
  select q.value into v_q from jsonb_array_elements(v_state->'quests') q where q.value->>'id' = p_quest;
  if v_q is null then raise exception 'quest not today'; end if;
  if (v_q->>'claimed')::boolean then raise exception 'already claimed'; end if;
  if (v_q->>'progress')::int < (v_q->>'target')::int then raise exception 'quest not done'; end if;
  insert into public.quest_claims (student_id, day, quest_id) values (p_student, current_date, p_quest);
  update public.students set coins = coins + (v_q->>'reward')::int where id = p_student;
  select count(*) into v_left from public.quests_today(p_student) q
   where not exists (select 1 from public.quest_claims c where c.student_id = p_student and c.day = current_date and c.quest_id = q.id);
  if v_left = 0 then
    insert into public.quest_claims (student_id, day, quest_id) values (p_student, current_date, 'all') on conflict do nothing;
    if found then
      update public.students set chests_lesson = chests_lesson + 1 where id = p_student;
      v_bonus := true;
    end if;
  end if;
  select * into v_st from public.students where id = p_student;
  return jsonb_build_object('coins', v_st.coins, 'reward', (v_q->>'reward')::int, 'bonus_chest', v_bonus,
                            'chests_lesson', v_st.chests_lesson);
end $f$;

revoke all on function public.quest_pool() from public, anon;
revoke all on function public.quests_today(uuid) from public, anon;
grant execute on function public.chest_boost(uuid), public.daily_quests(uuid), public.claim_quest(uuid, text) to authenticated;
