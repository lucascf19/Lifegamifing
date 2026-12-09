-- LifeGaming v3: rotinas fixas, tarefas por prazo, humor, biometria, escudo, agenda pública.
-- Regra de ouro mantida: cada registro guarda os pontos que deu; totais = soma.

-- ===== Herói: classes reais, altura e configurações =====
alter table public.heroi
  add column if not exists altura_cm integer check (altura_cm between 80 and 250),
  add column if not exists config jsonb not null default '{}'::jsonb;

update public.heroi set classe = case classe
  when 'guerreiro' then 'sentinela' when 'mago' then 'arquiteto' when 'explorador' then 'caos' else classe end
where classe in ('guerreiro', 'mago', 'explorador');
alter table public.heroi alter column classe set default 'arquiteto';
alter table public.heroi drop constraint if exists heroi_classe_check;
alter table public.heroi add constraint heroi_classe_check check (classe in ('hiperfocado', 'caos', 'sentinela', 'arquiteto'));

-- ===== Rotinas fixas (refeições, higiene, sono, movimento, casa, foco) =====
create table if not exists public.registros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  tipo text not null check (tipo in ('refeicao', 'higiene', 'sono', 'movimento', 'casa', 'foco')),
  item text,               -- refeicao: cafe|almoco|jantar · higiene: banho|dentes_manha|dentes_noite
  minutos integer check (minutos between 0 and 1440),
  inicio timestamptz,      -- sono: hora que dormiu
  fim timestamptz,         -- sono: hora que acordou
  xp integer not null default 0,
  hp integer not null default 0,
  mp integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists registros_user_dia_idx on public.registros(user_id, dia);
create unique index if not exists registros_item_uq on public.registros(user_id, dia, tipo, item) where item is not null;
create unique index if not exists registros_sono_uq on public.registros(user_id, dia) where tipo = 'sono';

-- ===== Tarefas (curto / médio / longo prazo) =====
create table if not exists public.tarefas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 140),
  prazo text not null check (prazo in ('curto', 'medio', 'longo')),
  prioridade smallint not null default 2 check (prioridade between 1 and 3), -- 1 alta, 2 média, 3 baixa
  data_limite date,
  energia text not null default 'mp' check (energia in ('hp', 'mp')),
  notas text,
  concluida_em timestamptz,
  xp integer not null default 0,
  hp integer not null default 0,
  mp integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists tarefas_user_idx on public.tarefas(user_id, concluida_em);

-- Jornadas antigas viram tarefas de longo prazo (com os pontos já ganhos)
insert into public.tarefas (user_id, titulo, prazo, prioridade, data_limite, energia, concluida_em, xp, hp, mp, created_at)
select m.user_id, m.titulo, 'longo', 2, m.prazo, m.energia, m.concluida_em,
       coalesce(c.xp, 0), coalesce(c.hp, 0), coalesce(c.mp, 0), m.created_at
from public.missoes m
left join public.conclusoes c on c.missao_id = m.id
where m.tipo = 'jornada'
  and not exists (select 1 from public.tarefas t where t.user_id = m.user_id and t.titulo = m.titulo);
delete from public.missoes where tipo = 'jornada'
  and exists (select 1 from public.tarefas t where t.user_id = missoes.user_id and t.titulo = missoes.titulo);

-- ===== Humor =====
create table if not exists public.humores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  sentimento text not null check (sentimento in ('feliz','calmo','focado','neutro','cansado','ansioso','triste','irritado')),
  origem text not null default 'diario' check (origem in ('diario','tarefa','habito','compromisso','foco')),
  referencia text,
  created_at timestamptz not null default now()
);
create index if not exists humores_user_dia_idx on public.humores(user_id, dia);

-- ===== Biometria =====
create table if not exists public.medidas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  peso numeric(5,1) check (peso between 20 and 400),
  gordura numeric(4,1) check (gordura between 1 and 80),
  massa_magra numeric(5,1) check (massa_magra between 10 and 300),
  cintura numeric(5,1) check (cintura between 30 and 250),
  xp integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists medidas_user_dia_idx on public.medidas(user_id, dia);

-- ===== Escudo de Recuperação (dia sem cobrança, não quebra a sequência) =====
create table if not exists public.escudos (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, dia)
);

