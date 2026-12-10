-- v8: Lembretes — coisas só para lembrar (aniversários, datas). Não têm caixinha,
-- não dão nem tiram pontos e não geram notificação. Na Agenda do casal, os dois veem e
-- editam os lembretes um do outro (como os eventos); apagar, só quem criou.
create table if not exists public.lembretes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  dia date not null,
  hora time,
  repete text check (repete in ('anual', 'mensal', 'semanal')),
  notas text check (char_length(notas) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists lembretes_user_idx on public.lembretes(user_id);

alter table public.lembretes enable row level security;
drop policy if exists "dono" on public.lembretes;
create policy "dono" on public.lembretes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "parceiro_ver" on public.lembretes;
create policy "parceiro_ver" on public.lembretes for select to authenticated
  using (public.e_meu_parceiro(user_id));
drop policy if exists "parceiro_editar" on public.lembretes;
create policy "parceiro_editar" on public.lembretes for update to authenticated
  using (public.e_meu_parceiro(user_id)) with check (public.e_meu_parceiro(user_id));
revoke all on public.lembretes from anon;

-- O dono nunca muda por edição (mesma proteção dos eventos).
drop trigger if exists lembretes_dono_fixo on public.lembretes;
create trigger lembretes_dono_fixo before update of user_id on public.lembretes
  for each row execute function public.dono_fixo();
