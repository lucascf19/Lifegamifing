-- v6: etiquetas (pastas) de tarefas + agenda do casal (eventos compartilhados entre duas contas).
-- Só adiciona. Pode rodar mais de uma vez.

-- ===== Etiquetas =====
create table if not exists public.etiquetas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 30),
  cor text not null default '#3b8bd8' check (cor ~ '^#[0-9a-fA-F]{6}$'),
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists etiquetas_user_nome_uq on public.etiquetas(user_id, lower(btrim(nome)));

alter table public.etiquetas enable row level security;
drop policy if exists "dono" on public.etiquetas;
create policy "dono" on public.etiquetas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.etiquetas from anon;

-- Uma etiqueta por tarefa (funciona como pasta). Apagar a etiqueta não apaga as tarefas.
alter table public.tarefas add column if not exists etiqueta_id uuid references public.etiquetas(id) on delete set null;
create index if not exists tarefas_etiqueta_idx on public.tarefas(etiqueta_id);

-- A etiqueta precisa ser do mesmo dono da tarefa.
create or replace function public.checar_etiqueta_tarefa()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.etiqueta_id is not null and not exists (
    select 1 from public.etiquetas e where e.id = new.etiqueta_id and e.user_id = new.user_id
  ) then
    raise exception 'Etiqueta inválida';
  end if;
  return new;
end $$;
drop trigger if exists tarefas_etiqueta_dono on public.tarefas;
create trigger tarefas_etiqueta_dono before insert or update of etiqueta_id on public.tarefas
  for each row execute function public.checar_etiqueta_tarefa();

-- ===== Agenda do casal =====
-- Uma parceria liga duas contas. Enquanto estiver aceita, cada um vê TODOS os eventos
-- (compromissos) do outro e pode editá-los. Apagar, só o dono. Tarefas, hábitos,
-- remédios, humor etc. nunca são compartilhados.
create table if not exists public.parcerias (
  id uuid primary key default gen_random_uuid(),
  de uuid not null references auth.users(id) on delete cascade,
  para uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceita')),
  created_at timestamptz not null default now(),
  check (de <> para)
);
-- Cada pessoa participa de no máximo uma parceria (pendente ou aceita).
create unique index if not exists parcerias_de_uq on public.parcerias(de);
create unique index if not exists parcerias_para_uq on public.parcerias(para);

alter table public.parcerias enable row level security;
drop policy if exists "participantes" on public.parcerias;
create policy "participantes" on public.parcerias for select to authenticated
  using ((select auth.uid()) in (de, para));
revoke all on public.parcerias from anon;
-- Escrita só pelas funções abaixo.
revoke insert, update, delete on public.parcerias from authenticated;

-- Parceiro aceito de quem está logado (ou null).
create or replace function public.parceiro_de(p_user uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when p.de = p_user then p.para else p.de end
  from public.parcerias p
  where p.status = 'aceita' and p_user in (p.de, p.para)
  limit 1;
$$;
revoke all on function public.parceiro_de(uuid) from public, anon;
grant execute on function public.parceiro_de(uuid) to authenticated;

create or replace function public.e_meu_parceiro(p_outro uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_outro is not null and p_outro = public.parceiro_de(auth.uid());
$$;
revoke all on function public.e_meu_parceiro(uuid) from public, anon;
grant execute on function public.e_meu_parceiro(uuid) to authenticated;

-- Eventos do parceiro: ver e editar (não apagar). O "dono" continua valendo.
drop policy if exists "parceiro_ver" on public.compromissos;
create policy "parceiro_ver" on public.compromissos for select to authenticated
  using (public.e_meu_parceiro(user_id));
drop policy if exists "parceiro_editar" on public.compromissos;
create policy "parceiro_editar" on public.compromissos for update to authenticated
  using (public.e_meu_parceiro(user_id)) with check (public.e_meu_parceiro(user_id));

-- O dono de um evento nunca muda. Sem isto, as regras "dono" e "parceiro_editar" se somam
-- e o parceiro conseguiria passar o evento para o nome dele (e depois apagar).
create or replace function public.dono_fixo()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Não é possível trocar o dono do evento';
  end if;
  return new;
end $$;
drop trigger if exists compromissos_dono_fixo on public.compromissos;
create trigger compromissos_dono_fixo before update of user_id on public.compromissos
  for each row execute function public.dono_fixo();

-- Situação da minha parceria, com o nome do herói do outro.
create or replace function public.minha_parceria()
returns table(id uuid, status text, eu_convidei boolean, outro_id uuid, outro_nome text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.status, p.de = auth.uid(),
         case when p.de = auth.uid() then p.para else p.de end,
         coalesce(h.nome, 'Parceiro(a)')
  from public.parcerias p
  left join public.heroi h on h.user_id = case when p.de = auth.uid() then p.para else p.de end
  where auth.uid() in (p.de, p.para)
  limit 1;
$$;
revoke all on function public.minha_parceria() from public, anon;
grant execute on function public.minha_parceria() to authenticated;

-- Convida pelo e-mail da conta. Não revela se o e-mail existe além de "não encontrado".
create or replace function public.convidar_parceiro(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare alvo uuid;
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  select u.id into alvo from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
  if alvo is null then raise exception 'Não achei ninguém com esse e-mail no LifeGaming.'; end if;
  if alvo = auth.uid() then raise exception 'Esse é o seu próprio e-mail.'; end if;
  if exists (select 1 from public.parcerias where auth.uid() in (de, para)) then
    raise exception 'Você já tem uma agenda compartilhada ou um convite em aberto.';
  end if;
  if exists (select 1 from public.parcerias where alvo in (de, para)) then
    raise exception 'Essa pessoa já compartilha a agenda com outra conta.';
  end if;
  insert into public.parcerias (de, para) values (auth.uid(), alvo);
end $$;
revoke all on function public.convidar_parceiro(text) from public, anon;
grant execute on function public.convidar_parceiro(text) to authenticated;

-- Quem recebeu aceita ou recusa.
create or replace function public.responder_parceria(p_aceitar boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_aceitar then
    update public.parcerias set status = 'aceita' where para = auth.uid() and status = 'pendente';
  else
    delete from public.parcerias where para = auth.uid() and status = 'pendente';
  end if;
  if not found then raise exception 'Nenhum convite pendente.'; end if;
end $$;
revoke all on function public.responder_parceria(boolean) from public, anon;
grant execute on function public.responder_parceria(boolean) to authenticated;

-- Qualquer um dos dois encerra (ou cancela o convite que mandou). Cada um fica com os próprios eventos.
create or replace function public.encerrar_parceria()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.parcerias where auth.uid() in (de, para);
end $$;
revoke all on function public.encerrar_parceria() from public, anon;
grant execute on function public.encerrar_parceria() to authenticated;
