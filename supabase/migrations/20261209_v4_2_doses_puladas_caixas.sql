-- v4.2: dose pulada ("não vou tomar hoje"), comprimidos por caixa, compra com data escolhida
alter table public.doses add column if not exists pulada boolean not null default false;
alter table public.remedios add column if not exists unidades_caixa integer check (unidades_caixa is null or unidades_caixa between 1 and 1000);

create or replace function public.alternar_dose(p_remedio uuid, p_dia date, p_horario time, p_forcar boolean default false)
returns boolean language plpgsql set search_path = '' as $$
declare r public.remedios; d public.doses; v_baixa boolean;
begin
  select * into r from public.remedios where id = p_remedio and user_id = auth.uid();
  if not found then raise exception 'Remédio não encontrado'; end if;
  select * into d from public.doses where remedio_id = p_remedio and dia = p_dia and horario = p_horario;
  if found then
    if d.pulada then
      delete from public.doses where id = d.id;
    else
      if p_forcar then return true; end if;
      delete from public.doses where id = d.id;
      if d.baixou_estoque then update public.remedios set estoque = estoque + 1 where id = p_remedio; end if;
      return false;
    end if;
  end if;
  v_baixa := r.estoque is not null and r.estoque > 0;
  insert into public.doses (user_id, remedio_id, dia, horario, xp, hp, mp, baixou_estoque)
  values (auth.uid(), p_remedio, p_dia, p_horario, 10,
          case when r.energia = 'hp' then 10 else 0 end,
          case when r.energia = 'mp' then 10 else 0 end, v_baixa);
  if v_baixa then update public.remedios set estoque = estoque - 1 where id = p_remedio; end if;
  return true;
end $$;

create or replace function public.pular_dose(p_remedio uuid, p_dia date, p_horario time)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.remedios where id = p_remedio and user_id = auth.uid()) then
    raise exception 'Remédio não encontrado'; end if;
  if exists (select 1 from public.doses where remedio_id = p_remedio and dia = p_dia and horario = p_horario) then return; end if;
  insert into public.doses (user_id, remedio_id, dia, horario, xp, hp, mp, baixou_estoque, pulada)
  values (auth.uid(), p_remedio, p_dia, p_horario, 0, 0, 0, false, true);
end $$;

drop function if exists public.definir_compra(uuid);
create or replace function public.definir_compra(p_remedio uuid, p_data date default null)
returns uuid language plpgsql set search_path = '' as $$
declare r public.remedios; v_dias integer; v_id uuid; v_data date;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into r from public.remedios where id = p_remedio and user_id = auth.uid();
  if not found then raise exception 'Remédio não encontrado'; end if;
  v_dias := coalesce(r.estoque, 0) / greatest(1, coalesce(array_length(r.horarios, 1), 1));
  v_data := coalesce(p_data, v_hoje + greatest(0, v_dias - 2));
  if r.tarefa_compra is not null and exists (select 1 from public.tarefas t where t.id = r.tarefa_compra and t.concluida_em is null) then
    update public.tarefas set data_limite = v_data where id = r.tarefa_compra;
    return r.tarefa_compra;
  end if;
  insert into public.tarefas (titulo, prazo, prioridade, data_limite, energia, notas)
  values ('Comprar ' || r.nome, 'curto', 1, v_data, 'hp',
          'Restam ' || coalesce(r.estoque, 0) || ' unidades (~' || v_dias || ' dias). Criada pelo controle de remédios.')
  returning id into v_id;
  update public.remedios set tarefa_compra = v_id where id = p_remedio;
  return v_id;
end $$;
revoke execute on function public.definir_compra(uuid, date), public.pular_dose(uuid, date, time) from anon, public;
grant execute on function public.definir_compra(uuid, date), public.pular_dose(uuid, date, time) to authenticated;
