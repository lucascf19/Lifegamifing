import type { Compromisso, Conclusao, Dose, Missao, Remedio, Tarefa } from './types'
import { deIsoDia, isoDia } from './dates'
import { horarioNoDia, rotinaDoDia } from './game'
import { ocorreEm } from './repete'

export type ItemAgenda =
  | { tipo: 'compromisso'; id: string; titulo: string; inicio: Date; fim: Date; feito: boolean; comp: Compromisso }
  | { tipo: 'missao'; id: string; titulo: string; inicio: Date; fim: Date; feito: boolean; missao: Missao }
  | { tipo: 'tarefa'; id: string; titulo: string; inicio: Date; fim: Date; feito: boolean; tarefa: Tarefa }
  | { tipo: 'remedio'; id: string; titulo: string; inicio: Date; fim: Date; feito: boolean; remedio: Remedio; horario: string }

const naHora = (dia: string, hhmm: string) => {
  const b = deIsoDia(dia)
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mm)
}

/** Itens com horário de um dia: compromissos (com repetições), tarefas com hora e hábitos com horário. */
export function itensDoDia(dia: string, missoes: Missao[], compromissos: Compromisso[], conclusoes: Conclusao[], tarefas: Tarefa[] = [],
  remedios: Remedio[] = [], doses: Pick<Dose, 'remedio_id' | 'dia' | 'horario' | 'pulada'>[] = []): ItemAgenda[] {
  const feitosC = new Set(conclusoes.filter((c) => c.compromisso_id && c.dia === dia).map((c) => c.compromisso_id))
  const feitosM = new Set(conclusoes.filter((c) => c.missao_id && c.dia === dia).map((c) => c.missao_id))
  const itens: ItemAgenda[] = []

  for (const c of compromissos) {
    const ini0 = new Date(c.inicio)
    if (!ocorreEm(c.repete, c.repete_dias ?? [], isoDia(ini0), dia)) continue
    const ini = naHora(dia, `${ini0.getHours()}:${ini0.getMinutes()}`)
    itens.push({ tipo: 'compromisso', id: c.id, titulo: c.titulo, inicio: ini, fim: new Date(ini.getTime() + c.duracao_min * 60_000), feito: feitosC.has(c.id), comp: c })
  }
  for (const t of tarefas) {
    if (!t.hora || t.data_limite !== dia) continue
    const ini = naHora(dia, t.hora)
    itens.push({ tipo: 'tarefa', id: t.id, titulo: t.titulo, inicio: ini, fim: new Date(ini.getTime() + (t.duracao_min ?? 0) * 60_000), feito: !!t.concluida_em, tarefa: t })
  }
  for (const m of missoes) {
    const h = horarioNoDia(m, dia)
    if (!h || !rotinaDoDia(m, dia)) continue
    const ini = naHora(dia, h)
    itens.push({ tipo: 'missao', id: m.id, titulo: m.titulo, inicio: ini, fim: new Date(ini.getTime() + 30 * 60_000), feito: feitosM.has(m.id), missao: m })
  }
  const tomadas = new Set(doses.filter((x) => x.dia === dia).map((x) => x.remedio_id + x.horario))  // tomada ou pulada = resolvida
  for (const r of remedios) {
    for (const h of r.horarios) {
      const ini = naHora(dia, h)
      itens.push({ tipo: 'remedio', id: r.id + h, titulo: r.nome, inicio: ini, fim: ini, feito: tomadas.has(r.id + h), remedio: r, horario: h })
    }
  }
  return itens.sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
}

/** O que está acontecendo agora e o próximo item não feito (hoje). */
export function agoraEProximo(itens: ItemAgenda[], agora = new Date()) {
  const atual = itens.find((i) => !i.feito && i.inicio <= agora && i.fim > agora) ?? null
  const proximo = itens.find((i) => !i.feito && i.inicio > agora) ?? null
  return { atual, proximo }
}

/** Dois intervalos se cruzam? Itens de duração zero contam como 1 minuto. */
function cruza(a0: Date, a1: Date, b0: Date, b1: Date) {
  const fa = Math.max(a1.getTime(), a0.getTime() + 60_000)
  const fb = Math.max(b1.getTime(), b0.getTime() + 60_000)
  return a0.getTime() < fb && b0.getTime() < fa
}

/** Ids de itens que se sobrepõem a outro no mesmo dia. */
export function sobrepostos(itens: ItemAgenda[]): Set<string> {
  const s = new Set<string>()
  for (let i = 0; i < itens.length; i++)
    for (let j = i + 1; j < itens.length; j++)
      if (cruza(itens[i].inicio, itens[i].fim, itens[j].inicio, itens[j].fim)) { s.add(itens[i].tipo + itens[i].id); s.add(itens[j].tipo + itens[j].id) }
  return s
}

/** Conflitos de um novo horário com o que já existe (ignora o próprio item). */
export function conflitosEm(dia: string, inicio: Date, fim: Date, ignorar: string | undefined, dados: { missoes: Missao[]; compromissos: Compromisso[]; conclusoes: Conclusao[]; tarefas: Tarefa[] }): ItemAgenda[] {
  return itensDoDia(dia, dados.missoes, dados.compromissos, dados.conclusoes, dados.tarefas)
    .filter((i) => i.id !== ignorar && cruza(inicio, fim, i.inicio, i.fim))
}

/** Tarefas com data mas sem hora naquele dia (aparecem no calendário como "do dia"). */
export function tarefasDoDia(dia: string, tarefas: Tarefa[]): Tarefa[] {
  return tarefas.filter((t) => t.data_limite === dia && !t.hora)
    .sort((a, b) => Number(!!a.concluida_em) - Number(!!b.concluida_em) || a.prioridade - b.prioridade)
}

/** Quantos itens (não-hábito) um dia tem — para os pontinhos do calendário. */
export function contarDia(dia: string, compromissos: Compromisso[], tarefas: Tarefa[]): number {
  return itensDoDia(dia, [], compromissos, [], tarefas).length + tarefasDoDia(dia, tarefas).filter((t) => !t.concluida_em).length
}
