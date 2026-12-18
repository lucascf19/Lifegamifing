-- v20 · Motor v6, etapa 1: check-in do sono (qualidade) e esforço das missões/tarefas.
-- Só adiciona colunas e uma função nova: o app antigo continua funcionando.

-- Check-in do sono: qualidade 0 Péssimo · 1 Ruim · 2 Ok · 3 Bom · 4 Ótimo, e como acordou.
alter table public.registros
  add column if not exists qualidade smallint check (qualidade between 0 and 4),
  add column if not exists corpo_cansado boolean not null default false,
  add column if not exists cabeca_cansada boolean not null default false;

-- Esforço: quanto a missão/tarefa GASTA de energia (separado da importância = peso).
-- 1 leve · 2 médio · 3 pesado. Itens que já existem ficam médios.
alter table public.missoes add column if not exists esforco smallint not null default 2 check (esforco between 1 and 3);
alter table public.tarefas add column if not exists esforco smallint not null default 2 check (esforco between 1 and 3);

-- Registra a noite com a qualidade. Substitui o registro de sono do dia (igual a registrar_sono).
create or replace function public.registrar_noite(
  p_inicio timestamptz, p_fim timestamptz, p_dia date,
  p_qualidade smallint, p_corpo boolean default false, p_cabeca boolean default false)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare v_min integer; v_hp integer; v_xp integer;
begin
  if p_qualidade is null or p_qualidade < 0 or p_qualidade > 4 then raise exception 'Qualidade do sono inválida'; end if;
  v_min := round(extract(epoch from (p_fim - p_inicio)) / 60);
  if v_min < 30 or v_min > 1080 then raise exception 'Horários de sono inválidos'; end if;
  v_hp := case when v_min >= 420 then 25 when v_min >= 360 then 15 when v_min >= 300 then 5 else 0 end;
  v_xp := public.bonus_xp(case when v_min >= 420 then 15 else 5 end, 'sono');
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = 'sono';
  insert into public.registros (user_id, dia, tipo, minutos, inicio, fim, xp, hp, qualidade, corpo_cansado, cabeca_cansada)
  values (auth.uid(), p_dia, 'sono', v_min, p_inicio, p_fim, v_xp, v_hp, p_qualidade, coalesce(p_corpo, false), coalesce(p_cabeca, false));
  return v_min;
end $$;

revoke all on function public.registrar_noite(timestamptz, timestamptz, date, smallint, boolean, boolean) from public, anon;
grant execute on function public.registrar_noite(timestamptz, timestamptz, date, smallint, boolean, boolean) to authenticated;
