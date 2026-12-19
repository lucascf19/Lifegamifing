// Modo RPG (motor v6), etapa 2: refeição não registrada tira XP e HP (docs/motor-v6.md).
//
// Enquanto não há registro, depois do horário + tolerância o dano cresce: até 1h −5, de 1h a 2h −10, mais de 2h −15 (teto).
// "Não vou comer" informado: dano mínimo só (−5), e não cresce mais.
// Ao marcar depois do limite, a pessoa diz quando comeu (decisão do usuário, 19/12):
//  - no horário (só marcou depois): nada de dano;
//  - atrasado de verdade: o dano some, a recarga é normal e o XP da refeição cai 10% a cada hora depois do limite.
// Funções puras: nada é gravado; tudo sai dos registros + horário + "agora".
import type { GanhoPronto } from './motor'

/** Antes deste dia não há cobrança (o recurso começou a valer aqui). */
export const REFEICOES_DESDE = '2026-12-19'
export const TOLERANCIA_REFEICAO_MIN = 60
/** Dano de cada degrau (XP e HP). */
export const DANO_REFEICAO = 5
/** Quantos degraus no máximo (3 × 5 = 15). */
export const DEGRAUS_REFEICAO = 3
/** Comer atrasado: o XP da refeição cai isto a cada hora depois do limite. */
export const QUEDA_XP_POR_HORA = 0.1

export const NOMES_REFEICAO: Record<string, string> = { cafe: 'Café da manhã', almoco: 'Almoço', jantar: 'Jantar' }

export interface EntradaRefeicao {
  dia: string
  item: string
  /** 'HH:MM' do horário da refeição. */
  horario: string
  /** Quando comeu, segundo a pessoa (null = não foi registrada). */
  comidaEm: Date | null
  /** XP que a refeição dá (para o desconto do atraso). */
  xpBase?: number
  /** Quando a pessoa avisou "não vou comer" (null = não avisou). */
  puladaEm: Date | null
  agora: Date
  /** Dia de escudo: a refeição não tira XP (a energia continua real). */
  escudo?: boolean
}

/** Momento em que começa o dano (horário + tolerância). */
export function limiteRefeicao(dia: string, horario: string): Date {
  const [y, m, d] = dia.split('-').map(Number)
  const [h, mi] = horario.split(':').map(Number)
  return new Date(y, m - 1, d, h, (mi || 0) + TOLERANCIA_REFEICAO_MIN)
}

/** Lançamentos de dano (e devolução) de uma refeição num dia. */
export function danosRefeicao(e: EntradaRefeicao): GanhoPronto[] {
  if (e.dia < REFEICOES_DESDE) return []
  const nome = NOMES_REFEICAO[e.item] ?? 'Refeição'
  const limite = limiteRefeicao(e.dia, e.horario)
  const xp = (v: number) => (e.escudo ? 0 : v)
  const out: GanhoPronto[] = []
  // Comeu (e já passou desse momento): sem dano; se foi depois do limite, só o XP diminui.
  if (e.comidaEm && e.comidaEm <= e.agora && (!e.puladaEm || e.comidaEm < e.puladaEm)) {
    if (e.comidaEm > limite) {
      const horas = Math.ceil((e.comidaEm.getTime() - limite.getTime()) / 3600_000)
      const base = e.xpBase ?? 5
      const menos = Math.round(base * Math.min(1, horas * QUEDA_XP_POR_HORA))
      if (menos > 0)
        out.push({ id: `refeicao:${e.item}:${e.dia}:atraso`, dia: e.dia, quando: e.comidaEm, hp: 0, mp: 0, xp: xp(-menos),
          titulo: `🍽 ${nome} ${horas}h atrasado: −${horas * 10 >= 100 ? 100 : horas * 10}% do XP` })
    }
    return out
  }
  // Ainda sem registro (ou avisou que não vai comer): o dano cresce até avisar ou até agora.
  const marcos = [e.puladaEm, e.agora].filter((x): x is Date => !!x)
  const corte = new Date(Math.min(...marcos.map((x) => x.getTime())))
  for (let k = 0; k < DEGRAUS_REFEICAO; k++) {
    const t = new Date(limite.getTime() + k * 3600_000)
    if (t >= corte) break
    out.push({
      id: `refeicao:${e.item}:${e.dia}:${k}`, dia: e.dia, quando: t, hp: -DANO_REFEICAO, mp: 0, xp: xp(-DANO_REFEICAO),
      titulo: k === 0 ? `🍽 ${nome} não registrado` : `🍽 ${nome}: ainda sem registro`,
    })
  }
  if (e.puladaEm && e.puladaEm <= e.agora && out.length === 0) {
    out.push({ id: `refeicao:${e.item}:${e.dia}:pulada`, dia: e.dia, quando: e.puladaEm, hp: -DANO_REFEICAO, mp: 0, xp: xp(-DANO_REFEICAO),
      titulo: `🍽 ${nome}: avisou que não vai comer` })
  }
  return out
}
