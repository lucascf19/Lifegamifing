-- v11: ordem manual das tarefas dentro de cada dia (segurar e arrastar).
-- Coluna nova e opcional: o APK antigo continua funcionando (só ignora a ordem).
alter table public.tarefas add column if not exists ordem integer;
