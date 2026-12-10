-- v7: "Passar para meu nome" / "Passar para [parceiro]".
-- Editar continua sem poder trocar o dono (o trigger bloqueia). A troca só acontece por
-- esta função, e só entre as duas contas da agenda do casal.

-- O trigger agora deixa passar quando quem altera é uma função do sistema (security definer),
-- e continua bloqueando a troca feita direto pelo app.
create or replace function public.dono_fixo()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id and current_user in ('authenticated', 'anon') then
    raise exception 'Não é possível trocar o dono do evento';
  end if;
  return new;
end $$;

-- Troca o dono entre os dois da parceria: se é meu, vai para o parceiro; se é do parceiro, vem para mim.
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
  return novo;
end $$;
revoke all on function public.transferir_evento(uuid) from public, anon;
grant execute on function public.transferir_evento(uuid) to authenticated;
