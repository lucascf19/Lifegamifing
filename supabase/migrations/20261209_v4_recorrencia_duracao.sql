-- v4: recorrência e duração em tarefas e compromissos
alter table public.tarefas
  add column hora time,
  add column duracao_min integer check (duracao_min between 0 and 1440),
  add column repete text check (repete in ('semanal','quinzenal','mensal','dias')),
  add column repete_dias smallint[] not null default '{}',
  add column anterior uuid references public.tarefas(id) on delete set null;

alter table public.compromissos
  add column repete text check (repete in ('semanal','quinzenal','mensal','dias')),
  add column repete_dias smallint[] not null default '{}';

create index if not exists tarefas_anterior_idx on public.tarefas(anterior);
create index if not exists conclusoes_comp_dia_idx on public.conclusoes(compromisso_id, dia);

-- O dia "dia" é uma ocorrência de algo que começou em "inicio"?
create or replace function public.ocorre_em(p_repete text, p_dias smallint[], p_inicio date, p_dia date)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when p_dia < p_inicio then false
    when p_repete is null then p_dia = p_inicio
    when p_repete = 'semanal' then (p_dia - p_inicio) % 7 = 0
    when p_repete = 'quinzenal' then (p_dia - p_inicio) % 14 = 0
    when p_repete = 'mensal' then extract(day from p_dia) = least(extract(day from p_inicio),
         extract(day from (date_trunc('month', p_dia) + interval '1 month - 1 day')))
    when p_repete = 'dias' then extract(dow from p_dia)::smallint = any(p_dias)
    else false end
$$;

-- Próxima data depois de "hoje" (e depois de "base")
create or replace function public.proxima_data(p_repete text, p_dias smallint[], p_base date, p_hoje date)
returns date language plpgsql immutable set search_path = '' as $$
declare d date := p_base; n integer := 0;
begin
  loop
    n := n + 1;
    if p_repete = 'semanal' then d := p_base + 7 * n;
    elsif p_repete = 'quinzenal' then d := p_base + 14 * n;
    elsif p_repete = 'mensal' then d := (p_base + make_interval(months => n))::date;
    elsif p_repete = 'dias' then
      if coalesce(array_length(p_dias, 1), 0) = 0 then d := p_base + n;
      else d := p_base + n;
        while not (extract(dow from d)::smallint = any(p_dias)) loop d := d + 1; n := n + 1; end loop;
      end if;
    else return null;
    end if;
    exit when d > p_hoje or n > 2000;
  end loop;
  return d;
end $$;

-- Concluir tarefa: se for recorrente, cria a próxima (a concluída guarda o XP)
create or replace function public.alternar_tarefa(p_tarefa uuid)
returns boolean language plpgsql set search_path = '' as $$
declare t public.tarefas; v_xp integer; v_en integer; v_buff boolean;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into t from public.tarefas where id = p_tarefa and user_id = auth.uid();
  if not found then raise exception 'Tarefa não encontrada'; end if;
  if t.concluida_em is not null then
    update public.tarefas set concluida_em = null, xp = 0, hp = 0, mp = 0 where id = p_tarefa;
    delete from public.tarefas where anterior = p_tarefa and concluida_em is null and user_id = auth.uid();
    return false;
  end if;
  v_xp := case t.prazo when 'curto' then 10 when 'medio' then 25 else 50 end;
  v_en := case t.prazo when 'curto' then 5 when 'medio' then 10 else 20 end;
  if t.prioridade = 1 then v_xp := v_xp + 5; end if;
  select exists (select 1 from public.tarefas x where x.user_id = auth.uid() and x.prazo = 'longo'
                 and x.id <> p_tarefa and x.concluida_em > now() - interval '24 hours') into v_buff;
  if v_buff then v_xp := round(v_xp * 1.25); end if;
  update public.tarefas set concluida_em = now(), xp = v_xp,
    hp = case when t.energia = 'hp' then v_en else 0 end,
    mp = case when t.energia = 'mp' then v_en else 0 end
  where id = p_tarefa;
  if t.repete is not null then
    insert into public.tarefas (user_id, titulo, prazo, prioridade, data_limite, energia, notas, hora, duracao_min, repete, repete_dias, anterior)
    values (t.user_id, t.titulo, t.prazo, t.prioridade,
            public.proxima_data(t.repete, t.repete_dias, coalesce(t.data_limite, v_hoje), v_hoje),
            t.energia, t.notas, t.hora, t.duracao_min, t.repete, t.repete_dias, t.id);
  end if;
  return true;
end $$;

-- Compromisso recorrente: conclusão vale só para aquele dia
create or replace function public.alternar_compromisso(p_compromisso uuid, p_dia date)
returns boolean language plpgsql set search_path = '' as $$
declare c public.compromissos;
begin
  select * into c from public.compromissos where id = p_compromisso and user_id = auth.uid();
  if not found then raise exception 'Compromisso não encontrado'; end if;
  delete from public.conclusoes where compromisso_id = p_compromisso and dia = p_dia;
  if found then return false; end if;
  insert into public.conclusoes (user_id, compromisso_id, dia, xp, hp, mp)
  values (auth.uid(), p_compromisso, p_dia, 10, 0, 5);
  return true;
end $$;

-- Agenda pública com as repetições expandidas
create or replace function public.agenda_publica(p_token uuid)
returns table(nome text, titulo text, inicio timestamptz, duracao_min integer, local text)
language sql stable security definer set search_path = '' as $$
  with l as (
    select l.*, h.nome from public.agenda_links l join public.heroi h on h.user_id = l.user_id where l.token = p_token
  ), dias as (
    select g::date as dia from generate_series((now() at time zone 'America/Sao_Paulo')::date - 1,
                                               (now() at time zone 'America/Sao_Paulo')::date + 60, interval '1 day') g
  ), ev as (
    select l.nome,
           case when l.esconder_titulos then 'Ocupado' else c.titulo end as titulo,
           ((d.dia + (c.inicio at time zone 'America/Sao_Paulo')::time) at time zone 'America/Sao_Paulo') as inicio,
           c.duracao_min,
           case when l.esconder_titulos then null else c.local end as local
    from l join public.compromissos c on c.user_id = l.user_id
    join dias d on public.ocorre_em(c.repete, c.repete_dias, (c.inicio at time zone 'America/Sao_Paulo')::date, d.dia)
  )
  select * from (
    select * from ev
    union all
    select l.nome, null, null, null, null from l where not exists (select 1 from ev)
  ) x order by x.inicio nulls first limit 300;
$$;
grant execute on function public.agenda_publica(uuid) to anon, authenticated;
