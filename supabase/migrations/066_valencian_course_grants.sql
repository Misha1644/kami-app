-- Язык обучения ребёнка можно выбрать при создании и сменить потом (только своих детей — по RLS).
grant insert (course) on public.students to authenticated;
grant update (course) on public.students to authenticated;
drop function if exists public.va_load(jsonb);
