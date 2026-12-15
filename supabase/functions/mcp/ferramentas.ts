// Ferramentas que a IA (Claude, Gemini…) pode usar no LifeGaming.
// Tudo roda com o cliente Supabase DA PESSOA que fez login: as regras RLS do banco
// valem do mesmo jeito que no app. XP, HP e MP saem das mesmas funções do banco
// que o app usa (alternar_tarefa, alternar_missao, alternar_compromisso).
import { z } from 'npm:zod@^4.3.6'
import { diaDaSemana, diaEm, horaEm, instante, lembreteOcorreEm, ocorreEm } from './datas.ts'
import { type Cliente, type Resposta, data, erro, falhou, hora, ok, peso } from './comum.ts'
import { corpoDoDia, remediosDoDia } from './corpo.ts'
import { contasDoDia } from './contas.ts'
import { nomeDaNota, notasDasTarefas } from './notas.ts'
import { tarefasUrgentes } from './urgentes_regras.ts'

// ---------- Campos comuns ----------
const diasSemana = z.array(z.number().int().min(0).max(6)).max(7)
const energia = z.enum(['hp', 'mp', 'ambos'])
  .describe('hp = corpo (físico), mp = mente (cognitivo/emocional), ambos. Padrão: mp.')
const repete = z.enum(['semanal', 'quinzenal', 'mensal', 'dias'])
  .describe('Repetição. "dias" usa repete_dias (dias da semana).')

const passos = z.array(z.object({
  titulo: z.string().trim().min(1).max(140),
  peso: peso.optional(),
  intervalo_min: z.number().int().min(0).max(1440).optional()
    .describe('Alarme: minutos depois de concluir o passo anterior (ex.: 60 = "a máquina leva 1h").'),
})).min(1).max(20)
  .describe('Passo a passo da tarefa, na ordem. A tarefa vale a soma dos pesos e só pontua quando todos os passos forem feitos.')

const DIA_SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

