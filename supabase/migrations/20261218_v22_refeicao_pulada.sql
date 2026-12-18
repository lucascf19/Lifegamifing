-- v22 (Modo RPG, etapa 2): "não vou comer" numa refeição.
-- Um registro com pulada = true não dá XP nem HP; o app cobra só o dano mínimo (docs/motor-v6.md).

alter table public.registros add column if not exists pulada boolean not null default false;

-- Marcar refeição como comida: apaga o "não vou comer" do mesmo item, se houver.
create or replace function public.alternar_item(p_tipo text, p_item text, p_dia date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare v_xp integer; v_hp integer;
begin
  if not ((p_tipo = 'refeicao' and p_item in ('cafe','almoco','jantar'))
       or (p_tipo = 'higiene' and p_item in ('banho','dentes_manha','dentes_noite'))) then
    raise exception 'Item inválido';
  end if;
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = p_tipo and item = p_item and not pulada;
  if found then return false; end if;
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = p_tipo and item = p_item and pulada;
  v_hp := case p_tipo when 'refeicao' then 8 else 4 end;
  v_xp := public.bonus_xp(case p_tipo when 'refeicao' then 5 else 3 end, p_tipo);
  insert into public.registros (user_id, dia, tipo, item, xp, hp) values (auth.uid(), p_dia, p_tipo, p_item, v_xp, v_hp);
  return true;
end $$;

-- "Não vou comer": liga/desliga. Substitui um registro de comida do mesmo item.
create or replace function public.pular_refeicao(p_item text, p_dia date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_item not in ('cafe','almoco','jantar') then raise exception 'Item inválido'; end if;
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = 'refeicao' and item = p_item and pulada;
  if found then return false; end if;
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = 'refeicao' and item = p_item;
  insert into public.registros (user_id, dia, tipo, item, xp, hp, pulada) values (auth.uid(), p_dia, 'refeicao', p_item, 0, 0, true);
  return true;
end $$;

revoke all on function public.pular_refeicao(text, date) from public, anon;
grant execute on function public.pular_refeicao(text, date) to authenticated;
revoke all on function public.alternar_item(text, text, date) from public, anon;
grant execute on function public.alternar_item(text, text, date) to authenticated;
