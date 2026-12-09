-- v4.1: estoque com barra (estoque_cheio) e tarefa de compra
alter table public.remedios
  add column estoque_cheio integer check (estoque_cheio is null or estoque_cheio >= 0),
  add column tarefa_compra uuid references public.tarefas(id) on delete set null;
alter table public.remedios alter column estoque_alerta set default 10;
update public.remedios set estoque_cheio = greatest(estoque, 30) where estoque is not null;
update public.remedios set estoque_alerta = 10 where estoque_alerta = 5;

-- Cria a tarefa "Comprar X" (curto prazo, alta) para antes de acabar
create or replace function public.definir_compra(p_remedio uuid)
returns uuid language plpgsql set search_path = '' as $$
declare r public.remedios; v_dias integer; v_id uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into r from public.remedios where id = p_remedio and user_id = auth.uid();
  if not found then raise exception 'Remédio não encontrado'; end if;
  if r.tarefa_compra is not null and exists (select 1 from public.tarefas t where t.id = r.tarefa_compra and t.concluida_em is null) then
    return r.tarefa_compra;
  end if;
  v_dias := coalesce(r.estoque, 0) / greatest(1, coalesce(array_length(r.horarios, 1), 1));
  insert into public.tarefas (titulo, prazo, prioridade, data_limite, energia, notas)
  values ('Comprar ' || r.nome, 'curto', 1, v_hoje + greatest(0, v_dias - 2), 'hp',
          'Restam ' || coalesce(r.estoque, 0) || ' unidades (~' || v_dias || ' dias). Criada pelo controle de remédios.')
  returning id into v_id;
  update public.remedios set tarefa_compra = v_id where id = p_remedio;
  return v_id;
end $$;

-- Repor estoque: soma o que comprou; conclui a tarefa de compra se estiver aberta
create or replace function public.repor_estoque(p_remedio uuid, p_qtd integer)
returns void language plpgsql set search_path = '' as $$
declare r public.remedios;
begin
  if p_qtd is null or p_qtd < 1 or p_qtd > 10000 then raise exception 'Quantidade inválida'; end if;
  select * into r from public.remedios where id = p_remedio and user_id = auth.uid();
  if not found then raise exception 'Remédio não encontrado'; end if;
  update public.remedios set estoque = coalesce(estoque, 0) + p_qtd,
    estoque_cheio = coalesce(estoque, 0) + p_qtd, tarefa_compra = null where id = p_remedio;
  if r.tarefa_compra is not null and exists (select 1 from public.tarefas t where t.id = r.tarefa_compra and t.concluida_em is null) then
    perform public.alternar_tarefa(r.tarefa_compra);
  end if;
end $$;
revoke execute on function public.definir_compra(uuid), public.repor_estoque(uuid, integer) from anon, public;
grant execute on function public.definir_compra(uuid), public.repor_estoque(uuid, integer) to authenticated;
