import type { Compromisso, Conclusao, Conta, ContaMes, Dose, Lembrete, Missao, Remedio, Tarefa } from './types'
import { deIsoDia, hora, isoDia, somaDias } from './dates'
import { itensDoDia, lembretesDoDia, tarefasDoDia } from './agenda'
import { horarioNoDia, rotinaDoDia } from './game'
import { contasDoDia, contasNoDia, reais, vencimento } from './financeiro'

/** v17: o que o link só-leitura mostra. Fica salvo no próprio link (agenda_links.opcoes). */
export interface OpcoesLink {
  eventos: boolean
  habitos: boolean
  tarefas: boolean
  lembretes: boolean
  remedios: boolean
  contas: boolean
  /** além de hoje, mostra amanhã */
  amanha: boolean
}

/** Padrão de um link novo. Link antigo (antes da v17) vem do banco só com eventos. */
export const OPCOES_PADRAO: OpcoesLink = { eventos: true, habitos: true, tarefas: true, lembretes: true, remedios: false, contas: false, amanha: false }

export const ROTULOS_OPCOES: [keyof OpcoesLink, string][] = [
  ['eventos', '📅 Eventos'],
  ['habitos', '⚔ Hábitos'],
  ['tarefas', '📜 Tarefas do dia'],
  ['lembretes', '🔔 Lembretes'],
  ['remedios', '💊 Remédios'],
  ['contas', '💸 Contas a pagar'],
  ['amanha', '➕ Incluir amanhã'],
]

export function opcoesDoLink(o: Partial<OpcoesLink> | null | undefined): OpcoesLink {
  return { ...OPCOES_PADRAO, ...(o ?? { eventos: true, habitos: false, tarefas: false, lembretes: false }) }
}

export type TipoFoto = 'evento' | 'habito' | 'tarefa' | 'lembrete' | 'remedio' | 'conta'
export interface ItemFoto {
  tipo: TipoFoto
  titulo: string
  /** "HH:MM" ou null (o dia todo / sem hora) */
  hora: string | null
  ate: string | null
  detalhe: string | null
  feito: boolean
}
export interface DiaFoto { dia: string; itens: ItemFoto[] }
/** O "print do dia" que o app salva no link e a página pública mostra. */
export interface FotoDia { gerada_em: string; dias: DiaFoto[] }

export interface DadosFoto {
  compromissos: Compromisso[]
  missoes: Missao[]
  conclusoes: Conclusao[]
  tarefas: Tarefa[]
  lembretes: Lembrete[]
  remedios: Remedio[]
  doses: Pick<Dose, 'remedio_id' | 'dia' | 'horario' | 'pulada'>[]
  contas: Conta[]
  contaMeses: ContaMes[]
}

const ICONE: Record<TipoFoto, number> = { conta: 0, lembrete: 1, evento: 2, habito: 2, tarefa: 2, remedio: 2 }
/** Contas e lembretes sem hora no topo, depois o que tem hora, e por fim o que é "do dia" sem hora. */
const chave = (i: ItemFoto) => (i.hora ? `2${i.hora}` : ICONE[i.tipo] < 2 ? `${ICONE[i.tipo]}` : '3')

/** Monta o print de hoje (e de amanhã, se marcado), só com o que as opções deixam sair.
 *  `userId` filtra para ficar só o que é seu (lembretes do parceiro não vão para o link). */
export function montarFotoDia(dados: DadosFoto, opcoes: OpcoesLink, esconderTitulos: boolean, userId: string, agora = new Date()): FotoDia {
  const hoje = isoDia(agora)
  const dias = opcoes.amanha ? [hoje, isoDia(somaDias(deIsoDia(hoje), 1))] : [hoje]
  return {
    gerada_em: agora.toISOString(),
    dias: dias.map((dia) => ({ dia, itens: itensDaFoto(dados, opcoes, esconderTitulos, userId, dia, dia === hoje) })),
  }
}