-- ===== Link público (só leitura) da agenda =====
create table if not exists public.agenda_links (
  token uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  esconder_titulos boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists agenda_links_user_uq on public.agenda_links(user_id);

-- ===== RLS =====
do $$
declare t text;
begin
  foreach t in array array['registros','tarefas','humores','medidas','escudos','agenda_links'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "dono" on public.%I', t);
    execute format(
      'create policy "dono" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ===== Bônus de classe =====
-- hiperfocado: +20% XP no foco · arquiteto: +10% XP no foco
-- caos: 15% de chance de XP em dobro nas rotinas · sentinela: cristais em dobro (no app)
create or replace function public.bonus_xp(p_xp integer, p_tipo text)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare v_classe text;
begin
  select classe into v_classe from public.heroi where user_id = auth.uid();
  if p_tipo = 'foco' and v_classe = 'hiperfocado' then return round(p_xp * 1.2); end if;
  if p_tipo = 'foco' and v_classe = 'arquiteto' then return round(p_xp * 1.1); end if;
  if v_classe = 'caos' and p_tipo in ('refeicao','higiene','movimento','casa','sono') and random() < 0.15 then return p_xp * 2; end if;
  return p_xp;
end $$;

-- ===== Rotinas fixas: marcar/desmarcar item (refeição, higiene) =====
create or replace function public.alternar_item(p_tipo text, p_item text, p_dia date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare v_xp integer; v_hp integer;
begin
  if not ((p_tipo = 'refeicao' and p_item in ('cafe','almoco','jantar'))
       or (p_tipo = 'higiene' and p_item in ('banho','dentes_manha','dentes_noite'))) then
    raise exception 'Item inválido';
  end if;
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = p_tipo and item = p_item;
  if found then return false; end if;
  v_hp := case p_tipo when 'refeicao' then 8 else 4 end;
  v_xp := public.bonus_xp(case p_tipo when 'refeicao' then 5 else 3 end, p_tipo);
  insert into public.registros (user_id, dia, tipo, item, xp, hp) values (auth.uid(), p_dia, p_tipo, p_item, v_xp, v_hp);
  return true;
end $$;

-- ===== Rotinas com tempo (movimento, casa, foco) =====
create or replace function public.registrar_tempo(p_tipo text, p_minutos integer, p_dia date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare v_id uuid; v_xp integer; v_hp integer := 0; v_mp integer := 0;
begin
  if p_tipo not in ('movimento','casa','foco') or p_minutos < 1 or p_minutos > 240 then
    raise exception 'Registro inválido';
  end if;
  -- por minuto: movimento 0,5 HP · casa 1 MP · foco 0,4 MP ; XP ~ 0,5/min
  if p_tipo = 'movimento' then v_hp := round(p_minutos * 0.5); end if;
  if p_tipo = 'casa' then v_mp := p_minutos; end if;
  if p_tipo = 'foco' then v_mp := round(p_minutos * 0.4); end if;
  v_xp := public.bonus_xp(greatest(1, round(p_minutos * 0.5)::integer), p_tipo);
  insert into public.registros (user_id, dia, tipo, minutos, xp, hp, mp)
  values (auth.uid(), p_dia, p_tipo, p_minutos, v_xp, v_hp, v_mp)
  returning id into v_id;
  return v_id;
end $$;

-- ===== Sono: registra a noite (conta no dia em que acordou) =====
create or replace function public.registrar_sono(p_inicio timestamptz, p_fim timestamptz, p_dia date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare v_min integer; v_hp integer; v_xp integer;
begin
  v_min := round(extract(epoch from (p_fim - p_inicio)) / 60);
  if v_min < 30 or v_min > 1080 then raise exception 'Horários de sono inválidos'; end if;
  v_hp := case when v_min >= 420 then 25 when v_min >= 360 then 15 when v_min >= 300 then 5 else 0 end;
  v_xp := public.bonus_xp(case when v_min >= 420 then 15 else 5 end, 'sono');
  delete from public.registros where user_id = auth.uid() and dia = p_dia and tipo = 'sono';
  insert into public.registros (user_id, dia, tipo, minutos, inicio, fim, xp, hp)
  values (auth.uid(), p_dia, 'sono', v_min, p_inicio, p_fim, v_xp, v_hp);
  return v_min;
end $$;

-- ===== Tarefas: concluir / reabrir =====
create or replace function public.alternar_tarefa(p_tarefa uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare t public.tarefas; v_xp integer; v_en integer; v_buff boolean;
begin
  select * into t from public.tarefas where id = p_tarefa and user_id = auth.uid();
  if not found then raise exception 'Tarefa não encontrada'; end if;
  if t.concluida_em is not null then
    update public.tarefas set concluida_em = null, xp = 0, hp = 0, mp = 0 where id = p_tarefa;
    return false;
  end if;
  v_xp := case t.prazo when 'curto' then 10 when 'medio' then 25 else 50 end;
  v_en := case t.prazo when 'curto' then 5 when 'medio' then 10 else 20 end;
  if t.prioridade = 1 then v_xp := v_xp + 5; end if;
  -- Buff: tarefa de longo prazo concluída nas últimas 24h → +25% XP
  select exists (select 1 from public.tarefas x where x.user_id = auth.uid() and x.prazo = 'longo'
                 and x.id <> p_tarefa and x.concluida_em > now() - interval '24 hours') into v_buff;
  if v_buff then v_xp := round(v_xp * 1.25); end if;
  update public.tarefas set concluida_em = now(), xp = v_xp,
    hp = case when t.energia = 'hp' then v_en else 0 end,
    mp = case when t.energia = 'mp' then v_en else 0 end
  where id = p_tarefa;
  return true;
end $$;

-- ===== Biometria: registrar medidas (+30 XP na primeira da semana) =====
create or replace function public.registrar_medidas(p_dia date, p_peso numeric, p_gordura numeric, p_massa numeric, p_cintura numeric)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare v_xp integer := 0;
begin
  if p_peso is null and p_gordura is null and p_massa is null and p_cintura is null then
    raise exception 'Preencha pelo menos uma medida';
  end if;
  if not exists (select 1 from public.medidas where user_id = auth.uid() and dia > p_dia - 7 and xp > 0) then
    v_xp := 30;
  end if;
  insert into public.medidas (user_id, dia, peso, gordura, massa_magra, cintura, xp)
  values (auth.uid(), p_dia, p_peso, p_gordura, p_massa, p_cintura, v_xp);
  return v_xp;
end $$;

-- ===== Agenda pública (só leitura, por token) =====
create or replace function public.agenda_publica(p_token uuid)
returns table (nome text, titulo text, inicio timestamptz, duracao_min integer, local text)
language sql
stable
security definer
set search_path = ''
as $$
  select h.nome,
         case when l.esconder_titulos then 'Ocupado' else c.titulo end,
         c.inicio, c.duracao_min,
         case when l.esconder_titulos then null else c.local end
  from public.agenda_links l
  join public.heroi h on h.user_id = l.user_id
  left join public.compromissos c on c.user_id = l.user_id
       and c.inicio >= now() - interval '1 day' and c.inicio <= now() + interval '60 days'
  where l.token = p_token
  order by c.inicio nulls first
  limit 300;
$$;

-- ===== XP total: tudo que pontua =====
create or replace function public.xp_total()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select (
    (select coalesce(sum(xp), 0) from public.conclusoes where user_id = auth.uid()) +
    (select coalesce(sum(xp), 0) from public.doses where user_id = auth.uid()) +
    (select coalesce(sum(xp), 0) from public.agua where user_id = auth.uid()) +
    (select coalesce(sum(xp), 0) from public.registros where user_id = auth.uid()) +
    (select coalesce(sum(xp), 0) from public.tarefas where user_id = auth.uid()) +
    (select coalesce(sum(xp), 0) from public.medidas where user_id = auth.uid())
  )::integer;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.bonus_xp(integer, text)', 'public.alternar_item(text, text, date)',
    'public.registrar_tempo(text, integer, date)', 'public.registrar_sono(timestamptz, timestamptz, date)',
    'public.alternar_tarefa(uuid)', 'public.registrar_medidas(date, numeric, numeric, numeric, numeric)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function public.agenda_publica(uuid) from public;
grant execute on function public.agenda_publica(uuid) to anon, authenticated;
