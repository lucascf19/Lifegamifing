import { describe, expect, it } from 'vitest'
import { compararTarefas, idsDoMesmoDia, moverNaLista } from './ordemTarefas'

const t = (id: string, data_limite: string | null, o: { ordem?: number | null; hora?: string | null; prioridade?: 1 | 2 | 3 } = {}) =>
  ({ id, titulo: id, data_limite, hora: o.hora ?? null, prioridade: o.prioridade ?? 2, ordem: o.ordem ?? null })

describe('ordem das tarefas', () => {
  it('dia primeiro; no dia, ordem manual antes; sem ordem, hora e prioridade', () => {
    const l = [t('sem-data', null), t('d2', '2026-12-13'), t('alta', '2026-12-12', { prioridade: 1 }),
      t('manual1', '2026-12-12', { ordem: 1 }), t('manual0', '2026-12-12', { ordem: 0 }), t('cedo', '2026-12-12', { hora: '08:00:00', prioridade: 3 })]
    expect(l.sort(compararTarefas).map((x) => x.id)).toEqual(['manual0', 'manual1', 'cedo', 'alta', 'd2', 'sem-data'])
  })
  it('arrastar só troca dentro do mesmo dia', () => {
    const l = [t('a', '2026-12-12'), t('b', '2026-12-12'), t('c', '2026-12-12'), t('x', '2026-12-13')]
    expect(moverNaLista(l, 'c', 'a').map((x) => x.id)).toEqual(['c', 'a', 'b', 'x'])
    expect(moverNaLista(l, 'a', 'c').map((x) => x.id)).toEqual(['b', 'c', 'a', 'x'])
    expect(moverNaLista(l, 'a', 'x')).toBe(l)
    expect(idsDoMesmoDia(moverNaLista(l, 'c', 'a'), 'a')).toEqual(['c', 'a', 'b'])
    expect(idsDoMesmoDia([t('s', null), t('s2', null)], 's')).toEqual(['s', 's2'])
  })
})
