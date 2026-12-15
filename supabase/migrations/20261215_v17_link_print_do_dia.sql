-- v17: link só-leitura vira o "print do dia".
-- O app do dono monta o dia (igual ao Início) e salva aqui; a página pública só lê.
-- Links que já existem continuam mostrando só eventos até o dono marcar outras opções.
-- (A v16 é do passo a passo das tarefas.)

alter table public.agenda_links
  add column if not exists opcoes jsonb not null
    default '{"eventos":true,"habitos":false,"tarefas":false,"lembretes":false,"remedios":false,"contas":false,"amanha":false}'::jsonb,
  add column if not exists foto jsonb,
  add column if not exists foto_em timestamptz;

alter table public.agenda_links drop constraint if exists agenda_links_foto_tamanho;
alter table public.agenda_links add constraint agenda_links_foto_tamanho
  check (foto is null or octet_length(foto::text) <= 200000);

-- Página pública: nome + print salvo. Só por token, sem login.
create or replace function public.agenda_publica_dia(p_token uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nome', h.nome, 'foto', l.foto, 'foto_em', l.foto_em)
  from public.agenda_links l
  join public.heroi h on h.user_id = l.user_id
  where l.token = p_token;
$$;
revoke all on function public.agenda_publica_dia(uuid) from public;
grant execute on function public.agenda_publica_dia(uuid) to anon, authenticated;

-- Agenda antiga (60 dias de eventos): continua para quem abre o link antes do print existir,
-- mas agora respeita o checkbox "Eventos" (desmarcado = não mostra nenhum evento).
create or replace function public.agenda_publica(p_token uuid)
returns table(nome text, titulo text, inicio timestamptz, duracao_min integer, local text)
language sql stable security definer set search_path = '' as $$
  with l as (
    select l.*, h.nome from public.agenda_links l join public.heroi h on h.user_id = l.user_id where l.token = p_token
  ), dias as (
    select g::date as dia from generate_series((now() at time zone 'America/Sao_Paulo')::date - 1,
                                               (now() at time zone 'America/Sao_Paulo')::date + 60, interval '1 day') g
  ), ev as (
    select l.nome,
           case when l.esconder_titulos then 'Ocupado' else c.titulo end as titulo,
           ((d.dia + (c.inicio at time zone 'America/Sao_Paulo')::time) at time zone 'America/Sao_Paulo') as inicio,
           c.duracao_min,
           case when l.esconder_titulos then null else c.local end as local
    from l join public.compromissos c on c.user_id = l.user_id
    join dias d on public.ocorre_em(c.repete, c.repete_dias, (c.inicio at time zone 'America/Sao_Paulo')::date, d.dia)
    where coalesce((l.opcoes->>'eventos')::boolean, true)
  )
  select * from (
    select * from ev
    union all
    select l.nome, null, null, null, null from l where not exists (select 1 from ev)
  ) x order by x.inicio nulls first limit 300;
$$;
revoke all on function public.agenda_publica(uuid) from public;
grant execute on function public.agenda_publica(uuid) to anon, authenticated;
