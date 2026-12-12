import { describe, expect, it } from 'vitest'
import { diaDaSemanaBoa, fimPeriodo, inicioPeriodo, periodoAnterior, precisaRenovar, progresso, proximoPeriodo, semanasBoas, validarDegraus, xpDaSemana } from './recompensas'
import type { MetaRecompensa } from './types'

const meta = (p: Partial<MetaRecompensa>): MetaRecompensa => ({
  id: Math.random().toString(), user_id: 'u', periodo: 'semana', inicio: '2026-12-07', nivel: 1, titulo: 'x', meta_xp: 300, resgatada_em: null, ...p,
})

describe('períodos', () => {
  it('semana começa na segunda e fecha no domingo', () => {
    expect(inicioPeriodo('semana', '2026-12-12')).toBe('2026-12-07') // sábado
    expect(inicioPeriodo('semana', '2026-12-07')).toBe('2026-12-07')
    expect(inicioPeriodo('semana', '2026-12-13')).toBe('2026-12-07') // domingo
    expect(fimPeriodo('semana', '2026-12-07')).toBe('2026-12-13')
    expect(periodoAnterior('semana', '2027-01-04')).toBe('2026-12-28')
  })
  it('mês fecha no último dia, inclusive fevereiro', () => {
    expect(inicioPeriodo('mes', '2026-12-31')).toBe('2026-12-01')
    expect(fimPeriodo('mes', '2027-02-01')).toBe('2027-02-28')
    expect(fimPeriodo('mes', '2028-02-01')).toBe('2028-02-29')
    expect(proximoPeriodo('mes', '2026-12-01')).toBe('2027-01-01')
    expect(periodoAnterior('mes', '2027-01-01')).toBe('2026-12-01')
  })
})

describe('XP e semanas boas', () => {
  const xp = (t: Record<string, number>) => (d: string) => t[d] ?? 0
  it('soma só a semana, até hoje', () => {
    const f = xp({ '2026-12-06': 999, '2026-12-07': 100, '2026-12-09': 50, '2026-12-14': 999 })
    expect(xpDaSemana('2026-12-07', '2026-12-13', f)).toBe(150)
    expect(xpDaSemana('2026-12-07', '2026-12-08', f)).toBe(100)
  })
  it('acha o dia em que bateu o 1º degrau', () => {
    const f = xp({ '2026-12-07': 200, '2026-12-08': 50, '2026-12-10': 60 })
    expect(diaDaSemanaBoa('2026-12-07', 300, '2026-12-13', f)).toBe('2026-12-10')
    expect(diaDaSemanaBoa('2026-12-07', 300, '2026-12-09', f)).toBeNull()
  })
  it('semana da virada conta no mês do dia em que bateu', () => {
    // Semana 28/12 a 03/01. Bateu em 30/12 → dezembro. Outra que bate em 02/01 → janeiro.
    const metas = [meta({ inicio: '2026-12-28', meta_xp: 100 })]
    const dez = xp({ '2026-12-30': 100 })
    expect(semanasBoas('2026-12-01', metas, '2027-01-05', dez).map((b) => b.dia)).toEqual(['2026-12-30'])
    expect(semanasBoas('2027-01-01', metas, '2027-01-05', dez)).toEqual([])
    const jan = xp({ '2027-01-02': 100 })
    expect(semanasBoas('2026-12-01', metas, '2027-01-05', jan)).toEqual([])
    expect(semanasBoas('2027-01-01', metas, '2027-01-05', jan).map((b) => b.semana)).toEqual(['2026-12-28'])
  })
  it('semana sem recompensa definida não conta', () => {
    const metas = [meta({ inicio: '2026-12-07', meta_xp: 100 })]
    const f = xp({ '2026-12-01': 500, '2026-12-08': 100 })
    expect(semanasBoas('2026-12-01', metas, '2026-12-31', f).length).toBe(1)
  })
})

describe('progresso, renovação e validação', () => {
  it('mês usa semanas boas; semana usa XP', () => {
    expect(progresso(meta({ meta_xp: 300 }), 350, 0)).toEqual({ tem: 300, precisa: 300, conseguiu: true })
    expect(progresso(meta({ periodo: 'mes', nivel: 3, meta_xp: null }), 0, 2)).toEqual({ tem: 2, precisa: 3, conseguiu: false })
  })
  it('pede renovação só quando o anterior tinha e o atual está vazio', () => {
    const metas = [meta({ inicio: '2026-11-30' })]
    expect(precisaRenovar(metas, 'semana', '2026-12-07')).toBe('2026-11-30')
    expect(precisaRenovar([...metas, meta({ inicio: '2026-12-07' })], 'semana', '2026-12-07')).toBeNull()
    expect(precisaRenovar([], 'semana', '2026-12-07')).toBeNull()
  })
  it('valida ordem e XP crescente', () => {
    expect(validarDegraus([{ titulo: '', meta_xp: 300 }], 'semana')).toMatch(/pelo menos/)
    expect(validarDegraus([{ titulo: '', meta_xp: 300 }, { titulo: 'b', meta_xp: 600 }], 'semana')).toMatch(/ordem/)
    expect(validarDegraus([{ titulo: 'a', meta_xp: 600 }, { titulo: 'b', meta_xp: 600 }], 'semana')).toMatch(/mais XP/)
    expect(validarDegraus([{ titulo: 'a', meta_xp: 300 }, { titulo: 'b', meta_xp: 600 }, { titulo: '', meta_xp: 1000 }], 'semana')).toBeNull()
    expect(validarDegraus([{ titulo: 'a', meta_xp: null }, { titulo: 'b', meta_xp: null }], 'mes')).toBeNull()
  })
})
