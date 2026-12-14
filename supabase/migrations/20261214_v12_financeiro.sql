-- v12: aba Financeiro (contas fixas mensais).
-- Só adiciona tabelas novas; nada existente muda. Pode rodar mais de uma vez.
--
-- Modelo:
--   conta_tipos  — tipos reutilizáveis (Casa, Cartão, Outros… e os que a pessoa criar)
--   contas       — o cadastro (dia do vencimento, valor padrão, ativa, mês inicial/final)
--   conta_meses  — um registro por conta por mês ("competência"), pago ou não.
--                  O mês existe mesmo que o anterior não tenha sido pago.
--
-- Datas: `vencimento_original` é o dia cadastrado naquele mês (31 vira o último dia do mês).
-- O ajuste para o próximo dia útil bancário é calculado no app (src/lib/financeiro.ts),
-- para que uma correção na lista de feriados valha também para os meses já gerados.
-- `vencimento_manual` corrige a data só daquele mês.
--
-- Etapa 2 (contas da casa com a parceria) só ACRESCENTA: coluna `compartilhada` em contas,
-- regras de parceiro (public.e_meu_parceiro) e uma tabela de partes. `pago_por` já existe.

-- ===== Tipos =====
create table if not exists public.conta_tipos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 30),
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists conta_tipos_user_nome_uq on public.conta_tipos(user_id, lower(btrim(nome)));

-- ===== Contas =====
create table if not exists public.contas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo_id uuid references public.conta_tipos(id) on delete set null,
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  dia_vencimento smallint not null check (dia_vencimento between 1 and 31),
  valor_padrao numeric(12,2) check (valor_padrao is null or valor_padrao >= 0),
  ativa boolean not null default true,
  -- primeiro e último mês (sempre dia 1). Sem fim = continua.
  mes_inicio date not null default date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date
    check (extract(day from mes_inicio) = 1),
  mes_fim date check (mes_fim is null or extract(day from mes_fim) = 1),
  notas text check (notas is null or char_length(notas) <= 500),
  created_at timestamptz not null default now(),
  check (mes_fim is null or mes_fim >= mes_inicio)
);
create index if not exists contas_user_idx on public.contas(user_id);

-- ===== Meses =====
create table if not exists public.conta_meses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conta_id uuid not null references public.contas(id) on delete cascade,
  competencia date not null check (extract(day from competencia) = 1),
  vencimento_original date not null,
  vencimento_manual date,
  valor numeric(12,2) check (valor is null or valor >= 0),
  pago_em date,
  pago_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conta_id, competencia),
  check (date_trunc('month', vencimento_original)::date = competencia)
);
create index if not exists conta_meses_user_comp_idx on public.conta_meses(user_id, competencia);

-- ===== RLS: cada pessoa só vê e mexe no que é seu =====
alter table public.conta_tipos enable row level security;
alter table public.contas enable row level security;
alter table public.conta_meses enable row level security;

drop policy if exists "dono" on public.conta_tipos;
create policy "dono" on public.conta_tipos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "dono" on public.contas;
create policy "dono" on public.contas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "dono" on public.conta_meses;
create policy "dono" on public.conta_meses for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.conta_tipos, public.contas, public.conta_meses from anon;
grant select, insert, update, delete on public.conta_tipos, public.contas, public.conta_meses to authenticated;

-- ===== Coerência entre tabelas (o RLS sozinho não impede apontar para o id de outra pessoa) =====
-- Tipo da conta precisa ser do mesmo dono.
create or replace function public.checar_tipo_conta()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tipo_id is not null and not exists (
    select 1 from public.conta_tipos t where t.id = new.tipo_id and t.user_id = new.user_id
  ) then
    raise exception 'Tipo inválido';
  end if;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'Não é possível trocar o dono da conta';
  end if;
  return new;
end $$;
drop trigger if exists contas_tipo_dono on public.contas;
create trigger contas_tipo_dono before insert or update on public.contas
  for each row execute function public.checar_tipo_conta();

-- Mês precisa ser do mesmo dono da conta; quem pagou é preenchido sozinho; updated_at.
create or replace function public.checar_conta_mes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.contas c where c.id = new.conta_id and c.user_id = new.user_id) then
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
  -- Etapa 1: só o próprio dono paga. (Etapa 2 libera o parceiro nas contas compartilhadas.)
  if new.pago_por is not null and new.pago_por <> new.user_id then
    raise exception 'Pagador inválido';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists conta_meses_checar on public.conta_meses;
create trigger conta_meses_checar before insert or update on public.conta_meses
  for each row execute function public.checar_conta_mes();