export const ferramentas = {
  ver_dia: {
    titulo: 'Ver o dia',
    descricao:
      'Mostra o que a pessoa tem num dia (padrão: hoje, horário de Brasília). Começa por "urgentes": tarefas de prioridade Alta ou peso Crítico ' +
        'atrasadas ou vencendo no dia (fale delas primeiro, como o topo do Início do app). Depois: tarefas, hábitos, eventos e lembretes, ' +
      'com os ids e se já foram feitos. Também lista tarefas atrasadas e tarefas sem data, água, refeições, higiene, sono, ' +
      'doses de remédio e contas a pagar (vencendo no dia ou atrasadas). Use antes de concluir algo.',
    entrada: z.object({ dia: data.optional().describe('AAAA-MM-DD. Padrão: hoje.') }),
    somenteLeitura: true,
    async rodar(sb: Cliente, { dia }: { dia?: string }, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      const d = dia ?? hoje
      const dow = diaDaSemana(d)
      const [tar, mis, exc, comp, conc, lem] = await Promise.all([
        sb.from('tarefas').select('id,titulo,data_limite,hora,prazo,prioridade,peso,concluida_em,repete,nota_id').eq('user_id', eu)
          .or(`concluida_em.is.null,data_limite.eq.${d}`).order('created_at').limit(500),
        sb.from('missoes').select('id,titulo,dias,horario').eq('user_id', eu).eq('tipo', 'rotina').eq('arquivada', false).order('created_at'),
        sb.from('missao_excecoes').select('missao_id,dia,novo_dia,novo_horario').eq('user_id', eu).or(`dia.eq.${d},novo_dia.eq.${d}`),
        sb.from('compromissos').select('id,titulo,inicio,duracao_min,local,repete,repete_dias').eq('user_id', eu).order('inicio').limit(1000),
        sb.from('conclusoes').select('missao_id,compromisso_id').eq('user_id', eu).eq('dia', d),
        sb.from('lembretes').select('id,titulo,dia,hora,repete,notas').eq('user_id', eu),
      ])
      for (const r of [tar, mis, exc, comp, conc, lem]) falhou(r.error)
      const feitasMissao = new Set(conc.data.map((c: { missao_id: string | null }) => c.missao_id).filter(Boolean))
      const feitosComp = new Set(conc.data.map((c: { compromisso_id: string | null }) => c.compromisso_id).filter(Boolean))

      // deno-lint-ignore no-explicit-any
      const tarefas = tar.data as any[]
      // v18: a nota ligada vem junto (ex.: medidas da prateleira na tarefa de pôr a prateleira).
      const notasLigadas = await notasDasTarefas(sb, tarefas.map((t) => t.nota_id))
      const comNota = (t: { nota_id?: string | null }) => (t.nota_id && notasLigadas.has(t.nota_id) ? { nota: notasLigadas.get(t.nota_id) } : {})
      const doDia = tarefas.filter((t) => t.data_limite === d)
        .map((t) => ({ id: t.id, titulo: t.titulo, hora: t.hora?.slice(0, 5) ?? null, feita: !!t.concluida_em, ...comNota(t) }))
      const atrasadas = d === hoje
        ? tarefas.filter((t) => !t.concluida_em && t.data_limite && t.data_limite < hoje)
          .map((t) => ({ id: t.id, titulo: t.titulo, data: t.data_limite, ...comNota(t) }))
        : []
      // Urgentes: mesma regra do topo do Início (urgentes_regras.ts = src/lib/urgentes.ts).
      const urgentes = tarefasUrgentes(tarefas, d).filter((t) => d === hoje || t.data_limite === d) // outro dia: só as dele
        .map((t) => ({
          id: t.id, titulo: t.titulo, data: t.data_limite, hora: t.hora?.slice(0, 5) ?? null,
          atrasada: t.data_limite < d, prioridade_alta: t.prioridade === 1, critica: t.peso === 4, ...comNota(t),
        }))
      const semData = tarefas.filter((t) => !t.concluida_em && !t.data_limite)
        .map((t) => ({ id: t.id, titulo: t.titulo, ...comNota(t) }))

      // deno-lint-ignore no-explicit-any
      const excecoes = exc.data as any[]
      // deno-lint-ignore no-explicit-any
      const habitos = (mis.data as any[]).filter((m) => {
        const minhas = excecoes.filter((e) => e.missao_id === m.id)
        if (minhas.some((e) => e.novo_dia === d && e.dia !== d)) return true // movida para este dia
        if (minhas.some((e) => e.dia === d && e.novo_dia !== d)) return false // pulada ou movida daqui
        return !m.dias?.length || m.dias.includes(dow)
      }).map((m) => {
        const mov = excecoes.find((e) => e.missao_id === m.id && e.novo_dia === d)
        const h = mov?.novo_horario ?? m.horario
        return { id: m.id, titulo: m.titulo, horario: h?.slice(0, 5) ?? null, feito: feitasMissao.has(m.id) }
      })

      // deno-lint-ignore no-explicit-any
      const eventos = (comp.data as any[]).filter((c) => ocorreEm(c.repete, c.repete_dias ?? [], diaEm(new Date(c.inicio)), d))
        .map((c) => ({
          id: c.id, titulo: c.titulo, hora: horaEm(new Date(c.inicio)), duracao_min: c.duracao_min,
          local: c.local, feito: feitosComp.has(c.id),
        }))
        .sort((a, b) => a.hora.localeCompare(b.hora))

      // deno-lint-ignore no-explicit-any
      const lembretes = (lem.data as any[]).filter((l) => lembreteOcorreEm(l.repete, l.dia, d))
        .map((l) => ({ id: l.id, titulo: l.titulo, hora: l.hora?.slice(0, 5) ?? null, notas: l.notas }))

      // Corpo, remédios e contas: se algum falhar, o resto do dia aparece mesmo assim.
      const [corpo, remedios, contas] = await Promise.all([
        corpoDoDia(sb, eu, d).catch(() => null),
        remediosDoDia(sb, eu, d).catch(() => null),
        contasDoDia(sb, eu, d),
      ])

      return ok({
        dia: d, dia_da_semana: DIA_SEM[dow], hoje, urgentes,
        tarefas: doDia, tarefas_atrasadas: atrasadas, tarefas_sem_data: semData,
        habitos, eventos, lembretes, corpo, remedios, contas_a_pagar: contas,
      })
    },
  },

  buscar: {
    titulo: 'Buscar itens',
    descricao:
      'Procura tarefas, hábitos, eventos, lembretes e notas pelo nome (parte do texto; nas notas, também no conteúdo). Use para achar o id antes de concluir, editar ou apagar.',
    entrada: z.object({ texto: z.string().trim().min(2).max(80) }),
    somenteLeitura: true,
    async rodar(sb: Cliente, { texto }: { texto: string }, eu: string): Promise<Resposta> {
      const padrao = `%${texto.replace(/[%_\\]/g, (c) => '\\' + c)}%`
      // No .or() do PostgREST, vírgula e parênteses quebram o filtro: troca por curinga.
      const padraoOr = `"${padrao.replace(/[,()"]/g, '_')}"`
      const [tar, mis, comp, lem, nts] = await Promise.all([
        sb.from('tarefas').select('id,titulo,data_limite,hora,concluida_em,nota_id').eq('user_id', eu).ilike('titulo', padrao)
          .order('concluida_em', { ascending: false, nullsFirst: true }).limit(15),
        sb.from('missoes').select('id,titulo,dias,horario').eq('user_id', eu).eq('tipo', 'rotina').eq('arquivada', false).ilike('titulo', padrao).limit(15),
        sb.from('compromissos').select('id,titulo,inicio,repete').eq('user_id', eu).ilike('titulo', padrao).order('inicio', { ascending: false }).limit(15),
        sb.from('lembretes').select('id,titulo,dia,hora,repete').eq('user_id', eu).ilike('titulo', padrao).limit(15),
        // v18: notas (minhas e as compartilhadas comigo). Sem a migração, segue sem notas.
        sb.from('notas').select('id,tipo,titulo,texto').or(`titulo.ilike.${padraoOr},texto.ilike.${padraoOr}`).limit(15),
      ])
      const notasLigadas = await notasDasTarefas(sb, tar.data?.map((t: { nota_id: string | null }) => t.nota_id) ?? [])
      for (const r of [tar, mis, comp, lem]) falhou(r.error)
      return ok({
        // deno-lint-ignore no-explicit-any
        tarefas: tar.data.map((t: any) => ({ id: t.id, titulo: t.titulo, data: t.data_limite, hora: t.hora?.slice(0, 5) ?? null, feita: !!t.concluida_em, ...(t.nota_id && notasLigadas.has(t.nota_id) ? { nota: notasLigadas.get(t.nota_id) } : {}) })),
        // deno-lint-ignore no-explicit-any
        habitos: mis.data.map((m: any) => ({ id: m.id, titulo: m.titulo, dias: m.dias?.length ? m.dias.map((x: number) => DIA_SEM[x]) : 'todo dia', horario: m.horario?.slice(0, 5) ?? null })),
        // deno-lint-ignore no-explicit-any
        eventos: comp.data.map((c: any) => ({ id: c.id, titulo: c.titulo, data: diaEm(new Date(c.inicio)), hora: horaEm(new Date(c.inicio)), repete: c.repete })),
        // deno-lint-ignore no-explicit-any
        lembretes: lem.data.map((l: any) => ({ id: l.id, titulo: l.titulo, data: l.dia, hora: l.hora?.slice(0, 5) ?? null, repete: l.repete })),
        // deno-lint-ignore no-explicit-any
        notas: nts.error ? [] : nts.data.map((n: any) => ({ nota_id: n.id, nome: nomeDaNota(n), tipo: n.tipo })),
      })
    },
  },

  criar_tarefa: {
    titulo: 'Criar tarefa',
    descricao:
      'Cria uma tarefa (coisa para fazer uma vez, ou que repete). Sem data, fica em "sem data". ' +
      'Com data e hora, aparece na agenda daquele horário. Datas no horário de Brasília. ' +
      'Para tarefas com etapas (ex.: lavar roupa: pôr na máquina, estender, recolher), mande passos.',
    entrada: z.object({
      titulo: z.string().trim().min(1).max(140),
      data: data.optional().describe('Prazo, AAAA-MM-DD.'),
      hora: hora.optional().describe('Só vale junto com data.'),
      duracao_min: z.number().int().min(0).max(1440).optional(),
      prazo: z.enum(['curto', 'medio', 'longo']).default('curto')
        .describe('Tamanho: curto (rápida, padrão), medio, longo (projeto grande).'),
      prioridade: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2).describe('1 alta, 2 média (padrão), 3 baixa.'),
      peso: peso.optional(),
      energia: energia.optional(),
      notas: z.string().max(2000).optional(),
      repete: repete.optional(),
      repete_dias: diasSemana.optional().describe('0 = domingo … 6 = sábado. Só com repete = "dias".'),
      passos: passos.optional(),
      nota_id: z.string().uuid().optional().describe('Nota (de ver_notas) para ligar na tarefa.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      if (a.hora && !a.data) return erro('Hora sem data: diga também o dia da tarefa.')
      if (a.repete === 'dias' && !a.repete_dias?.length) return erro('Repetir em "dias" precisa de repete_dias.')
      const dataFinal = a.data ?? (a.repete ? diaEm() : null) // repete sem data: começa hoje (igual ao app)
      const r = await sb.from('tarefas').insert({
        titulo: a.titulo, prazo: a.prazo, prioridade: a.prioridade, data_limite: dataFinal,
        hora: dataFinal && a.hora ? a.hora : null, duracao_min: a.duracao_min || null,
        energia: a.energia ?? 'mp', notas: a.notas?.trim() || null,
        repete: a.repete ?? null, repete_dias: a.repete === 'dias' ? a.repete_dias : [],
        ...(a.nota_id ? { nota_id: a.nota_id } : {}),
        // Com passos, o peso da tarefa é o maior entre eles (igual ao app).
        // deno-lint-ignore no-explicit-any
        ...(a.passos?.length ? { peso: Math.max(...a.passos.map((p: any) => p.peso ?? 2)) } : a.peso ? { peso: a.peso } : {}),
      }).select('id,titulo,data_limite,hora').single()
      falhou(r.error)
      if (a.passos?.length) {
        // deno-lint-ignore no-explicit-any
        const ps = await sb.from('tarefa_passos').insert(a.passos.map((p: any, i: number) => ({
          tarefa_id: r.data.id, ordem: i, titulo: p.titulo, peso: p.peso ?? 2, intervalo_min: p.intervalo_min ?? null,
        })))
        if (ps.error) {
          await sb.from('tarefas').delete().eq('id', r.data.id) // não deixa tarefa pela metade
          falhou(ps.error)
        }
      }
      return ok({ criada: 'tarefa', ...r.data, hora: r.data.hora?.slice(0, 5) ?? null, passos: a.passos?.length ?? 0 })
    },
  },

  criar_habito: {
    titulo: 'Criar hábito',
    descricao:
      'Cria um hábito (rotina que se repete, ex.: "ler 10 min"). Sem dias = todo dia. ' +
      'Não crie hábitos de água, refeições, remédios, sono ou higiene: o app já tem rotinas próprias para isso.',
    entrada: z.object({
      titulo: z.string().trim().min(1).max(120),
      dias: diasSemana.optional().describe('Dias da semana (0 = domingo … 6 = sábado). Vazio = todo dia.'),
      horario: hora.optional(),
      peso: peso.optional(),
      energia: energia.optional(),
      tolerancia_min: z.number().int().min(0).max(1440).optional()
        .describe('Quantos minutos depois do horário ainda conta como no horário. Padrão 60.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      const p = a.peso ?? 2
      const r = await sb.from('missoes').insert({
        titulo: a.titulo, tipo: 'rotina', energia: a.energia ?? 'mp',
        // Igual ao app: `dificuldade` ainda é gravada para o cálculo antigo.
        peso: p, dificuldade: Math.min(p, 3), tolerancia_min: a.tolerancia_min ?? 60,
        dias: [...new Set(a.dias ?? [])].sort(), horario: a.horario ?? null, prazo: null,
      }).select('id,titulo,dias,horario').single()
      falhou(r.error)
      return ok({ criado: 'hábito', ...r.data, horario: r.data.horario?.slice(0, 5) ?? null })
    },
  },

  criar_evento: {
    titulo: 'Criar evento',
    descricao:
      'Cria um evento na agenda (compromisso com dia e hora, ex.: consulta, reunião). Horário de Brasília.',
    entrada: z.object({
      titulo: z.string().trim().min(1).max(120),
      data,
      hora,
      duracao_min: z.number().int().min(0).max(1440).default(60),
      lembrete_min: z.number().int().min(0).max(10080).default(15).describe('Avisar quantos minutos antes.'),
      local: z.string().max(200).optional(),
      notas: z.string().max(2000).optional(),
      repete: repete.optional(),
      repete_dias: diasSemana.optional().describe('0 = domingo … 6 = sábado. Só com repete = "dias".'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      if (a.repete === 'dias' && !a.repete_dias?.length) return erro('Repetir em "dias" precisa de repete_dias.')
      const r = await sb.from('compromissos').insert({
        titulo: a.titulo, inicio: instante(a.data, a.hora), duracao_min: a.duracao_min, lembrete_min: a.lembrete_min,
        local: a.local?.trim() || null, notas: a.notas?.trim() || null,
        repete: a.repete ?? null, repete_dias: a.repete === 'dias' ? a.repete_dias : [],
      }).select('id,titulo,inicio').single()
      falhou(r.error)
      const ini = new Date(r.data.inicio)
      return ok({ criado: 'evento', id: r.data.id, titulo: r.data.titulo, data: diaEm(ini), hora: horaEm(ini) })
    },
  },

  criar_lembrete: {
    titulo: 'Criar lembrete',
    descricao:
      'Cria um lembrete: só para lembrar (aniversário, data importante). Não tem caixinha, não dá pontos e não toca notificação.',
    entrada: z.object({
      titulo: z.string().trim().min(1).max(120),
      data: data.describe('AAAA-MM-DD. Para aniversário anual, pode ser a data de nascimento.'),
      hora: hora.optional(),
      repete: z.enum(['anual', 'mensal', 'semanal']).optional(),
      notas: z.string().max(2000).optional(),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      const r = await sb.from('lembretes').insert({
        titulo: a.titulo, dia: a.data, hora: a.hora ?? null, repete: a.repete ?? null, notas: a.notas?.trim() || null,
      }).select('id,titulo,dia,repete').single()
      falhou(r.error)
      return ok({ criado: 'lembrete', ...r.data })
    },
  },

  concluir: {
    titulo: 'Concluir item',
    descricao:
      'Marca como feito uma tarefa, um hábito ou um evento (dá o XP de sempre). Use o id de ver_dia ou buscar. ' +
      'Se já estava feito, não muda nada. Lembretes não se concluem.',
    entrada: z.object({
      tipo: z.enum(['tarefa', 'habito', 'evento']),
      id: z.string().uuid(),
      dia: data.optional().describe('Para hábito ou evento que repete: o dia que foi feito. Padrão: hoje. Não pode ser no futuro.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      if (a.dia && a.dia > hoje) return erro('Não dá para concluir no futuro.')

      if (a.tipo === 'tarefa') {
        const t = await sb.from('tarefas').select('titulo,concluida_em').eq('user_id', eu).eq('id', a.id).maybeSingle()
        falhou(t.error)
        if (!t.data) return erro('Tarefa não encontrada.')
        if (t.data.concluida_em) return ok({ ja_estava_feita: true, titulo: t.data.titulo })
        const r = await sb.rpc('alternar_tarefa', { p_tarefa: a.id })
        falhou(r.error)
        const depois = await sb.from('tarefas').select('xp').eq('user_id', eu).eq('id', a.id).single()
        return ok({ concluida: 'tarefa', titulo: t.data.titulo, xp: depois.data?.xp ?? null })
      }

      if (a.tipo === 'habito') {
        const dia = a.dia ?? hoje
        const m = await sb.from('missoes').select('titulo').eq('user_id', eu).eq('id', a.id).maybeSingle()
        falhou(m.error)
        if (!m.data) return erro('Hábito não encontrado.')
        const ja = await sb.from('conclusoes').select('id').eq('user_id', eu).eq('missao_id', a.id).eq('dia', dia).limit(1)
        falhou(ja.error)
        if (ja.data.length) return ok({ ja_estava_feito: true, titulo: m.data.titulo, dia })
        const r = await sb.rpc('alternar_missao', { p_missao: a.id, p_dia: dia })
        falhou(r.error)
        return ok({ concluido: 'hábito', titulo: m.data.titulo, dia })
      }

      // evento
      const c = await sb.from('compromissos').select('titulo,inicio,repete,repete_dias').eq('user_id', eu).eq('id', a.id).maybeSingle()
      falhou(c.error)
      if (!c.data) return erro('Evento não encontrado.')
      const diaEvento = diaEm(new Date(c.data.inicio))
      const dia = a.dia ?? (c.data.repete ? hoje : diaEvento)
      if (dia > hoje) return erro('Esse evento ainda não aconteceu.')
      if (!ocorreEm(c.data.repete, c.data.repete_dias ?? [], diaEvento, dia)) return erro(`Esse evento não acontece em ${dia}.`)
      const ja = await sb.from('conclusoes').select('id').eq('user_id', eu).eq('compromisso_id', a.id).eq('dia', dia).limit(1)
      falhou(ja.error)
      if (ja.data.length) return ok({ ja_estava_feito: true, titulo: c.data.titulo, dia })
      const r = await sb.rpc('alternar_compromisso', { p_compromisso: a.id, p_dia: dia })
      falhou(r.error)
      return ok({ concluido: 'evento', titulo: c.data.titulo, dia })
    },
  },
  editar_tarefa: {
    titulo: 'Editar tarefa',
    descricao:
      'Muda uma tarefa: nome, data, hora, notas, prioridade, repetição etc. Mande só o que muda. ' +
      'data: null tira a data (e a hora); hora: null tira a hora. Use o id de ver_dia ou buscar.',
    entrada: z.object({
      id: z.string().uuid(),
      titulo: z.string().trim().min(1).max(140).optional(),
      data: data.nullable().optional(),
      hora: hora.nullable().optional(),
      duracao_min: z.number().int().min(0).max(1440).nullable().optional(),
      prazo: z.enum(['curto', 'medio', 'longo']).optional(),
      prioridade: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      peso: peso.optional(),
      energia: energia.optional(),
      notas: z.string().max(2000).nullable().optional(),
      repete: repete.nullable().optional(),
      repete_dias: diasSemana.optional(),
      nota_id: z.string().uuid().nullable().optional().describe('Liga uma nota (de ver_notas); null solta.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const t = await sb.from('tarefas').select('titulo,data_limite,hora,repete,repete_dias').eq('user_id', eu).eq('id', a.id).maybeSingle()
      falhou(t.error)
      if (!t.data) return erro('Tarefa não encontrada.')
      const c: Record<string, unknown> = {}
      for (const k of ['titulo', 'prazo', 'prioridade', 'peso', 'energia'] as const) if (a[k] !== undefined) c[k] = a[k]
      if (a.duracao_min !== undefined) c.duracao_min = a.duracao_min || null
      if (a.notas !== undefined) c.notas = a.notas?.trim() || null
      if (a.nota_id !== undefined) c.nota_id = a.nota_id
      const dataNova = a.data !== undefined ? a.data : t.data.data_limite
      if (a.data !== undefined) {
        c.data_limite = a.data
        if (a.data !== t.data.data_limite) c.ordem = null // vai para o fim da lista do novo dia (igual ao app)
        if (!a.data) c.hora = null
      }
      if (a.hora !== undefined && dataNova) c.hora = a.hora
      if (a.hora && !dataNova) return erro('Hora sem data: diga também o dia da tarefa.')
      if (a.repete !== undefined) {
        const dias = a.repete_dias ?? t.data.repete_dias ?? []
        if (a.repete === 'dias' && !dias.length) return erro('Repetir em "dias" precisa de repete_dias.')
        c.repete = a.repete
        c.repete_dias = a.repete === 'dias' ? dias : []
        if (a.repete && !dataNova) c.data_limite = diaEm() // repete sem data: começa hoje (igual ao app)
      } else if (a.repete_dias !== undefined && t.data.repete === 'dias') c.repete_dias = a.repete_dias
      if (!Object.keys(c).length) return erro('Nada para mudar.')
      let r = await sb.from('tarefas').update(c).eq('user_id', eu).eq('id', a.id).select('id,titulo,data_limite,hora,repete').single()
      if (r.error && 'ordem' in c && /ordem/.test(r.error.message)) { // banco sem a coluna ordem (v11)
        delete c.ordem
        r = await sb.from('tarefas').update(c).eq('user_id', eu).eq('id', a.id).select('id,titulo,data_limite,hora,repete').single()
      }
      falhou(r.error)
      return ok({ editada: 'tarefa', ...r.data, hora: r.data.hora?.slice(0, 5) ?? null })
    },
  },

  editar_habito: {
    titulo: 'Editar hábito',
    descricao:
      'Muda um hábito de vez (daqui para frente): nome, dias da semana, horário, peso, energia, tolerância. Mande só o que muda. ' +
      'horario: null tira o horário. Para mudar só um dia, use habito_no_dia.',
    entrada: z.object({
      id: z.string().uuid(),
      titulo: z.string().trim().min(1).max(120).optional(),
      dias: diasSemana.optional().describe('Dias da semana (0 = domingo … 6 = sábado). Vazio = todo dia.'),
      horario: hora.nullable().optional(),
      peso: peso.optional(),
      energia: energia.optional(),
      tolerancia_min: z.number().int().min(0).max(1440).optional(),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const c: Record<string, unknown> = {}
      if (a.titulo !== undefined) c.titulo = a.titulo
      if (a.dias !== undefined) c.dias = [...new Set(a.dias as number[])].sort()
      if (a.horario !== undefined) c.horario = a.horario
      if (a.peso !== undefined) { c.peso = a.peso; c.dificuldade = Math.min(a.peso, 3) } // igual ao app
      if (a.energia !== undefined) c.energia = a.energia
      if (a.tolerancia_min !== undefined) c.tolerancia_min = a.tolerancia_min
      if (!Object.keys(c).length) return erro('Nada para mudar.')
      // O banco guarda o histórico de regras (peso/horário/tolerância) sozinho, por gatilho.
      const r = await sb.from('missoes').update(c).eq('user_id', eu).eq('id', a.id).eq('tipo', 'rotina').select('id,titulo,dias,horario').maybeSingle()
      falhou(r.error)
      if (!r.data) return erro('Hábito não encontrado.')
      return ok({ editado: 'hábito', ...r.data, horario: r.data.horario?.slice(0, 5) ?? null })
    },
  },

  habito_no_dia: {
    titulo: 'Mudar hábito só num dia',
    descricao:
      'Muda um hábito só num dia, sem mexer nos outros: "pular" (não vai fazer nesse dia), ' +
      '"mover" (faz em outro dia/horário só desta vez) ou "normal" (desfaz o que foi mudado nesse dia).',
    entrada: z.object({
      id: z.string().uuid(),
      dia: data.describe('O dia em que o hábito cairia normalmente.'),
      acao: z.enum(['pular', 'mover', 'normal']),
      novo_dia: data.optional().describe('Só com "mover". Padrão: o mesmo dia.'),
      novo_horario: hora.optional().describe('Só com "mover".'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const m = await sb.from('missoes').select('titulo').eq('user_id', eu).eq('id', a.id).maybeSingle()
      falhou(m.error)
      if (!m.data) return erro('Hábito não encontrado.')
      if (a.acao === 'normal') {
        falhou((await sb.from('missao_excecoes').delete().eq('user_id', eu).eq('missao_id', a.id).eq('dia', a.dia)).error)
        return ok({ habito: m.data.titulo, dia: a.dia, voltou_ao_normal: true })
      }
      if (a.acao === 'mover' && !a.novo_dia && !a.novo_horario) return erro('Para mover, diga o novo dia ou o novo horário.')
      const linha = a.acao === 'pular'
        ? { missao_id: a.id, dia: a.dia, novo_dia: null, novo_horario: null }
        : { missao_id: a.id, dia: a.dia, novo_dia: a.novo_dia ?? a.dia, novo_horario: a.novo_horario ?? null }
      falhou((await sb.from('missao_excecoes').upsert(linha, { onConflict: 'missao_id,dia' })).error)
      return ok({ habito: m.data.titulo, dia: a.dia, ...(a.acao === 'pular' ? { pulado: true } : { movido_para: linha.novo_dia, horario: linha.novo_horario }) })
    },
  },

  editar_evento: {
    titulo: 'Editar evento',
    descricao:
      'Muda um evento: nome, data, hora, duração, aviso, local, notas, repetição. Mande só o que muda. ' +
      'Num evento que repete, mudar data/hora muda a série toda. Horário de Brasília.',
    entrada: z.object({
      id: z.string().uuid(),
      titulo: z.string().trim().min(1).max(120).optional(),
      data: data.optional(),
      hora: hora.optional(),
      duracao_min: z.number().int().min(0).max(1440).optional(),
      lembrete_min: z.number().int().min(0).max(10080).optional(),
      local: z.string().max(200).nullable().optional(),
      notas: z.string().max(2000).nullable().optional(),
      repete: repete.nullable().optional(),
      repete_dias: diasSemana.optional(),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const e = await sb.from('compromissos').select('inicio,repete,repete_dias').eq('user_id', eu).eq('id', a.id).maybeSingle()
      falhou(e.error)
      if (!e.data) return erro('Evento não encontrado (só dá para editar os seus).')
      const c: Record<string, unknown> = {}
      for (const k of ['titulo', 'duracao_min', 'lembrete_min'] as const) if (a[k] !== undefined) c[k] = a[k]
      if (a.local !== undefined) c.local = a.local?.trim() || null
      if (a.notas !== undefined) c.notas = a.notas?.trim() || null
      if (a.data !== undefined || a.hora !== undefined) {
        const ini = new Date(e.data.inicio)
        c.inicio = instante(a.data ?? diaEm(ini), a.hora ?? horaEm(ini))
      }
      if (a.repete !== undefined) {
        const dias = a.repete_dias ?? e.data.repete_dias ?? []
        if (a.repete === 'dias' && !dias.length) return erro('Repetir em "dias" precisa de repete_dias.')
        c.repete = a.repete
        c.repete_dias = a.repete === 'dias' ? dias : []
      } else if (a.repete_dias !== undefined && e.data.repete === 'dias') c.repete_dias = a.repete_dias
      if (!Object.keys(c).length) return erro('Nada para mudar.')
      const r = await sb.from('compromissos').update(c).eq('user_id', eu).eq('id', a.id).select('id,titulo,inicio,repete').single()
      falhou(r.error)
      const ini = new Date(r.data.inicio)
      return ok({ editado: 'evento', id: r.data.id, titulo: r.data.titulo, data: diaEm(ini), hora: horaEm(ini), repete: r.data.repete })
    },
  },

  editar_lembrete: {
    titulo: 'Editar lembrete',
    descricao: 'Muda um lembrete: nome, data, hora, repetição ou notas. Mande só o que muda. hora/repete/notas: null tira.',
    entrada: z.object({
      id: z.string().uuid(),
      titulo: z.string().trim().min(1).max(120).optional(),
      data: data.optional(),
      hora: hora.nullable().optional(),
      repete: z.enum(['anual', 'mensal', 'semanal']).nullable().optional(),
      notas: z.string().max(2000).nullable().optional(),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const c: Record<string, unknown> = {}
      if (a.titulo !== undefined) c.titulo = a.titulo
      if (a.data !== undefined) c.dia = a.data
      if (a.hora !== undefined) c.hora = a.hora
      if (a.repete !== undefined) c.repete = a.repete
      if (a.notas !== undefined) c.notas = a.notas?.trim() || null
      if (!Object.keys(c).length) return erro('Nada para mudar.')
      const r = await sb.from('lembretes').update(c).eq('user_id', eu).eq('id', a.id).select('id,titulo,dia,hora,repete').maybeSingle()
      falhou(r.error)
      if (!r.data) return erro('Lembrete não encontrado.')
      return ok({ editado: 'lembrete', ...r.data, hora: r.data.hora?.slice(0, 5) ?? null })
    },
  },

  apagar: {
    titulo: 'Apagar item',
    descricao:
      'Apaga de vez uma tarefa, um hábito, um evento ou um lembrete (não tem como desfazer; o XP já ganho continua). ' +
      'Confirme com a pessoa antes de apagar. Só apaga itens dela.',
    entrada: z.object({ tipo: z.enum(['tarefa', 'habito', 'evento', 'lembrete']), id: z.string().uuid() }),
    destrutivo: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const tabela = { tarefa: 'tarefas', habito: 'missoes', evento: 'compromissos', lembrete: 'lembretes' }[a.tipo as 'tarefa']
      const r = await sb.from(tabela).delete().eq('user_id', eu).eq('id', a.id).select('titulo')
      falhou(r.error)
      if (!r.data?.length) return erro('Não achei esse item (ou ele não é seu).')
      return ok({ apagado: a.tipo, titulo: r.data[0].titulo })
    },
  },

  desmarcar: {
    titulo: 'Desmarcar item feito',
    descricao:
      'Desfaz um "feito" marcado por engano (tarefa, hábito ou evento), como tirar o check no app. O XP daquele feito sai.',
    entrada: z.object({
      tipo: z.enum(['tarefa', 'habito', 'evento']),
      id: z.string().uuid(),
      dia: data.optional().describe('Para hábito ou evento: o dia do feito. Padrão: hoje.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      if (a.tipo === 'tarefa') {
        const t = await sb.from('tarefas').select('titulo,concluida_em').eq('user_id', eu).eq('id', a.id).maybeSingle()
        falhou(t.error)
        if (!t.data) return erro('Tarefa não encontrada.')
        if (!t.data.concluida_em) return ok({ ja_estava_pendente: true, titulo: t.data.titulo })
        falhou((await sb.rpc('alternar_tarefa', { p_tarefa: a.id })).error)
        return ok({ desmarcada: 'tarefa', titulo: t.data.titulo })
      }
      const dia = a.dia ?? diaEm()
      const col = a.tipo === 'habito' ? 'missao_id' : 'compromisso_id'
      const it = await sb.from(a.tipo === 'habito' ? 'missoes' : 'compromissos').select('titulo').eq('user_id', eu).eq('id', a.id).maybeSingle()
      falhou(it.error)
      if (!it.data) return erro(a.tipo === 'habito' ? 'Hábito não encontrado.' : 'Evento não encontrado.')
      const ja = await sb.from('conclusoes').select('id').eq('user_id', eu).eq(col, a.id).eq('dia', dia).limit(1)
      falhou(ja.error)
      if (!ja.data.length) return ok({ nao_estava_feito: true, titulo: it.data.titulo, dia })
      const r = a.tipo === 'habito'
        ? await sb.rpc('alternar_missao', { p_missao: a.id, p_dia: dia })
        : await sb.rpc('alternar_compromisso', { p_compromisso: a.id, p_dia: dia })
      falhou(r.error)
      return ok({ desmarcado: a.tipo === 'habito' ? 'hábito' : 'evento', titulo: it.data.titulo, dia })
    },
  },
} as const

export { erro }
