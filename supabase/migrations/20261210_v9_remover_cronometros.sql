-- v9: os cronômetros (movimento, casa, foco/pomodoro) saíram do app.
-- Movimento, casa e foco agora são tarefas/hábitos comuns.
-- Antes de rodar, conferido em produção: nenhum registro de movimento/casa/foco
-- e nenhum humor de origem 'foco'. Nada de pontos ou histórico se perde.

-- Função que gravava os minutos do cronômetro
drop function if exists public.registrar_tempo(text, integer, date);

-- Bônus de classe: tira os ramos de foco/movimento/casa (as classes serão repensadas)
create or replace function public.bonus_xp(p_xp integer, p_tipo text)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare v_classe text;
begin
  select classe into v_classe from public.heroi where user_id = auth.uid();
  if v_classe = 'caos' and p_tipo in ('refeicao','higiene','sono') and random() < 0.15 then return p_xp * 2; end if;
  return p_xp;
end $$;

-- Tipos que não existem mais
alter table public.registros drop constraint if exists registros_tipo_check;
alter table public.registros add constraint registros_tipo_check check (tipo in ('refeicao', 'higiene', 'sono'));

alter table public.humores drop constraint if exists humores_origem_check;
alter table public.humores add constraint humores_origem_check check (origem in ('diario', 'tarefa', 'habito', 'compromisso'));

-- Ajustes guardados que só serviam ao cronômetro
update public.heroi set config = config - 'meta_foco_min' where config ? 'meta_foco_min';
update public.heroi
   set config = jsonb_set(config, '{desligadas}',
         coalesce((select jsonb_agg(x) from jsonb_array_elements_text(config->'desligadas') x
                   where x not in ('movimento', 'casa', 'foco')), '[]'::jsonb))
 where config->'desligadas' ?| array['movimento', 'casa', 'foco'];
