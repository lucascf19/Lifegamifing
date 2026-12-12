import { describe, expect, it } from 'vitest'
import { diaDoAviso, semDiasDeEscudo } from './escudoAvisos'

describe('escudo silencia notificações', () => {
  it('lê o dia local do horário', () => {
    expect(diaDoAviso({ schedule: { at: new Date(2026, 11, 12, 23, 59) } })).toBe('2026-12-12')
    expect(diaDoAviso({ schedule: {} })).toBeNull()
  })
  it('tira só as do dia de escudo', () => {
    const lista = [
      { id: 1, schedule: { at: new Date(2026, 11, 12, 8) } },
      { id: 2, schedule: { at: new Date(2026, 11, 12, 21) } },
      { id: 3, schedule: { at: new Date(2026, 11, 13, 0, 0) } },
      { id: 4, schedule: { at: new Date(2026, 11, 11, 23, 59) } },
    ]
    expect(semDiasDeEscudo(lista, ['2026-12-12']).map((n) => n.id)).toEqual([3, 4])
    expect(semDiasDeEscudo(lista, []).length).toBe(4)
  })
})
