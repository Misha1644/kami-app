-- 046: выполненные задания дня приносят очки в лигу друзей: +10 за каждое задание и +20 за все три.
alter table public.quest_claims add column if not exists points int not null default 10;
update public.quest_claims set points = 20 where quest_id = 'all';

create or replace function public.league_table(p_student uuid, p_week date)
 returns table(id uuid, nickname text, avatar text, kami_color text, score integer, is_me boolean)
 language sql stable security definer set search_path to '' as $function$
  with members as (
    select p_student as sid
    union
    select case when f.a = p_student then f.b else f.a end
      from public.friendships f
     where (f.a = p_student or f.b = p_student) and f.status = 'accepted'
  )
  select s.id, s.nickname,
         (select value from public.shop_items where id = s.avatar),
         (select value from public.shop_items where id = s.kami_color),
         coalesce((select sum(d.words_done + d.extra_words)::int from public.activity_days d
                    where d.student_id = s.id and d.day between p_week and p_week + 6), 0)
         + coalesce((select sum(q.points)::int from public.quest_claims q
                    where q.student_id = s.id and q.day between p_week and p_week + 6), 0),
         s.id = p_student
    from members m join public.students s on s.id = m.sid
   where s.id = p_student or s.friends_enabled
$function$;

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
  insert into public.quest_claims (student_id, day, quest_id, points) values (p_student, current_date, p_quest, 10);
  update public.students set coins = coins + (v_q->>'reward')::int where id = p_student;
  select count(*) into v_left from public.quests_today(p_student) q
   where not exists (select 1 from public.quest_claims c where c.student_id = p_student and c.day = current_date and c.quest_id = q.id);
  if v_left = 0 then
    insert into public.quest_claims (student_id, day, quest_id, points) values (p_student, current_date, 'all', 20) on conflict do nothing;
    if found then
      update public.students set chests_lesson = chests_lesson + 1 where id = p_student;
      v_bonus := true;
    end if;
  end if;
  select * into v_st from public.students where id = p_student;
  return jsonb_build_object('coins', v_st.coins, 'reward', (v_q->>'reward')::int, 'bonus_chest', v_bonus,
                            'chests_lesson', v_st.chests_lesson, 'league_points', case when v_bonus then 30 else 10 end);
end $f$;
