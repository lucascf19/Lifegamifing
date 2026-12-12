// Recompensas (v10): degraus da semana, recompensas do mês e bloco de ideias.
//
// - Semana (segunda a domingo): até 3 degraus de XP. O mesmo XP enche todos; resgatar um
//   não gasta XP dos outros.
// - Mês: até 4 recompensas. A 1ª sai com 1 "semana boa", a 2ª com 2, e assim por diante.
//   Semana boa = bateu o 1º degrau da semana. Ela conta no mês do dia em que o degrau foi
//   batido: o mês fecha no último dia dele, qualquer que seja o dia da semana.
// - Acabou a semana (ou o mês): nada renova sozinho. O app mostra como foi e pergunta se
//   renova as mesmas ou troca.
import { deIsoDia, inicioSemana, isoDia, somaDias } from './dates'
import type { MetaRecompensa, PeriodoRecompensa } from './types'

export const MAX_NIVEL: Record<PeriodoRecompensa, number> = { semana: 3, mes: 4 }
export const METAS_XP = [100, 200, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000]
/** Sugestões que aparecem no bloco de ideias (a pessoa pode usar, editar ou ignorar). */
export const SUGESTOES = [
  'Pedir uma pizza',
  'Um episódio extra da série',
  '1 hora de videogame sem culpa',
  'Um café especial na rua',
  'Comprar um livro',
  'Ir ao cinema',
  'Jantar fora',
  'Uma tarde livre, sem tarefas',
  'Comprar algo para um hobby',
  'Um passeio no parque',
  'Sobremesa favorita',
  'Massagem ou spa',
]

/** Primeiro dia (AAAA-MM-DD) do período que contém `dia`. */
export function inicioPeriodo(periodo: PeriodoRecompensa, dia: string): string {
  return periodo === 'semana' ? isoDia(inicioSemana(deIsoDia(dia))) : dia.slice(0, 8) + '01'
}

/** Último dia do período que começa em `inicio`. */
export function fimPeriodo(periodo: PeriodoRecompensa, inicio: string): string {
  if (periodo === 'semana') return isoDia(somaDias(deIsoDia(inicio), 6))
  const d = deIsoDia(inicio)
  return isoDia(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** Início do período anterior. */
export function periodoAnterior(periodo: PeriodoRecompensa, inicio: string): string {
  if (periodo === 'semana') return isoDia(somaDias(deIsoDia(inicio), -7))
  const d = deIsoDia(inicio)
  return isoDia(new Date(d.getFullYear(), d.getMonth() - 1, 1))
}

/** Início do próximo período. */
export function proximoPeriodo(periodo: PeriodoRecompensa, inicio: string): string {
  if (periodo === 'semana') return isoDia(somaDias(deIsoDia(inicio), 7))
  const d = deIsoDia(inicio)
  return isoDia(new Date(d.getFullYear(), d.getMonth() + 1, 1))
}

export function doPeriodo(metas: MetaRecompensa[], periodo: PeriodoRecompensa, inicio: string): MetaRecompensa[] {
  return metas.filter((m) => m.periodo === periodo && m.inicio === inicio).sort((a, b) => a.nivel - b.nivel)
}

/** XP de um dia para as recompensas. */
export type XpDoDia = (dia: string) => number

/** XP acumulado na semana que começa em `inicio`, até `ate` (inclusive). */
export function xpDaSemana(inicio: string, ate: string, xpDoDia: XpDoDia): number {
  const fim = fimPeriodo('semana', inicio)
  let s = 0
  for (let x = inicio; x <= fim && x <= ate; x = isoDia(somaDias(deIsoDia(x), 1))) s += xpDoDia(x)
  return s
}

/** Dia em que a semana bateu o 1º degrau (ou null). Só olha até `ate`. */
export function diaDaSemanaBoa(inicio: string, meta: number, ate: string, xpDoDia: XpDoDia): string | null {
  const fim = fimPeriodo('semana', inicio)
  let s = 0
  for (let x = inicio; x <= fim && x <= ate; x = isoDia(somaDias(deIsoDia(x), 1))) {
    s += xpDoDia(x)
    if (s >= meta) return x
  }
  return null
}

/**
 * Semanas boas do mês que começa em `mes`: semanas com 1º degrau definido e batido
 * num dia dentro desse mês. Olha só até `hoje`.
 */
export function semanasBoas(mes: string, metas: MetaRecompensa[], hoje: string, xpDoDia: XpDoDia): { semana: string; dia: string }[] {
  const fim = fimPeriodo('mes', mes)
  const ate = hoje < fim ? hoje : fim
  const out: { semana: string; dia: string }[] = []
  for (let s = inicioPeriodo('semana', mes); s <= ate; s = proximoPeriodo('semana', s)) {
    const primeiro = doPeriodo(metas, 'semana', s).find((m) => m.nivel === 1)
    if (!primeiro?.meta_xp) continue
    const dia = diaDaSemanaBoa(s, primeiro.meta_xp, ate, xpDoDia)
    if (dia && dia >= mes) out.push({ semana: s, dia })
  }
  return out
}

/** Progresso de uma meta: quanto tem, quanto precisa e se já pode resgatar. */
export function progresso(m: MetaRecompensa, xpSemana: number, nSemanasBoas: number) {
  const tem = m.periodo === 'semana' ? xpSemana : nSemanasBoas
  const precisa = m.periodo === 'semana' ? (m.meta_xp ?? 0) : m.nivel
  return { tem: Math.min(tem, precisa), precisa, conseguiu: tem >= precisa }
}

/**
 * Período que acabou e ainda não teve resposta: o anterior tinha recompensas e o atual
 * está vazio. É aí que o app pergunta "Renovar ou trocar?".
 */
export function precisaRenovar(metas: MetaRecompensa[], periodo: PeriodoRecompensa, atual: string): string | null {
  if (doPeriodo(metas, periodo, atual).length) return null
  const ant = periodoAnterior(periodo, atual)
  return doPeriodo(metas, periodo, ant).length ? ant : null
}

/** Confere os degraus antes de salvar. Devolve o erro ou null. */
export function validarDegraus(linhas: { titulo: string; meta_xp: number | null }[], periodo: PeriodoRecompensa): string | null {
  const cheias = linhas.filter((l) => l.titulo.trim())
  if (!cheias.length) return 'Escreva pelo menos uma recompensa.'
  if (linhas.slice(0, cheias.length).some((l) => !l.titulo.trim())) return 'Preencha na ordem, de cima para baixo.'
  if (cheias.length > MAX_NIVEL[periodo]) return `No máximo ${MAX_NIVEL[periodo]}.`
  if (periodo === 'semana') {
    for (let i = 1; i < cheias.length; i++) {
      if ((cheias[i].meta_xp ?? 0) <= (cheias[i - 1].meta_xp ?? 0)) return 'Cada degrau precisa de mais XP que o anterior.'
    }
  }
  return null
}

export const NOME_NIVEL_MES = (n: number) => (n === 1 ? '1 semana boa' : `${n} semanas boas`)
