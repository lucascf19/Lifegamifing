-- v26 (Modo RPG, etapa 6): resumos do Health Connect, um por dia. Só resumos (decisão do usuário):
-- passos do dia, horário em que dormiu/acordou e os treinos (tipo, início, fim, minutos, app de origem).
create table if not exists public.saude_dia (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dia date not null,
  passos integer,
  sono_inicio timestamptz,
  sono_fim timestamptz,
  sono_min integer,
  exercicios jsonb not null default '[]'::jsonb,
  sincronizado_em timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.saude_dia enable row level security;
drop policy if exists "saude_dia do dono" on public.saude_dia;
create policy "saude_dia do dono" on public.saude_dia for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.saude_dia from anon;
grant select, insert, update, delete on public.saude_dia to authenticated;
