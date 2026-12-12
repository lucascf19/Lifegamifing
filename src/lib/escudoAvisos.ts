// Escudo = dia de folga do app: nenhuma notificação nesse dia (nem remédios, por escolha do usuário).
import { isoDia } from './dates'
import { lembretesDoDia } from './agenda'
import { ocorreEm } from './repete'
import type { Compromisso, Lembrete } from './types'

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

export interface Perdido { dia: string; hora: string | null; titulo: string; tipo: 'evento' | 'lembrete' }

/**
 * Eventos (seus) e lembretes que caíram em dias de escudo e não tocaram.
 * `ate`: só conta o que já passou (dias antes de `hoje`; em `hoje`, até a hora `agora`).
 */
export function perdidosNoEscudo(dias: string[], hoje: string, agora: Date, compromissos: Compromisso[], lembretes: Lembrete[], userId: string): Perdido[] {
  const out: Perdido[] = []
  const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`
  for (const dia of [...dias].sort()) {
    if (dia > hoje) continue
    for (const l of lembretesDoDia(dia, lembretes)) {
      const hora = l.hora ? l.hora.slice(0, 5) : null
      if (dia === hoje && hora && hora > hhmm) continue
      out.push({ dia, hora, titulo: l.titulo, tipo: 'lembrete' })
    }
    for (const c of compromissos) {
      if (c.user_id !== userId) continue
      const ini = new Date(c.inicio)
      if (!ocorreEm(c.repete, c.repete_dias ?? [], isoDia(ini), dia)) continue
      const hora = `${String(ini.getHours()).padStart(2, '0')}:${String(ini.getMinutes()).padStart(2, '0')}`
      if (dia === hoje && hora > hhmm) continue
      out.push({ dia, hora, titulo: c.titulo, tipo: 'evento' })
    }
  }
  return out.sort((a, b) => a.dia.localeCompare(b.dia) || (a.hora ?? '').localeCompare(b.hora ?? ''))
}
