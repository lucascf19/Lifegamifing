-- v4.3: todo remédio ativo precisa de pelo menos um horário
-- (o app é de rotina; remédio sem horário sumia de "Remédios de hoje").
alter table public.remedios
  drop constraint if exists remedios_horario_obrigatorio;
alter table public.remedios
  add constraint remedios_horario_obrigatorio
  check (not ativo or cardinality(horarios) > 0);
