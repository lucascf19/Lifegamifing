// Lote 1: corpo e remédios (água, refeições, higiene, sono, humor, medidas, doses).
// Mesmas funções do banco que o app usa: beber_agua, alternar_item, registrar_sono,
// registrar_medidas, alternar_dose, pular_dose, repor_estoque.
import { z } from 'npm:zod@^4.3.6'
import { type Cliente, type Resposta, data, erro, falhou, hhmm, hora, id, num, ok } from './comum.ts'
import { diaEm, instante } from './datas.ts'

const ITENS = {
  cafe: ['refeicao', 'Café da manhã'],
  almoco: ['refeicao', 'Almoço'],
  jantar: ['refeicao', 'Jantar'],
  banho: ['higiene', 'Banho'],
  dentes_manha: ['higiene', 'Dentes (manhã)'],
  dentes_noite: ['higiene', 'Dentes (noite)'],
} as const
type Item = keyof typeof ITENS

const SENTIMENTOS = ['feliz', 'calmo', 'focado', 'neutro', 'cansado', 'ansioso', 'triste', 'irritado'] as const

/** Dia informado ou hoje; recusa futuro. */
function diaPassado(dia: string | undefined): string | null {
  const d = dia ?? diaEm()
  return d > diaEm() ? null : d
}

/** Água, refeições, higiene e sono de um dia (usado também pelo ver_dia). */
export async function corpoDoDia(sb: Cliente, eu: string, dia: string) {
  const [ag, reg, her] = await Promise.all([
    sb.from('agua').select('ml').eq('user_id', eu).eq('dia', dia),
    sb.from('registros').select('tipo,item,minutos,inicio,fim').eq('user_id', eu).eq('dia', dia).in('tipo', ['refeicao', 'higiene', 'sono']),
    sb.from('heroi').select('meta_agua_ml').eq('user_id', eu).maybeSingle(),
  ])
  for (const r of [ag, reg, her]) falhou(r.error)
  // deno-lint-ignore no-explicit-any
  const regs = reg.data as any[]
  const feitos = new Set(regs.filter((r) => r.item).map((r) => r.item))
  const sono = regs.find((r) => r.tipo === 'sono')
  return {
    agua_ml: (ag.data as { ml: number }[]).reduce((s, a) => s + a.ml, 0),
    meta_agua_ml: her.data?.meta_agua_ml ?? 2000,
    refeicoes: (['cafe', 'almoco', 'jantar'] as Item[]).map((i) => ({ item: i, nome: ITENS[i][1], feito: feitos.has(i) })),
    higiene: (['banho', 'dentes_manha', 'dentes_noite'] as Item[]).map((i) => ({ item: i, nome: ITENS[i][1], feito: feitos.has(i) })),
    sono: sono ? { minutos: sono.minutos, dormiu: sono.inicio, acordou: sono.fim } : null,
  }
}

/** Remédios ativos e a situação de cada horário num dia (usado também pelo ver_dia). */
export async function remediosDoDia(sb: Cliente, eu: string, dia: string) {
  const [rm, ds] = await Promise.all([
    sb.from('remedios').select('id,nome,dose,horarios,estoque,estoque_alerta').eq('user_id', eu).eq('ativo', true).order('nome'),
    sb.from('doses').select('remedio_id,horario,pulada').eq('user_id', eu).eq('dia', dia),
  ])
  for (const r of [rm, ds]) falhou(r.error)
  // deno-lint-ignore no-explicit-any
  const doses = ds.data as any[]
  // deno-lint-ignore no-explicit-any
  return (rm.data as any[]).map((r) => ({
    id: r.id, nome: r.nome, dose: r.dose, estoque: r.estoque,
    estoque_baixo: r.estoque != null && r.estoque <= r.estoque_alerta,
    horarios: ((r.horarios ?? []) as string[]).slice().sort().map((h) => {
      const d = doses.find((x) => x.remedio_id === r.id && x.horario.slice(0, 5) === h.slice(0, 5))
      return { horario: hhmm(h), situacao: !d ? 'pendente' : d.pulada ? 'pulada' : 'tomada' }
    }),
  }))
}

