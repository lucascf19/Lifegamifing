import { describe, expect, it } from 'vitest'
import { ganhosSaude, hpDoTreino, hpDosPassos, noitePrincipal, semRepetidos, type Exercicio, type SaudeDia } from './saude'
import type { Config } from './types'

const ex = (id: string, ini: string, fim: string, min: number, tipo = 'calisthenics'): Exercicio =>
  ({ id, tipo, inicio: `2026-12-18T${ini}:00-03:00`, fim: `2026-12-18T${fim}:00-03:00`, min })
const dia = (p: Partial<SaudeDia>): SaudeDia => ({ dia: '2026-12-18', passos: null, sono_inicio: null, sono_fim: null, sono_min: null, exercicios: [], sincronizado_em: '', ...p })
const ligado = { saude: { ligado: true } } as Config

describe('passos', () => {
  it('até 6 mil não gasta; cada 2 mil acima tira 2 de HP, até 20', () => {
    expect(hpDosPassos(null)).toBe(0)
    expect(hpDosPassos(6000)).toBe(0)
    expect(hpDosPassos(7999)).toBe(0)
    expect(hpDosPassos(8000)).toBe(2)
    expect(hpDosPassos(12000)).toBe(6)
    expect(hpDosPassos(60000)).toBe(20)
  })
  it('bater a meta dá XP; sem Health Connect ligado, nada entra', () => {
    const agora = new Date('2026-12-18T20:00:00-03:00')
    const [g] = ganhosSaude([dia({ passos: 12000 })], '2026-12-18', ligado, agora)
    expect(g).toMatchObject({ xp: 10, hp: -6, mp: 0 })
    expect(+g.quando).toBe(+agora)
    expect(ganhosSaude([dia({ passos: 7000 })], '2026-12-18', ligado, agora)).toHaveLength(0)
    expect(ganhosSaude([dia({ passos: 7000 })], '2026-12-18', { saude: { ligado: true, meta_passos: 7000 } } as Config, agora)[0].xp).toBe(10)
    expect(ganhosSaude([dia({ passos: 12000 })], '2026-12-18', {} as Config, agora)).toHaveLength(0)
  })
})

describe('treinos', () => {
  it('10 HP a cada 30 min (ajustável), mínimo 1', () => {
    expect(hpDoTreino(30, 10)).toBe(10)
    expect(hpDoTreino(45, 10)).toBe(15)
    expect(hpDoTreino(5, 10)).toBe(2)
    expect(hpDoTreino(1, 10)).toBe(1)
    expect(hpDoTreino(60, 8)).toBe(16)
  })
  it('o mesmo treino vindo de dois apps conta uma vez (fica o mais longo)', () => {
    const r = semRepetidos([ex('a', '07:00', '07:40', 40), ex('b', '07:05', '07:50', 45), ex('c', '18:00', '18:30', 30)])
    expect(r.map((e) => e.id)).toEqual(['b', 'c'])
  })
  it('cada treino vira um item Físico feito', () => {
    const g = ganhosSaude([dia({ exercicios: [ex('a', '07:00', '07:45', 45)] })], '2026-12-18', ligado)
    expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ id: 'saude:treino:a', xp: 25, hp: -15, titulo: '🏋 Calistenia · 45 min' })
  })
})

describe('sono', () => {
  it('pega a sessão mais longa que terminou de madrugada/manhã, não o cochilo', () => {
    const s = [
      { inicio: '2026-12-17T23:30:00-03:00', fim: '2026-12-18T07:00:00-03:00', min: 450 },
      { inicio: '2026-12-17T23:35:00-03:00', fim: '2026-12-18T06:50:00-03:00', min: 435 },
      { inicio: '2026-12-18T14:00:00-03:00', fim: '2026-12-18T17:30:00-03:00', min: 210 },
    ]
    expect(noitePrincipal(s, '2026-12-18')?.min).toBe(450)
    expect(noitePrincipal(s.slice(2), '2026-12-18')).toBeNull()
  })
})
