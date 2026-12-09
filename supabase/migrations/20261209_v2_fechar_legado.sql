-- Tabelas/funções do app antigo: o app v2 não usa. Fecha o acesso pela API (dados preservados).
-- Motivo: a tabela personagens tinha política "using (true)" para o papel public,
-- e alternar_atividade/get_user_stats eram SECURITY DEFINER recebendo p_user_id,
-- ou seja, qualquer um com a chave anon lia/alterava dados de qualquer usuário.
revoke all on table public.personagens, public.atividades, public.historico_atividades,
  public.personagem_buffs, public.resumo_diario, public.profiles, public.alquimia_medicamentos,
  public.historico_corpo, public.historico_peso, public.medicamentos
  from anon, authenticated;
revoke execute on function public.alternar_atividade(text, uuid) from public, anon, authenticated;
revoke execute on function public.get_user_stats(uuid) from public, anon, authenticated;

-- Tabelas novas: visitante sem login não precisa de nada.
revoke all on table public.heroi, public.missoes, public.compromissos, public.conclusoes, public.recompensas from anon;