export const corpo = {
  beber_agua: {
    titulo: 'Beber água',
    descricao: 'Anota água bebida (dá XP e, ao bater a meta do dia, bônus). Sem ml, usa o copo configurado no app (padrão 250 ml).',
    entrada: z.object({
      ml: z.number().int().min(1).max(3000).optional(),
      dia: data.optional().describe('Padrão: hoje. Não pode ser no futuro.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const dia = diaPassado(a.dia)
      if (!dia) return erro('Não dá para anotar água no futuro.')
      let ml = a.ml
      if (!ml) {
        const h = await sb.from('heroi').select('config').eq('user_id', eu).maybeSingle()
        falhou(h.error)
        ml = h.data?.config?.copo_ml ?? 250
      }
      falhou((await sb.rpc('beber_agua', { p_ml: ml, p_dia: dia })).error)
      const c = await corpoDoDia(sb, eu, dia)
      return ok({ bebeu_ml: ml, dia, total_ml: c.agua_ml, meta_ml: c.meta_agua_ml, meta_batida: c.agua_ml >= c.meta_agua_ml })
    },
  },

  desfazer_agua: {
    titulo: 'Desfazer último copo de água',
    descricao: 'Tira o último registro de água do dia (anotado por engano), como o botão desfazer do app.',
    entrada: z.object({ dia: data.optional().describe('Padrão: hoje.') }),
    async rodar(sb: Cliente, a: { dia?: string }, eu: string): Promise<Resposta> {
      const dia = a.dia ?? diaEm()
      const u = await sb.from('agua').select('id,ml').eq('user_id', eu).eq('dia', dia).order('created_at', { ascending: false }).limit(1)
      falhou(u.error)
      if (!u.data.length) return erro('Não tem água anotada nesse dia.')
      falhou((await sb.from('agua').delete().eq('user_id', eu).eq('id', u.data[0].id)).error)
      const c = await corpoDoDia(sb, eu, dia)
      return ok({ desfeito_ml: u.data[0].ml, dia, total_ml: c.agua_ml })
    },
  },

  marcar_rotina: {
    titulo: 'Marcar refeição ou higiene',
    descricao:
      'Marca (ou desmarca, com feito = false) uma rotina fixa do app: refeições (cafe, almoco, jantar) e higiene ' +
      '(banho, dentes_manha, dentes_noite). Dá o HP/XP de sempre.',
    entrada: z.object({
      item: z.enum(Object.keys(ITENS) as [Item, ...Item[]]),
      feito: z.boolean().default(true),
      dia: data.optional().describe('Padrão: hoje. Não pode ser no futuro.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const dia = diaPassado(a.dia)
      if (!dia) return erro('Não dá para marcar no futuro.')
      const [tipo, nome] = ITENS[a.item as Item]
      const ja = await sb.from('registros').select('id').eq('user_id', eu).eq('dia', dia).eq('tipo', tipo).eq('item', a.item).limit(1)
      falhou(ja.error)
      if (!!ja.data.length === a.feito) return ok({ item: nome, dia, feito: a.feito, ja_estava: true })
      falhou((await sb.rpc('alternar_item', { p_tipo: tipo, p_item: a.item, p_dia: dia })).error)
      return ok({ item: nome, dia, feito: a.feito })
    },
  },

  registrar_sono: {
    titulo: 'Registrar sono',
    descricao:
      'Anota a noite de sono: quando dormiu e quando acordou (horário de Brasília). Conta para o dia em que acordou; ' +
      'registrar de novo no mesmo dia substitui. Entre 30 min e 18 h.',
    entrada: z.object({
      dormiu_hora: hora,
      acordou_hora: hora,
      acordou_dia: data.optional().describe('Dia em que acordou. Padrão: hoje.'),
      dormiu_dia: data.optional().describe('Padrão: o dia anterior se a hora de dormir for depois da de acordar, senão o mesmo dia.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      const acordouDia = a.acordou_dia ?? diaEm()
      const fim = new Date(instante(acordouDia, a.acordou_hora))
      let ini = a.dormiu_dia ? new Date(instante(a.dormiu_dia, a.dormiu_hora)) : new Date(instante(acordouDia, a.dormiu_hora))
      if (!a.dormiu_dia && ini >= fim) ini = new Date(ini.getTime() - 86_400_000)
      if (fim > new Date()) return erro('O horário de acordar ainda não chegou.')
      const r = await sb.rpc('registrar_sono', { p_inicio: ini.toISOString(), p_fim: fim.toISOString(), p_dia: acordouDia })
      falhou(r.error)
      const min = r.data as number
      return ok({ sono_registrado: true, dia: acordouDia, horas: `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` })
    },
  },

  registrar_humor: {
    titulo: 'Registrar humor',
    descricao: 'Anota como a pessoa está se sentindo (igual à pergunta de humor do app).',
    entrada: z.object({
      sentimento: z.enum(SENTIMENTOS),
      sobre: z.string().max(120).optional().describe('Opcional: a que se refere (ex.: nome da tarefa).'),
      dia: data.optional().describe('Padrão: hoje.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      const dia = diaPassado(a.dia)
      if (!dia) return erro('Não dá para anotar humor no futuro.')
      falhou((await sb.from('humores').insert({ dia, sentimento: a.sentimento, origem: 'diario', referencia: a.sobre?.trim() || null })).error)
      return ok({ humor_anotado: a.sentimento, dia })
    },
  },

  registrar_medidas: {
    titulo: 'Registrar medidas',
    descricao: 'Anota medidas do corpo (peso em kg, gordura em %, massa magra em kg, cintura em cm). Pelo menos uma. A 1ª da semana dá +30 XP.',
    entrada: z.object({
      peso: z.number().min(20).max(400).optional(),
      gordura: z.number().min(1).max(80).optional(),
      massa_magra: z.number().min(10).max(300).optional(),
      cintura: z.number().min(30).max(250).optional(),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      if (a.peso == null && a.gordura == null && a.massa_magra == null && a.cintura == null) return erro('Diga pelo menos uma medida.')
      const r = await sb.rpc('registrar_medidas', {
        p_dia: diaEm(), p_peso: a.peso ?? null, p_gordura: a.gordura ?? null, p_massa: a.massa_magra ?? null, p_cintura: a.cintura ?? null,
      })
      falhou(r.error)
      return ok({ medidas_salvas: true, xp: r.data ?? 0 })
    },
  },

  ver_remedios: {
    titulo: 'Ver remédios',
    descricao: 'Lista os remédios ativos, os horários do dia com a situação de cada dose (pendente, tomada, pulada) e o estoque.',
    entrada: z.object({ dia: data.optional().describe('Padrão: hoje.') }),
    somenteLeitura: true,
    async rodar(sb: Cliente, a: { dia?: string }, eu: string): Promise<Resposta> {
      const dia = a.dia ?? diaEm()
      return ok({ dia, remedios: await remediosDoDia(sb, eu, dia) })
    },
  },

  marcar_dose: {
    titulo: 'Marcar dose de remédio',
    descricao:
      'Marca a dose de um horário: "tomei" (dá XP e baixa o estoque), "pular" (não vai tomar, sem pontos) ou ' +
      '"desfazer" (volta a pendente e devolve o estoque). Use o id e o horário de ver_remedios.',
    entrada: z.object({
      remedio_id: id,
      horario: hora,
      acao: z.enum(['tomei', 'pular', 'desfazer']),
      dia: data.optional().describe('Padrão: hoje. Não pode ser no futuro.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const dia = diaPassado(a.dia)
      if (!dia) return erro('Não dá para marcar dose no futuro.')
      const r = await sb.from('remedios').select('nome,horarios').eq('user_id', eu).eq('id', a.remedio_id).maybeSingle()
      falhou(r.error)
      if (!r.data) return erro('Remédio não encontrado.')
      const horarios = ((r.data.horarios ?? []) as string[]).map((h) => h.slice(0, 5))
      if (!horarios.includes(a.horario)) return erro(`Esse remédio não tem dose às ${a.horario}. Horários: ${horarios.join(', ') || 'nenhum'}.`)
      const ds = await sb.from('doses').select('id,pulada').eq('user_id', eu).eq('remedio_id', a.remedio_id).eq('dia', dia).eq('horario', a.horario).maybeSingle()
      falhou(ds.error)
      const atual = !ds.data ? 'pendente' : ds.data.pulada ? 'pulada' : 'tomada'
      const base = { remedio: r.data.nome, horario: a.horario, dia }
      if (a.acao === 'tomei') {
        if (atual === 'tomada') return ok({ ...base, situacao: 'tomada', ja_estava: true })
        falhou((await sb.rpc('alternar_dose', { p_remedio: a.remedio_id, p_dia: dia, p_horario: a.horario, p_forcar: true })).error)
        return ok({ ...base, situacao: 'tomada' })
      }
      if (a.acao === 'pular') {
        if (atual === 'pulada') return ok({ ...base, situacao: 'pulada', ja_estava: true })
        if (atual === 'tomada') return erro('Essa dose já está marcada como tomada. Use "desfazer" antes, se foi engano.')
        falhou((await sb.rpc('pular_dose', { p_remedio: a.remedio_id, p_dia: dia, p_horario: a.horario })).error)
        return ok({ ...base, situacao: 'pulada' })
      }
      if (atual === 'pendente') return ok({ ...base, situacao: 'pendente', ja_estava: true })
      // Tomada: a função do banco tira a dose e devolve o estoque. Pulada: só apaga o registro.
      falhou((atual === 'tomada'
        ? await sb.rpc('alternar_dose', { p_remedio: a.remedio_id, p_dia: dia, p_horario: a.horario, p_forcar: false })
        : await sb.from('doses').delete().eq('user_id', eu).eq('id', ds.data.id)).error)
      return ok({ ...base, situacao: 'pendente' })
    },
  },

  repor_estoque: {
    titulo: 'Repor estoque de remédio',
    descricao: 'Soma unidades ao estoque de um remédio (comprou mais).',
    entrada: z.object({ remedio_id: id, quantidade: z.number().int().min(1).max(1000) }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      falhou((await sb.rpc('repor_estoque', { p_remedio: a.remedio_id, p_qtd: a.quantidade })).error)
      const r = await sb.from('remedios').select('nome,estoque').eq('user_id', eu).eq('id', a.remedio_id).maybeSingle()
      falhou(r.error)
      return ok({ remedio: r.data?.nome, somou: a.quantidade, estoque: num(r.data?.estoque) })
    },
  },
} as const
