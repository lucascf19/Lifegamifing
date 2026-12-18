// ===== v6: check-in do sono, dívida de sono e começo do dia =====
// Funções puras (testes em sono.test.ts). Regras em docs/motor-v6.md, seção 5.

/** 0 Péssimo · 1 Ruim · 2 Ok · 3 Bom · 4 Ótimo */
export type Qualidade = 0 | 1 | 2 | 3 | 4

export const QUALIDADES: { id: Qualidade; nome: string; emoji: string; energia: number }[] = [
  { id: 0, nome: 'Péssimo', emoji: '😫', energia: 50 },
  { id: 1, nome: 'Ruim', emoji: '😕', energia: 62 },
  { id: 2, nome: 'Ok', emoji: '😐', energia: 75 },
  { id: 3, nome: 'Bom', emoji: '🙂', energia: 88 },
  { id: 4, nome: 'Ótimo', emoji: '😄', energia: 100 },
]

/** Cada ponto de dívida tira isso de HP e de MP no começo do dia. */
export const DIVIDA_POR_NOITE = 5
export const DIVIDA_MAX = 4
/** "Acordei com o corpo/cabeça cansada" tira isso só daquela barra. */
export const CANSACO_ACORDAR = 15
/** Ninguém começa o dia abaixo disso. */
export const PISO_INICIO = 30
/** Sem check-in: começa como "Ok". */
export const INICIO_SEM_CHECKIN = 75

export interface Noite {
  /** Dia em que a pessoa ACORDOU (YYYY-MM-DD). */
  dia: string
  qualidade: Qualidade | null
  minutos: number | null
  corpo_cansado?: boolean
  cabeca_cansada?: boolean
}

export type TipoNoite = 'ruim' | 'ok' | 'boa'

/**
 * Ruim: barra em Ruim/Péssimo OU mais de 1 h abaixo da meta.
 * Boa: barra em Bom/Ótimo E no máximo 30 min abaixo da meta.
 * Sem qualidade (registro antigo), vale só pelas horas.
 */
export function tipoNoite(n: Noite, metaH: number): TipoNoite {
  const meta = metaH * 60
  const falta = n.minutos == null ? null : meta - n.minutos
  if ((n.qualidade != null && n.qualidade <= 1) || (falta != null && falta > 60)) return 'ruim'
  const horasOk = falta == null || falta <= 30
  if (n.qualidade == null) return falta != null && horasOk ? 'boa' : 'ok'
  return n.qualidade >= 3 && horasOk ? 'boa' : 'ok'
}

/**
 * Dívida de sono ANTES de `hoje`: noite ruim soma 1, boa tira 1, ok não muda (0 a 4).
 * Noites sem registro não mudam nada. A noite de hoje entra pela própria barra, não pela dívida.
 */
export function dividaDeSono(noites: readonly Noite[], hoje: string, metaH: number): number {
  let d = 0
  const ordem = [...noites].filter((n) => n.dia < hoje).sort((a, b) => a.dia.localeCompare(b.dia))
  for (const n of ordem) {
    const t = tipoNoite(n, metaH)
    if (t === 'ruim') d = Math.min(DIVIDA_MAX, d + 1)
    else if (t === 'boa') d = Math.max(0, d - 1)
  }
  return d
}

export interface InicioDia {
  hp: number
  mp: number
  /** Valor da barra do sono (ou o padrão sem check-in). */
  base: number
  divida: number
  checkin: boolean
}

/** HP/MP do começo do dia: barra do sono − dívida − cansaço ao acordar, com piso. */
export function inicioDoDia(noites: readonly Noite[], hoje: string, metaH: number): InicioDia {
  const n = noites.find((x) => x.dia === hoje && x.qualidade != null) ?? null
  const divida = dividaDeSono(noites, hoje, metaH)
  const base = n ? QUALIDADES[n.qualidade!].energia : INICIO_SEM_CHECKIN
  const menos = divida * DIVIDA_POR_NOITE
  const hp = Math.max(PISO_INICIO, base - menos - (n?.corpo_cansado ? CANSACO_ACORDAR : 0))
  const mp = Math.max(PISO_INICIO, base - menos - (n?.cabeca_cansada ? CANSACO_ACORDAR : 0))
  return { hp, mp, base, divida, checkin: !!n }
}

// ===== Emoção do personagem (só barras e sono; o humor registrado não entra) =====

export type Emocao = 'radiante' | 'bem' | 'corpo' | 'cabeca' | 'exausto' | 'sono'

export const EMOCOES: Record<Emocao, { emoji: string; frase: string }> = {
  radiante: { emoji: '🤩', frase: 'está com tudo!' },
  bem: { emoji: '🙂', frase: 'está indo bem.' },
  corpo: { emoji: '😓', frase: 'está com o corpo cansado. Pausa, água ou comida ajudam.' },
  cabeca: { emoji: '😵‍💫', frase: 'está com a cabeça cansada. Prefira coisas leves.' },
  exausto: { emoji: '😴', frase: 'está exausto. Descansar também é missão.' },
  sono: { emoji: '🥱', frase: 'está com sono acumulado. Hoje à noite, cama cedo.' },
}

export function emocao(hp: number, mp: number, divida: number, hora: number): Emocao {
  if (hp < 25 && mp < 25) return 'exausto'
  if (hp < 40 || mp < 40) return hp <= mp ? 'corpo' : 'cabeca'
  if (divida >= 2 && hora < 12) return 'sono'
  if (hp >= 70 && mp >= 70) return 'radiante'
  return 'bem'
}
