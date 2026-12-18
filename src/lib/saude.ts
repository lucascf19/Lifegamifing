// Modo RPG (motor v6), etapa 6: Health Connect. Funções puras (testes em saude.test.ts); docs/motor-v6.md §10.
// Decisões do usuário: passos gastam HP e bater a meta dá XP; cada treino vira um item Físico feito
// (gasta HP pela duração e dá XP); o sono só preenche os horários do check-in (a sensação é da pessoa).
import type { GanhoPronto } from './motor'
import { XP_POR_PESO } from './motor'
import type { Config } from './types'
import { deIsoDia, somaDias } from './dates'

export interface Exercicio { id: string; tipo: string; inicio: string; fim: string; min: number; fonte?: string | null }

export interface SaudeDia {
  dia: string
  passos: number | null
  sono_inicio: string | null
  sono_fim: string | null
  sono_min: number | null
  exercicios: Exercicio[]
  sincronizado_em: string
}

/** Passos que não gastam nada. */
export const PASSOS_LIVRES = 6000
/** Acima dos livres: a cada FAIXA_PASSOS, HP_POR_FAIXA de HP. */
export const FAIXA_PASSOS = 2000
export const HP_POR_FAIXA = 2
export const HP_PASSOS_MAX = 20
export const META_PASSOS_PADRAO = 8000
export const XP_META_PASSOS = 10
/** Treino: HP gasto a cada 30 min (ajustável pelo aprendizado, em config.recarga.treino). */
export const TREINO_HP_POR_30 = 10
export const XP_TREINO = XP_POR_PESO[2]

export const metaPassos = (c: Config | undefined) => c?.saude?.meta_passos ?? META_PASSOS_PADRAO
export const treinoPor30 = (c: Config | undefined) => c?.recarga?.treino ?? TREINO_HP_POR_30

export function hpDosPassos(passos: number | null | undefined): number {
  if (!passos || passos <= PASSOS_LIVRES) return 0
  return Math.min(HP_PASSOS_MAX, Math.floor((passos - PASSOS_LIVRES) / FAIXA_PASSOS) * HP_POR_FAIXA)
}

export function hpDoTreino(min: number, por30: number): number {
  if (min <= 0) return 0
  return Math.max(1, Math.round((min / 30) * por30))
}

const NOMES: Record<string, string> = {
  strengthTraining: 'Musculação', traditionalStrengthTraining: 'Musculação', functionalStrengthTraining: 'Treino funcional',
  weightlifting: 'Musculação', calisthenics: 'Calistenia', running: 'Corrida', runningTreadmill: 'Esteira', walking: 'Caminhada',
  hiking: 'Trilha', cycling: 'Bicicleta', bikingStationary: 'Bicicleta ergométrica', yoga: 'Yoga', pilates: 'Pilates',
  swimming: 'Natação', swimmingPool: 'Natação', dance: 'Dança', dancing: 'Dança', highIntensityIntervalTraining: 'HIIT',
  stretching: 'Alongamento', soccer: 'Futebol', martialArts: 'Luta',
}
export const nomeTreino = (tipo: string) => NOMES[tipo] ?? 'Treino'

/**
 * O mesmo treino pode vir de dois apps (ex.: Gym Day e o relógio). Se dois se sobrepõem em mais da metade
 * do menor, fica o mais longo.
 */
export function semRepetidos(xs: readonly Exercicio[]): Exercicio[] {
  const ord = [...xs].sort((a, b) => a.inicio.localeCompare(b.inicio))
  const out: Exercicio[] = []
  for (const e of ord) {
    const i = out.findIndex((k) => {
      const ini = Math.max(+new Date(k.inicio), +new Date(e.inicio))
      const fim = Math.min(+new Date(k.fim), +new Date(e.fim))
      const menor = Math.min(+new Date(k.fim) - +new Date(k.inicio), +new Date(e.fim) - +new Date(e.inicio))
      return menor > 0 && fim - ini > menor / 2
    })
    if (i < 0) out.push(e)
    else if (e.min > out[i].min) out[i] = e
  }
  return out
}

/** Fim do dia (23:59) ou agora, o que vier antes: quando os passos entram no extrato. */
function fimDoDia(dia: string, agora: Date): Date {
  const f = new Date(+somaDias(deIsoDia(dia), 1) - 60_000)
  return f < agora ? f : agora
}

/** Ganhos do Health Connect de `de` até hoje: passos (HP e meta) e treinos. */
export function ganhosSaude(dias: readonly SaudeDia[], de: string, c: Config | undefined, agora = new Date()): GanhoPronto[] {
  if (!c?.saude?.ligado) return []
  const meta = metaPassos(c)
  const por30 = treinoPor30(c)
  const out: GanhoPronto[] = []
  for (const s of dias) {
    if (s.dia < de) continue
    const quando = fimDoDia(s.dia, agora)
    const hp = hpDosPassos(s.passos)
    const bateu = (s.passos ?? 0) >= meta
    if (hp || bateu)
      out.push({ id: `saude:passos:${s.dia}`, titulo: `👟 ${(s.passos ?? 0).toLocaleString('pt-BR')} passos${bateu ? ' (meta batida!)' : ''}`,
        quando, dia: s.dia, xp: bateu ? XP_META_PASSOS : 0, hp: -hp, mp: 0 })
    for (const e of semRepetidos(s.exercicios ?? [])) {
      out.push({ id: `saude:treino:${e.id}`, titulo: `🏋 ${nomeTreino(e.tipo)} · ${e.min} min`, quando: new Date(e.fim), dia: s.dia,
        xp: XP_TREINO, hp: -hpDoTreino(e.min, por30), mp: 0 })
    }
  }
  return out
}

/** Treinos de um dia, sem repetidos (para o resumo da noite e o extrato). */
export const treinosDoDia = (dias: readonly SaudeDia[], dia: string) => semRepetidos(dias.find((s) => s.dia === dia)?.exercicios ?? [])

// ---------- Sono: escolhe a noite que terminou neste dia ----------
export interface SessaoSono { inicio: string; fim: string; min: number }

/**
 * Entre as sessões (podem vir do relógio e do Google Fit), a noite principal do dia `dia` é a mais longa que
 * terminou entre 0h e 16h desse dia. Cochilos à tarde ficam de fora.
 */
export function noitePrincipal(sessoes: readonly SessaoSono[], dia: string): SessaoSono | null {
  const ini = +deIsoDia(dia)
  const lim = ini + 16 * 3600_000
  const cands = sessoes.filter((s) => +new Date(s.fim) >= ini && +new Date(s.fim) <= lim && s.min > 0)
  return cands.sort((a, b) => b.min - a.min)[0] ?? null
}
