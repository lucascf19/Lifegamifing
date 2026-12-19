-- Teste local da v27. Ordem: stub_auth.sql, stub_parceria.sql, v12, v13, v27, este arquivo.
-- U1 = Lucas, U2 = Irene (parceria aceita), U3 = outra pessoa. Linhas "deve falhar" precisam dar ERROR.
\set ON_ERROR_STOP 0
insert into auth.users values ('33333333-3333-3333-3333-333333333333') on conflict do nothing;
insert into public.parcerias (de, para, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'aceita');
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
\echo '--- Lucas cadastra a funerária e diz que a Irene paga'
insert into contas (nome, dia_vencimento, compartilhada, responsavel) values ('Funeraria', 20, true, '22222222-2222-2222-2222-222222222222');
select nome, responsavel from contas;
\echo '--- responsável = o próprio dono vira null'
update contas set responsavel = '11111111-1111-1111-1111-111111111111'; select responsavel is null as nulo from contas;
\echo '--- outra pessoa (deve falhar)'
update contas set responsavel = '33333333-3333-3333-3333-333333333333';
\echo '--- deixar de compartilhar zera o responsável'
update contas set responsavel = '22222222-2222-2222-2222-222222222222';
update contas set compartilhada = false; select responsavel is null as nulo from contas;
\echo '--- conta pessoal com a Irene de responsável vira null'
update contas set responsavel = '22222222-2222-2222-2222-222222222222'; select responsavel is null as nulo from contas;
\echo '--- Lucas marca pago com a Irene como pagadora'
update contas set compartilhada = true, responsavel = '22222222-2222-2222-2222-222222222222';
insert into conta_meses (conta_id, competencia, vencimento_original) select id, '2026-12-01', '2026-12-20' from contas;
update conta_meses set pago_em = '2026-12-19', pago_por = '22222222-2222-2222-2222-222222222222';
select pago_por from conta_meses;
\echo '--- Irene também pode mudar quem paga'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
update contas set responsavel = null; select count(*) as mudou from contas where responsavel is null;
