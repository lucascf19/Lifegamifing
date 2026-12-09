import type { Compromisso, Conclusao, Missao } from './types'
import { deIsoDia, isoDia } from './dates'
import { rotinaDoDia } from './game'

export type ItemAgenda =
  | { tipo: 'compromisso'; id: string; titulo: string; inicio: Date; fim: Date; feito: boolean; comp: Compromisso }
  | { tipo: 'missao'; id: string; titulo: string; inicio: Date; fim: Date; feito: boolean; missao: Missao }

/** Itens com horário de um dia: compromissos + missões de rotina com horário. */
export function itensDoDia(dia: string, missoes: Missao[], compromissos: Compromisso[], conclusoes: Conclusao[]): ItemAgenda[] {
  const feitosC = new Set(conclusoes.filter((c) => c.compromisso_id).map((c) => c.compromisso_id))
  const feitosM = new Set(conclusoes.filter((c) => c.missao_id && c.dia === dia).map((c) => c.missao_id))
  const base = deIsoDia(dia)
  const itens: ItemAgenda[] = []

  for (const c of compromissos) {
    const ini = new Date(c.inicio)
    if (isoDia(ini) !== dia) continue
    itens.push({ tipo: 'compromisso', id: c.id, titulo: c.titulo, inicio: ini, fim: new Date(ini.getTime() + c.duracao_min * 60_000), feito: feitosC.has(c.id), comp: c })
  }
  for (const m of missoes) {
    if (!m.horario || !rotinaDoDia(m, dia)) continue
    const [hh, mm] = m.horario.split(':').map(Number)
    const ini = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hh, mm)
    itens.push({ tipo: 'missao', id: m.id, titulo: m.titulo, inicio: ini, fim: new Date(ini.getTime() + 30 * 60_000), feito: feitosM.has(m.id), missao: m })
  }
  return itens.sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
}

/** O que está acontecendo agora e o próximo item não feito (hoje). */
export function agoraEProximo(itens: ItemAgenda[], agora = new Date()) {
  const atual = itens.find((i) => !i.feito && i.inicio <= agora && i.fim > agora) ?? null
  const proximo = itens.find((i) => !i.feito && i.inicio > agora) ?? null
  return { atual, proximo }
}
