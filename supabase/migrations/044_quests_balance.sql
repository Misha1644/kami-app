-- 044: задания дня — середина между первой и второй версией: цели ниже, награды те же.
create or replace function public.quest_pool()
 returns table(id text, metric text, target int, reward int, grp int) language sql immutable set search_path to '' as $f$
  values ('lesson2', 'lessons', 2, 15, 1), ('answers20', 'answers', 20, 15, 1), ('learn3', 'learned', 3, 15, 1),
         ('lesson3', 'lessons', 3, 30, 2), ('answers35', 'answers', 35, 30, 2), ('learn5', 'learned', 5, 30, 2),
         ('classroom8', 'classroom', 8, 25, 2),
         ('lesson4', 'lessons', 4, 60, 3), ('answers60', 'answers', 60, 70, 3), ('learn8', 'learned', 8, 60, 3),
         ('classroom12', 'classroom', 12, 45, 3)
$f$;
revoke all on function public.quest_pool() from public, anon;
