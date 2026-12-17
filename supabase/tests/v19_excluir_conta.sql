-- Teste local da v19 (excluir conta). Rodar num Postgres com stub_auth.sql e as migrations aplicadas.
-- Linhas marcadas "deve falhar" precisam dar ERROR. Esperado no fim: 1 usuário, 0 linhas antigas.
\set ON_ERROR_STOP 0
create table if not exists public.historico_peso (id serial, user_id uuid references auth.users(id));
create table if not exists public.profiles (id uuid primary key references auth.users(id));
insert into public.historico_peso (user_id) values ('11111111-1111-1111-1111-111111111111');
insert into public.profiles values ('11111111-1111-1111-1111-111111111111');
insert into tarefas (user_id, titulo, prazo) values ('11111111-1111-1111-1111-111111111111', 'x', 'curto'), ('22222222-2222-2222-2222-222222222222', 'y', 'curto');
set role anon;
\echo '--- deve falhar: sem login'
select public.excluir_minha_conta('EXCLUIR');
reset role; set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo '--- deve falhar: confirmação errada'
select public.excluir_minha_conta('sim');
\echo '--- exclui o usuário 1'
select public.excluir_minha_conta('EXCLUIR');
reset role;
\echo '--- esperado: users 1, tarefas 1 (do usuário 2), peso 0, profiles 0'
select (select count(*) from auth.users) users, (select count(*) from tarefas) tarefas,
  (select count(*) from historico_peso) peso, (select count(*) from profiles) profiles;
