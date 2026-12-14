-- v13: Financeiro do casal (etapa 2).
-- Só acrescenta. Pode rodar mais de uma vez. Depende da v6 (parcerias, e_meu_parceiro) e da v12.
--
-- Regras (decididas pelo usuário):
--   * Cada conta é pessoal (padrão) ou compartilhada com a parceria aceita.
--   * Compartilhada: os dois veem, editam e marcam pagamento; só o dono apaga
--     e só o dono liga/desliga o compartilhamento.
--   * Não existe dívida nem saldo entre os dois: o app só registra QUEM PAGOU QUANTO.
--   * Um mês pode ser pago por uma pessoa só (conta_meses.pago_por) ou dividido em
--     partes (conta_partes: Lucas 1000 + Irene 1500). As partes começam vazias e podem
--     ser preenchidas antes de pagar. Com partes, o mês fica pago quando todas estão pagas.

alter table public.contas add column if not exists compartilhada boolean not null default false;

-- ===== Partes de um mês =====
create table if not exists public.conta_partes (
  id uuid primary key default gen_random_uuid(),
  -- dono da CONTA (não de quem pagou), para as regras de acesso serem iguais às de conta_meses
  user_id uuid not null references auth.users(id) on delete cascade,
  conta_mes_id uuid not null references public.conta_meses(id) on delete cascade,
  pessoa uuid not null references auth.users(id) on delete cascade,
  valor numeric(12,2) check (valor is null or valor >= 0),
  pago_em date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conta_mes_id, pessoa)
);
create index if not exists conta_partes_mes_idx on public.conta_partes(conta_mes_id);

alter table public.conta_partes enable row level security;
drop policy if exists "dono" on public.conta_partes;
create policy "dono" on public.conta_partes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.conta_partes from anon;
grant select, insert, update, delete on public.conta_partes to authenticated;

-- ===== A conta é compartilhada com quem está logado? =====
-- security definer: a regra de conta_meses/conta_partes consulta contas sem depender do RLS de contas.
create or replace function public.conta_compartilhada_comigo(p_conta uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.contas c
    where c.id = p_conta and c.compartilhada and c.user_id = public.parceiro_de(auth.uid())
  );
$$;
revoke all on function public.conta_compartilhada_comigo(uuid) from public, anon;
grant execute on function public.conta_compartilhada_comigo(uuid) to authenticated;

create or replace function public.mes_compartilhado_comigo(p_mes uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conta_meses m
    where m.id = p_mes and public.conta_compartilhada_comigo(m.conta_id)
  );
$$;
revoke all on function public.mes_compartilhado_comigo(uuid) from public, anon;
grant execute on function public.mes_compartilhado_comigo(uuid) to authenticated;

-- ===== Regras do parceiro (somam com a regra "dono") =====
-- contas: ver e editar as compartilhadas (apagar não).
drop policy if exists "parceiro_ver" on public.contas;
create policy "parceiro_ver" on public.contas for select to authenticated
  using (compartilhada and public.e_meu_parceiro(user_id));
drop policy if exists "parceiro_editar" on public.contas;
create policy "parceiro_editar" on public.contas for update to authenticated
  using (compartilhada and public.e_meu_parceiro(user_id))
  with check (public.e_meu_parceiro(user_id));

-- meses: ver, criar (o app de qualquer um dos dois gera o mês que falta) e editar.
drop policy if exists "parceiro_ver" on public.conta_meses;
create policy "parceiro_ver" on public.conta_meses for select to authenticated
  using (public.conta_compartilhada_comigo(conta_id));
drop policy if exists "parceiro_criar" on public.conta_meses;
create policy "parceiro_criar" on public.conta_meses for insert to authenticated
  with check (public.conta_compartilhada_comigo(conta_id));
drop policy if exists "parceiro_editar" on public.conta_meses;
create policy "parceiro_editar" on public.conta_meses for update to authenticated
  using (public.conta_compartilhada_comigo(conta_id)) with check (public.conta_compartilhada_comigo(conta_id));

-- partes: tudo (são a divisão do mês, os dois ajustam).
drop policy if exists "parceiro" on public.conta_partes;
create policy "parceiro" on public.conta_partes for all to authenticated
  using (public.mes_compartilhado_comigo(conta_mes_id)) with check (public.mes_compartilhado_comigo(conta_mes_id));

