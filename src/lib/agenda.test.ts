import { describe, expect, it } from 'vitest'
import { anosDesde, chipsDoDia, lembreteEm } from './agenda'
import type { Lembrete } from './types'

const L = (dia: string, repete: Lembrete['repete'], extra: Partial<Lembrete> = {}): Lembrete =>
  ({ id: 'l' + dia + repete, user_id: 'u', titulo: 'Aniversário', dia, hora: null, repete, notas: null, created_at: '', ...extra })

describe('lembretes', () => {
  it('anual cai no mesmo dia e mês, só a partir da data', () => {
    const l = L('1990-03-14', 'anual')
    expect(lembreteEm(l, '2026-03-14')).toBe(true)
    expect(lembreteEm(l, '2026-03-15')).toBe(false)
    expect(lembreteEm(l, '1989-03-14')).toBe(false)
    expect(anosDesde(l, '2026-03-14')).toBe(36)
  })
  it('29/02 aparece em 28/02 nos anos sem 29', () => {
    const l = L('2000-02-29', 'anual')
    expect(lembreteEm(l, '2027-02-28')).toBe(true)
    expect(lembreteEm(l, '2028-02-29')).toBe(true)
    expect(lembreteEm(l, '2028-02-28')).toBe(false)
  })
  it('mensal no dia 31 cai no último dia dos meses curtos', () => {
    const l = L('2026-01-31', 'mensal')
    expect(lembreteEm(l, '2026-02-28')).toBe(true)
    expect(lembreteEm(l, '2026-04-30')).toBe(true)
    expect(lembreteEm(l, '2026-05-31')).toBe(true)
  })
  it('semanal e uma vez', () => {
    expect(lembreteEm(L('2026-12-10', 'semanal'), '2026-12-17')).toBe(true)
    expect(lembreteEm(L('2026-12-10', null), '2026-12-10')).toBe(true)
    expect(lembreteEm(L('2026-12-10', null), '2027-12-10')).toBe(false)
  })
  it('na grade vem primeiro, roxo e nunca como feito', () => {
    const cs = chipsDoDia('2026-12-10', [], [], 'u', undefined, [L('2000-12-10', 'anual')])
    expect(cs[0]).toMatchObject({ tipo: 'lembrete', cor: '#8e44ad', feito: false, titulo: '🔔 Aniversário' })
  })
})
