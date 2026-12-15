-- v18: Notas (estilo Keep) — notas de texto e listas com checkbox, compartilháveis com a parceria,
-- e a nota ligada a uma tarefa.
-- Só ACRESCENTA: duas tabelas novas, uma coluna em tarefas e funções. Pode rodar mais de uma vez.
-- Depende da v6 (parcerias, parceiro_de, e_meu_parceiro) e da v16 (alternar_tarefa com passos).
--
-- Regras (decididas pelo Lucas em 15/12/2026):
--   * A nota é pessoal (padrão) ou compartilhada com a parceria aceita.
--   * Compartilhada: os dois veem, editam e marcam itens; só o dono apaga
--     e só o dono liga/desliga o compartilhamento (igual às contas da v13).
--   * Uma tarefa tem no máximo uma nota (tarefas.nota_id); uma nota pode servir a várias tarefas.
--     A nota pode ser minha ou uma compartilhada comigo. Apagar a nota só solta as tarefas.
--   * As tarefas continuam pessoais: o parceiro nunca vê as tarefas do outro.

-- ===== Notas =====
create table if not exists public.notas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null default 'texto' check (tipo in ('texto', 'lista')),
  titulo text not null default '' check (char_length(titulo) <= 140),
  texto text not null default '' check (char_length(texto) <= 20000),
  cor text check (cor is null or cor ~ '^#[0-9a-fA-F]{6}$'),
  fixada boolean not null default false,
  arquivada boolean not null default false,
  compartilhada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notas_user_idx on public.notas(user_id, arquivada);

-- ===== Itens das listas =====
-- user_id = dono da NOTA (não de quem escreveu o item): o gatilho preenche sozinho.
create table if not exists public.nota_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nota_id uuid not null references public.notas(id) on delete cascade,
  texto text not null check (char_length(btrim(texto)) between 1 and 500),
  feito boolean not null default false,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists nota_itens_nota_idx on public.nota_itens(nota_id, ordem);

-- ===== Nota ligada à tarefa =====
alter table public.tarefas add column if not exists nota_id uuid references public.notas(id) on delete set null;
create index if not exists tarefas_nota_idx on public.tarefas(nota_id);

-- ===== A nota é compartilhada com quem está logado? =====
create or replace function public.nota_compartilhada_comigo(p_nota uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notas n
    where n.id = p_nota and n.compartilhada and n.user_id = public.parceiro_de(auth.uid())
  );
$$;
revoke all on function public.nota_compartilhada_comigo(uuid) from public, anon;
grant execute on function public.nota_compartilhada_comigo(uuid) to authenticated;

-- ===== Regras de acesso =====
alter table public.notas enable row level security;
drop policy if exists "dono" on public.notas;
create policy "dono" on public.notas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "parceiro_ver" on public.notas;
create policy "parceiro_ver" on public.notas for select to authenticated
  using (compartilhada and public.e_meu_parceiro(user_id));
drop policy if exists "parceiro_editar" on public.notas;
create policy "parceiro_editar" on public.notas for update to authenticated
  using (compartilhada and public.e_meu_parceiro(user_id))
  with check (public.e_meu_parceiro(user_id));
revoke all on public.notas from anon;
grant select, insert, update, delete on public.notas to authenticated;

alter table public.nota_itens enable row level security;
drop policy if exists "dono" on public.nota_itens;
create policy "dono" on public.nota_itens for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "parceiro" on public.nota_itens;
create policy "parceiro" on public.nota_itens for all to authenticated
  using (public.nota_compartilhada_comigo(nota_id)) with check (public.nota_compartilhada_comigo(nota_id));
revoke all on public.nota_itens from anon;
grant select, insert, update, delete on public.nota_itens to authenticated;

-- ===== Gatilhos =====
-- notas: dono fixo; só o dono liga/desliga o compartilhamento; updated_at sempre atualizado.
create or replace function public.checar_nota()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Não é possível trocar o dono da nota';
    end if;
    if new.compartilhada is distinct from old.compartilhada and auth.uid() is distinct from old.user_id then
      raise exception 'Só quem criou a nota pode mudar o compartilhamento';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists notas_checar on public.notas;
create trigger notas_checar before insert or update on public.notas
  for each row execute function public.checar_nota();

-- itens: o dono do item é sempre o dono da nota (o parceiro pode escrever na lista compartilhada).
-- Mexer num item também atualiza a nota (para ela subir na lista e avisar o outro aparelho).
create or replace function public.checar_nota_item()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_dono uuid;
begin
  select user_id into v_dono from public.notas where id = new.nota_id;
  if v_dono is null then raise exception 'Nota inválida'; end if;
  if tg_op = 'UPDATE' and new.nota_id is distinct from old.nota_id then
    raise exception 'Não é possível mudar o item de nota';
  end if;
  new.user_id := v_dono;
  return new;
end $$;
drop trigger if exists nota_itens_checar on public.nota_itens;
create trigger nota_itens_checar before insert or update on public.nota_itens
  for each row execute function public.checar_nota_item();

create or replace function public.tocar_nota()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.notas set updated_at = now() where id = coalesce(new.nota_id, old.nota_id);
  return null;
end $$;
drop trigger if exists nota_itens_tocar on public.nota_itens;
create trigger nota_itens_tocar after insert or update or delete on public.nota_itens
  for each row execute function public.tocar_nota();

-- tarefas: a nota ligada tem que ser do dono da tarefa ou compartilhada com ele pela parceria.
create or replace function public.checar_tarefa_nota()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.nota_id is not null and not exists (
    select 1 from public.notas n
    where n.id = new.nota_id
      and (n.user_id = new.user_id or (n.compartilhada and n.user_id = public.parceiro_de(new.user_id)))
  ) then
    raise exception 'Nota inválida';
  end if;
  return new;
end $$;
drop trigger if exists tarefas_nota on public.tarefas;
create trigger tarefas_nota before insert or update of nota_id on public.tarefas
  for each row execute function public.checar_tarefa_nota();

-- ===== Tempo real =====
-- O app escuta mudanças nas notas para a lista de compras atualizar na hora nos dois celulares.
-- (O Realtime respeita as regras de acesso acima.)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notas') then
      alter publication supabase_realtime add table public.notas;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'nota_itens') then
      alter publication supabase_realtime add table public.nota_itens;
    end if;
  end if;
end $$;

-- ===== Concluir / reabrir tarefa (v16) =====
-- Igual à v16; a única mudança é que a próxima tarefa de uma repetição herda a nota ligada.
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
                                repete, repete_dias, anterior, peso, tolerancia_min, etiqueta_id, cronometro, nota_id)
    values (t.user_id, t.titulo, t.prazo, t.prioridade,
            public.proxima_data(t.repete, t.repete_dias, coalesce(t.data_limite, v_hoje), v_hoje),
            t.energia, t.notas, t.hora, t.duracao_min, t.repete, t.repete_dias, t.id,
            t.peso, t.tolerancia_min, t.etiqueta_id, t.cronometro, t.nota_id)
    returning id into v_nova;
    -- A próxima vem com o mesmo passo a passo, todo desmarcado.
    insert into public.tarefa_passos (user_id, tarefa_id, ordem, titulo, peso, intervalo_min, cronometro)
    select user_id, v_nova, ordem, titulo, peso, intervalo_min, cronometro
    from public.tarefa_passos where tarefa_id = p_tarefa order by ordem;
  end if;
  return true;
end $$;
revoke all on function public.alternar_tarefa(uuid) from public, anon;
grant execute on function public.alternar_tarefa(uuid) to authenticated;
