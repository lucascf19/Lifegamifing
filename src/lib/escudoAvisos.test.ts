import { describe, expect, it } from 'vitest'
import { perdidosNoEscudo, diaDoAviso, semDiasDeEscudo } from './escudoAvisos'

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

describe('perdidosNoEscudo', () => {
  const comp = (id: string, inicio: string, user_id = 'eu', repete: null | 'diario' = null) =>
    ({ id, user_id, titulo: id, inicio, duracao_min: 30, lembrete_min: 10, local: null, notas: null, repete, repete_dias: [], created_at: '' }) as never
  it('lista eventos meus dos dias de escudo; hoje só o que já passou', () => {
    const cs = [comp('dentista', '2026-12-10T14:00:00'), comp('dele', '2026-12-10T09:00:00', 'outro'),
      comp('cedo', '2026-12-12T08:00:00'), comp('tarde', '2026-12-12T20:00:00'), comp('outro-dia', '2026-12-11T10:00:00')]
    const r = perdidosNoEscudo(['2026-12-12', '2026-12-10'], '2026-12-12', new Date(2026, 11, 12, 12, 0), cs, [], 'eu')
    expect(r.map((x) => x.titulo)).toEqual(['dentista', 'cedo'])
  })
})
