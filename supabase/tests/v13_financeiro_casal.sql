-- Teste local da v13. Ordem: stub_auth.sql, stub_parceria.sql, v12, v13, este arquivo.
-- U1 = Lucas, U2 = Irene (parceria aceita), U3 = outra pessoa. Linhas "deve falhar" precisam dar ERROR.
\set ON_ERROR_STOP 0
insert into auth.users values ('33333333-3333-3333-3333-333333333333') on conflict do nothing;
insert into public.parcerias (de, para, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'aceita');
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into conta_tipos (nome) values ('Casa');
insert into contas (nome, dia_vencimento, tipo_id, compartilhada) select 'Luz', 8, id, true from conta_tipos;
insert into contas (nome, dia_vencimento) values ('Cartão pessoal', 26);
insert into conta_meses (conta_id, competencia, vencimento_original) select id, '2026-12-01', '2026-12-08' from contas where nome = 'Luz';
insert into conta_meses (conta_id, competencia, vencimento_original) select id, '2026-12-01', '2026-12-26' from contas where nome = 'Cartão pessoal';

\echo '--- Irene vê só a compartilhada (1 conta, 1 mês, 1 tipo)'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select (select string_agg(nome, ',') from contas) contas, (select count(*) from conta_meses) meses, (select string_agg(nome, ',') from conta_tipos) tipos;
\echo '--- Irene cria o mês de janeiro da conta compartilhada (o app dela gera)'
insert into conta_meses (user_id, conta_id, competencia, vencimento_original)
  select user_id, id, '2027-01-01', '2027-01-08' from contas where nome = 'Luz';
select count(*) meses_agora from conta_meses;
\echo '--- Irene edita a conta (ok) mas não apaga (0 linhas) nem descompartilha (deve falhar)'
update contas set valor_padrao = 200 where nome = 'Luz';
delete from contas where nome = 'Luz';
update contas set compartilhada = false where nome = 'Luz';
\echo '--- Irene marca dezembro como pago por ela: pago_por = Irene'
update conta_meses set pago_em = '2026-12-09' where competencia = '2026-12-01';
select pago_em, pago_por from conta_meses where competencia = '2026-12-01';
update conta_meses set pago_em = null where competencia = '2026-12-01';
\echo '--- Divisão em partes (janeiro): Lucas 1000 + Irene 1500, ainda não pagas'
insert into conta_partes (conta_mes_id, pessoa, valor) select id, '11111111-1111-1111-1111-111111111111', 1000 from conta_meses where competencia = '2027-01-01';
insert into conta_partes (conta_mes_id, pessoa, valor) select id, '22222222-2222-2222-2222-222222222222', 1500 from conta_meses where competencia = '2027-01-01';
\echo '--- pessoa de fora numa parte (deve falhar)'
insert into conta_partes (conta_mes_id, pessoa, valor) select id, '33333333-3333-3333-3333-333333333333', 1 from conta_meses where competencia = '2027-01-01';
\echo '--- Irene paga a parte dela: mês continua em aberto'
update conta_partes set pago_em = '2027-01-05' where pessoa = '22222222-2222-2222-2222-222222222222';
select pago_em is null as mes_em_aberto from conta_meses where competencia = '2027-01-01';
\echo '--- Lucas paga a dele: mês fica pago na data da última parte'
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
update conta_partes set pago_em = '2027-01-07' where pessoa = '11111111-1111-1111-1111-111111111111';
select pago_em, pago_por from conta_meses where competencia = '2027-01-01';
\echo '--- Lucas desmarca a parte dele: mês volta a ficar em aberto'
update conta_partes set pago_em = null where pessoa = '11111111-1111-1111-1111-111111111111';
select pago_em is null as mes_em_aberto from conta_meses where competencia = '2027-01-01';
\echo '--- Irene não pode ser pagadora de conta pessoal do Lucas (deve falhar)'
update conta_meses set pago_em = '2026-12-26', pago_por = '22222222-2222-2222-2222-222222222222' where conta_id = (select id from contas where nome = 'Cartão pessoal');
\echo '--- Pessoa de fora não vê nada'
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
select (select count(*) from contas) contas, (select count(*) from conta_meses) meses, (select count(*) from conta_partes) partes, (select count(*) from conta_tipos) tipos;
\echo '--- Lucas descompartilha: Irene deixa de ver'
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
update contas set compartilhada = false where nome = 'Luz';
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select (select count(*) from contas) contas, (select count(*) from conta_meses) meses, (select count(*) from conta_partes) partes;
\echo '--- parceria encerrada também corta o acesso'
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
update contas set compartilhada = true where nome = 'Luz';
reset role; delete from public.parcerias; set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select count(*) contas_visiveis from contas;
