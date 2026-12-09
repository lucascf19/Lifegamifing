import type { Conclusao, Missao } from './types'
import { isoDia, somaDias, deIsoDia } from './dates'

// ===== Regras do jogo (as mesmas da função alternar_missao no banco) =====

export const XP_POR_DIFICULDADE = { 1: 10, 2: 25, 3: 50 } as const
export const ENERGIA_POR_DIFICULDADE = { 1: 10, 2: 15, 3: 25 } as const
export const XP_COMPROMISSO = 10
export const MP_COMPROMISSO = 5

/** HP/MP começam o dia nesse valor e sobem com o que você faz. */
export const ENERGIA_BASE = 40
export const ENERGIA_MAX = 100

/** Bônus de XP depois de concluir uma Jornada. */
export const BUFF_MULT = 1.25
export const BUFF_HORAS = 24

export const DIFICULDADE_NOME = { 1: 'Fácil', 2: 'Média', 3: 'Difícil' } as const

/** XP necessário para passar do nível n para o n+1. */
export function xpParaProximo(nivel: number): number {
  return 100 + (nivel - 1) * 50
}

export function nivelDe(xpTotal: number) {
  let nivel = 1
  let resto = xpTotal
  while (resto >= xpParaProximo(nivel)) {
    resto -= xpParaProximo(nivel)
    nivel++
  }
  return { nivel, xpNoNivel: resto, xpNecessario: xpParaProximo(nivel) }
}

export function energiaHoje(conclusoes: Conclusao[], hoje = isoDia()) {
  let hp = ENERGIA_BASE
  let mp = ENERGIA_BASE
  for (const c of conclusoes) {
    if (c.dia !== hoje) continue
    hp += c.hp
    mp += c.mp
  }
  return { hp: Math.min(hp, ENERGIA_MAX), mp: Math.min(mp, ENERGIA_MAX) }
}

export function humor(hp: number, mp: number): { emoji: string; frase: string } {
  const m = (hp + mp) / 2
  if (m >= 90) return { emoji: '🤩', frase: 'está no auge!' }
  if (m >= 70) return { emoji: '😄', frase: 'está cheio de energia.' }
  if (m >= 50) return { emoji: '🙂', frase: 'está indo bem.' }
  return { emoji: '😪', frase: 'precisa de uma missão leve.' }
}

/** Dias seguidos (até hoje, ou até ontem se hoje ainda não teve nada) com pelo menos 1 conclusão. */
export function sequencia(conclusoes: Conclusao[], hoje = new Date()): number {
  const dias = new Set(conclusoes.map((c) => c.dia))
  let d = dias.has(isoDia(hoje)) ? hoje : somaDias(hoje, -1)
  let n = 0
  while (dias.has(isoDia(d))) {
    n++
    d = somaDias(d, -1)
  }
  return n
}

export function buffAtivo(missoes: Missao[], agora = new Date()): Date | null {
  let fim: Date | null = null
  for (const m of missoes) {
    if (m.tipo !== 'jornada' || !m.concluida_em) continue
    const f = new Date(new Date(m.concluida_em).getTime() + BUFF_HORAS * 3600_000)
    if (f > agora && (!fim || f > fim)) fim = f
  }
  return fim
}

export function rotinaDoDia(m: Missao, dia: string): boolean {
  if (m.tipo !== 'rotina' || m.arquivada) return false
  if (!m.dias || m.dias.length === 0) return true
  return m.dias.includes(deIsoDia(dia).getDay())
}

export const CLASSES = [
  { id: 'guerreiro', nome: 'Guerreiro', desc: 'Força e corpo em dia.' },
  { id: 'mago', nome: 'Mago', desc: 'Foco e mente afiada.' },
  { id: 'explorador', nome: 'Explorador', desc: 'Equilíbrio entre corpo e mente.' },
] as const
