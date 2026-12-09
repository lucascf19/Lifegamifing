-- v4.3: exceções de rotina (só naquele dia).
-- novo_dia nulo  = "não vou fazer hoje" (a rotina some só nesse dia).
-- novo_dia/novo_horario = "mudar só esta vez" (aparece no novo dia/hora e some do original).
-- A regra da rotina (dias da semana, horário) não muda.
create table if not exists public.missao_excecoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  missao_id uuid not null references public.missoes(id) on delete cascade,
  dia date not null,
  novo_dia date,
  novo_horario time,
  created_at timestamptz not null default now(),
  unique (missao_id, dia),
  check (novo_horario is null or novo_dia is not null)
);
create index if not exists missao_excecoes_user_idx on public.missao_excecoes(user_id);

alter table public.missao_excecoes enable row level security;
drop policy if exists "dono" on public.missao_excecoes;
create policy "dono" on public.missao_excecoes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.missao_excecoes from anon;
