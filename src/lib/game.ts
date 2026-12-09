import type { Config, Humor, Missao, Ponto, RotinaFixa, Sentimento, Tarefa } from './types'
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

export function energiaHoje(conclusoes: Ponto[], hoje = isoDia()) {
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
export function sequencia(conclusoes: Ponto[], hoje = new Date(), escudos: string[] = []): number {
  const dias = new Set(conclusoes.map((c) => c.dia))
  const prot = new Set(escudos)
  // Dia com Escudo de Recuperação não conta, mas também não quebra a sequência.
  let d = dias.has(isoDia(hoje)) ? hoje : somaDias(hoje, -1)
  let n = 0
  for (let guarda = 0; guarda < 400; guarda++) {
    const iso = isoDia(d)
    if (dias.has(iso)) n++
    else if (!prot.has(iso)) break
    d = somaDias(d, -1)
  }
  return n
}

export function buffAtivo(tarefas: Tarefa[], agora = new Date()): Date | null {
  let fim: Date | null = null
  for (const m of tarefas) {
    if (m.prazo !== 'longo' || !m.concluida_em) continue
    const f = new Date(new Date(m.concluida_em).getTime() + BUFF_HORAS * 3600_000)
    if (f > agora && (!fim || f > fim)) fim = f
  }
  return fim
}

/** A rotina cai nesse dia pela regra (dias da semana), sem olhar exceções. */
function rotinaPelaRegra(m: Missao, dia: string): boolean {
  if (m.tipo !== 'rotina' || m.arquivada) return false
  if (!m.dias || m.dias.length === 0) return true
  return m.dias.includes(deIsoDia(dia).getDay())
}

/** A rotina aparece nesse dia? Considera "não vou hoje" e "mudar só esta vez". */
export function rotinaDoDia(m: Missao, dia: string): boolean {
  if (m.tipo !== 'rotina' || m.arquivada) return false
  const ex = m.excecoes ?? []
  if (ex.some((e) => e.novo_dia === dia && e.dia !== dia)) return true   // movida para cá
  if (ex.some((e) => e.dia === dia && e.novo_dia !== dia)) return false  // pulada ou movida daqui
  return rotinaPelaRegra(m, dia)
}

/** Horário da rotina nesse dia (pode ter sido mudado só desta vez). */
export function horarioNoDia(m: Missao, dia: string): string | null {
  const e = (m.excecoes ?? []).find((x) => x.novo_dia === dia)
  return e?.novo_horario ?? m.horario
}

/** Exceção que mexe nesse dia (para mostrar "desfazer"). */
export function excecaoDoDia(m: Missao, dia: string) {
  return (m.excecoes ?? []).find((x) => x.dia === dia || x.novo_dia === dia) ?? null
}

export const CLASSES = [
  { id: 'hiperfocado', nome: 'O Hiperfocado', desc: '+20% de XP no Foco (pomodoro).' },
  { id: 'caos', nome: 'Explorador do Caos', desc: '15% de chance de XP em dobro nas rotinas.' },
  { id: 'sentinela', nome: 'Sentinela da Ordem', desc: 'Cristais em dobro com 3+ dias de sequência.' },
  { id: 'arquiteto', nome: 'O Arquiteto de Fluxos', desc: 'Equilíbrio: +10% XP no Foco e +1 cristal em dia completo.' },
] as const

// ===== Rotinas fixas =====

export const ROTINAS: { id: RotinaFixa; icone: string; nome: string }[] = [
  { id: 'agua', icone: '💧', nome: 'Água' },
  { id: 'refeicao', icone: '🍽', nome: 'Refeições' },
  { id: 'remedios', icone: '💊', nome: 'Remédios' },
  { id: 'movimento', icone: '🏃', nome: 'Movimento' },
  { id: 'casa', icone: '🧹', nome: 'Organizar a casa' },
  { id: 'sono', icone: '🌙', nome: 'Sono' },
  { id: 'higiene', icone: '🪥', nome: 'Higiene' },
  { id: 'foco', icone: '🎯', nome: 'Foco' },
]

export const REFEICOES = [
  { id: 'cafe', nome: 'Café da manhã' },
  { id: 'almoco', nome: 'Almoço' },
  { id: 'jantar', nome: 'Jantar' },
] as const

export const HIGIENE = [
  { id: 'banho', nome: 'Banho' },
  { id: 'dentes_manha', nome: 'Dentes (manhã)' },
  { id: 'dentes_noite', nome: 'Dentes (noite)' },
] as const

export const META_MOVIMENTO = 30
export const META_CASA = 10
export const POMODORO = 25
export const PAUSA = 5

export function cfg(c: Config | undefined) {
  return {
    desligadas: c?.desligadas ?? [],
    refeicoes: c?.refeicoes ?? { cafe: '08:00', almoco: '12:30', jantar: '19:30' },
    lembrar_refeicoes: c?.lembrar_refeicoes ?? true,
    dormir: c?.dormir ?? '23:00',
    lembrar_dormir: c?.lembrar_dormir ?? true,
    meta_sono_h: c?.meta_sono_h ?? 8,
    meta_foco_min: c?.meta_foco_min ?? 50,
    copo_ml: c?.copo_ml ?? 250,
    adiar_para: c?.adiar_para ?? 'amanha',
  }
}

export const ligada = (c: Config | undefined, r: RotinaFixa) => !cfg(c).desligadas.includes(r)

// ===== Humor =====

export const SENTIMENTOS: { id: Sentimento; emoji: string; nome: string; cor: string }[] = [
  { id: 'feliz', emoji: '😄', nome: 'Feliz', cor: '#ffd400' },
  { id: 'calmo', emoji: '😌', nome: 'Calmo', cor: '#7ed6a5' },
  { id: 'focado', emoji: '🎯', nome: 'Focado', cor: '#4fc3f7' },
  { id: 'neutro', emoji: '😐', nome: 'Neutro', cor: '#bdbdbd' },
  { id: 'cansado', emoji: '😴', nome: 'Cansado', cor: '#b39ddb' },
  { id: 'ansioso', emoji: '😰', nome: 'Ansioso', cor: '#ffab91' },
  { id: 'triste', emoji: '😢', nome: 'Triste', cor: '#90a4ae' },
  { id: 'irritado', emoji: '😠', nome: 'Irritado', cor: '#ef5350' },
]

export const sentimento = (id: string) => SENTIMENTOS.find((s) => s.id === id) ?? SENTIMENTOS[3]

export function contagemHumor(humores: Humor[], desde: string) {
  const n = new Map<Sentimento, number>()
  for (const h of humores) if (h.dia >= desde) n.set(h.sentimento, (n.get(h.sentimento) ?? 0) + 1)
  return SENTIMENTOS.map((s) => ({ ...s, n: n.get(s.id) ?? 0 })).sort((a, b) => b.n - a.n)
}

// ===== Cristais 💎 =====
// 1 cristal por "dia completo" (meta de água + todos os remédios + 4 ou mais rotinas feitas).
// Sentinela: em dobro quando a sequência chegou a 3+ dias. Arquiteto: +1 por dia completo.

export function cristais(diasCompletos: string[], classe: string, diasComPontos: Set<string>) {
  let total = 0
  for (const dia of diasCompletos) {
    let c = 1
    if (classe === 'arquiteto') c += 1
    if (classe === 'sentinela') {
      let seq = 0
      let d = somaDias(deIsoDia(dia), -1)
      while (seq < 3 && diasComPontos.has(isoDia(d))) { seq++; d = somaDias(d, -1) }
      if (seq >= 2) c *= 2
    }
    total += c
  }
  return total
}
