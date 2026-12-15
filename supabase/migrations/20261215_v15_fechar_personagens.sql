-- v15: fecha a tabela legada "personagens" (da primeira versão do app; o app atual não usa).
-- Duas regras ("Acesso total ao proprio personagem" e "Permissao Total") tinham using (true):
-- qualquer conta logada lia, editava e apagava a linha de qualquer outra.
-- Já aplicada no projeto em 15/12/2026.
drop policy if exists "Acesso total ao proprio personagem" on public.personagens;
drop policy if exists "Permissao Total" on public.personagens;
drop policy if exists "dono" on public.personagens;
create policy "dono" on public.personagens for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
