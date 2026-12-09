-- Água e remédios. Mesma regra de ouro: os pontos ficam gravados em cada registro
-- (dose ou copo de água) e o total é sempre a soma. Desfazer = apagar o registro.

-- Configuração de água no herói
alter table public.heroi
  add column if not exists meta_agua_ml integer not null default 2000 check (meta_agua_ml between 250 and 10000),
  add column if not exists agua_lembrete_h smallint not null default 0 check (agua_lembrete_h between 0 and 6),
  add column if not exists agua_inicio time not null default '08:00',
  add column if not exists agua_fim time not null default '22:00';

create table if not exists public.remedios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 80),
  dose text,
  energia text not null default 'hp' check (energia in ('hp', 'mp')),
  horarios time[] not null default '{}',
  estoque integer check (estoque >= 0),
  estoque_alerta integer not null default 5 check (estoque_alerta >= 0),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists remedios_user_idx on public.remedios(user_id);

create table if not exists public.doses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  remedio_id uuid not null references public.remedios(id) on delete cascade,
  dia date not null,
  horario time not null,
  tomado_em timestamptz not null default now(),
  xp integer not null default 0,
  hp integer not null default 0,
  mp integer not null default 0,
  baixou_estoque boolean not null default false,
  unique (remedio_id, dia, horario)
);
create index if not exists doses_user_dia_idx on public.doses(user_id, dia);

create table if not exists public.agua (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  ml integer not null check (ml between 1 and 3000),
  xp integer not null default 0,
  hp integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists agua_user_dia_idx on public.agua(user_id, dia);

alter table public.remedios enable row level security;
alter table public.doses enable row level security;
alter table public.agua enable row level security;
do $$
declare t text;
begin
  foreach t in array array['remedios','doses','agua'] loop
    execute format('drop policy if exists "dono" on public.%I', t);
    execute format(
      'create policy "dono" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ===== Remédio: marcar/desmarcar uma dose (atômico, mexe no estoque) =====
-- p_forcar = true: só marca (nunca desmarca) — usado pelo botão "Tomei" da notificação.
create or replace function public.alternar_dose(p_remedio uuid, p_dia date, p_horario time, p_forcar boolean default false)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.remedios;
  d public.doses;
  v_baixa boolean;
begin
  select * into r from public.remedios where id = p_remedio and user_id = auth.uid();
  if not found then
    raise exception 'Remédio não encontrado';
  end if;

  select * into d from public.doses where remedio_id = p_remedio and dia = p_dia and horario = p_horario;
  if found then
    if p_forcar then
      return true;
    end if;
    delete from public.doses where id = d.id;
    if d.baixou_estoque then
      update public.remedios set estoque = estoque + 1 where id = p_remedio;
    end if;
    return false;
  end if;

  v_baixa := r.estoque is not null and r.estoque > 0;
  insert into public.doses (user_id, remedio_id, dia, horario, xp, hp, mp, baixou_estoque)
  values (auth.uid(), p_remedio, p_dia, p_horario, 10,
          case when r.energia = 'hp' then 10 else 0 end,
          case when r.energia = 'mp' then 10 else 0 end,
          v_baixa);
  if v_baixa then
    update public.remedios set estoque = estoque - 1 where id = p_remedio;
  end if;
  return true;
end $$;

-- ===== Água: registrar um copo =====
-- Cada 250 ml = +5 HP e +2 XP, até 150% da meta (depois conta os ml, mas não pontua).
-- O copo que bate a meta ganha +20 XP de bônus. Desfazer apaga o copo e devolve tudo.
create or replace function public.beber_agua(p_ml integer, p_dia date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_meta integer;
  v_antes integer;
  v_depois integer;
  v_pontuavel integer;
  v_xp integer;
  v_hp integer;
begin
  if p_ml < 1 or p_ml > 3000 then
    raise exception 'Quantidade inválida';
  end if;
  select meta_agua_ml into v_meta from public.heroi where user_id = auth.uid();
  v_meta := coalesce(v_meta, 2000);

  select coalesce(sum(ml), 0) into v_antes from public.agua where user_id = auth.uid() and dia = p_dia;
  v_depois := v_antes + p_ml;

  v_pontuavel := greatest(0, least(v_depois, (v_meta * 3) / 2) - least(v_antes, (v_meta * 3) / 2));
  v_hp := round(v_pontuavel * 5.0 / 250);
  v_xp := round(v_pontuavel * 2.0 / 250);
  if v_antes < v_meta and v_depois >= v_meta then
    v_xp := v_xp + 20;
  end if;

  insert into public.agua (user_id, dia, ml, xp, hp) values (auth.uid(), p_dia, p_ml, v_xp, v_hp);
  return v_depois;
end $$;

revoke all on function public.alternar_dose(uuid, date, time, boolean) from public, anon;
revoke all on function public.beber_agua(integer, date) from public, anon;
grant execute on function public.alternar_dose(uuid, date, time, boolean) to authenticated;
grant execute on function public.beber_agua(integer, date) to authenticated;

-- XP total agora soma missões/compromissos + doses + água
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
    (select coalesce(sum(xp), 0) from public.agua where user_id = auth.uid())
  )::integer;
$$;
