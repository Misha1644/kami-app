-- 046: выполненные задания дня приносят очки в лигу друзей: +10 за каждое задание и +20 за все три.
-- (полный текст применённой миграции: колонка quest_claims.points, league_table с очками заданий,
--  claim_quest записывает 10 / 20 очков)
alter table public.quest_claims add column if not exists points int not null default 10;
update public.quest_claims set points = 20 where quest_id = 'all';
