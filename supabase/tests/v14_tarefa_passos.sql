-- Teste local da v14 (passo a passo). Rodar num Postgres com stub_auth.sql e as migrations v2..v14 aplicadas
-- (na ordem em que foram para produção). Linhas marcadas "deve falhar" precisam dar ERROR.
\set ON_ERROR_STOP 0
-- No Supabase as tabelas de public já vêm liberadas para authenticated (o RLS é quem filtra).
grant select, insert, update, delete on all tables in schema public to authenticated;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into tarefas (titulo, prazo, data_limite, repete, peso, tolerancia_min) values ('Lavar roupa', 'curto', '2026-12-14', 'semanal', 3, 30) returning id as t1 \gset
insert into tarefa_passos (tarefa_id, ordem, titulo, peso, intervalo_min) values
  (:'t1', 0, 'Pôr na máquina', 1, null), (:'t1', 1, 'Estender', 2, 60), (:'t1', 2, 'Recolher', 2, null);
select id as p1 from tarefa_passos where ordem = 0 \gset
select id as p2 from tarefa_passos where ordem = 1 \gset
select id as p3 from tarefa_passos where ordem = 2 \gset
\echo '--- marcar 2 de 3: tarefa segue aberta (esperado: t, t, f)'
select alternar_passo(:'p1'), alternar_passo(:'p2');
select concluida_em is not null concluida from tarefas where id = :'t1';
\echo '--- marcar o último conclui a tarefa e cria a próxima com passos desmarcados (esperado: t | 2 tarefas | peso 3, tol 30 | 3 passos novos sem feito)'
select alternar_passo(:'p3');
select concluida_em is not null concluida from tarefas where id = :'t1';
select count(*) tarefas from tarefas;
select peso, tolerancia_min, data_limite from tarefas where anterior = :'t1';
select count(*) passos_novos, count(feito_em) feitos from tarefa_passos where tarefa_id <> :'t1';
\echo '--- desmarcar o último reabre a tarefa, apaga a próxima e mantém os dois primeiros feitos (esperado: f | aberta | 1 tarefa | 2 feitos)'
select alternar_passo(:'p3');
select concluida_em is null aberta from tarefas where id = :'t1';
select count(*) tarefas from tarefas;
select count(feito_em) feitos from tarefa_passos where tarefa_id = :'t1';
\echo '--- concluir a tarefa inteira marca o que falta; reabrir desmarca só esse (esperado: 3 feitos, depois 2)'
select alternar_tarefa(:'t1'); select count(feito_em) feitos from tarefa_passos where tarefa_id = :'t1';
select alternar_tarefa(:'t1'); select count(feito_em) feitos from tarefa_passos where tarefa_id = :'t1';
\echo '--- peso 5 (deve falhar)'
insert into tarefa_passos (tarefa_id, titulo, peso) values (:'t1', 'x', 5);
\echo '--- título vazio (deve falhar)'
insert into tarefa_passos (tarefa_id, titulo) values (:'t1', '  ');
\echo '--- usuário 2 não vê nada'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select count(*) passos from tarefa_passos;
\echo '--- usuário 2 tenta pôr passo na tarefa do 1 (deve falhar)'
insert into tarefa_passos (tarefa_id, titulo) values (:'t1', 'invasor');
\echo '--- usuário 2 tenta marcar passo do 1 (deve falhar)'
select alternar_passo(:'p1');
\echo '--- anon não lê (deve falhar)'
set role anon; select count(*) from tarefa_passos;
