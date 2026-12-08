-- 042: задания дня сложнее (просьба автора): цели выше, награды больше.
-- Группа 1 — обычное, 2 — среднее, 3 — трудное. Каждый день по одному из каждой группы.
create or replace function public.quest_pool()
 returns table(id text, metric text, target int, reward int, grp int) language sql immutable set search_path to '' as $f$
  values ('lesson2', 'lessons', 2, 15, 1), ('answers25', 'answers', 25, 15, 1), ('learn4', 'learned', 4, 15, 1),
         ('lesson3', 'lessons', 3, 30, 2), ('answers50', 'answers', 50, 30, 2), ('learn8', 'learned', 8, 30, 2),
         ('classroom10', 'classroom', 10, 25, 2),
         ('lesson5', 'lessons', 5, 60, 3), ('answers100', 'answers', 100, 70, 3), ('learn12', 'learned', 12, 60, 3),
         ('classroom20', 'classroom', 20, 45, 3)
$f$;
revoke all on function public.quest_pool() from public, anon;
