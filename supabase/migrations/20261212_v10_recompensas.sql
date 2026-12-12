-- v10: recompensas em degraus (semana e mês) e bloco de ideias.
--
-- A tabela antiga `recompensas` (uma por semana) fica como está: o APK antigo continua
-- lendo dela até a pessoa atualizar. O app novo usa `metas_recompensa`.

create table if not exists public.metas_recompensa (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  periodo text not null check (periodo in ('semana', 'mes')),
  -- Segunda-feira da semana, ou dia 1 do mês.
  inicio date not null,
  -- Semana: degrau 1 a 3. Mês: 1 a 4 (= quantas semanas boas precisa).
  nivel smallint not null,
  titulo text not null check (char_length(titulo) between 1 and 120),
  -- Só na semana: XP do degrau.
  meta_xp integer,
  resgatada_em timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, periodo, inicio, nivel),
  check (
    (periodo = 'semana' and nivel between 1 and 3 and meta_xp is not null and meta_xp > 0 and extract(isodow from inicio) = 1)
    or (periodo = 'mes' and nivel between 1 and 4 and meta_xp is null and extract(day from inicio) = 1)
  )
);
create index if not exists metas_recompensa_user_inicio_idx on public.metas_recompensa(user_id, inicio);

create table if not exists public.recompensa_ideias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 120),
  created_at timestamptz not null default now()
);
create index if not exists recompensa_ideias_user_idx on public.recompensa_ideias(user_id);

alter table public.metas_recompensa enable row level security;
alter table public.recompensa_ideias enable row level security;

do $$
declare t text;
begin
  foreach t in array array['metas_recompensa', 'recompensa_ideias'] loop
    execute format('drop policy if exists "dono" on public.%I', t);
    execute format(
      'create policy "dono" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Traz as recompensas que já existiam (viram o 1º degrau da semana delas).
insert into public.metas_recompensa (user_id, periodo, inicio, nivel, titulo, meta_xp, resgatada_em, created_at)
select r.user_id, 'semana', r.semana, 1, r.titulo, r.meta_xp, r.resgatada_em, r.created_at
from public.recompensas r
where extract(isodow from r.semana) = 1
on conflict (user_id, periodo, inicio, nivel) do nothing;