-- tipos: o parceiro só LÊ o tipo das contas compartilhadas (para mostrar o nome).
drop policy if exists "parceiro_ver" on public.conta_tipos;
create policy "parceiro_ver" on public.conta_tipos for select to authenticated
  using (exists (select 1 from public.contas c where c.tipo_id = conta_tipos.id and c.compartilhada and public.e_meu_parceiro(c.user_id)));

-- ===== Gatilhos =====
-- contas: tipo do mesmo dono; dono fixo; só o dono liga/desliga o compartilhamento.
create or replace function public.checar_tipo_conta()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tipo_id is not null and not exists (
    select 1 from public.conta_tipos t where t.id = new.tipo_id and t.user_id = new.user_id
  ) then
    raise exception 'Tipo inválido';
  end if;
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Não é possível trocar o dono da conta';
    end if;
    if new.compartilhada is distinct from old.compartilhada and auth.uid() is distinct from old.user_id then
      raise exception 'Só quem criou a conta pode mudar o compartilhamento';
    end if;
  end if;
  return new;
end $$;

-- meses: quem pagou pode ser o dono ou, se a conta é compartilhada, o parceiro do dono.
create or replace function public.checar_conta_mes()
returns trigger language plpgsql set search_path = '' as $$
declare c public.contas;
begin
  select * into c from public.contas where id = new.conta_id;
  if not found or c.user_id <> new.user_id then
    raise exception 'Conta inválida';
  end if;
  if tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id or new.conta_id is distinct from old.conta_id
                           or new.competencia is distinct from old.competencia) then
    raise exception 'Não é possível mudar a conta ou o mês deste registro';
  end if;
  if new.pago_em is null then
    new.pago_por := null;
  elsif new.pago_por is null then
    new.pago_por := auth.uid();
  end if;
  if new.pago_por is not null and new.pago_por <> new.user_id
     and not (c.compartilhada and new.pago_por = public.parceiro_de(new.user_id)) then
    raise exception 'Pagador inválido';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- partes: mesmo dono do mês; a pessoa é o dono ou (compartilhada) o parceiro do dono.
create or replace function public.checar_conta_parte()
returns trigger language plpgsql set search_path = '' as $$
declare m public.conta_meses; c public.contas;
begin
  select * into m from public.conta_meses where id = new.conta_mes_id;
  if not found then raise exception 'Mês inválido'; end if;
  select * into c from public.contas where id = m.conta_id;
  new.user_id := m.user_id;
  if tg_op = 'UPDATE' and new.conta_mes_id is distinct from old.conta_mes_id then
    raise exception 'Não é possível mudar o mês da parte';
  end if;
  if new.pessoa <> m.user_id and not (c.compartilhada and new.pessoa = public.parceiro_de(m.user_id)) then
    raise exception 'Pessoa inválida para esta conta';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists conta_partes_checar on public.conta_partes;
create trigger conta_partes_checar before insert or update on public.conta_partes
  for each row execute function public.checar_conta_parte();

-- Com partes, o mês fica pago quando TODAS estão pagas (data = a última); senão, em aberto.
-- Sem partes (apagou todas), o mês volta a ser controlado direto (fica como estava).
create or replace function public.sincronizar_mes_partes()
returns trigger language plpgsql set search_path = '' as $$
declare v_mes uuid := coalesce(new.conta_mes_id, old.conta_mes_id);
  v_total int; v_pagas int; v_ultima date;
begin
  select count(*), count(pago_em), max(pago_em) into v_total, v_pagas, v_ultima
  from public.conta_partes where conta_mes_id = v_mes;
  if v_total > 0 then
    update public.conta_meses
       set pago_em = case when v_pagas = v_total then v_ultima end,
           pago_por = null
     where id = v_mes
       and (pago_em is distinct from case when v_pagas = v_total then v_ultima end or pago_por is not null);
  end if;
  return null;
end $$;
drop trigger if exists conta_partes_sincronizar on public.conta_partes;
create trigger conta_partes_sincronizar after insert or update or delete on public.conta_partes
  for each row execute function public.sincronizar_mes_partes();

-- O gatilho de conta_meses preenche pago_por quando ele vem vazio; com partes isso não vale.
create or replace function public.checar_conta_mes_partes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.conta_partes p where p.conta_mes_id = new.id) then
    new.pago_por := null;
  end if;
  return new;
end $$;
drop trigger if exists conta_meses_partes on public.conta_meses;
-- nome começa com "conta_meses_p", depois de "conta_meses_checar": roda depois dele
create trigger conta_meses_partes before update on public.conta_meses
  for each row execute function public.checar_conta_mes_partes();
