-- v25 (Modo RPG, etapa 5 revista): 4 classes (fôlego × ritmo). O lado social virou só uma pergunta à parte.
-- Cada herói vai para a classe mais próxima; os bônus das classes antigas saem.
alter table public.heroi drop constraint if exists heroi_classe_check;
update public.heroi set classe = case classe
  when 'arquiteto' then 'planejador' when 'estrategista' then 'planejador'
  when 'hiperfocado' then 'focado' when 'bardo' then 'focado'
  when 'sentinela' then 'guardiao' when 'capitao' then 'guardiao'
  else 'aventureiro' end;
alter table public.heroi alter column classe set default 'aventureiro';
alter table public.heroi add constraint heroi_classe_check check (classe in ('planejador', 'focado', 'guardiao', 'aventureiro'));

-- Sem bônus de XP por classe (a função continua porque outras a chamam).
create or replace function public.bonus_xp(p_xp integer, p_tipo text)
 returns integer
 language sql
 immutable
 set search_path to ''
as $function$ select p_xp $function$;