function itensDaFoto(dados: DadosFoto, o: OpcoesLink, esconder: boolean, userId: string, dia: string, ehHoje: boolean): ItemFoto[] {
  const out: ItemFoto[] = []
  const meus = <T extends { user_id: string }>(xs: T[]) => xs.filter((x) => x.user_id === userId)

  const comHora = itensDoDia(dia,
    o.habitos ? dados.missoes : [], o.eventos ? meus(dados.compromissos) : [], dados.conclusoes,
    o.tarefas ? dados.tarefas : [], o.remedios ? dados.remedios : [], dados.doses)
  for (const i of comHora) {
    if (i.tipo === 'compromisso') {
      out.push({ tipo: 'evento', titulo: esconder ? 'Ocupado' : i.titulo, hora: hora(i.inicio), ate: hora(i.fim),
        detalhe: esconder ? null : i.comp.local || null, feito: i.feito })
    } else if (i.tipo === 'missao') {
      out.push({ tipo: 'habito', titulo: i.titulo, hora: hora(i.inicio), ate: null, detalhe: null, feito: i.feito })
    } else if (i.tipo === 'tarefa') {
      out.push({ tipo: 'tarefa', titulo: i.titulo, hora: hora(i.inicio), ate: i.fim > i.inicio ? hora(i.fim) : null, detalhe: null, feito: i.feito })
    } else {
      out.push({ tipo: 'remedio', titulo: i.titulo, hora: hora(i.inicio), ate: null, detalhe: i.remedio.dose, feito: i.feito })
    }
  }
  if (o.tarefas) {
    for (const t of tarefasDoDia(dia, dados.tarefas))
      out.push({ tipo: 'tarefa', titulo: t.titulo, hora: null, ate: null, detalhe: null, feito: !!t.concluida_em })
  }
  if (o.habitos) {
    const feitos = new Set(dados.conclusoes.filter((c) => c.dia === dia && c.missao_id).map((c) => c.missao_id))
    for (const m of dados.missoes) {
      if (!rotinaDoDia(m, dia) || horarioNoDia(m, dia)) continue
      out.push({ tipo: 'habito', titulo: m.titulo, hora: null, ate: null, detalhe: null, feito: feitos.has(m.id) })
    }
  }
  if (o.lembretes) {
    for (const l of lembretesDoDia(dia, meus(dados.lembretes)))
      out.push({ tipo: 'lembrete', titulo: l.titulo, hora: l.hora ? l.hora.slice(0, 5) : null, ate: null, detalhe: null, feito: false })
  }
  if (o.contas) {
    // Hoje: igual ao Início (atrasadas + as que vencem hoje). Amanhã: só as que vencem nele.
    const meses = ehHoje ? contasDoDia(dados.contaMeses, dia) : contasNoDia(dados.contaMeses, dia).filter((m) => !m.pago_em)
    for (const m of meses) {
      const conta = dados.contas.find((c) => c.id === m.conta_id)
      const valor = m.valor ?? conta?.valor_padrao ?? null
      const atrasada = vencimento(m) < dia
      out.push({ tipo: 'conta', titulo: conta?.nome ?? 'Conta', hora: null, ate: null,
        detalhe: [valor != null ? reais(valor) : null, atrasada ? `atrasada (venceu ${vencimento(m).slice(8, 10)}/${vencimento(m).slice(5, 7)})` : null].filter(Boolean).join(' · ') || null,
        feito: false })
    }
  }
  return out.map((x, n) => ({ x, n })).sort((a, b) => chave(a.x).localeCompare(chave(b.x)) || a.n - b.n).map(({ x }) => x)
}

/** Igual sem olhar a hora em que foi gerada (para não regravar à toa). */
export function mesmaFoto(a: FotoDia | null, b: FotoDia | null): boolean {
  return JSON.stringify(a?.dias ?? null) === JSON.stringify(b?.dias ?? null)
}
