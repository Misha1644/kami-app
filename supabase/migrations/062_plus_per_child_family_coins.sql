-- 12 дек: бесплатная версия — только учёба. Магазин и сундуки — с Плюсом.
-- Плюс теперь считается для каждого ребёнка:
--   * подписка родителя: обычная — на 1 ребёнка (первого по дате), семейная — до 3 детей (parent_plans.kids = 3);
--   * пробный период и подарок — на всех детей аккаунта;
--   * Плюс за монеты: ребёнок сам меняет монеты на месяц Плюса (цена в app_settings.plus_coin_price);
--   * общий бесплатный период (app_settings.plus_free_until) — у всех.
-- В аккаунте может быть до 3 детей.

alter table public.app_settings add column if not exists plus_coin_price int not null default 15000;
alter table public.parent_plans add column if not exists kids int not null default 1;

create table if not exists public.student_plus (
  student_id uuid primary key references public.students(id) on delete cascade,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.student_plus enable row level security;

-- Откуда у ребёнка Плюс: 'paid' | 'trial' | 'comp' | 'coins' | 'free_period' | null.
create or replace function public.student_plus_source(p_student uuid)
 returns text language sql stable security definer set search_path to '' as $$
  with s as (select id, parent_id from public.students where id = p_student),
  seat as (
    select x.rn from (
      select st.id, row_number() over (order by st.created_at, st.id) as rn
        from public.students st where st.parent_id = (select parent_id from s)
    ) x where x.id = p_student
  ),
  pp as (
    select p.* from public.parent_plans p
     where p.parent_id = (select parent_id from s) and p.plan = 'plus'
       and (p.expires_at is null or p.expires_at > now())
  )
  select case
    when exists (select 1 from pp where pp.source in ('trial', 'comp')) then (select pp.source from pp)
    when exists (select 1 from pp) and (select rn from seat) <= (select pp.kids from pp) then 'paid'
    when exists (select 1 from public.student_plus sp where sp.student_id = p_student and sp.expires_at > now()) then 'coins'
    when public.free_period_active() then 'free_period'
    else null end
$$;

create or replace function public.student_has_plus(p_student uuid)
 returns boolean language sql stable security definer set search_path to '' as $$
  select public.student_plus_source(p_student) is not null
$$;

-- Статус Плюса для экрана приложения (по ребёнку).
create or replace function public.student_plan(p_student uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_src text; v_exp timestamptz; v_pp public.parent_plans; v_parent uuid;
begin
  perform public.assert_own_student(p_student);
  select parent_id into v_parent from public.students where id = p_student;
  select * into v_pp from public.parent_plans where parent_id = v_parent;
  v_src := public.student_plus_source(p_student);
  v_exp := case
    when v_src is null then null
    when v_src = 'coins' then (select expires_at from public.student_plus where student_id = p_student)
    when v_src = 'free_period' then (select plus_free_until from public.app_settings where id = 1)
    else v_pp.expires_at end;
  return jsonb_build_object(
    'plus', v_src is not null,
    'source', v_src,
    'expires_at', v_exp,
    'trial_used', exists (select 1 from public.plan_trials t where t.parent_id = v_parent),
    'kids', coalesce(v_pp.kids, 1),
    'parent_plus', v_pp.plan = 'plus' and (v_pp.expires_at is null or v_pp.expires_at > now()),
    'coin_price', (select plus_coin_price from public.app_settings where id = 1),
    'coins_until', (select expires_at from public.student_plus where student_id = p_student and expires_at > now())
  );
end $$;
grant execute on function public.student_plan(uuid) to authenticated;

-- Месяц Плюса за монеты (ребёнок копит примерно год).
create or replace function public.buy_plus_with_coins(p_student uuid)
 returns jsonb language plpgsql security definer
 set search_path to '' set "TimeZone" to 'Europe/Madrid' as $$
declare v_price int := (select plus_coin_price from public.app_settings where id = 1); v_src text; v_st public.students;
begin
  perform public.assert_own_student(p_student);
  select * into v_st from public.students where id = p_student for update;
  v_src := public.student_plus_source(p_student);
  if v_src = 'free_period' then raise exception 'free period'; end if;
  if v_src in ('paid', 'trial', 'comp') then raise exception 'already plus'; end if;
  if v_st.coins < v_price then raise exception 'not enough coins'; end if;
  update public.students set coins = coins - v_price where id = p_student;
  insert into public.student_plus (student_id, expires_at) values (p_student, now() + interval '30 days')
  on conflict (student_id) do update
    set expires_at = greatest(public.student_plus.expires_at, now()) + interval '30 days', updated_at = now();
  return public.student_plan(p_student);
end $$;
grant execute on function public.buy_plus_with_coins(uuid) to authenticated;

-- До 3 детей в аккаунте.
create or replace function public.limit_kids() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if (select count(*) from public.students where parent_id = new.parent_id) >= 3 then
    raise exception 'max kids';
  end if;
  return new;
end $$;
drop trigger if exists students_limit_kids on public.students;
create trigger students_limit_kids before insert on public.students for each row execute function public.limit_kids();

-- Магазин — только с Плюсом.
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
  if not public.student_has_plus(p_student) then raise exception 'plus only'; end if;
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

-- Пробный период: на всех детей аккаунта (kids = 3), возвращает статус ребёнка в приложении отдельно.
create or replace function public.start_trial()
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_uid uuid := auth.uid();
  v_until timestamptz := now() + interval '3 days';
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.plan_trials where parent_id = v_uid) then raise exception 'trial used'; end if;
  if exists (select 1 from public.parent_plans where parent_id = v_uid and plan = 'plus'
             and (expires_at is null or expires_at > now())) then
    raise exception 'already plus';
  end if;
  insert into public.plan_trials (parent_id) values (v_uid);
  insert into public.parent_plans (parent_id, plan, source, expires_at, kids)
    values (v_uid, 'plus', 'trial', v_until, 3)
    on conflict (parent_id) do update set plan = 'plus', source = 'trial', expires_at = v_until, kids = 3, updated_at = now();
  return public.plan_status();
end;
$function$;

-- Отчёт на почту: с Плюсом — каждую неделю и полный; без Плюса — раз в месяц (первая неделя месяца) и краткий.
create or replace function public.weekly_report_batch()
 returns jsonb language sql stable security definer set search_path to '' as $function$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select u.id as parent_id, u.email,
      (select jsonb_agg(kk.k order by kk.created_at) from (
         select s.created_at,
           jsonb_build_object(
            'nickname', s.nickname,
            'grade', s.grade,
            'lang', s.native_lang,
            'full', x.is_full,
            'days', (select count(*) from public.activity_days a
                      where a.student_id = s.id and a.day > current_date - x.span and (a.lessons_done > 0 or a.words_done > 0)),
            'lessons', (select coalesce(sum(a.lessons_done), 0) from public.activity_days a
                         where a.student_id = s.id and a.day > current_date - x.span),
            'new_words', (select count(*) from public.progress p
                           where p.student_id = s.id and p.learned_at > now() - make_interval(days => x.span)),
            'total_words', (select count(*) from public.progress p
                             where p.student_id = s.id and p.learned_at is not null),
            'hard', case when x.is_full then (select coalesce(jsonb_agg(jsonb_build_object('es', w.es, 'ru', w.ru, 'en', w.en)), '[]'::jsonb) from (
                       select w.es, w.ru, w.en from public.progress p join public.words w on w.id = p.word_id
                        where p.student_id = s.id and p.wrong_count > 0 and p.last_seen > now() - interval '14 days'
                        order by p.wrong_count - p.correct_count desc, p.wrong_count desc limit 5) w) else '[]'::jsonb end,
            'exams', case when x.is_full then (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject_code, 'date', e.exam_date,
                         'score', e.best_score) order by e.exam_date), '[]'::jsonb)
                       from public.exams e where e.student_id = s.id
                        and e.exam_date between current_date - 7 and current_date + 14) else '[]'::jsonb end
           ) as k
           from public.students s
           cross join lateral (select public.student_has_plus(s.id) as is_full,
                                      case when public.student_has_plus(s.id) then 7 else 30 end as span) x
          where s.parent_id = u.id
            and (x.is_full or extract(day from current_date) <= 7)
      ) kk) as students
    from auth.users u
    left join public.report_prefs rp on rp.parent_id = u.id
    where coalesce(rp.weekly_email, true)
      and (rp.last_sent_at is null or rp.last_sent_at < now() - interval '6 days')
      and u.email is not null
      and exists (select 1 from public.students s where s.parent_id = u.id
                   and (public.student_has_plus(s.id) or extract(day from current_date) <= 7))
  ) r;
$function$;

-- Сундуки — тоже только с Плюсом (копятся и без него).
do $$
declare d text := pg_get_functiondef('public.open_chest'::regproc);
begin
  if position('plus only' in d) = 0 then
    d := replace(d, 'select * into v_st from public.students where id = p_student for update;',
      'select * into v_st from public.students where id = p_student for update;
  if not public.student_has_plus(p_student) then raise exception ''plus only''; end if;');
    execute d;
  end if;
end $$;
