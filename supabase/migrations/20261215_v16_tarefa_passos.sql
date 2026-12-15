-- v16: passo a passo das tarefas (subtarefas).
-- Só ACRESCENTA: tabela nova + funções. Tarefas sem passos continuam iguais.
--
-- Regras (decididas pelo Lucas em 14/12/2026):
--   * Cada passo tem um peso (1 Leve · 2 Moderado · 3 Alto · 4 Crítico).
--   * O XP da tarefa é a soma dos passos e só entra quando TODOS estão feitos
--     (o cálculo fica no app, src/lib/motor.ts; o banco guarda só os fatos).
--   * Atraso/falha: cada passo atrasado perde conforme o próprio peso.
--   * Dá para concluir a tarefa inteira de uma vez (marca todos os passos).
--   * `intervalo_min`: alarme relativo ao passo anterior (usado na etapa 3).
--   * `tarefa_passos.cronometro`: mostra a contagem regressiva até o alarme do passo.
--   * `tarefas.cronometro`: cronômetro regressivo da tarefa (usa duracao_min), ligado ao iniciar.
--     Só lembrete, não pontua. O andamento do cronômetro fica no aparelho, não no banco.
--
-- Também corrige a recorrência: a próxima tarefa agora herda peso, tolerância e etiqueta
-- (antes voltava para peso Moderado, tolerância 60 e sem etiqueta).

alter table public.tarefas add column if not exists cronometro boolean not null default false;

create table if not exists public.tarefa_passos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tarefa_id uuid not null references public.tarefas(id) on delete cascade,
  ordem integer not null default 0,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 140),
  peso smallint not null default 2 check (peso between 1 and 4),
  intervalo_min integer check (intervalo_min between 0 and 1440),
  cronometro boolean not null default false,
  feito_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tarefa_passos_tarefa_idx on public.tarefa_passos(tarefa_id, ordem);
create index if not exists tarefa_passos_user_idx on public.tarefa_passos(user_id);

alter table public.tarefa_passos enable row level security;
drop policy if exists "dono" on public.tarefa_passos;
create policy "dono" on public.tarefa_passos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.tarefa_passos from anon;
grant select, insert, update, delete on public.tarefa_passos to authenticated;

-- O passo precisa ser do mesmo dono da tarefa.
create or replace function public.checar_tarefa_passo()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.tarefas t where t.id = new.tarefa_id and t.user_id = new.user_id) then
    raise exception 'Tarefa inválida';
  end if;
  return new;
end $$;
drop trigger if exists tarefa_passos_dono on public.tarefa_passos;
create trigger tarefa_passos_dono before insert or update of tarefa_id, user_id on public.tarefa_passos
  for each row execute function public.checar_tarefa_passo();

-- ===== Concluir / reabrir tarefa =====
-- Concluir marca os passos que faltam (com o mesmo horário da conclusão).
-- Reabrir desmarca os passos marcados junto com a conclusão; os feitos antes ficam.
create or replace function public.alternar_tarefa(p_tarefa uuid)
returns boolean language plpgsql set search_path = '' as $$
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
                                repete, repete_dias, anterior, peso, tolerancia_min, etiqueta_id, cronometro)
    values (t.user_id, t.titulo, t.prazo, t.prioridade,
            public.proxima_data(t.repete, t.repete_dias, coalesce(t.data_limite, v_hoje), v_hoje),
            t.energia, t.notas, t.hora, t.duracao_min, t.repete, t.repete_dias, t.id,
            t.peso, t.tolerancia_min, t.etiqueta_id, t.cronometro)
    returning id into v_nova;
    -- A próxima vem com o mesmo passo a passo, todo desmarcado.
    insert into public.tarefa_passos (user_id, tarefa_id, ordem, titulo, peso, intervalo_min, cronometro)
    select user_id, v_nova, ordem, titulo, peso, intervalo_min, cronometro
    from public.tarefa_passos where tarefa_id = p_tarefa order by ordem;
  end if;
  return true;
end $$;

-- ===== Marcar / desmarcar um passo =====
-- Marcar o último passo conclui a tarefa. Desmarcar um passo de tarefa concluída reabre a tarefa.
-- Devolve true se o passo ficou marcado.
create or replace function public.alternar_passo(p_passo uuid)
returns boolean language plpgsql set search_path = '' as $$
declare p public.tarefa_passos; t public.tarefas;
begin
  select * into p from public.tarefa_passos where id = p_passo and user_id = auth.uid();
  if not found then raise exception 'Passo não encontrado'; end if;
  select * into t from public.tarefas where id = p.tarefa_id;
  if p.feito_em is not null then
    update public.tarefa_passos set feito_em = null where id = p_passo;
    if t.concluida_em is not null then perform public.alternar_tarefa(t.id); end if;
    return false;
  end if;
  update public.tarefa_passos set feito_em = now() where id = p_passo;
  if t.concluida_em is null and not exists (
    select 1 from public.tarefa_passos where tarefa_id = t.id and feito_em is null
  ) then
    perform public.alternar_tarefa(t.id);
  end if;
  return true;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.alternar_tarefa(uuid)', 'public.alternar_passo(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
