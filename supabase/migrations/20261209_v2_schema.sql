-- LifeGaming v2 — schema limpo.
-- Não mexe nas tabelas antigas (personagens, atividades, historico_atividades, ...).
-- Regra de ouro: XP/HP/MP NÃO ficam guardados no personagem. Eles são sempre
-- calculados a partir da tabela `conclusoes`. Marcar = inserir, desmarcar = apagar.
-- Assim é impossível a pontuação "dessincronizar" (o bug do app antigo).

create table if not exists public.heroi (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 24),
  classe text not null default 'explorador',
  created_at timestamptz not null default now()
);

create table if not exists public.missoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 120),
  tipo text not null check (tipo in ('rotina', 'jornada')),
  energia text not null default 'hp' check (energia in ('hp', 'mp')),
  dificuldade smallint not null default 1 check (dificuldade between 1 and 3),
  dias smallint[] not null default '{}',
  horario time,
  prazo date,
  concluida_em timestamptz,
  arquivada boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists missoes_user_idx on public.missoes(user_id);

create table if not exists public.compromissos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 120),
  inicio timestamptz not null,
  duracao_min integer not null default 60 check (duracao_min between 0 and 1440),
  lembrete_min integer not null default 15 check (lembrete_min between 0 and 10080),
  local text,
  notas text,
  created_at timestamptz not null default now()
);
create index if not exists compromissos_user_inicio_idx on public.compromissos(user_id, inicio);

create table if not exists public.conclusoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  missao_id uuid references public.missoes(id) on delete cascade,
  compromisso_id uuid references public.compromissos(id) on delete cascade,
  dia date not null,
  xp integer not null default 0,
  hp integer not null default 0,
  mp integer not null default 0,
  created_at timestamptz not null default now(),
  check ((missao_id is null) <> (compromisso_id is null))
);
create unique index if not exists conclusoes_missao_dia_uq on public.conclusoes(missao_id, dia) where missao_id is not null;
create unique index if not exists conclusoes_compromisso_uq on public.conclusoes(compromisso_id) where compromisso_id is not null;
create index if not exists conclusoes_user_dia_idx on public.conclusoes(user_id, dia);
create index if not exists conclusoes_compromisso_idx on public.conclusoes(compromisso_id);

create table if not exists public.recompensas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  semana date not null,
  titulo text not null check (char_length(titulo) between 1 and 120),
  meta_xp integer not null default 300 check (meta_xp > 0),
  resgatada_em timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, semana)
);

-- ===== RLS: cada um só vê e mexe no que é seu =====
alter table public.heroi enable row level security;
alter table public.missoes enable row level security;
alter table public.compromissos enable row level security;
alter table public.conclusoes enable row level security;
alter table public.recompensas enable row level security;

do $$
declare t text;
begin
  foreach t in array array['heroi','missoes','compromissos','conclusoes','recompensas'] loop
    execute format('drop policy if exists "dono" on public.%I', t);
    execute format(
      'create policy "dono" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- ===== Marcar/desmarcar missão (atômico) =====
-- Retorna true se ficou marcada, false se foi desmarcada.
create or replace function public.alternar_missao(p_missao uuid, p_dia date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  m public.missoes;
  v_xp integer;
  v_en integer;
  v_buff boolean;
begin
  select * into m from public.missoes where id = p_missao and user_id = auth.uid();
  if not found then
    raise exception 'Missão não encontrada';
  end if;

  delete from public.conclusoes where missao_id = p_missao and dia = p_dia;
  if found then
    if m.tipo = 'jornada' then
      update public.missoes set concluida_em = null where id = p_missao;
    end if;
    return false;
  end if;

  v_xp := case m.dificuldade when 1 then 10 when 2 then 25 else 50 end;
  v_en := case m.dificuldade when 1 then 10 when 2 then 15 else 25 end;

  -- Buff: alguma Jornada concluída nas últimas 24h → +25% XP
  select exists (
    select 1 from public.missoes j
    where j.user_id = auth.uid() and j.tipo = 'jornada' and j.id <> p_missao
      and j.concluida_em > now() - interval '24 hours'
  ) into v_buff;
  if v_buff then
    v_xp := round(v_xp * 1.25);
  end if;

  insert into public.conclusoes (user_id, missao_id, dia, xp, hp, mp)
  values (auth.uid(), p_missao, p_dia, v_xp,
          case when m.energia = 'hp' then v_en else 0 end,
          case when m.energia = 'mp' then v_en else 0 end);

  if m.tipo = 'jornada' then
    update public.missoes set concluida_em = now() where id = p_missao;
  end if;
  return true;
end $$;

create or replace function public.alternar_compromisso(p_compromisso uuid, p_dia date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.compromissos;
begin
  select * into c from public.compromissos where id = p_compromisso and user_id = auth.uid();
  if not found then
    raise exception 'Compromisso não encontrado';
  end if;

  delete from public.conclusoes where compromisso_id = p_compromisso;
  if found then
    return false;
  end if;

  insert into public.conclusoes (user_id, compromisso_id, dia, xp, hp, mp)
  values (auth.uid(), p_compromisso, p_dia, 10, 0, 5);
  return true;
end $$;

revoke all on function public.alternar_missao(uuid, date) from public, anon;
revoke all on function public.alternar_compromisso(uuid, date) from public, anon;
grant execute on function public.alternar_missao(uuid, date) to authenticated;
grant execute on function public.alternar_compromisso(uuid, date) to authenticated;

-- XP total do usuário (soma de todas as conclusões)
create or replace function public.xp_total()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(xp), 0)::integer from public.conclusoes where user_id = auth.uid();
$$;
revoke all on function public.xp_total() from public, anon;
grant execute on function public.xp_total() to authenticated;
