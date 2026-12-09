import type { Repete } from './types'
import { DIAS_NOMES, deIsoDia, isoDia, somaDias } from './dates'

export const OPCOES_REPETE: { id: Exclude<Repete, null> | 'nao'; nome: string }[] = [
  { id: 'nao', nome: 'Não repete' },
  { id: 'semanal', nome: 'Toda semana' },
  { id: 'quinzenal', nome: 'A cada 15 dias' },
  { id: 'mensal', nome: '1 vez por mês' },
  { id: 'dias', nome: 'Dias da semana' },
]

const difDias = (a: string, b: string) => Math.round((deIsoDia(b).getTime() - deIsoDia(a).getTime()) / 86_400_000)
const ultimoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()

/** O dia `dia` é uma ocorrência de algo que começa em `inicio`? (mesma regra do banco) */
export function ocorreEm(repete: Repete, dias: number[], inicio: string, dia: string): boolean {
  if (dia < inicio) return false
  if (!repete) return dia === inicio
  const n = difDias(inicio, dia)
  if (repete === 'semanal') return n % 7 === 0
  if (repete === 'quinzenal') return n % 14 === 0
  const d = deIsoDia(dia)
  if (repete === 'mensal') return d.getDate() === Math.min(deIsoDia(inicio).getDate(), ultimoDia(d))
  return dias.includes(d.getDay())
}

/** Próxima ocorrência depois de `hoje` (para mostrar "próxima: …"). */
export function proximaOcorrencia(repete: Repete, dias: number[], inicio: string, hoje = isoDia()): string | null {
  if (!repete) return inicio > hoje ? inicio : null
  let d = deIsoDia(inicio > hoje ? inicio : hoje)
  for (let i = 0; i < 400; i++) {
    const iso = isoDia(d)
    if (iso > hoje && ocorreEm(repete, dias, inicio, iso)) return iso
    d = somaDias(d, 1)
  }
  return null
}

export function textoRepete(repete: Repete, dias: number[]): string {
  if (!repete) return ''
  if (repete === 'dias') {
    if (dias.length === 7) return 'todo dia'
    if (dias.length === 5 && [1, 2, 3, 4, 5].every((x) => dias.includes(x))) return 'dias úteis'
    return [...dias].sort().map((x) => DIAS_NOMES[x].toLowerCase()).join(', ')
  }
  return OPCOES_REPETE.find((o) => o.id === repete)!.nome.toLowerCase()
}

export function textoDuracao(min: number | null | undefined): string {
  if (!min) return ''
  const h = Math.floor(min / 60), m = min % 60
  return h ? (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m} min`
}
