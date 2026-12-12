-- Покупка больше не надевает вещь сама: надеть — только кнопкой «Надеть на Ками» (или в профиле).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.buy_item(uuid,text)'::regprocedure);
  d := replace(d, $q$    insert into public.student_items (student_id, item_id) values (p_student, p_item);
    update public.students set
      kami_color = case when v_item.kind = 'color' then p_item else kami_color end,
      avatar     = case when v_item.kind = 'avatar' then p_item else avatar end,
      bg         = case when v_item.kind = 'bg' then p_item else bg end,
      music      = case when v_item.kind = 'music' then p_item else music end,
      hat        = case when v_item.kind = 'hat' then p_item else hat end
    where id = p_student;$q$, $q$    insert into public.student_items (student_id, item_id) values (p_student, p_item);$q$);
  if position('kami_color = case when v_item.kind' in d) > 0 then raise exception 'buy_item: не нашёл блок надевания'; end if;
  execute d;
end $$;
