import { describe, expect, it } from 'vitest'
import { ehUrgente, tarefasUrgentes } from './urgentes'

const HOJE = '2026-12-15'
const t = (titulo: string, data_limite: string | null, o: { prioridade?: number; peso?: number; hora?: string; feita?: boolean } = {}) =>
  ({ titulo, data_limite, hora: o.hora ?? null, prioridade: o.prioridade ?? 2, peso: o.peso ?? 2, concluida_em: o.feita ? '2026-12-15T10:00:00Z' : null })

describe('tarefas urgentes', () => {
  it('Alta ou Crítico, atrasada ou de hoje', () => {
    expect(ehUrgente(t('alta hoje', HOJE, { prioridade: 1 }), HOJE)).toBe(true)
    expect(ehUrgente(t('crítico atrasado', '2026-12-10', { peso: 4 }), HOJE)).toBe(true)
    expect(ehUrgente(t('alto não conta', HOJE, { peso: 3 }), HOJE)).toBe(false)
    expect(ehUrgente(t('normal hoje', HOJE), HOJE)).toBe(false)
    expect(ehUrgente(t('alta amanhã', '2026-12-16', { prioridade: 1 }), HOJE)).toBe(false)
    expect(ehUrgente(t('alta sem data', null, { prioridade: 1 }), HOJE)).toBe(false)
    expect(ehUrgente(t('alta feita', HOJE, { prioridade: 1, feita: true }), HOJE)).toBe(false)
  })
  it('atrasadas primeiro, depois hora; no empate, Crítico antes', () => {
    const l = [
      t('hoje sem hora', HOJE, { prioridade: 1 }),
      t('hoje 09h', HOJE, { prioridade: 1, hora: '09:00:00' }),
      t('ontem', '2026-12-14', { peso: 4 }),
      t('semana passada', '2026-12-08', { prioridade: 1 }),
      t('hoje crítico sem hora', HOJE, { peso: 4 }),
      t('fora', HOJE),
    ]
    expect(tarefasUrgentes(l, HOJE).map((x) => x.titulo))
      .toEqual(['semana passada', 'ontem', 'hoje 09h', 'hoje crítico sem hora', 'hoje sem hora'])
  })
})
