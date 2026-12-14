-- Mínimo da v6 (parcerias) para testar a v13 fora da nuvem.
create table if not exists public.parcerias (
  id uuid primary key default gen_random_uuid(),
  de uuid not null references auth.users(id) on delete cascade,
  para uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceita')),
  created_at timestamptz not null default now(),
  check (de <> para)
);
create or replace function public.parceiro_de(p_user uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when p.de = p_user then p.para else p.de end
  from public.parcerias p where p.status = 'aceita' and p_user in (p.de, p.para) limit 1;
$$;
create or replace function public.e_meu_parceiro(p_outro uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_outro is not null and p_outro = public.parceiro_de(auth.uid());
$$;
grant execute on function public.parceiro_de(uuid), public.e_meu_parceiro(uuid) to authenticated;
