-- v21 · Modo RPG (motor v6), etapa 1: check-in do sono (qualidade) e quanto cada item gasta de energia.
-- Só adiciona colunas e uma função nova: o app antigo continua funcionando.

-- Check-in do sono: qualidade 0 Péssimo · 1 Ruim · 2 Ok · 3 Bom · 4 Ótimo, e como acordou.
alter table public.registros
  add column if not exists qualidade smallint check (qualidade between 0 and 4),
  add column if not exists corpo_cansado boolean not null default false,
  add column if not exists cabeca_cansada boolean not null default false;

-- Gasto: pontos de energia que a própria pessoa diz que o item GASTA (separado da importância = peso).
-- 0 = não gasta. Itens que já existem começam em 0 até a pessoa dizer quanto gastam.
alter table public.missoes add column if not exists gasto smallint not null default 0 check (gasto between 0 and 100);
alter table public.tarefas add column if not exists gasto smallint not null default 0 check (gasto between 0 and 100);
-- Eventos: o que cansa (corpo, mente ou ambos) e quanto. Vale para o dono do evento.
alter table public.compromissos add column if not exists energia text not null default 'mp' check (energia in ('hp', 'mp', 'ambos'));
alter table public.compromissos add column if not exists gasto smallint not null default 0 check (gasto between 0 and 100);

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
