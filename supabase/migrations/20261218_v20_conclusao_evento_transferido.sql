-- v20: concluir evento depois de "Passar para meu nome" / "Passar para [parceiro]".
--
-- Problema: a marcação de feito (conclusoes) ficava no nome de quem marcou. Quando o evento
-- mudava de dono, o novo dono não via a marcação (cada um só vê as próprias) e, ao tentar
-- concluir, batia em "duplicate key ... conclusoes_compromisso_uq".
-- Além disso, o índice único era só por evento, e não por evento + dia, o que quebra
-- eventos que se repetem a partir do 2º dia concluído.

-- 1) Uma marcação por evento POR DIA.
drop index if exists public.conclusoes_compromisso_uq;
create unique index if not exists conclusoes_compromisso_dia_uq
  on public.conclusoes(compromisso_id, dia) where compromisso_id is not null;

-- 2) Ao trocar o dono, as marcações do evento vão junto (com o XP delas).
create or replace function public.transferir_evento(p_compromisso uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare dono uuid; parceiro uuid; novo uuid;
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  parceiro := public.parceiro_de(auth.uid());
  if parceiro is null then raise exception 'Agenda não está compartilhada'; end if;
  select user_id into dono from public.compromissos where id = p_compromisso;
  if dono is null then raise exception 'Evento não encontrado'; end if;
  if dono = auth.uid() then novo := parceiro;
  elsif dono = parceiro then novo := auth.uid();
  else raise exception 'Evento não encontrado';
  end if;
  update public.compromissos set user_id = novo where id = p_compromisso;
  update public.conclusoes set user_id = novo where compromisso_id = p_compromisso;
  return novo;
end $$;
revoke all on function public.transferir_evento(uuid) from public, anon;
grant execute on function public.transferir_evento(uuid) to authenticated;

-- 3) Marcar/desmarcar. Agora roda como sistema (para enxergar uma marcação que tenha ficado
-- no nome de outra pessoa) e confere o dono do evento por conta própria.
-- Se sobrou marcação de outra pessoa naquele dia (dado antigo), quem concluiu agora assume ela.
create or replace function public.alternar_compromisso(p_compromisso uuid, p_dia date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Faça login'; end if;
  perform 1 from public.compromissos where id = p_compromisso and user_id = eu;
  if not found then raise exception 'Compromisso não encontrado'; end if;

  delete from public.conclusoes where compromisso_id = p_compromisso and dia = p_dia and user_id = eu;
  if found then return false; end if;

  update public.conclusoes set user_id = eu where compromisso_id = p_compromisso and dia = p_dia;
  if found then return true; end if;

  insert into public.conclusoes (user_id, compromisso_id, dia, xp, hp, mp)
  values (eu, p_compromisso, p_dia, 10, 0, 5);
  return true;
end $$;
revoke all on function public.alternar_compromisso(uuid, date) from public, anon;
grant execute on function public.alternar_compromisso(uuid, date) to authenticated;
