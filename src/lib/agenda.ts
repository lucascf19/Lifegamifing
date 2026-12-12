import type { Compromisso, Conclusao, Dose, Lembrete, Missao, Remedio, Tarefa } from './types'
import { deIsoDia, isoDia } from './dates'
import { horarioNoDia, rotinaDoDia } from './game'
import { ocorreEm } from './repete'
import { compararTarefas } from './ordemTarefas'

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
    .sort((a, b) => Number(!!a.concluida_em) - Number(!!b.concluida_em) || compararTarefas(a, b))
}

/** Quantos itens (não-hábito) um dia tem — para os pontinhos do calendário. */
export function contarDia(dia: string, compromissos: Compromisso[], tarefas: Tarefa[]): number {
  return itensDoDia(dia, [], compromissos, [], tarefas).length + tarefasDoDia(dia, tarefas).filter((t) => !t.concluida_em).length
}

/** Etiqueta curtinha de um dia no calendário em grade (estilo "barrinha colorida"). */
export interface Chip { id: string; titulo: string; cor: string; hora: string | null; tipo: 'evento' | 'evento_parceiro' | 'tarefa' | 'lembrete'; feito: boolean }

import { COR_EVENTO, COR_LEMBRETE, COR_PARCEIRO, COR_TAREFA } from '../tema/cores'
export { COR_EVENTO, COR_LEMBRETE, COR_PARCEIRO, COR_TAREFA }

const ultimoDiaMes = (ano: number, mes0: number) => new Date(ano, mes0 + 1, 0).getDate()
/** O lembrete cai neste dia? Anual: mesmo dia e mês (29/02 vira 28/02 nos anos sem 29). */
export function lembreteEm(l: Pick<Lembrete, 'dia' | 'repete'>, dia: string): boolean {
  if (dia < l.dia) return false
  if (!l.repete) return dia === l.dia
  const a = deIsoDia(l.dia), d = deIsoDia(dia)
  if (l.repete === 'semanal') return a.getDay() === d.getDay()
  const diaCerto = Math.min(a.getDate(), ultimoDiaMes(d.getFullYear(), d.getMonth()))
  if (l.repete === 'mensal') return d.getDate() === diaCerto
  return d.getMonth() === a.getMonth() && d.getDate() === diaCerto
}
/** Lembretes do dia: sem hora primeiro, depois por hora. */
export function lembretesDoDia(dia: string, lembretes: Lembrete[]): Lembrete[] {
  return lembretes.filter((l) => lembreteEm(l, dia)).sort((a, b) => (a.hora ?? '').localeCompare(b.hora ?? '') || a.titulo.localeCompare(b.titulo))
}
/** Anos desde a data de início (para "faz 30 anos"), só para lembretes anuais com ano no passado. */
export function anosDesde(l: Pick<Lembrete, 'dia' | 'repete'>, dia: string): number | null {
  if (l.repete !== 'anual') return null
  const n = Number(dia.slice(0, 4)) - Number(l.dia.slice(0, 4))
  return n > 0 ? n : null
}

/** Eventos (meus e do parceiro) e tarefas com data do dia, por horário. Hábitos e remédios ficam de fora
 *  (repetem todo dia e encheriam a grade); eles aparecem na lista do dia. */
export function chipsDoDia(dia: string, compromissos: Compromisso[], tarefas: Tarefa[], userId: string,
  corEtiqueta: (id: string | null | undefined) => string | undefined = () => undefined, lembretes: Lembrete[] = []): Chip[] {
  const out: (Chip & { ordem: string })[] = []
  // Lembretes vêm primeiro (ordem '') e nunca contam como "feito".
  for (const l of lembretesDoDia(dia, lembretes))
    out.push({ id: l.id, titulo: '🔔 ' + l.titulo, cor: COR_LEMBRETE, hora: l.hora ? l.hora.slice(0, 5) : null, tipo: 'lembrete', feito: false, ordem: '' })
  for (const c of compromissos) {
    const ini0 = new Date(c.inicio)
    if (!ocorreEm(c.repete, c.repete_dias ?? [], isoDia(ini0), dia)) continue
    const hora = `${String(ini0.getHours()).padStart(2, '0')}:${String(ini0.getMinutes()).padStart(2, '0')}`
    const dele = c.user_id !== userId
    out.push({ id: c.id, titulo: c.titulo, cor: dele ? COR_PARCEIRO : COR_EVENTO, hora, tipo: dele ? 'evento_parceiro' : 'evento', feito: false, ordem: hora })
  }
  for (const t of tarefas) {
    if (t.data_limite !== dia) continue
    const hora = t.hora ? t.hora.slice(0, 5) : null
    out.push({ id: t.id, titulo: t.titulo, cor: corEtiqueta(t.etiqueta_id) ?? COR_TAREFA, hora, tipo: 'tarefa', feito: !!t.concluida_em, ordem: hora ?? '99' })
  }
  // Não feitos primeiro; depois por horário (sem hora vai pro fim)
  return out.sort((a, b) => Number(a.feito) - Number(b.feito) || a.ordem.localeCompare(b.ordem)).map(({ ordem: _o, ...c }) => c)
}

/** As 42 datas (6 semanas, começando no domingo) da grade do mês que contém `ref`. */
export function gradeDoMes(ano: number, mes: number): string[] {
  const primeiro = new Date(ano, mes, 1)
  const ini = new Date(ano, mes, 1 - primeiro.getDay())
  return Array.from({ length: 42 }, (_, i) => isoDia(new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i)))
}
