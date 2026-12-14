-- Teste local da v14. Ordem num Postgres vazio:
--   stub_auth.sql, stub_parceria.sql, este arquivo (ele cria o mínimo de compromissos/heroi e roda a v14).
-- Num Postgres sem pg_net, a 1ª linha da v14 dá ERROR (esperado): o gatilho só pula o envio do push.
-- U1 = Lucas, U2 = Irene (parceria aceita), U3 = outra pessoa. Linhas "deve falhar" precisam dar ERROR.
\set ON_ERROR_STOP 0
insert into auth.users values ('33333333-3333-3333-3333-333333333333') on conflict do nothing;
insert into public.parcerias (de, para, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'aceita');

-- Mínimo das tabelas antigas
create table public.heroi (user_id uuid primary key, nome text);
insert into public.heroi values ('11111111-1111-1111-1111-111111111111', 'Lucas'), ('22222222-2222-2222-2222-222222222222', 'Irene');
create table public.compromissos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  titulo text not null, inicio timestamptz not null,
  duracao_min integer not null default 60, lembrete_min integer not null default 15,
  local text, notas text, repete text, repete_dias smallint[] not null default '{}'
);
alter table public.compromissos enable row level security;
create policy "dono" on public.compromissos for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "parceiro_ver" on public.compromissos for select to authenticated using (public.e_meu_parceiro(user_id));
create policy "parceiro_editar" on public.compromissos for update to authenticated using (public.e_meu_parceiro(user_id)) with check (public.e_meu_parceiro(user_id));
grant select, insert, update, delete on public.compromissos to authenticated;
grant select on public.heroi to authenticated;

\i supabase/migrations/20261214_v14_avisos_agenda.sql

set role authenticated;
\echo '--- Lucas cria um evento: Irene recebe 1 aviso "criou"'
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into compromissos (titulo, inicio, local) values ('Dentista', '2026-12-19 13:00+00', 'Centro');
\echo '--- Lucas muda a hora logo em seguida: continua 1 aviso (juntou), corpo com a hora nova (10:30)'
update compromissos set inicio = '2026-12-19 13:30+00' where titulo = 'Dentista';
\echo '--- Lucas muda só as notas: ainda 1 aviso (junta), e salvar sem mudar nada não avisa'
update compromissos set notas = 'levar exame' where titulo = 'Dentista';
update compromissos set notas = 'levar exame' where titulo = 'Dentista';
\echo '--- Lucas não vê os avisos da Irene (0)'
select count(*) avisos_que_lucas_ve from avisos_agenda;

set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
\echo '--- Irene vê 1 aviso'
select acao, titulo, corpo, enviado_em is null pendente from avisos_agenda;
\echo '--- Irene edita o evento do Lucas: Lucas recebe "alterou"'
update compromissos set titulo = 'Dentista (Dra. Ana)' where titulo = 'Dentista';
\echo '--- Irene não consegue gravar avisos nem tokens direto (deve falhar x2)'
insert into avisos_agenda (para, de, compromisso_id, acao, titulo, corpo) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', gen_random_uuid(), 'criou', 'x', 'x');
insert into push_tokens (token, user_id) values ('tokentokentoken', '11111111-1111-1111-1111-111111111111');
\echo '--- Irene registra o token do celular dela e vê só o dela'
select registrar_push_token('token-da-irene-123');
select token from push_tokens;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo '--- Lucas vê o aviso da Irene'
select acao, titulo, corpo from avisos_agenda;
\echo '--- Mesmo celular troca para a conta do Lucas: o token passa a ser do Lucas'
select registrar_push_token('token-da-irene-123');
select token from push_tokens;
\echo '--- Lucas apaga o evento: Irene recebe "apagou"'
delete from compromissos where titulo like 'Dentista%';

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
\echo '--- U3 (sem parceria) cria evento: ninguém é avisado; não vê nenhum aviso (0)'
insert into compromissos (titulo, inicio) values ('Academia', '2026-12-20 12:00+00');
select count(*) avisos_u3 from avisos_agenda;

reset role;
\echo '--- Resumo (esperado: Irene criou+apagou; Lucas alterou)'
select h.nome para, a.acao, a.corpo from avisos_agenda a join heroi h on h.user_id = a.para order by a.created_at, a.acao;
