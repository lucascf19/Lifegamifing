// Escudo = dia de folga do app: nenhuma notificação nesse dia (nem remédios, por escolha do usuário).
import { isoDia } from './dates'

type ComHorario = { schedule?: { at?: Date | string } }

/** Dia (AAAA-MM-DD, fuso do aparelho) em que a notificação vai tocar, ou null se não tiver data fixa. */
export function diaDoAviso(n: ComHorario): string | null {
  const at = n.schedule?.at
  if (!at) return null
  const d = typeof at === 'string' ? new Date(at) : at
  return isNaN(d.getTime()) ? null : isoDia(d)
}

/** Tira da lista o que tocaria num dia de escudo. */
export function semDiasDeEscudo<T extends ComHorario>(lista: T[], escudos: Iterable<string>): T[] {
  const dias = new Set(escudos)
  if (!dias.size) return lista
  return lista.filter((n) => {
    const dia = diaDoAviso(n)
    return !dia || !dias.has(dia)
  })
}
