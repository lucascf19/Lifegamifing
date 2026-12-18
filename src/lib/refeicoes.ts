// Modo RPG (motor v6), etapa 2: refeição não registrada tira XP e HP (docs/motor-v6.md).
//
// Depois do horário + tolerância, o dano cresce: até 1h −5, de 1h a 2h −10, mais de 2h −15 (teto).
// "Não vou comer" informado: dano mínimo só (−5), e não cresce mais.
// Comer atrasado devolve metade do dano já tomado.
// Funções puras: nada é gravado; tudo sai dos registros + horário + "agora".
import type { GanhoPronto } from './motor'

/** Antes deste dia não há cobrança (o recurso começou a valer aqui). */
export const REFEICOES_DESDE = '2026-12-19'
export const TOLERANCIA_REFEICAO_MIN = 60
/** Dano de cada degrau (XP e HP). */
export const DANO_REFEICAO = 5
/** Quantos degraus no máximo (3 × 5 = 15). */
export const DEGRAUS_REFEICAO = 3

export const NOMES_REFEICAO: Record<string, string> = { cafe: 'Café da manhã', almoco: 'Almoço', jantar: 'Jantar' }

export interface EntradaRefeicao {
  dia: string
  item: string
  /** 'HH:MM' do horário da refeição. */
  horario: string
  /** Quando foi registrada como comida (null = não foi). */
  comidaEm: Date | null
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
  // Até quando o dano cresce: até comer, até avisar que não vai comer, ou até agora.
  const marcos = [e.comidaEm, e.puladaEm, e.agora].filter((x): x is Date => !!x)
  const corte = new Date(Math.min(...marcos.map((x) => x.getTime())))
  const xp = (v: number) => (e.escudo ? 0 : v)
  const out: GanhoPronto[] = []
  for (let k = 0; k < DEGRAUS_REFEICAO; k++) {
    const t = new Date(limite.getTime() + k * 3600_000)
    if (t >= corte) break
    out.push({
      id: `refeicao:${e.item}:${e.dia}:${k}`, dia: e.dia, quando: t, hp: -DANO_REFEICAO, mp: 0, xp: xp(-DANO_REFEICAO),
      titulo: k === 0 ? `🍽 ${nome} não registrado` : `🍽 ${nome}: ainda sem registro`,
    })
  }
  const tomado = out.length * DANO_REFEICAO
  if (e.comidaEm && e.comidaEm <= e.agora && tomado > 0 && (!e.puladaEm || e.comidaEm < e.puladaEm)) {
    const volta = Math.ceil(tomado / 2)
    out.push({ id: `refeicao:${e.item}:${e.dia}:volta`, dia: e.dia, quando: e.comidaEm, hp: volta, mp: 0, xp: xp(volta),
      titulo: `🍽 ${nome} atrasado: metade do dano volta` })
  } else if (!e.comidaEm && e.puladaEm && e.puladaEm <= e.agora && tomado === 0) {
    out.push({ id: `refeicao:${e.item}:${e.dia}:pulada`, dia: e.dia, quando: e.puladaEm, hp: -DANO_REFEICAO, mp: 0, xp: xp(-DANO_REFEICAO),
      titulo: `🍽 ${nome}: avisou que não vai comer` })
  }
  return out
}
