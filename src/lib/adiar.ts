import type { Compromisso, Tarefa } from './types'
import { contarDia } from './agenda'
import { DIAS_NOMES, deIsoDia, isoDia, somaDias } from './dates'

export type ModoAdiar = '1h' | 'amanha' | 'segunda' | 'sabado' | 'livre' | 'perguntar'

export const OPCOES_ADIAR: { id: ModoAdiar; nome: string; curto: string }[] = [
  { id: '1h', nome: 'Daqui a 1 hora', curto: '+1h' },
  { id: 'amanha', nome: 'Amanhã, mesmo horário', curto: 'amanhã' },
  { id: 'segunda', nome: 'Próxima segunda-feira', curto: 'segunda' },
  { id: 'sabado', nome: 'Próximo sábado', curto: 'sábado' },
  { id: 'livre', nome: 'Próximo dia livre (sem nada na agenda)', curto: 'dia livre' },
  { id: 'perguntar', nome: 'Perguntar (abre a tarefa para escolher)', curto: '…' },
]

/** Próximo dia da semana (0=dom) depois de hoje. */
function proximo(dow: number, hoje: Date) {
  for (let k = 1; k <= 7; k++) { const d = somaDias(hoje, k); if (d.getDay() === dow) return d }
  return somaDias(hoje, 7)
}

/** Nova data/hora para uma tarefa adiada. null = precisa perguntar. */
export function calcularAdiamento(modo: ModoAdiar, t: Tarefa, compromissos: Compromisso[], tarefas: Tarefa[], agora = new Date()):
  { data: string; hora: string | null } | null {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
  if (modo === 'perguntar') return null
  if (modo === '1h') {
    let base = agora
    if (t.data_limite && t.hora) {
      const [y, m, d] = t.data_limite.split('-').map(Number)
      const [hh, mm] = t.hora.split(':').map(Number)
      const orig = new Date(y, m - 1, d, hh, mm)
      if (orig > agora) base = orig
    }
    const n = new Date(base.getTime() + 60 * 60_000)
    n.setMinutes(Math.ceil(n.getMinutes() / 5) * 5, 0, 0)
    return { data: isoDia(n), hora: `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}` }
  }
  let dia: Date
  if (modo === 'amanha') dia = somaDias(hoje, 1)
  else if (modo === 'segunda') dia = proximo(1, hoje)
  else if (modo === 'sabado') dia = proximo(6, hoje)
  else {
    const outras = tarefas.filter((x) => x.id !== t.id)
    dia = somaDias(hoje, 1)
    for (let k = 1; k <= 90; k++) {
      const d = somaDias(hoje, k)
      if (contarDia(isoDia(d), compromissos, outras) === 0) { dia = d; break }
    }
  }
  return { data: isoDia(dia), hora: t.hora ? t.hora.slice(0, 5) : null }
}

export function textoData(iso: string, hora: string | null) {
  const d = deIsoDia(iso)
  return `${DIAS_NOMES[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}${hora ? ' às ' + hora.slice(0, 5) : ''}`
}
