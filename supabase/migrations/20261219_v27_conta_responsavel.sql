-- v27: "Quem paga" de cada conta (responsável).
-- Só acrescenta. Pode rodar mais de uma vez. Depende da v13 (contas compartilhadas, parceiro_de).
--
-- Regras (decididas pelo usuário):
--   * Quem cadastrou a conta pode não ser quem paga (ex.: Plano funerário: Lucas cadastrou, Irene paga).
--   * responsavel = null quer dizer "quem cadastrou paga" (como era antes).
--   * Só dá para apontar a parceria se a conta for compartilhada (senão ela nem vê a conta).
--     Se a conta deixar de ser compartilhada, o responsável volta a ser o dono.
--   * É só o padrão: ao marcar o pagamento, ainda dá para escolher outra pessoa ou dividir.

alter table public.contas add column if not exists responsavel uuid references auth.users(id) on delete set null;

create or replace function public.checar_responsavel_conta()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.responsavel = new.user_id then
    new.responsavel := null;
  end if;
  if new.responsavel is not null and not new.compartilhada then
    new.responsavel := null;
  end if;
  if new.responsavel is not null and new.responsavel is distinct from public.parceiro_de(new.user_id) then
    raise exception 'Quem paga precisa ser você ou a sua parceria';
  end if;
  return new;
end $$;
drop trigger if exists contas_responsavel on public.contas;
create trigger contas_responsavel before insert or update on public.contas
  for each row execute function public.checar_responsavel_conta();
