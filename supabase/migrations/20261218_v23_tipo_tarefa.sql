-- v23 (Modo RPG, etapa 3): tipo de tarefa/hábito (coluna "categoria": missoes.tipo já existe). Físico e Mental/Social gastam;
-- Autocuidado e Descanso RECUPERAM o valor do gasto (decisão do usuário). null = sem tipo.
alter table public.tarefas add column if not exists categoria text
  check (categoria is null or categoria in ('fisico','mental','social','autocuidado','descanso'));
alter table public.missoes add column if not exists categoria text
  check (categoria is null or categoria in ('fisico','mental','social','autocuidado','descanso'));

-- Tarefa que repete: a próxima passa a herdar o gasto (v21) e o tipo (v23). Antes saía com gasto 0.
create or replace function public.alternar_tarefa(p_tarefa uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare t public.tarefas; v_xp integer; v_en integer; v_buff boolean; v_nova uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into t from public.tarefas where id = p_tarefa and user_id = auth.uid();
  if not found then raise exception 'Tarefa não encontrada'; end if;
  if t.concluida_em is not null then
    update public.tarefa_passos set feito_em = null where tarefa_id = p_tarefa and feito_em >= t.concluida_em;
    update public.tarefas set concluida_em = null, xp = 0, hp = 0, mp = 0 where id = p_tarefa;
    delete from public.tarefas where anterior = p_tarefa and concluida_em is null and user_id = auth.uid();
    return false;
  end if;
  update public.tarefa_passos set feito_em = now() where tarefa_id = p_tarefa and feito_em is null;
  -- Pontos do cálculo antigo (antes do motor v5). O motor v5 recalcula a partir dos fatos.
  v_xp := case t.prazo when 'curto' then 10 when 'medio' then 25 else 50 end;
  v_en := case t.prazo when 'curto' then 5 when 'medio' then 10 else 20 end;
  if t.prioridade = 1 then v_xp := v_xp + 5; end if;
  select exists (select 1 from public.tarefas x where x.user_id = auth.uid() and x.prazo = 'longo'
                 and x.id <> p_tarefa and x.concluida_em > now() - interval '24 hours') into v_buff;
  if v_buff then v_xp := round(v_xp * 1.25); end if;
  update public.tarefas set concluida_em = now(), xp = v_xp,
    hp = case when t.energia = 'hp' then v_en else 0 end,
    mp = case when t.energia = 'mp' then v_en else 0 end
  where id = p_tarefa;
  if t.repete is not null then
    insert into public.tarefas (user_id, titulo, prazo, prioridade, data_limite, energia, notas, hora, duracao_min,
                                repete, repete_dias, anterior, peso, tolerancia_min, etiqueta_id, cronometro, nota_id, gasto, categoria)
    values (t.user_id, t.titulo, t.prazo, t.prioridade,
            public.proxima_data(t.repete, t.repete_dias, coalesce(t.data_limite, v_hoje), v_hoje),
            t.energia, t.notas, t.hora, t.duracao_min, t.repete, t.repete_dias, t.id,
            t.peso, t.tolerancia_min, t.etiqueta_id, t.cronometro, t.nota_id, t.gasto, t.categoria)
    returning id into v_nova;
    -- A próxima vem com o mesmo passo a passo, todo desmarcado.
    insert into public.tarefa_passos (user_id, tarefa_id, ordem, titulo, peso, intervalo_min, cronometro)
    select user_id, v_nova, ordem, titulo, peso, intervalo_min, cronometro
    from public.tarefa_passos where tarefa_id = p_tarefa order by ordem;
  end if;
  return true;
end $$;
