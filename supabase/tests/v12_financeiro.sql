-- Teste local da v12 (RLS e regras). Rodar num Postgres vazio:
--   psql -f supabase/tests/stub_auth.sql; psql -f supabase/migrations/20261214_v12_financeiro.sql; psql -f supabase/tests/v12_financeiro.sql
-- Linhas marcadas "deve falhar" precisam dar ERROR.
\set ON_ERROR_STOP 0
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into conta_tipos (nome) values ('Casa'), ('Cartão');
insert into contas (nome, dia_vencimento, tipo_id, mes_inicio, mes_fim) select 'Nubank', 26, id, '2026-12-01', '2027-07-01' from conta_tipos where nome='Cartão';
insert into conta_meses (conta_id, competencia, vencimento_original) select id, '2026-12-01', '2026-12-26' from contas;
\echo '--- duplicado (deve falhar)'
insert into conta_meses (conta_id, competencia, vencimento_original) select id, '2026-12-01', '2026-12-26' from contas;
\echo '--- vencimento fora do mês (deve falhar)'
insert into conta_meses (conta_id, competencia, vencimento_original) select id, '2027-01-01', '2027-02-01' from contas;
\echo '--- pagar: pago_por preenche sozinho'
update conta_meses set pago_em = '2026-12-28';
select pago_em, pago_por from conta_meses;
\echo '--- desmarcar: pago_por volta a null'
update conta_meses set pago_em = null; select pago_por is null as limpo from conta_meses;
\echo '--- dia 32 (deve falhar)'
insert into contas (nome, dia_vencimento) values ('x', 32);
\echo '--- usuário 2 não vê nada'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select (select count(*) from contas) contas, (select count(*) from conta_meses) meses, (select count(*) from conta_tipos) tipos;
\echo '--- usuário 2 tenta usar o tipo do 1 (deve falhar)'
insert into contas (nome, dia_vencimento, tipo_id) select 'y', 5, id from (select '00000000-0000-0000-0000-000000000000'::uuid id) z;
reset role; select id as tipo1 from conta_tipos where nome='Casa' \gset
select id as conta1 from contas where nome='Nubank' \gset
set role authenticated;
insert into contas (nome, dia_vencimento, tipo_id) values ('y', 5, :'tipo1');
\echo '--- usuário 2 tenta criar mês na conta do 1 (deve falhar)'
insert into conta_meses (conta_id, competencia, vencimento_original) values (:'conta1', '2027-01-01', '2027-01-26');
\echo '--- usuário 2 tenta inserir com user_id do 1 (deve falhar por RLS)'
insert into conta_meses (user_id, conta_id, competencia, vencimento_original) values ('11111111-1111-1111-1111-111111111111', :'conta1', '2027-01-01', '2027-01-26');
\echo '--- usuário 2 tenta atualizar/apagar do 1 (0 linhas)'
update conta_meses set valor = 1; delete from contas;
\echo '--- anon não lê'
set role anon; select count(*) from contas;
reset role; select count(*) total_contas from contas;
