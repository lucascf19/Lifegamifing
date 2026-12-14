-- v14: avisos da agenda do casal (push).
-- Quando alguém cria, altera, apaga ou transfere um evento, o OUTRO da parceria recebe um aviso.
-- O aviso fica em avisos_agenda e o envio do push é feito pela função push-agenda (Firebase).
-- Só adiciona. Pode rodar mais de uma vez.

create extension if not exists pg_net;

-- ===== Tokens de push (um por celular) =====
create table if not exists public.push_tokens (
  token text primary key check (char_length(token) between 10 and 4096),
  user_id uuid not null references auth.users(id) on delete cascade,
  plataforma text not null default 'android',
  atualizado_em timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);

alter table public.push_tokens enable row level security;
drop policy if exists "dono" on public.push_tokens;
create policy "dono" on public.push_tokens for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.push_tokens from anon;
-- Escrita só pelas funções abaixo (o mesmo celular pode trocar de conta).
revoke insert, update, delete on public.push_tokens from authenticated;
grant select on public.push_tokens to authenticated;

create or replace function public.registrar_push_token(p_token text, p_plataforma text default 'android')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  insert into public.push_tokens (token, user_id, plataforma) values (p_token, auth.uid(), coalesce(p_plataforma, 'android'))
  on conflict (token) do update set user_id = excluded.user_id, plataforma = excluded.plataforma, atualizado_em = now();
end $$;
revoke all on function public.registrar_push_token(text, text) from public, anon;
grant execute on function public.registrar_push_token(text, text) to authenticated;

create or replace function public.remover_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;
revoke all on function public.remover_push_token(text) from public, anon;
grant execute on function public.remover_push_token(text) to authenticated;

-- ===== Avisos =====
create table if not exists public.avisos_agenda (
  id uuid primary key default gen_random_uuid(),
  para uuid not null references auth.users(id) on delete cascade,
  de uuid not null references auth.users(id) on delete cascade,
  -- Sem chave estrangeira: o evento pode ter sido apagado.
  compromisso_id uuid not null,
  acao text not null check (acao in ('criou', 'alterou', 'apagou', 'transferiu')),
  titulo text not null,
  corpo text not null,
  created_at timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  enviado_em timestamptz
);
create index if not exists avisos_agenda_para_idx on public.avisos_agenda(para, created_at desc);
create index if not exists avisos_agenda_comp_idx on public.avisos_agenda(compromisso_id, created_at desc);

alter table public.avisos_agenda enable row level security;
drop policy if exists "destinatario" on public.avisos_agenda;
create policy "destinatario" on public.avisos_agenda for select to authenticated
  using ((select auth.uid()) = para);
revoke all on public.avisos_agenda from anon;
revoke insert, update, delete on public.avisos_agenda from authenticated;
grant select on public.avisos_agenda to authenticated;

-- ===== Segredo entre o gatilho e a função push-agenda =====
-- Gerado aqui mesmo, no Vault: não aparece no código. A função lê pelo RPC abaixo (só service_role).
do $$ begin
  if to_regnamespace('vault') is not null
     and not exists (select 1 from vault.secrets where name = 'push_agenda_segredo') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_agenda_segredo');
  end if;
end $$;

create or replace function public.segredo_push_agenda()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if to_regnamespace('vault') is null then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using 'push_agenda_segredo';
  return v;
end $$;
revoke all on function public.segredo_push_agenda() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.segredo_push_agenda() to service_role;
  end if;
end $$;

-- "sex 19/12 às 10:00" no horário de Brasília (sem depender do idioma do servidor).
create or replace function public.quando_br(p timestamptz)
returns text language sql immutable set search_path = '' as $$
  select (array['dom','seg','ter','qua','qui','sex','sáb'])[extract(dow from p at time zone 'America/Sao_Paulo')::int + 1]
    || ' ' || to_char(p at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI');
$$;

-- Gatilho: monta o aviso para o parceiro e pede o envio do push.
create or replace function public.avisar_agenda()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  autor uuid := auth.uid();
  alvo uuid;
  ev public.compromissos;
  v_acao text;
  v_titulo text;
  v_corpo text;
  nome text;
  v_id uuid;
begin
  -- Mudanças feitas pelo sistema (sem pessoa logada) não avisam.
  if autor is null then return null; end if;
  alvo := public.parceiro_de(autor);
  if alvo is null then return null; end if;

  if tg_op = 'DELETE' then ev := old; else ev := new; end if;
  -- Só eventos dos dois (sempre é, mas por garantia).
  if ev.user_id not in (autor, alvo) and (tg_op <> 'UPDATE' or old.user_id not in (autor, alvo)) then return null; end if;

  if tg_op = 'INSERT' then
    v_acao := 'criou';
  elsif tg_op = 'DELETE' then
    v_acao := 'apagou';
  elsif new.user_id is distinct from old.user_id then
    v_acao := 'transferiu';
  elsif new is distinct from old then
    v_acao := 'alterou'; -- qualquer mudança (título, hora, local, lembrete, notas, repetição…)
  else
    return null; -- salvou sem mudar nada
  end if;

  select coalesce(h.nome, 'Seu par') into nome from public.heroi h where h.user_id = autor;
  nome := coalesce(nome, 'Seu par');

  v_titulo := case v_acao
    when 'criou' then '📅 ' || nome || ' adicionou um evento'
    when 'alterou' then '✏️ ' || nome || ' mudou um evento'
    when 'apagou' then '🗑 ' || nome || ' apagou um evento'
    else '🔁 ' || nome || case when ev.user_id = alvo then ' passou um evento para você' else ' pegou um evento para si' end
  end;
  v_corpo := ev.titulo || case when v_acao = 'apagou' then ' (era ' || public.quando_br(ev.inicio) || ')'
                               else ' · ' || public.quando_br(ev.inicio) end
                       || case when v_acao <> 'apagou' and ev.local is not null and btrim(ev.local) <> '' then ' · ' || ev.local else '' end;

  -- Várias edições seguidas no mesmo evento viram um aviso só (o push também troca o anterior na barra).
  if v_acao = 'alterou' then
    update public.avisos_agenda a
       set corpo = v_corpo, atualizado_em = now()
     where a.compromisso_id = ev.id and a.de = autor and a.para = alvo
       and a.acao in ('criou', 'alterou') and a.created_at > now() - interval '2 minutes'
    returning a.id into v_id;
  end if;
  if v_id is null then
    insert into public.avisos_agenda (para, de, compromisso_id, acao, titulo, corpo)
    values (alvo, autor, ev.id, v_acao, v_titulo, v_corpo)
    returning id into v_id;
  end if;

  -- Pede o envio. Se o pg_net não existir (teste local) ou falhar, a edição continua valendo.
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'net' and p.proname = 'http_post') then
    begin
      perform net.http_post(
        url := 'https://jvcxkriotebdqadjeysg.supabase.co/functions/v1/push-agenda',
        body := jsonb_build_object('aviso', v_id),
        headers := jsonb_build_object('Content-Type', 'application/json',
                                      'x-push-segredo', coalesce(public.segredo_push_agenda(), ''))
      );
    exception when others then
      raise warning 'push-agenda: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
revoke all on function public.avisar_agenda() from public, anon, authenticated;

drop trigger if exists compromissos_avisar on public.compromissos;
create trigger compromissos_avisar after insert or update or delete on public.compromissos
  for each row execute function public.avisar_agenda();
