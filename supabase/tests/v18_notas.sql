-- Teste local da v18 (notas). Rodar num Postgres com stub_auth.sql e as migrations v2..v18 aplicadas
-- (na ordem em que foram para produção). Linhas marcadas "deve falhar" precisam dar ERROR.
-- Usuário 1 = Lucas, 2 = parceria (aceita), 3 = estranho.
\set ON_ERROR_STOP 0
insert into auth.users values ('33333333-3333-3333-3333-333333333333') on conflict do nothing;
delete from parcerias;
insert into parcerias (de, para, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'aceita');
grant select, insert, update, delete on all tables in schema public to authenticated;
set role authenticated;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into notas (tipo, titulo) values ('lista', 'Mercado') returning id as lista \gset
insert into notas (titulo, texto) values ('Prateleira', '80 cm x 25 cm') returning id as priv \gset
insert into nota_itens (nota_id, texto, ordem) values (:'lista', 'Leite', 0), (:'lista', 'Pão', 1);
insert into tarefas (titulo, prazo, data_limite, repete, nota_id) values ('Pôr prateleira', 'curto', '2026-12-16', 'semanal', :'priv') returning id as t1 \gset
\echo '--- parceria ainda não vê nada (esperado: 0 notas, 0 itens)'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select count(*) notas from notas; select count(*) itens from nota_itens;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
update notas set compartilhada = true where id = :'lista';
\echo '--- parceria vê a lista compartilhada (1 nota, 2 itens), marca e adiciona item (dono do item = Lucas)'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select titulo from notas;
update nota_itens set feito = true where texto = 'Leite';
insert into nota_itens (nota_id, texto, ordem) values (:'lista', 'Café', 2);
select texto, feito, user_id = '11111111-1111-1111-1111-111111111111' dono_lucas from nota_itens order by ordem;
update notas set titulo = 'Mercado da semana' where id = :'lista';
\echo '--- deve falhar: parceria desliga o compartilhamento'
update notas set compartilhada = false where id = :'lista';
\echo '--- parceria não apaga a nota (esperado: DELETE 0)'
delete from notas where id = :'lista';
\echo '--- parceria liga a lista do Lucas numa tarefa dela (ok); deve falhar: ligar a nota privada do Lucas'
insert into tarefas (titulo, prazo, nota_id) values ('Ir ao mercado', 'curto', :'lista');
insert into tarefas (titulo, prazo, nota_id) values ('Espiar', 'curto', :'priv');
\echo '--- deve falhar: inserir item na nota privada do Lucas'
insert into nota_itens (nota_id, texto) values (:'priv', 'x');

\echo '--- estranho não vê nada (0, 0)'
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
select count(*) notas from notas; select count(*) itens from nota_itens;
\echo '--- deve falhar: estranho escreve na lista'
insert into nota_itens (nota_id, texto) values (:'lista', 'invasão');

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo '--- concluir tarefa que repete: a próxima herda a nota (esperado: t | prateleira na próxima)'
select alternar_tarefa(:'t1');
select (nota_id = :'priv') herdou from tarefas where anterior = :'t1';
\echo '--- apagar a nota solta as tarefas (esperado: 0 tarefas com nota_id)'
delete from notas where id = :'priv';
select count(*) com_nota from tarefas where nota_id is not null and user_id = auth.uid();
\echo '--- deve falhar: trocar o dono da nota'
update notas set user_id = '22222222-2222-2222-2222-222222222222' where id = :'lista';
\echo '--- apagar a lista apaga os itens (esperado: 0)'
delete from notas where id = :'lista';
reset role;
select count(*) itens_sobrando from nota_itens;
