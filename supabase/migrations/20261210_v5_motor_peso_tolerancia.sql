-- v5: motor de peso, tolerância, atraso/falha, exaustão e escudo.
-- Só ADICIONA colunas/tabelas: o app atual (v4.3) continua funcionando com o banco migrado.
-- Nenhum saldo é guardado: o app calcula XP/HP/MP a partir destes fatos (src/lib/motor.ts).

-- ===== 1. Atributo alvo com "ambos" + peso + tolerância =====
alter table public.missoes drop constraint if exists missoes_energia_check;
alter table public.missoes add constraint missoes_energia_check check (energia in ('hp', 'mp', 'ambos'));
alter table public.missoes
  add column if not exists peso smallint check (peso between 1 and 4),
  add column if not exists tolerancia_min integer not null default 60 check (tolerancia_min between 0 and 1440);
update public.missoes set peso = dificuldade where peso is null;           -- 1/2/3 viram Leve/Moderado/Alto
alter table public.missoes alter column peso set default 2, alter column peso set not null;
alter table public.missoes alter column energia set default 'mp';          -- padrão sem fricção

alter table public.tarefas drop constraint if exists tarefas_energia_check;
alter table public.tarefas add constraint tarefas_energia_check check (energia in ('hp', 'mp', 'ambos'));
alter table public.tarefas
  add column if not exists peso smallint check (peso between 1 and 4),
  add column if not exists tolerancia_min integer not null default 60 check (tolerancia_min between 0 and 1440);
update public.tarefas set peso = case prioridade when 1 then 3 when 2 then 2 else 1 end where peso is null;
alter table public.tarefas alter column peso set default 2, alter column peso set not null;

-- ===== 2. Histórico das regras de cada rotina =====
-- Mudar o peso/horário hoje não reescreve as falhas de ontem: o motor usa a regra
-- que valia em cada dia. Uma linha por (missão, dia em que a regra passou a valer).
create table if not exists public.missao_regras (
  missao_id uuid not null references public.missoes(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vale_desde date not null,
  energia text not null check (energia in ('hp', 'mp', 'ambos')),
  peso smallint not null check (peso between 1 and 4),
  horario time,
  tolerancia_min integer not null check (tolerancia_min between 0 and 1440),
  primary key (missao_id, vale_desde)
);
alter table public.missao_regras enable row level security;
drop policy if exists "dono" on public.missao_regras;
create policy "dono" on public.missao_regras for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into public.missao_regras (missao_id, user_id, vale_desde, energia, peso, horario, tolerancia_min)
select id, user_id, (created_at at time zone 'America/Sao_Paulo')::date, energia, peso, horario, tolerancia_min
from public.missoes
on conflict do nothing;

-- Toda criação/edição grava a regra a partir de hoje (editar duas vezes no mesmo dia só atualiza).
create or replace function public.registrar_regra_missao()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.energia is not distinct from old.energia and new.peso is not distinct from old.peso
     and new.horario is not distinct from old.horario and new.tolerancia_min is not distinct from old.tolerancia_min then
    return new;
  end if;
  insert into public.missao_regras (missao_id, user_id, vale_desde, energia, peso, horario, tolerancia_min)
  values (new.id, new.user_id, (now() at time zone 'America/Sao_Paulo')::date, new.energia, new.peso, new.horario, new.tolerancia_min)
  on conflict (missao_id, vale_desde) do update
    set energia = excluded.energia, peso = excluded.peso, horario = excluded.horario, tolerancia_min = excluded.tolerancia_min;
  return new;
end $$;
drop trigger if exists missoes_regra on public.missoes;
create trigger missoes_regra after insert or update on public.missoes
  for each row execute function public.registrar_regra_missao();

-- ===== 3. Quando a missão foi FEITA (não quando foi marcada) =====
-- null = feita na hora em que marcou (created_at). Permite "fiz no horário, só esqueci de marcar".
alter table public.conclusoes add column if not exists feito_em timestamptz;
alter table public.tarefas add column if not exists feito_em timestamptz;

-- ===== 4. Escudo =====
-- Continua sendo um dia na tabela `escudos`. As cargas (1 por semana, +1 a cada 5 dias
-- consistentes, teto 2) são calculadas pelo app a partir do histórico; nada de contador salvo.

-- ===== 5. Preferências (heroi.config, jsonb — sem coluna nova) =====
-- config.ajuda: 'leve' | 'moderado' | 'intenso'   (padrão 'moderado')
-- config.motor_v5_desde: 'YYYY-MM-DD'             (dias antes disso usam os pontos já gravados)
