-- v19: "Excluir minha conta" (exigência da Play Store e direito do titular na LGPD, art. 18, VI).
-- Chamado pelo app (Herói › Excluir minha conta) e pela página web de exclusão.
-- Não existe ferramenta no conector do Claude para isso (decisão do Lucas, 16/12/2026).
--
-- Como funciona: apaga o usuário em auth.users. Quase todas as tabelas têm
-- "on delete cascade" para auth.users, então os dados vão junto. As tabelas antigas
-- (de antes das migrations) não têm cascade e travariam a exclusão; por isso são
-- apagadas antes, uma a uma, só se existirem no banco.
--
-- O que acontece com quem divide coisas com a pessoa:
--  - parceria, avisos da agenda e partes de contas divididas somem (cascade);
--  - contas da outra pessoa que esta pessoa marcou como pagas ficam com "pago_por" vazio;
--  - notas e listas que esta pessoa compartilhou somem para os dois (são dela).

create or replace function public.excluir_minha_conta(p_confirmacao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tab text;
begin
  if v_uid is null then
    raise exception 'Precisa estar logado para excluir a conta.';
  end if;
  -- Trava contra chamada por engano: o app manda a palavra que a pessoa digitou.
  if p_confirmacao is distinct from 'EXCLUIR' then
    raise exception 'Confirmação inválida: digite EXCLUIR.';
  end if;

  -- Tabelas antigas sem "on delete cascade" (algumas podem não existir em todo banco).
  foreach v_tab in array array[
    'atividades', 'historico_atividades', 'historico_peso', 'historico_corpo',
    'medicamentos', 'alquimia_medicamentos'
  ] loop
    if to_regclass('public.' || v_tab) is not null then
      execute format('delete from public.%I where user_id = $1', v_tab) using v_uid;
    end if;
  end loop;
  if to_regclass('public.profiles') is not null then
    delete from public.profiles where id = v_uid;
  end if;

  -- O resto vai em cascata (inclui sessões, identidades e autorizações das IAs em auth.*).
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.excluir_minha_conta(text) from public, anon;
grant execute on function public.excluir_minha_conta(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Limpeza de segurança apontada pelo verificador do Supabase (16/12/2026).
-- Não muda nada no uso do app: só fecha portas que não deveriam estar abertas.

-- 1) Visitante sem login (anon) não precisa enxergar estas tabelas (o RLS já
--    devolvia zero linhas, mas elas apareciam no esquema GraphQL público).
revoke select on public.metas_recompensa, public.missao_regras, public.recompensa_ideias from anon;

-- 2) Funções de gatilho (trigger) das notas não devem ser chamáveis pela API.
--    Gatilhos continuam funcionando: o Postgres não confere EXECUTE ao disparar.
revoke execute on function public.checar_nota_item() from public, anon, authenticated;
revoke execute on function public.checar_tarefa_nota() from public, anon, authenticated;
revoke execute on function public.tocar_nota() from public, anon, authenticated;
